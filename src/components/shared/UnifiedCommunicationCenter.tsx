import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowLeft, CheckCheck, Inbox, Megaphone, MessageCircle, Plus, Radio, RefreshCw, Search, Send, Users } from 'lucide-react';
import { useAuth } from '@/src/app/providers/AuthContext';
import {
  api,
  type CommunicationAudience,
  type CommunicationContact,
  type CommunicationDirectMessage,
  type CommunicationInbox,
  type CommunicationRole,
} from '@/src/services/api-client';

const panel = 'rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950';
const control = 'min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 outline-none focus:border-slate-600 focus:ring-4 focus:ring-slate-500/10 dark:border-slate-700 dark:bg-slate-900 dark:text-white';
const primary = 'inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-slate-950 px-4 text-sm font-semibold text-white transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-white dark:text-slate-950 dark:hover:bg-slate-200';

function formatTime(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.valueOf()) ? 'Recently' : date.toLocaleString();
}

function roleLabel(role: CommunicationRole) {
  return role === 'JOB_SEEKER' ? 'Employee / Job Seeker' : role === 'EMPLOYER' ? 'Employer' : 'Administrator';
}

export const UnifiedCommunicationCenter: React.FC = () => {
  const { user } = useAuth();
  const role = user?.role as CommunicationRole | undefined;
  const [inbox, setInbox] = useState<CommunicationInbox>({ threads: [], announcements: [], unreadCount: 0 });
  const [contacts, setContacts] = useState<CommunicationContact[]>([]);
  const [contactSearch, setContactSearch] = useState('');
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [selectedAnnouncementId, setSelectedAnnouncementId] = useState<string | null>(null);
  const [conversation, setConversation] = useState<{ contact: CommunicationContact; messages: CommunicationDirectMessage[] } | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingConversation, setLoadingConversation] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [connection, setConnection] = useState<'connecting' | 'live' | 'reconnecting'>('connecting');
  const [composeOpen, setComposeOpen] = useState(false);
  const [broadcastOpen, setBroadcastOpen] = useState(false);
  const [recipientUserId, setRecipientUserId] = useState('');
  const [audience, setAudience] = useState<CommunicationAudience>(role === 'EMPLOYER' ? 'JOB_SEEKER' : 'ALL');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [success, setSuccess] = useState<string | null>(null);

  const refreshInbox = useCallback(async () => {
    const result = await api.getCommunicationInbox();
    setInbox(result);
    setError(null);
  }, []);

  const refreshConversation = useCallback(async (otherUserId: string) => {
    const result = await api.getDirectCommunication(otherUserId);
    setConversation(result);
  }, []);

  const loadContacts = useCallback(async (search = '') => {
    const result = await api.getCommunicationContacts(search);
    setContacts(result);
    setRecipientUserId((current) => current && result.some((contact) => contact.userId === current) ? current : '');
  }, []);

  useEffect(() => {
    if (!role) return;
    let active = true;
    setLoading(true);
    Promise.all([api.getCommunicationInbox(), api.getCommunicationContacts()])
      .then(([nextInbox, nextContacts]) => {
        if (!active) return;
        setInbox(nextInbox);
        setContacts(nextContacts);
        setError(null);
      })
      .catch((failure: unknown) => {
        if (active) setError(failure instanceof Error ? failure.message : 'Communication could not be loaded.');
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [role]);

  useEffect(() => {
    if (!role) return;
    let active = true;
    const stream = new EventSource('/api/communication/events', { withCredentials: true });
    stream.addEventListener('connected', () => { if (active) setConnection('live'); });
    stream.addEventListener('refresh', () => {
      if (!active || document.visibilityState === 'hidden') return;
      void refreshInbox().catch(() => { if (active) setConnection('reconnecting'); });
      if (selectedUserId) void refreshConversation(selectedUserId).catch(() => undefined);
    });
    stream.onerror = () => { if (active) setConnection('reconnecting'); };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void refreshInbox().catch(() => undefined);
        if (selectedUserId) void refreshConversation(selectedUserId).catch(() => undefined);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      active = false;
      stream.close();
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [refreshConversation, refreshInbox, role, selectedUserId]);

  useEffect(() => {
    if (!selectedUserId) {
      setConversation(null);
      return;
    }
    let active = true;
    setLoadingConversation(true);
    api.getDirectCommunication(selectedUserId)
      .then((result) => { if (active) setConversation(result); })
      .catch((failure: unknown) => { if (active) setError(failure instanceof Error ? failure.message : 'Conversation could not be loaded.'); })
      .finally(() => { if (active) setLoadingConversation(false); });
    return () => { active = false; };
  }, [selectedUserId]);

  useEffect(() => {
    if (!selectedAnnouncementId) return;
    const announcement = inbox.announcements.find((item) => item.id === selectedAnnouncementId);
    if (!announcement || announcement.readAt) return;
    api.markCommunicationAnnouncementRead(selectedAnnouncementId)
      .then(() => setInbox((current) => ({
        ...current,
        unreadCount: Math.max(0, current.unreadCount - 1),
        announcements: current.announcements.map((item) => item.id === selectedAnnouncementId ? { ...item, readAt: new Date().toISOString() } : item),
      })))
      .catch(() => undefined);
  }, [inbox.announcements, selectedAnnouncementId]);

  const selectedAnnouncement = useMemo(
    () => inbox.announcements.find((item) => item.id === selectedAnnouncementId) ?? null,
    [inbox.announcements, selectedAnnouncementId],
  );
  const canBroadcast = role === 'ADMIN' || role === 'EMPLOYER';

  const startDirectCompose = () => {
    setComposeOpen(true);
    setBroadcastOpen(false);
    setSelectedUserId(null);
    setSelectedAnnouncementId(null);
    setSuccess(null);
  };
  const startBroadcast = () => {
    setBroadcastOpen(true);
    setComposeOpen(true);
    setSelectedUserId(null);
    setSelectedAnnouncementId(null);
    setAudience(role === 'EMPLOYER' ? 'JOB_SEEKER' : 'ALL');
    setSuccess(null);
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!body.trim() || sending) return;
    setSending(true);
    setError(null);
    setSuccess(null);
    try {
      if (broadcastOpen) {
        const result = await api.sendCommunicationAnnouncement({ audience, subject: subject.trim(), body: body.trim() });
        setSuccess(`Announcement delivered to ${result.recipientCount.toLocaleString()} accounts.`);
      } else {
        if (!recipientUserId) throw new Error('Choose a recipient before sending.');
        await api.sendDirectCommunication({ recipientUserId, subject: subject.trim() || undefined, body: body.trim() });
        setSuccess('Your message has been sent.');
        setSelectedUserId(recipientUserId);
      }
      setBody('');
      setSubject('');
      setComposeOpen(false);
      await refreshInbox();
      if (!broadcastOpen && recipientUserId) await refreshConversation(recipientUserId);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Your message could not be sent.');
    } finally {
      setSending(false);
    }
  };

  const selectDirect = (id: string) => {
    setSelectedUserId(id);
    setSelectedAnnouncementId(null);
    setComposeOpen(false);
    setError(null);
  };

  const connectionText = connection === 'live' ? 'Live updates connected' : connection === 'connecting' ? 'Connecting to live updates' : 'Reconnecting to live updates';

  return (
    <section className="space-y-4" aria-labelledby="unified-communication-title">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-950 text-white dark:bg-white dark:text-slate-950"><MessageCircle className="h-5 w-5" /></span>
            <div>
              <h2 id="unified-communication-title" className="text-xl font-bold text-slate-950 dark:text-white">Unified Communication</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">One secure inbox across employees, employers and administrators.</p>
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex min-h-9 items-center gap-2 rounded-full border border-slate-200 px-3 text-xs font-semibold text-slate-600 dark:border-slate-700 dark:text-slate-300">
            <span className={`h-2 w-2 rounded-full ${connection === 'live' ? 'bg-emerald-500' : 'bg-amber-500 animate-pulse'}`} />
            {connectionText}
          </span>
          <button type="button" onClick={startDirectCompose} className={primary}><Plus className="h-4 w-4" />New message</button>
          {canBroadcast && <button type="button" onClick={startBroadcast} className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-slate-300 px-3 text-sm font-semibold text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-100 dark:hover:bg-slate-900"><Megaphone className="h-4 w-4" />Announcement</button>}
        </div>
      </header>

      {error && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-200">{error}</div>}
      {success && <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-200">{success}</div>}

      <div className={`${panel} grid min-h-[560px] overflow-hidden lg:grid-cols-[320px_minmax(0,1fr)]`}>
        <aside className="border-b border-slate-200 dark:border-slate-800 lg:border-b-0 lg:border-r" aria-label="Communication inbox">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3 dark:border-slate-800">
            <div><h3 className="text-sm font-bold text-slate-950 dark:text-white">Inbox</h3><p className="text-[11px] text-slate-500">{inbox.unreadCount} unread</p></div>
            <button type="button" onClick={() => void refreshInbox()} aria-label="Refresh inbox" className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"><RefreshCw className="h-4 w-4" /></button>
          </div>
          <div className="max-h-[580px] overflow-y-auto">
            <div className="px-3 pb-2 pt-3">
              <p className="px-2 pb-2 text-[10px] font-bold uppercase tracking-wider text-slate-400">Direct messages</p>
              {inbox.threads.length === 0 && !loading && <p className="px-2 py-4 text-xs text-slate-500">Your conversations will appear here.</p>}
              {inbox.threads.map((thread) => (
                <button key={thread.userId} type="button" onClick={() => selectDirect(thread.userId)} className={`mb-1 flex w-full items-start gap-3 rounded-xl p-3 text-left transition hover:bg-slate-100 dark:hover:bg-slate-900 ${selectedUserId === thread.userId ? 'bg-slate-100 dark:bg-slate-900' : ''}`}>
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-200 text-xs font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-200">{thread.fullName.split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase()}</span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center justify-between gap-2"><span className="truncate text-xs font-bold text-slate-900 dark:text-white">{thread.fullName}</span>{thread.unreadCount > 0 && <span className="rounded-full bg-slate-950 px-2 py-0.5 text-[10px] font-bold text-white dark:bg-white dark:text-slate-950">{thread.unreadCount}</span>}</span>
                    <span className="mt-0.5 block text-[10px] text-slate-500">{roleLabel(thread.role)}</span>
                    <span className="mt-1 block truncate text-xs text-slate-600 dark:text-slate-400">{thread.lastMessage}</span>
                  </span>
                </button>
              ))}
            </div>
            <div className="border-t border-slate-100 px-3 pb-3 pt-3 dark:border-slate-800">
              <p className="px-2 pb-2 text-[10px] font-bold uppercase tracking-wider text-slate-400">Platform announcements</p>
              {inbox.announcements.length === 0 && <p className="px-2 py-3 text-xs text-slate-500">No announcements yet.</p>}
              {inbox.announcements.map((announcement) => (
                <button key={announcement.id} type="button" onClick={() => { setSelectedAnnouncementId(announcement.id); setSelectedUserId(null); setComposeOpen(false); }} className={`mb-1 flex w-full items-start gap-2 rounded-xl p-3 text-left transition hover:bg-slate-100 dark:hover:bg-slate-900 ${selectedAnnouncementId === announcement.id ? 'bg-slate-100 dark:bg-slate-900' : ''}`}>
                  <Megaphone className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
                  <span className="min-w-0 flex-1"><span className="flex items-center justify-between gap-2"><span className="truncate text-xs font-semibold text-slate-900 dark:text-white">{announcement.subject}</span>{!announcement.readAt && <span className="h-2 w-2 shrink-0 rounded-full bg-slate-900 dark:bg-white" />}</span><span className="mt-1 block truncate text-[10px] text-slate-500">From {announcement.senderName} · {formatTime(announcement.createdAt)}</span></span>
                </button>
              ))}
            </div>
          </div>
        </aside>

        <div className="flex min-h-[560px] min-w-0 flex-col">
          {composeOpen ? (
            <form onSubmit={submit} className="flex flex-1 flex-col gap-4 p-4 sm:p-6">
              <div className="flex items-center gap-2"><button type="button" onClick={() => setComposeOpen(false)} className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700" aria-label="Back to inbox"><ArrowLeft className="h-4 w-4" /></button><div><h3 className="text-base font-bold text-slate-950 dark:text-white">{broadcastOpen ? 'Create platform announcement' : 'New direct message'}</h3><p className="text-xs text-slate-500">{broadcastOpen ? 'Send one notice to an authorised audience.' : 'Send a private message to one connected account.'}</p></div></div>
              {broadcastOpen ? (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs leading-5 text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
                  <label className="block font-semibold text-slate-800 dark:text-slate-100">Announcement audience
                    <select value={audience} onChange={(event) => setAudience(event.target.value as CommunicationAudience)} disabled={role === 'EMPLOYER'} className={`${control} mt-1`}>
                      {role === 'ADMIN' && <><option value="ALL">All active accounts</option><option value="JOB_SEEKER">All employees / job seekers</option><option value="EMPLOYER">All employers</option></>}
                      {role === 'EMPLOYER' && <option value="JOB_SEEKER">All eligible applicants to my organisation</option>}
                    </select>
                  </label>
                  <p className="mt-2">Announcements are delivered to recipient inboxes and retain an individual read status. Employer announcements are limited to eligible applicants connected to that verified organisation.</p>
                </div>
              ) : (
                <div className="space-y-2">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Find a connected account
                    <div className="relative mt-1"><Search className="absolute left-3 top-3 h-4 w-4 text-slate-400" /><input value={contactSearch} onChange={(event) => { setContactSearch(event.target.value); void loadContacts(event.target.value); }} placeholder="Search by name" className={`${control} pl-9`} /></div>
                  </label>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Recipient
                    <select required value={recipientUserId} onChange={(event) => setRecipientUserId(event.target.value)} className={`${control} mt-1`}><option value="">Choose a recipient</option>{contacts.map((contact) => <option key={contact.userId} value={contact.userId}>{contact.fullName} · {roleLabel(contact.role)}</option>)}</select>
                  </label>
                  {contacts.length === 0 && <p className="text-xs text-slate-500">No eligible contacts found. Candidate and employer contacts depend on an application relationship; administrators can contact active accounts.</p>}
                </div>
              )}
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Subject (optional for direct messages)
                <input value={subject} onChange={(event) => setSubject(event.target.value)} maxLength={191} required={broadcastOpen} className={`${control} mt-1`} placeholder="Write a clear subject" />
              </label>
              <label className="flex flex-1 flex-col text-xs font-semibold text-slate-700 dark:text-slate-300">Message
                <textarea value={body} onChange={(event) => setBody(event.target.value)} required maxLength={5000} rows={8} className={`${control} mt-1 min-h-[180px] flex-1 resize-y py-3`} placeholder="Write your message clearly and professionally…" />
                <span className="mt-1 text-right text-[10px] font-normal text-slate-500">{body.length}/5000</span>
              </label>
              <div className="flex justify-end gap-2"><button type="button" onClick={() => setComposeOpen(false)} className="min-h-10 rounded-xl border border-slate-300 px-4 text-sm font-semibold text-slate-700 dark:border-slate-700 dark:text-slate-200">Cancel</button><button type="submit" disabled={sending || !body.trim() || (broadcastOpen ? !subject.trim() : !recipientUserId)} className={primary}><Send className="h-4 w-4" />{sending ? 'Sending…' : broadcastOpen ? 'Send announcement' : 'Send message'}</button></div>
            </form>
          ) : selectedAnnouncement ? (
            <article className="flex-1 p-5 sm:p-7">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500"><Megaphone className="h-4 w-4" />Platform announcement</div>
              <h3 className="mt-4 text-xl font-bold text-slate-950 dark:text-white">{selectedAnnouncement.subject}</h3>
              <p className="mt-2 text-xs text-slate-500">From {selectedAnnouncement.senderName} · {roleLabel(selectedAnnouncement.senderRole)} · {formatTime(selectedAnnouncement.createdAt)}</p>
              <div className="mt-6 whitespace-pre-wrap break-words text-sm leading-7 text-slate-700 dark:text-slate-200">{selectedAnnouncement.body}</div>
              <div className="mt-8 inline-flex items-center gap-2 rounded-full border border-slate-200 px-3 py-2 text-xs text-slate-500 dark:border-slate-800"><CheckCheck className="h-4 w-4" />{selectedAnnouncement.readAt ? 'Read by this account' : 'Delivered to your inbox'}</div>
            </article>
          ) : conversation && selectedUserId ? (
            <>
              <header className="flex items-center gap-3 border-b border-slate-100 px-4 py-4 dark:border-slate-800"><span className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-200 text-sm font-bold text-slate-700 dark:bg-slate-800 dark:text-white">{conversation.contact.fullName.split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase()}</span><div><h3 className="text-sm font-bold text-slate-950 dark:text-white">{conversation.contact.fullName}</h3><p className="text-xs text-slate-500">{roleLabel(conversation.contact.role)}</p></div></header>
              <div className="flex-1 space-y-3 overflow-y-auto p-4" aria-live="polite">
                {loadingConversation && <p className="py-4 text-center text-xs text-slate-500">Refreshing conversation…</p>}
                {conversation.messages.length === 0 && <p className="py-10 text-center text-sm text-slate-500">Start the conversation with a professional message.</p>}
                {conversation.messages.map((message) => {
                  const mine = message.senderUserId === user?.id;
                  return <article key={message.id} className={`max-w-[88%] rounded-2xl border p-3 sm:max-w-[75%] ${mine ? 'ml-auto border-slate-300 bg-slate-100 dark:border-slate-700 dark:bg-slate-900' : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950'}`}>
                    <div className="flex items-center justify-between gap-3"><p className="text-xs font-bold text-slate-800 dark:text-slate-100">{mine ? 'You' : message.senderName}</p><time className="text-[10px] text-slate-500">{formatTime(message.createdAt)}</time></div>
                    {message.subject && <h4 className="mt-2 text-sm font-semibold text-slate-900 dark:text-white">{message.subject}</h4>}
                    <p className="mt-1 whitespace-pre-wrap break-words text-sm leading-6 text-slate-700 dark:text-slate-200">{message.body}</p>
                    {mine && <p className="mt-2 text-right text-[10px] text-slate-500">{message.readAt ? 'Read' : 'Sent'}</p>}
                  </article>;
                })}
              </div>
              <form onSubmit={async (event) => {
                event.preventDefault();
                const field = event.currentTarget.elements.namedItem('reply') as HTMLTextAreaElement | null;
                const text = field?.value.trim() || '';
                if (!text || !selectedUserId || sending) return;
                setSending(true); setError(null);
                try {
                  await api.sendDirectCommunication({ recipientUserId: selectedUserId, body: text });
                  if (field) field.value = '';
                  await Promise.all([refreshConversation(selectedUserId), refreshInbox()]);
                } catch (failure) { setError(failure instanceof Error ? failure.message : 'Reply could not be sent.'); }
                finally { setSending(false); }
              }} className="flex items-end gap-2 border-t border-slate-100 p-3 dark:border-slate-800">
                <textarea name="reply" required maxLength={5000} rows={2} placeholder="Write a message…" className={`${control} min-h-[48px] resize-y py-3`} />
                <button type="submit" disabled={sending} className={`${primary} h-11 shrink-0 px-3`} aria-label="Send reply"><Send className="h-4 w-4" /></button>
              </form>
            </>
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center px-6 py-14 text-center">
              <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-slate-100 text-slate-500 dark:bg-slate-900 dark:text-slate-300"><Inbox className="h-8 w-8" /></span>
              <h3 className="mt-4 text-base font-bold text-slate-950 dark:text-white">{loading ? 'Loading your communication…' : 'Your communication workspace'}</h3>
              <p className="mt-2 max-w-md text-sm leading-6 text-slate-500">Choose a conversation or announcement, start a private message, or send an authorised announcement. Updates refresh automatically while this page is open.</p>
              <div className="mt-5 flex flex-wrap justify-center gap-2 text-xs text-slate-500"><span className="inline-flex items-center gap-1 rounded-full border border-slate-200 px-3 py-2 dark:border-slate-800"><MessageCircle className="h-3.5 w-3.5" />One-to-one</span><span className="inline-flex items-center gap-1 rounded-full border border-slate-200 px-3 py-2 dark:border-slate-800"><Users className="h-3.5 w-3.5" />Role-based groups</span><span className="inline-flex items-center gap-1 rounded-full border border-slate-200 px-3 py-2 dark:border-slate-800"><Radio className="h-3.5 w-3.5" />Live refresh</span></div>
            </div>
          )}
        </div>
      </div>
      <p className="text-[11px] leading-5 text-slate-500">Privacy: private messages are visible only to their sender and recipient. Employer broadcasts reach eligible applicants for that verified organisation. Only administrators can send platform-wide or role-wide announcements. Live inbox refresh runs over an authenticated same-origin event stream.</p>
    </section>
  );
};
