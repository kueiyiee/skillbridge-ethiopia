import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation } from 'react-router-dom';
import {
  ArrowRight,
  Briefcase,
  HelpCircle,
  Home,
  Info,
  LayoutDashboard,
  Menu,
  MoreVertical,
  Settings,
  Sparkles,
  TrendingUp,
  User,
  X,
  type LucideIcon,
} from 'lucide-react';
import { useAuth } from '@/src/app/providers/AuthContext';
import { BrandLogo } from '../shared/BrandLogo';
import { employerNavigationGroups } from '@/src/features/employers/models/employer-navigation';
import { ThemeSwitcher } from './ThemeSwitcher';
import { jobSeekerAccountNavigation, jobSeekerWorkspaceNavigation } from './jobSeekerNavigation';

interface HeaderProps {
  currentPage: string;
  onNavigate: (page: string, params?: Record<string, string>) => void;
}

type NavigationItem = {
  page: string;
  label: string;
  icon: LucideIcon;
  params?: Record<string, string>;
  groupLabel?: string;
  disabled?: boolean;
  action?: string;
};

const publicNavigation: NavigationItem[] = [
  { page: 'landing', label: 'Home', icon: Home },
  { page: 'jobs', label: 'Explore Jobs', icon: Briefcase },
  { page: 'career-skills', label: 'Explore Skills', icon: TrendingUp },
  { page: 'ai-nexus', label: 'Career Guidance', icon: Sparkles },
  { page: 'about', label: 'About SKILLBRIDGE', icon: Info },
  { page: 'contact', label: 'Help & Support', icon: HelpCircle },
];

const dashboardByRole = {
  JOB_SEEKER: { page: 'seeker-dashboard', label: 'My Dashboard' },
  EMPLOYER: { page: 'employer-dashboard', label: 'Employer Dashboard' },
  ADMIN: { page: 'admin-dashboard', label: 'Admin Dashboard' },
} as const;

const publicPages = new Set([
  'landing',
  'jobs',
  'job-detail',
  'career-skills',
  'ai-nexus',
  'about',
  'contact',
]);

