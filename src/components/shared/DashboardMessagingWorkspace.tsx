import React, { useEffect, useId, useRef, useState } from 'react';

export interface DashboardMessageChannel {
  id: string;
  label: string;
  description: string;
  content: React.ReactNode;
}

interface DashboardMessagingWorkspaceProps {
  channels: DashboardMessageChannel[];
  initialChannelId?: string;
}

/**
 * Keeps the two messaging domains available without stacking two full inboxes
 * on one page. Only the active channel is mounted, so inactive inboxes do not
 * open duplicate polling/SSE connections or issue background requests.
 */
export const DashboardMessagingWorkspace: React.FC<DashboardMessagingWorkspaceProps> = ({
  channels,
  initialChannelId,
}) => {
  const availableInitialId = channels.some((channel) => channel.id === initialChannelId)
    ? initialChannelId!
    : channels[0]?.id ?? '';
  const [activeChannelId, setActiveChannelId] = useState(availableInitialId);
  useEffect(() => {
    if (initialChannelId && initialChannelId === availableInitialId) {
      setActiveChannelId(initialChannelId);
    }
  }, [initialChannelId, availableInitialId]);
  const tabListId = useId();
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  if (channels.length === 0) return null;

  const activeIndex = Math.max(0, channels.findIndex((channel) => channel.id === activeChannelId));
  const activeChannel = channels[activeIndex] ?? channels[0];

  const focusTab = (index: number) => {
    const nextIndex = (index + channels.length) % channels.length;
    setActiveChannelId(channels[nextIndex].id);
    tabRefs.current[nextIndex]?.focus();
  };

  return (
    <section className="space-y-4" aria-label="Messaging workspace">
      <div className="rounded-2xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-950 sm:p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <h2 className="text-base font-bold text-slate-950 dark:text-white">Your communication workspace</h2>
            <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">
              Switch between account messages and application-specific conversations.
            </p>
          </div>
          <div className="inline-flex w-full flex-wrap gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-900 sm:w-auto" role="tablist" aria-label="Message channels" id={tabListId}>
            {channels.map((channel, index) => {
              const selected = channel.id === activeChannel.id;
              return (
                <button
                  key={channel.id}
                  ref={(element) => { tabRefs.current[index] = element; }}
                  type="button"
                  role="tab"
                  id={`${tabListId}-tab-${channel.id}`}
                  aria-selected={selected}
                  aria-controls={`${tabListId}-panel`}
                  tabIndex={selected ? 0 : -1}
                  onClick={() => setActiveChannelId(channel.id)}
                  onKeyDown={(event) => {
                    if (event.key === 'ArrowRight') {
                      event.preventDefault();
                      focusTab(index + 1);
                    } else if (event.key === 'ArrowLeft') {
                      event.preventDefault();
                      focusTab(index - 1);
                    } else if (event.key === 'Home') {
                      event.preventDefault();
                      focusTab(0);
                    } else if (event.key === 'End') {
                      event.preventDefault();
                      focusTab(channels.length - 1);
                    }
                  }}
                  className={`min-h-10 flex-1 rounded-lg px-3 py-2 text-left text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-600 sm:flex-none sm:text-sm ${selected
                    ? 'bg-white text-slate-950 shadow-sm dark:bg-slate-800 dark:text-white'
                    : 'text-slate-600 hover:text-slate-950 dark:text-slate-400 dark:hover:text-white'
                  }`}
                >
                  {channel.label}
                </button>
              );
            })}
          </div>
        </div>
        <p className="mt-2 text-xs text-slate-500 dark:text-slate-400" aria-live="polite">{activeChannel.description}</p>
      </div>
      <div
        id={`${tabListId}-panel`}
        role="tabpanel"
        aria-labelledby={`${tabListId}-tab-${activeChannel.id}`}
        tabIndex={0}
        className="min-w-0 rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-600"
      >
        {activeChannel.content}
      </div>
    </section>
  );
};
