import { useState } from 'react';
import { ChevronDown, Lock } from 'lucide-react';
import {
  employerNavigationGroups,
  type EmployerDashboardSection,
  type EmployerNavigationAction,
} from '../models/employer-navigation';

interface EmployerWorkspaceNavigationProps {
  activeSection: EmployerDashboardSection;
  collapsed?: boolean;
  mobile?: boolean;
  onSelectSection: (section: EmployerDashboardSection, focusId?: string) => void;
  onNavigate: (action: EmployerNavigationAction) => void;
  onNavigateComplete?: () => void;
}

export function EmployerWorkspaceNavigation({
  activeSection,
  collapsed = false,
  mobile = false,
  onSelectSection,
  onNavigate,
  onNavigateComplete,
}: EmployerWorkspaceNavigationProps) {
  const [collapsedGroups, setCollapsedGroups] = useState<Set<string>>(() => new Set());

  const toggleGroup = (groupId: string) => {
    setCollapsedGroups((current) => {
      const next = new Set(current);
      if (next.has(groupId)) next.delete(groupId);
      else next.add(groupId);
      return next;
    });
  };

  const activate = (item: (typeof employerNavigationGroups)[number]['items'][number]) => {
    if (item.disabledReason) return;
    if (item.section) onSelectSection(item.section, item.focusId);
    else if (item.action) onNavigate(item.action);
    onNavigateComplete?.();
  };

  return (
    <nav aria-label="Employer workspace navigation" className={mobile ? 'max-h-[min(70vh,600px)] space-y-2 overflow-y-auto' : 'space-y-2'}>
      {employerNavigationGroups.map((group) => {
        const groupIsCollapsed = !collapsed && collapsedGroups.has(group.id);
        const contentId = `employer-${mobile ? 'mobile' : 'desktop'}-nav-group-${group.id}`;
        return (
          <section key={group.id} className="space-y-1">
            {!collapsed && <button
              type="button"
              aria-expanded={!groupIsCollapsed}
              aria-controls={contentId}
              onClick={() => toggleGroup(group.id)}
              className="flex min-h-9 w-full items-center justify-between gap-2 rounded-lg px-3 text-left text-[10px] font-bold uppercase tracking-[0.14em] text-slate-500 transition hover:bg-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-500 dark:text-slate-400 dark:hover:bg-slate-800"
            >
              <span>{group.label}</span>
              <ChevronDown className={`h-3.5 w-3.5 transition-transform ${groupIsCollapsed ? '-rotate-90' : ''}`} aria-hidden="true" />
            </button>}
            <div id={contentId} hidden={groupIsCollapsed} className="space-y-1">
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = item.section === activeSection;
                const disabled = Boolean(item.disabledReason);
                const disabledDescriptionId = `${contentId}-${item.id}-disabled`;
                return (
                  <button
                    key={item.id}
                    type="button"
                    disabled={disabled}
                    onClick={() => activate(item)}
                    aria-current={active ? 'page' : undefined}
                    aria-label={collapsed ? `${item.label}${item.disabledReason ? `: ${item.disabledReason}` : ''}` : undefined}
                    aria-describedby={item.disabledReason ? disabledDescriptionId : undefined}
                    title={item.disabledReason || (collapsed ? item.label : undefined)}
                    className={`flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-sm font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-500 disabled:cursor-not-allowed disabled:opacity-55 ${collapsed ? 'justify-center px-2' : ''} ${active ? 'bg-cyan-50 text-cyan-950 dark:bg-cyan-950/50 dark:text-cyan-100' : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'}`}
                  >
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span className={collapsed ? 'sr-only' : 'min-w-0 flex-1 truncate'}>{item.label}</span>
                    {disabled && <Lock className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />}
                    {item.disabledReason && <span id={disabledDescriptionId} className="sr-only">{item.disabledReason}</span>}
                  </button>
                );
              })}
            </div>
          </section>
        );
      })}
    </nav>
  );
}