export const Header: React.FC<HeaderProps> = ({ currentPage, onNavigate }) => {
  const { user, role, isLoading, employerProfile, candidateProfile } = useAuth();
  const location = useLocation();
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isMobileDashboardMenu, setIsMobileDashboardMenu] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(max-width: 1023px)').matches
  );
  const menuContainerRef = useRef<HTMLDivElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const menuPanelRef = useRef<HTMLElement>(null);
  const isPublicPage = publicPages.has(currentPage);
  const isSeekerDashboard = currentPage === 'seeker-dashboard';
  const isEmployerDashboard = currentPage === 'employer-dashboard';
  const isDashboardPage = isSeekerDashboard || isEmployerDashboard;
  const accountDashboard = dashboardByRole[role];
  const workspaceNavigation: NavigationItem[] = role === 'JOB_SEEKER'
    ? jobSeekerWorkspaceNavigation.map(({ page, label, icon: Icon, tab }) => ({
      page: page || 'seeker-dashboard',
      label,
      icon: Icon,
      ...(tab ? { params: { tab } } : {}),
    }))
    : role === 'EMPLOYER' ? employerNavigationGroups.flatMap((group) => group.items.map((item) => ({
      page: item.section ? 'employer-dashboard' : item.action === 'account-security' ? 'account-security' : item.action === 'organization-settings' ? 'account-profile' : 'contact',
      label: item.label,
      icon: item.icon,
      groupLabel: group.label,
      disabled: Boolean(item.disabledReason),
      ...(item.section ? { params: { section: item.section, ...(item.focusId ? { focus: item.focusId } : {}) } } : {}),
      ...(item.action ? { action: item.action } : {}),
    }))) : [];
  const navigationItems: NavigationItem[] = isDashboardPage
    ? [...workspaceNavigation, ...(role === 'JOB_SEEKER' ? jobSeekerAccountNavigation.map(({ page, label, icon: Icon }) => ({ page: page || 'account-profile', label, icon: Icon, groupLabel: 'Account' })) : [])]
    : publicNavigation;
  const closeDashboardMenu = () => {
    setIsMenuOpen(false);
    menuButtonRef.current?.focus();
  };

  useEffect(() => {
    if (!isDashboardPage) {
      setIsMobileDashboardMenu(false);
      return;
    }
    setIsMobileDashboardMenu(true);
    setIsMenuOpen(false);
  }, [isDashboardPage, isSeekerDashboard]);

  useEffect(() => {
    if (!isMenuOpen) return;

    const handlePointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && !menuContainerRef.current?.contains(event.target) && !menuPanelRef.current?.contains(event.target)) {
        setIsMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        closeDashboardMenu();
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isMenuOpen, isMobileDashboardMenu]);

  useEffect(() => {
    if (!isMenuOpen || (isDashboardPage && !isMobileDashboardMenu)) return;
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = originalOverflow;
    };
  }, [isDashboardPage, isMenuOpen, isMobileDashboardMenu]);

  useEffect(() => {
    if (isMenuOpen) {
      requestAnimationFrame(() => {
        const firstVisibleControl = Array.from(menuPanelRef.current?.querySelectorAll<HTMLElement>('button') || [])
          .find((element) => element.getClientRects().length > 0);
        firstVisibleControl?.focus();
      });
    }
  }, [isMenuOpen]);

  useEffect(() => {
    setIsMenuOpen(false);
  }, [currentPage]);

  const handleNavigate = (page: string, params?: Record<string, string>) => {
    setIsMenuOpen(false);
    onNavigate(page, params);
  };

  const handleDashboardMenuKeyDown = (event: React.KeyboardEvent<HTMLElement>) => {
    if (event.key !== 'Tab' || !menuPanelRef.current) return;
    const focusable = Array.from(menuPanelRef.current.querySelectorAll<HTMLElement>('button:not(:disabled), a[href], [tabindex]:not([tabindex="-1"])'))
      .filter((element) => element.getClientRects().length > 0);
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last?.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first?.focus();
    }
  };

  const renderDashboardMenu = () => (
    <div className="relative" ref={menuContainerRef}>
      {isDashboardPage && (
        <button
          ref={menuButtonRef}
          type="button"
          onClick={() => {
            setIsMenuOpen((open) => !open);
          }}
          className="public-nav-trigger"
          aria-label={isMenuOpen ? 'Close workspace menu' : 'Open workspace menu'}
          aria-expanded={isMenuOpen}
          aria-controls="dashboard-navigation-panel"
        >
          {isMenuOpen ? <X className="h-5 w-5" aria-hidden="true" /> : <MoreVertical className="h-5 w-5" aria-hidden="true" />}
        </button>
      )}
      {isMenuOpen && isDashboardPage && createPortal(
        <div role="dialog" aria-modal="true" aria-label="Workspace navigation" className="fixed inset-0 z-[100] bg-slate-950/60 p-0">
          <button type="button" className="absolute inset-0" aria-label="Close workspace menu" onClick={closeDashboardMenu} />
          <nav
            ref={menuPanelRef}
            id="dashboard-navigation-panel"
            onKeyDown={handleDashboardMenuKeyDown}
            className="public-nav-panel dashboard-mobile-nav fixed inset-y-0 left-0 z-[101] flex w-[min(21rem,88vw)] flex-col overflow-x-hidden overflow-y-auto rounded-r-2xl border p-3 shadow-2xl"
            aria-label="Workspace navigation"
            style={{ backgroundColor: "var(--color-surface-elevated)", color: "var(--color-text-primary)", minHeight: "100dvh", paddingBottom: "max(1rem, env(safe-area-inset-bottom))" }}
          >
            <div className="mb-2 flex items-center justify-between px-3 pb-2 pt-1">
              <p className="public-nav-heading">{isSeekerDashboard ? 'WORKSPACE' : isEmployerDashboard ? 'Employer workspace' : 'Workspace'}</p>
              <button type="button" onClick={closeDashboardMenu} className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-600 dark:text-slate-300 dark:hover:bg-slate-800" aria-label="Close workspace menu">
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <div className="space-y-1">
              {navigationItems.length === 0 ? <p className="px-3 py-6 text-sm text-slate-500">No workspace pages are available for this account.</p> : navigationItems.map(({ page, label, icon: Icon, params, groupLabel, disabled }, index) => {
                const currentSection = new URLSearchParams(location.search).get('section') || 'overview';
                const currentTab = new URLSearchParams(location.search).get('tab') || 'overview';
                const isActive = page === currentPage
                  && (params?.section ? params.section === currentSection : true)
                  && (params?.tab ? params.tab === currentTab : true);
                const showGroup = isEmployerDashboard && groupLabel && (index === 0 || navigationItems[index - 1]?.groupLabel !== groupLabel);
                return (
                  <React.Fragment key={`${page}-${label}`}>
                  {showGroup && <p className="px-3 pb-1 pt-3 text-[10px] font-bold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">{groupLabel}</p>}
                  <button
                    key={`${page}-${label}`}
                    type="button"
                    disabled={Boolean(disabled)}
                    onClick={() => handleNavigate(page, params)}
                    className="public-nav-item min-h-12 text-sm disabled:cursor-not-allowed disabled:opacity-50"
                    aria-current={isActive ? 'page' : undefined}
                  >
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{label}</span>
                    {isActive && <span className="public-nav-current" aria-hidden="true" />}
                  </button>
                  </React.Fragment>
                );
              })}
            </div>
            {!isLoading && user && (
              <>
                <div className="public-nav-divider" />
                <p className="public-nav-heading px-3 pb-2">Account</p>
                <div className="space-y-1">
                  {!isDashboardPage && <button type="button" onClick={() => handleNavigate(accountDashboard.page)} className="public-nav-item">
                    <LayoutDashboard className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{accountDashboard.label}</span>
                  </button>}
                  {(isSeekerDashboard ? jobSeekerAccountNavigation : [
                    { page: 'account-profile', label: 'Settings', icon: Settings },
                  ]).map(({ page, label, icon: Icon }) => (
                    <button key={page} type="button" onClick={() => page && handleNavigate(page)} className="public-nav-item">
                      <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>{label}</span>
                    </button>
                  ))}
                </div>
              </>
            )}
          </nav>
        </div>,
        document.body
      )}
    </div>
  );

  const renderPublicMenu = (_align: 'left' | 'right') => (
    <div className="relative" ref={menuContainerRef}>
      <button
        ref={menuButtonRef}
        type="button"
        onClick={() => setIsMenuOpen((open) => !open)}
        className="public-nav-trigger xl:hidden"
        aria-label={isMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
        aria-expanded={isMenuOpen}
        aria-controls="public-navigation-panel"
        aria-haspopup="dialog"
      >
        {isMenuOpen ? <X className="h-5 w-5" aria-hidden="true" /> : <Menu className="h-5 w-5" aria-hidden="true" />}
      </button>
      {isMenuOpen && createPortal(
        <div className="public-mobile-menu-layer" role="dialog" aria-modal="true" aria-label="Main navigation">
          <button type="button" className="public-mobile-menu-backdrop" aria-label="Close navigation menu" onClick={() => setIsMenuOpen(false)} />
          <nav
            ref={menuPanelRef}
            id="public-navigation-panel"
            onKeyDown={handleDashboardMenuKeyDown}
            className="public-nav-panel public-mobile-menu-panel"
            aria-label="Main navigation"
          >
            <div className="mb-2 flex items-center justify-between gap-3 px-2 pb-2 pt-1">
              <p className="public-nav-heading">Explore SKILLBRIDGE</p>
              <button type="button" onClick={() => { setIsMenuOpen(false); menuButtonRef.current?.focus(); }} className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-600 dark:text-slate-300 dark:hover:bg-slate-800" aria-label="Close navigation menu">
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <div className="space-y-1">
              {publicNavigation.map(({ page, label, icon: Icon }) => {
                const isActive = isPublicPage && currentPage === page;
                return <button key={`${page}-${label}`} type="button" onClick={() => handleNavigate(page)} className="public-nav-item" aria-current={isActive ? 'page' : undefined}><Icon className="h-4 w-4 shrink-0" aria-hidden="true" /><span>{label}</span>{isActive && <span className="public-nav-current" aria-hidden="true" />}</button>;
              })}
            </div>
            {!isLoading && user ? (
              <>
                <div className="public-nav-divider" />
                <p className="public-nav-heading px-2 pb-2">Your account</p>
                <div className="space-y-1">
                  <button type="button" onClick={() => handleNavigate(accountDashboard.page)} className="public-nav-item"><LayoutDashboard className="h-4 w-4 shrink-0" aria-hidden="true" /><span>{accountDashboard.label}</span></button>
                  <button type="button" onClick={() => handleNavigate('account-profile')} className="public-nav-item"><Settings className="h-4 w-4 shrink-0" aria-hidden="true" /><span>Settings</span></button>
                </div>
              </>
            ) : !isLoading ? (
              <>
                <div className="public-nav-divider" />
                <p className="public-nav-heading px-2 pb-2">Get started</p>
                <div className="public-nav-auth-actions">
                  <button type="button" onClick={() => handleNavigate('auth', { mode: 'login' })} className="public-nav-secondary"><User className="h-4 w-4 shrink-0" aria-hidden="true" /><span>Sign In</span></button>
                  <button type="button" onClick={() => handleNavigate('auth', { mode: 'signup' })} className="public-nav-primary"><span>Create Account</span><ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" /></button>
                </div>
              </>
            ) : null}
            <p className="public-nav-tagline">Bridging Talent to Opportunity Through Verified Skills.</p>
          </nav>
        </div>,
        document.body
      )}
    </div>
  );

  return (
    <header className="public-header sticky top-0 z-40 border-b">
      <div className="mx-auto flex min-h-14 w-full max-w-screen-2xl items-center gap-4 px-3 py-2 sm:min-h-16 sm:px-6 sm:py-0 xl:px-8">
        <div className="flex min-w-0 shrink-0 items-center gap-3">
          {!isDashboardPage && (
            <button
              type="button"
              onClick={() => handleNavigate('landing')}
              className="flex min-w-0 shrink-0 items-center rounded-lg text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-app-focus"
              aria-label="SKILLBRIDGE ET home"
            >
              <BrandLogo size="md" showSubtitle={false} />
            </button>
          )}
          {isDashboardPage && role === 'EMPLOYER' && (
            <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-xl sm:h-10 sm:w-10 border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-900" aria-label="Company logo">
              {employerProfile?.logoUrl
                ? <img src={employerProfile.logoUrl} alt="Company logo" className="h-full w-full object-contain p-1" />
                : <span className="text-sm font-bold text-slate-500">{(employerProfile?.companyName || user?.institutionOrCompany || 'C').trim().slice(0, 1).toUpperCase()}</span>}
            </div>
          )}
          {isDashboardPage && role === 'JOB_SEEKER' && (
            <div className="h-9 w-9 shrink-0 overflow-hidden rounded-full sm:h-10 sm:w-10 border border-slate-200 bg-slate-100 shadow-sm dark:border-slate-700 dark:bg-slate-800" aria-label="Job seeker profile picture">
              {user?.avatarUrl
                ? <img src={user.avatarUrl} alt="Your profile" className="h-full w-full object-cover" />
                : <span className="flex h-full w-full items-center justify-center text-sm font-bold text-slate-600 dark:text-slate-200">{(user?.fullName || 'U').trim().slice(0, 1).toUpperCase()}</span>}
            </div>
          )}
        </div>

        {!isDashboardPage && (
          <nav className="hidden min-w-0 flex-1 items-center justify-center gap-1 xl:flex" aria-label="Primary navigation">
            {publicNavigation.map(({ page, label }) => {
              const active = isPublicPage && currentPage === page;
              return (
                <button
                  key={page}
                  type="button"
                  onClick={() => handleNavigate(page)}
                  aria-current={active ? 'page' : undefined}
                  className={`relative whitespace-nowrap rounded-lg px-2 py-2 text-xs font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-app-focus ${active ? 'bg-app-primary-subtle text-app-primary-text' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-950 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white'}`}
                >
                  {label}
                  {active && <span className="absolute inset-x-3 -bottom-[1.15rem] h-0.5 rounded-full bg-app-primary" aria-hidden="true" />}
                </button>
              );
            })}
          </nav>
        )}

        <div className="public-header-actions flex min-w-0 shrink-0 items-center justify-end gap-2 sm:gap-3">
          {isDashboardPage && <div className="order-2 sm:order-1">{renderDashboardMenu()}</div>}
          {!isDashboardPage && <div className="order-1">{<ThemeSwitcher />}</div>}
          {!isDashboardPage && <div className="order-2">{renderPublicMenu('right')}</div>}
          {!isDashboardPage && !isLoading && (user ? (
            <button
              type="button"
              onClick={() => handleNavigate(accountDashboard.page)}
              className="hidden min-h-10 items-center gap-2 rounded-xl border border-slate-300 px-3 text-xs font-bold text-slate-800 transition-colors hover:bg-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-app-focus dark:border-slate-700 dark:text-slate-100 dark:hover:bg-slate-800 sm:inline-flex"
            >
              <LayoutDashboard className="h-4 w-4" aria-hidden="true" />
              <span>{accountDashboard.label}</span>
            </button>
          ) : (
            <div className="hidden items-center gap-2 sm:flex">
              <button
                type="button"
                onClick={() => handleNavigate('auth', { mode: 'login' })}
                className="min-h-10 rounded-xl px-3 text-xs font-bold text-slate-700 transition-colors hover:bg-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-app-focus dark:text-slate-200 dark:hover:bg-slate-800"
              >
                Sign in
              </button>
              <button
                type="button"
                onClick={() => handleNavigate('auth', { mode: 'signup' })}
                className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-app-primary px-4 text-xs font-bold text-app-button-primary-foreground shadow-sm transition-colors hover:bg-app-primary-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-app-focus"
              >
                Create account
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          ))}
          {isDashboardPage && <div className="order-1 sm:order-2"><ThemeSwitcher /></div>}
        </div>
      </div>
    </header>
  );
};
