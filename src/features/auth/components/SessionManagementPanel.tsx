import React, { useCallback, useEffect, useState } from 'react';
import { Activity, Laptop, LogOut, Monitor, RefreshCw, ShieldCheck, Smartphone } from 'lucide-react';
import { api, type AccountSecuritySession } from '@/src/services/api-client';

function dateTime(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Unknown' : date.toLocaleString();
}

function DeviceIcon({ type }: { type: AccountSecuritySession['deviceType'] }) {
  if (type === 'MOBILE') return <Smartphone className="h-5 w-5" aria-hidden="true" />;
  if (type === 'TABLET') return <Monitor className="h-5 w-5" aria-hidden="true" />;
  if (type === 'DESKTOP') return <Laptop className="h-5 w-5" aria-hidden="true" />;
  return <Monitor className="h-5 w-5" aria-hidden="true" />;
}

export const SessionManagementPanel: React.FC = () => {
  const [sessions, setSessions] = useState<AccountSecuritySession[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [workingId, setWorkingId] = useState<string | null>(null);
  const [revokingOthers, setRevokingOthers] = useState(false);
  const [revokingAll, setRevokingAll] = useState(false);
  const [message, setMessage] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      setSessions(await api.getMySecuritySessions());
    } catch (error) {
      setMessage({ kind: 'error', text: error instanceof Error ? error.message : 'Session history could not be loaded.' });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void refresh(); }, [refresh]);

  const revoke = async (session: AccountSecuritySession) => {
    if (!window.confirm(`Sign out ${session.browser} on ${session.operatingSystem}?`)) return;
    setWorkingId(session.id);
    setMessage(null);
    try {
      await api.revokeMySecuritySession(session.id);
      setMessage({ kind: 'success', text: 'That device session has been revoked. Its next request will require sign-in.' });
      await refresh();
    } catch (error) {
      setMessage({ kind: 'error', text: error instanceof Error ? error.message : 'This session could not be revoked.' });
    } finally {
      setWorkingId(null);
    }
  };

  const revokeOthers = async () => {
    if (!window.confirm('Sign out every other recorded active session? This device will remain signed in.')) return;
    setRevokingOthers(true);
    setMessage(null);
    try {
      const result = await api.revokeOtherSecuritySessions();
      setMessage({ kind: 'success', text: `${result.revokedCount} other session(s) revoked.` });
      await refresh();
    } catch (error) {
      setMessage({ kind: 'error', text: error instanceof Error ? error.message : 'Other sessions could not be revoked.' });
    } finally {
      setRevokingOthers(false);
    }
  };

  const revokeAll = async () => {
    if (!window.confirm('Sign out this account on every device, including this one? You will need to sign in again.')) return;
    setRevokingAll(true);
    setMessage(null);
    try {
      await api.revokeAllSecuritySessions();
      await api.logout();
      window.location.assign('/login');
    } catch (error) {
      setMessage({ kind: 'error', text: error instanceof Error ? error.message : 'All sessions could not be revoked.' });
      setRevokingAll(false);
    }
  };

  const activeOtherSessions = sessions?.filter((session) => session.status === 'ACTIVE' && !session.isCurrent).length ?? 0;

  return (
    <section className="mt-5 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-950/60 sm:p-5" aria-labelledby="session-management-title">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-100"><ShieldCheck className="h-5 w-5" /></span>
          <div>
            <h3 id="session-management-title" className="text-sm font-bold text-slate-950 dark:text-white">Where you’re signed in</h3>
            <p className="mt-1 max-w-xl text-xs leading-5 text-slate-600 dark:text-slate-400">Review devices that have signed in to this account. You can remotely end any other session.</p>
          </div>
        </div>
        <button type="button" onClick={() => void refresh()} disabled={loading} className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-slate-300 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-900"><RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />Refresh</button>
      </div>

      {message && <p className={`mt-4 rounded-lg border px-3 py-2 text-xs leading-5 ${message.kind === 'success' ? 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-200' : 'border-rose-200 bg-rose-50 text-rose-900 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-200'}`} role={message.kind === 'error' ? 'alert' : 'status'}>{message.text}</p>}

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-200"><Activity className="h-4 w-4 text-emerald-600" /><span><strong>{activeOtherSessions}</strong> other active device session(s)</span></div>
        <button type="button" onClick={() => void revokeOthers()} disabled={revokingOthers || activeOtherSessions === 0} className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-rose-300 px-3 text-xs font-semibold text-rose-800 hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-rose-900 dark:text-rose-300 dark:hover:bg-rose-950/30"><LogOut className="h-3.5 w-3.5" />{revokingOthers ? 'Signing out…' : 'Sign out other recorded devices'}</button>
        <button type="button" onClick={() => void revokeAll()} disabled={revokingAll} className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-rose-500 px-3 text-xs font-bold text-rose-900 hover:bg-rose-50 disabled:opacity-50 dark:border-rose-800 dark:text-rose-200 dark:hover:bg-rose-950/30"><LogOut className="h-3.5 w-3.5" />{revokingAll ? 'Revoking…' : 'Sign out everywhere'}</button>
      </div>

      {loading && !sessions && <p className="py-6 text-center text-xs text-slate-500" role="status">Loading your session history…</p>}
      {!loading && sessions?.length === 0 && <p className="py-6 text-center text-xs text-slate-500">No recorded device sessions yet. Sign in again after this feature is deployed to register this device.</p>}
      {sessions && sessions.length > 0 && (
        <ul className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
          {sessions.map((session) => (
            <li key={session.id} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex min-w-0 items-start gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200"><DeviceIcon type={session.deviceType} /></span>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-xs font-bold text-slate-900 dark:text-white">{session.browser} · {session.operatingSystem}</p>
                    {session.isCurrent && <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">This device</span>}
                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${session.status === 'ACTIVE' ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300' : session.status === 'REVOKED' ? 'bg-rose-50 text-rose-800 dark:bg-rose-950/40 dark:text-rose-300' : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'}`}>{session.status.toLowerCase()}</span>
                  </div>
                  <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">{session.deviceType.toLowerCase()} · IP {session.ipAddress}</p>
                  <p className="mt-1 text-[11px] leading-4 text-slate-500 dark:text-slate-400">Signed in {dateTime(session.createdAt)} · Last activity {dateTime(session.lastSeenAt)}</p>
                </div>
              </div>
              {session.status === 'ACTIVE' && !session.isCurrent && <button type="button" onClick={() => void revoke(session)} disabled={workingId === session.id} className="inline-flex min-h-9 items-center justify-center gap-2 self-start rounded-lg border border-rose-300 px-3 text-xs font-semibold text-rose-800 hover:bg-rose-50 disabled:opacity-50 sm:self-center dark:border-rose-900 dark:text-rose-300 dark:hover:bg-rose-950/30"><LogOut className="h-3.5 w-3.5" />{workingId === session.id ? 'Revoking…' : 'Sign out'}</button>}
            </li>
          ))}
        </ul>
      )}
      <p className="mt-3 border-t border-slate-100 pt-3 text-[10px] leading-5 text-slate-500 dark:border-slate-800 dark:text-slate-400">IP addresses are masked for privacy. Browser and device labels are inferred from the browser’s user-agent string and may be approximate. Existing sessions created before this feature was enabled may not appear in the history.</p>
    </section>
  );
};
