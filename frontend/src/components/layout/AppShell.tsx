import React, { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  BarChart3,
  Bell,
  Bookmark,
  Briefcase,
  Building2,
  Calendar,
  CheckSquare,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  Compass,
  Eye,
  FileText,
  Kanban,
  Keyboard,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Mail,
  Menu,
  MessageSquare,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Shield,
  Sun,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import type { AuthUser } from '@ats/shared';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { useTheme } from '../../context/ThemeContext';
import { apiRequest } from '../../lib/api';
import { BrandLogo, LanguageSwitcher, PersonAvatar } from '../ui';
import { CareerAssistantWidget } from '../CareerAssistantWidget';
import { QuickSearchDialog, type QuickActionEntry, type QuickNavEntry } from './QuickSearchDialog';

interface NavItem {
  to: string;
  label: string;
  icon: React.ReactNode;
  end?: boolean;
}

export interface BellNotificationItem {
  id: string;
  title: string;
  detail: string;
  href: string;
  createdAt: string | null;
  kind: 'interview' | 'offer' | 'attention' | 'email';
}

interface UnifiedShellProps {
  mode: 'staff' | 'candidate';
  title: string;
  primaryAction?: React.ReactNode;
  fullWidth?: boolean;
  children: React.ReactNode;
}

const ROLE_LABELS = {
  ADMIN: 'Administrator',
  HR: 'HR Recruiter',
  CANDIDATE: 'Candidate',
} as const;

function readCachedSidebarState(userId: string | undefined, fallback: boolean): boolean {
  if (!userId) return fallback;
  try {
    const raw = window.localStorage.getItem(`ats:sidebar:${userId}`);
    if (raw === '1') return true;
    if (raw === '0') return false;
  } catch {
    // Storage unavailable in restricted browser context
  }
  return fallback;
}

function writeCachedSidebarState(userId: string | undefined, collapsed: boolean) {
  if (!userId) return;
  try {
    window.localStorage.setItem(`ats:sidebar:${userId}`, collapsed ? '1' : '0');
  } catch {
    // Storage unavailable
  }
}

function UnifiedShell({
  mode,
  title,
  primaryAction,
  fullWidth = false,
  children,
}: UnifiedShellProps) {
  const { user, logout } = useAuth();
  const { t } = useLanguage();
  const { theme, toggleTheme } = useTheme();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const location = useLocation();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [bellOpen, setBellOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [sidebarMenuOpen, setSidebarMenuOpen] = useState(false);
  const [quickSearchOpen, setQuickSearchOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() =>
    readCachedSidebarState(user?.id, user?.sidebarCollapsed ?? false),
  );
  const bellRef = useRef<HTMLDivElement>(null);
  const userMenuRef = useRef<HTMLDivElement>(null);
  const sidebarMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setSidebarCollapsed(readCachedSidebarState(user?.id, user?.sidebarCollapsed ?? false));
  }, [user?.id, user?.sidebarCollapsed]);

  const sidebarPrefMutation = useMutation({
    mutationFn: (collapsed: boolean) =>
      apiRequest<{ sidebarCollapsed: boolean }>('/api/me/sidebar', {
        method: 'PATCH',
        body: JSON.stringify({ collapsed }),
      }),
    onSuccess: (res) => {
      queryClient.setQueryData<AuthUser | null>(['auth', 'me'], (prev) =>
        prev ? { ...prev, sidebarCollapsed: res.sidebarCollapsed } : prev,
      );
    },
  });

  const toggleSidebarCollapse = () => {
    const next = !sidebarCollapsed;
    setSidebarCollapsed(next);
    setSidebarMenuOpen(false);
    writeCachedSidebarState(user?.id, next);
    if (user) {
      queryClient.setQueryData<AuthUser | null>(['auth', 'me'], (prev) =>
        prev ? { ...prev, sidebarCollapsed: next } : prev,
      );
      sidebarPrefMutation.mutate(next);
    }
  };

  useEffect(() => {
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (bellRef.current && !bellRef.current.contains(target)) {
        setBellOpen(false);
      }
      if (userMenuRef.current && !userMenuRef.current.contains(target)) {
        setUserMenuOpen(false);
      }
      if (sidebarMenuRef.current && !sidebarMenuRef.current.contains(target)) {
        setSidebarMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setBellOpen(false);
        setUserMenuOpen(false);
        setSidebarMenuOpen(false);
        setQuickSearchOpen(true);
      } else if (e.key === 'Escape') {
        setBellOpen(false);
        setUserMenuOpen(false);
        setSidebarMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  const notifEndpoint =
    user?.role === 'CANDIDATE'
      ? '/api/me/overview'
      : user?.role === 'ADMIN'
        ? '/api/admin/overview'
        : '/api/dashboard/hr';

  const notifQueryKey =
    user?.role === 'CANDIDATE'
      ? ['candidate', 'overview']
      : user?.role === 'ADMIN'
        ? ['admin', 'overview']
        : ['hr', 'dashboard'];

  const notifQuery = useQuery({
    queryKey: notifQueryKey,
    queryFn: () =>
      apiRequest<{
        notifications?: BellNotificationItem[];
        profileSummary?: { photoUrl?: string | null };
      }>(notifEndpoint),
    enabled: Boolean(user),
    staleTime: 30_000,
  });

  const notifications = notifQuery.data?.notifications ?? [];

  const inAppNotifsQuery = useQuery({
    queryKey: ['in-app-notifications', user?.id],
    queryFn: () =>
      apiRequest<{
        data: Array<{
          id: string;
          title: string;
          body: string;
          linkUrl: string | null;
          readAt: string | null;
        }>;
        unreadCount: number;
      }>('/api/notifications?pageSize=6'),
    enabled: Boolean(user),
    staleTime: 30_000,
  });

  const markInAppReadMutation = useMutation({
    mutationFn: (id: string) => apiRequest(`/api/notifications/${id}/read`, { method: 'PATCH' }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['in-app-notifications'] });
      await queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
  });

  const existingNotifTitles = new Set(notifications.map((n) => n.title));
  const unreadInAppItems = (inAppNotifsQuery.data?.data ?? []).filter(
    (item) => !item.readAt && !existingNotifTitles.has(item.title),
  );
  const bellCount = notifications.length + unreadInAppItems.length;

  const candidatePhotoUrl =
    mode === 'candidate' ? (notifQuery.data?.profileSummary?.photoUrl ?? null) : null;

  const hrNav: NavItem[] = [
    { to: '/hr', label: t('nav.dashboard'), icon: <LayoutDashboard className="h-5 w-5" />, end: true },
    { to: '/hr/jobs', label: t('nav.jobs'), icon: <Briefcase className="h-5 w-5" /> },
    { to: '/hr/pipeline', label: t('nav.pipeline'), icon: <Kanban className="h-5 w-5" /> },
    { to: '/hr/candidates', label: t('nav.candidates'), icon: <Users className="h-5 w-5" /> },
    { to: '/hr/interviews', label: t('nav.interviews'), icon: <Calendar className="h-5 w-5" /> },
    { to: '/hr/offers', label: t('nav.offers'), icon: <FileText className="h-5 w-5" /> },
    {
      to: '/hr/offer-templates',
      label: t('nav.offerTemplates'),
      icon: <ClipboardList className="h-5 w-5" />,
    },
    {
      to: '/hr/message-templates',
      label: t('nav.messageTemplates'),
      icon: <Mail className="h-5 w-5" />,
    },
    { to: '/hr/onboarding', label: t('nav.onboarding'), icon: <CheckSquare className="h-5 w-5" /> },
    { to: '/hr/analytics', label: t('nav.analytics'), icon: <BarChart3 className="h-5 w-5" /> },
  ];

  const adminNav: NavItem[] = [
    { to: '/admin', label: t('nav.adminOverview'), icon: <Shield className="h-5 w-5" />, end: true },
    { to: '/admin/users', label: t('nav.usersRoles'), icon: <Users className="h-5 w-5" /> },
    { to: '/admin/company', label: t('nav.companySettings'), icon: <Building2 className="h-5 w-5" /> },
    { to: '/admin/activity', label: t('nav.activityLog'), icon: <Activity className="h-5 w-5" /> },
    { to: '/admin/notifications', label: t('nav.emailLog'), icon: <Bell className="h-5 w-5" /> },
  ];

  const candidateNav: NavItem[] = [
    { to: '/candidate', label: t('nav.dashboard'), icon: <LayoutDashboard className="h-5 w-5" />, end: true },
    { to: '/jobs', label: t('nav.browseJobs'), icon: <Compass className="h-5 w-5" /> },
    { to: '/candidate/saved-jobs', label: t('nav.savedJobs'), icon: <Bookmark className="h-5 w-5" /> },
    { to: '/candidate/applications', label: t('nav.myApplications'), icon: <FileText className="h-5 w-5" /> },
    { to: '/candidate/interviews', label: t('nav.myInterviews'), icon: <Calendar className="h-5 w-5" /> },
    { to: '/candidate/onboarding', label: t('nav.onboarding'), icon: <CheckSquare className="h-5 w-5" /> },
    {
      to: '/candidate/career',
      label: t('nav.careerTools'),
      icon: <ClipboardList className="h-5 w-5" />,
    },
    {
      to: '/candidate/practice',
      label: t('nav.practiceInterview'),
      icon: <MessageSquare className="h-5 w-5" />,
    },
    { to: '/candidate/profile', label: t('nav.myProfile'), icon: <UserCheck className="h-5 w-5" /> },
  ];

  const quickSearchPages: QuickNavEntry[] =
    mode === 'candidate'
      ? [
          ...candidateNav.map((n) => ({
            to: n.to,
            label: n.label,
            section: t('palette.sectionCandidate'),
          })),
          { to: '/candidate/referrals', label: t('nav.referrals'), section: t('palette.sectionCandidate') },
          { to: '/candidate/assessments', label: t('nav.assessments'), section: t('palette.sectionCandidate') },
          { to: '/accessibility', label: t('nav.accessibility'), section: t('palette.sectionCandidate') },
        ]
      : [
          ...hrNav.map((n) => ({ to: n.to, label: n.label, section: t('palette.sectionHiring') })),
          {
            to: '/hr/candidates?tab=referrals',
            label: t('hrReferrals.title'),
            section: t('palette.sectionHiring'),
          },
          {
            to: '/hr/candidates?tab=talent-pool',
            label: t('talentPool.title'),
            section: t('palette.sectionHiring'),
          },
          { to: '/hr/assessments', label: t('nav.assessments'), section: t('palette.sectionHiring') },
          { to: '/hr/jobs/new', label: t('palette.postJob'), section: t('palette.sectionHiring') },
          { to: '/accessibility', label: t('nav.accessibility'), section: t('palette.sectionHiring') },
          ...(user?.role === 'ADMIN'
            ? adminNav.map((n) => ({ to: n.to, label: n.label, section: t('palette.sectionAdmin') }))
            : []),
        ];

  const handleLogout = async () => {
    setUserMenuOpen(false);
    setSidebarMenuOpen(false);
    await logout();
    navigate('/login');
  };

  const renderNavLink = (item: NavItem, isCollapsed: boolean) => (
    <div key={item.to} className="group/nav relative">
      <NavLink
        to={item.to}
        end={item.end}
        title={isCollapsed ? item.label : undefined}
        aria-label={isCollapsed ? item.label : undefined}
        onClick={() => setDrawerOpen(false)}
        className={({ isActive }) =>
          `flex min-h-[44px] lg:min-h-[34px] items-center rounded-[10px] text-[13px] font-medium transition-colors duration-150 ${
            isCollapsed ? 'justify-center px-2' : 'gap-2.5 px-2.5'
          } ${
            isActive
              ? 'text-white'
              : 'text-[var(--sidebar-text-muted)] hover:bg-white/10 hover:text-[var(--sidebar-text)]'
          }`
        }
        style={({ isActive }) =>
          isActive ? { background: 'var(--gradient-brand)' } : undefined
        }
      >
        <span className="shrink-0" aria-hidden="true">
          {item.icon}
        </span>
        {isCollapsed ? <span className="sr-only">{item.label}</span> : <span>{item.label}</span>}
      </NavLink>
      {isCollapsed && (
        <span
          role="tooltip"
          className="pointer-events-none absolute left-full top-1/2 z-50 ml-3 hidden -translate-y-1/2 whitespace-nowrap rounded-[8px] border border-white/15 bg-[#0F1B3D] px-2.5 py-1 text-[12px] font-medium text-white shadow-md group-hover/nav:block group-focus-within/nav:block"
        >
          {item.label}
        </span>
      )}
    </div>
  );

  const renderSidebarContent = (isCollapsed: boolean) => (
    <div
      className="flex h-full flex-col justify-between text-[var(--sidebar-text)]"
      style={{ background: 'var(--gradient-sidebar)' }}
    >
      <div
        data-testid="sidebar-scroll-area"
        className={`flex-1 overflow-y-auto overflow-x-visible py-3.5 space-y-3 ${isCollapsed ? 'px-2.5' : 'px-3'}`}
      >
        <div className={`flex ${isCollapsed ? 'flex-col items-center gap-2.5' : 'items-start justify-between gap-1.5'}`}>
          <Link
            to={mode === 'candidate' ? '/candidate' : user?.role === 'ADMIN' ? '/admin' : '/hr'}
            onClick={() => setDrawerOpen(false)}
            className={`flex items-start ${isCollapsed ? 'justify-center p-0.5' : 'gap-2.5 min-w-0 flex-1'}`}
          >
            <BrandLogo
              alt={isCollapsed ? 'Smart Recruitment ATS' : ''}
              size={isCollapsed ? 'md' : 'lg'}
            />
            {!isCollapsed && (
              <div className="min-w-0 flex-1 pt-0.5">
                <p
                  data-testid="sidebar-brand-title"
                  className="text-[13.5px] font-semibold leading-[1.2] text-white"
                >
                  Smart Recruitment ATS
                </p>
                <p
                  data-testid="sidebar-brand-tagline"
                  className="mt-1 whitespace-nowrap text-[11px] font-medium leading-[1.2] text-[var(--sidebar-text-muted)]"
                >
                  Hire Smarter. Grow Faster.
                </p>
              </div>
            )}
          </Link>

          <button
            type="button"
            onClick={toggleSidebarCollapse}
            aria-label={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-expanded={!isCollapsed}
            title={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="hidden lg:inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px] border border-white/15 text-[var(--sidebar-text-muted)] hover:bg-white/10 hover:text-white cursor-pointer"
          >
            {isCollapsed ? (
              <PanelLeftOpen className="h-4 w-4" />
            ) : (
              <PanelLeftClose className="h-4 w-4" />
            )}
          </button>
        </div>

        {mode === 'candidate' ? (
          <>
            <nav aria-label="Candidate navigation" className="space-y-0.5">
              {candidateNav.map((item) => renderNavLink(item, isCollapsed))}
            </nav>
            {!isCollapsed && (
              <div
                data-testid="sidebar-career-card"
                className="rounded-[12px] border border-white/15 bg-white/8 p-2.5 space-y-1.5"
              >
                <p className="text-[12.5px] font-semibold text-white">Grow your career</p>
                <p className="text-[11px] leading-snug text-[var(--sidebar-text-muted)]">
                  Skill gaps, roadmap and badges are in Career tools
                </p>
                <Link
                  to="/candidate/career"
                  onClick={() => setDrawerOpen(false)}
                  className="inline-flex min-h-[28px] items-center rounded-[8px] px-2.5 py-1 text-[11.5px] font-medium text-white hover:opacity-95"
                  style={{ background: 'var(--gradient-brand)' }}
                >
                  Explore now
                </Link>
              </div>
            )}
          </>
        ) : (
          <>
            <nav aria-label="Staff navigation" className="space-y-1">
              {hrNav.map((item) => renderNavLink(item, isCollapsed))}
            </nav>
            {user?.role === 'ADMIN' && (
              <div className="border-t border-white/15 pt-4">
                {!isCollapsed && (
                  <p className="mb-2 px-3 text-[11px] font-semibold uppercase tracking-wide text-[var(--sidebar-text-muted)]">
                    Administration
                  </p>
                )}
                <nav aria-label="Admin navigation" className="space-y-1">
                  {adminNav.map((item) => renderNavLink(item, isCollapsed))}
                </nav>
              </div>
            )}
          </>
        )}
      </div>

      {/* User card pinned at bottom with interactive menu & sign out */}
      <div ref={sidebarMenuRef} data-testid="sidebar-user-card" className="relative border-t border-white/15 p-2.5">
        {sidebarMenuOpen && (
          <div
            role="menu"
            aria-label="Sidebar account actions"
            className={`absolute bottom-full mb-2 w-[216px] rounded-[14px] border border-[var(--color-border)] bg-[var(--color-surface)] p-2 z-50 ${
              isCollapsed ? 'left-3' : 'left-3 right-3 w-auto'
            }`}
            style={{ boxShadow: 'var(--shadow-overlay)' }}
          >
            <div className="border-b border-[var(--color-border)] px-3 py-2 mb-1">
              <p className="truncate text-[13px] font-semibold text-[var(--color-text)]">
                {user?.fullName}
              </p>
              <p className="truncate text-[12px] text-[var(--color-text-muted)]">
                {user?.role ? ROLE_LABELS[user.role] : 'Member'}
              </p>
            </div>
            {mode === 'candidate' && (
              <Link
                to="/candidate/profile"
                onClick={() => {
                  setSidebarMenuOpen(false);
                  setDrawerOpen(false);
                }}
                className="flex min-h-[36px] items-center gap-2 rounded-[10px] px-3 text-[13px] text-[var(--color-text)] hover:bg-[var(--color-sunken)]"
              >
                <UserCheck className="h-4 w-4 text-[var(--color-text-muted)]" />
                My profile
              </Link>
            )}
            <Link
              to="/notifications"
              onClick={() => {
                setSidebarMenuOpen(false);
                setDrawerOpen(false);
              }}
              className="flex min-h-[36px] items-center gap-2 rounded-[10px] px-3 text-[13px] text-[var(--color-text)] hover:bg-[var(--color-sunken)]"
            >
              <Bell className="h-4 w-4 text-[var(--color-text-muted)]" />
              Notifications
            </Link>
            <Link
              to="/accessibility"
              onClick={() => {
                setSidebarMenuOpen(false);
                setDrawerOpen(false);
              }}
              className="flex min-h-[36px] items-center gap-2 rounded-[10px] px-3 text-[13px] text-[var(--color-text)] hover:bg-[var(--color-sunken)]"
            >
              <Eye className="h-4 w-4 text-[var(--color-text-muted)]" />
              {t('nav.accessibility')}
            </Link>
            <Link
              to="/change-password"
              onClick={() => {
                setSidebarMenuOpen(false);
                setDrawerOpen(false);
              }}
              className="flex min-h-[36px] items-center gap-2 rounded-[10px] px-3 text-[13px] text-[var(--color-text)] hover:bg-[var(--color-sunken)]"
            >
              <KeyRound className="h-4 w-4 text-[var(--color-text-muted)]" />
              Change password
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              className="mt-1 flex min-h-[36px] w-full items-center gap-2 rounded-[10px] px-3 text-[13px] text-[var(--color-danger)] hover:bg-[var(--color-danger-soft)] cursor-pointer"
            >
              <LogOut className="h-4 w-4" />
              Sign out
            </button>
          </div>
        )}

        <div
          className={`flex items-center rounded-[10px] bg-white/8 ${
            isCollapsed ? 'flex-col gap-2 p-2' : 'gap-2.5 px-3 py-2.5'
          }`}
        >
          <PersonAvatar name={user?.fullName ?? 'User'} size="md" photoUrl={candidatePhotoUrl} />
          {!isCollapsed && (
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] font-medium text-white">
                {user?.fullName ?? 'User'}
              </p>
              <p className="truncate text-[11px] text-[var(--sidebar-text-muted)]">
                {user?.role ? ROLE_LABELS[user.role] : 'Member'}
              </p>
            </div>
          )}
          <button
            type="button"
            aria-label="User card menu"
            aria-expanded={sidebarMenuOpen}
            aria-haspopup="menu"
            title="Account menu"
            onClick={() => {
              setSidebarMenuOpen((v) => !v);
              setBellOpen(false);
              setUserMenuOpen(false);
            }}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] text-[var(--sidebar-text-muted)] hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <ChevronUp className="h-4 w-4" />
          </button>
        </div>

        <button
          type="button"
          onClick={handleLogout}
          title={isCollapsed ? 'Sign out' : undefined}
          aria-label="Sign out"
          className={`mt-1.5 flex min-h-[44px] lg:min-h-[32px] w-full items-center justify-center gap-2 rounded-[10px] border border-white/20 text-[12px] font-medium text-[var(--sidebar-text)] hover:bg-white/10 cursor-pointer ${
            isCollapsed ? 'px-2' : 'px-3'
          }`}
        >
          <LogOut className="h-3.5 w-3.5 shrink-0" />
          {!isCollapsed && <span>Sign out</span>}
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen w-full overflow-x-clip bg-[var(--color-canvas)]">
      {/* Desktop collapsible sidebar (276px expanded / 76px icon rail) */}
      <aside
        className={`hidden print:hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:block lg:transition-[width] lg:duration-150 ${
          sidebarCollapsed ? 'lg:w-[76px]' : 'lg:w-[276px]'
        }`}
      >
        {renderSidebarContent(sidebarCollapsed)}
      </aside>

      {/* Mobile slide-over drawer below 1024px */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden print:hidden">
          <div className="h-full w-[280px] max-w-[85vw]">{renderSidebarContent(false)}</div>
          <button
            type="button"
            aria-label="Close navigation"
            className="flex-1 bg-[#111A33]/45"
            onClick={() => setDrawerOpen(false)}
          />
        </div>
      )}

      <div
        className={`flex min-h-screen min-w-0 flex-1 flex-col lg:transition-[padding-left] lg:duration-150 print:pl-0 ${
          sidebarCollapsed ? 'lg:pl-[76px]' : 'lg:pl-[276px]'
        }`}
      >
        <header className="sticky top-0 z-20 border-b border-[var(--color-border)] bg-[var(--color-surface)] px-4 py-3 lg:px-8 print:hidden">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                aria-label={drawerOpen ? 'Close menu' : 'Open menu'}
                onClick={() => setDrawerOpen((v) => !v)}
                className="inline-flex h-[44px] w-[44px] items-center justify-center rounded-[10px] border border-[var(--color-border)] text-[var(--color-text)] hover:bg-[var(--color-sunken)] lg:hidden cursor-pointer"
              >
                {drawerOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
              </button>
              <h1 className="truncate text-[26px] sm:text-[30px] font-semibold leading-tight text-[var(--color-text)]">
                {title}
              </h1>
            </div>

            <div className="flex flex-wrap items-center gap-2 sm:gap-3">
              <button
                type="button"
                aria-label={t('palette.openBtnAria')}
                onClick={() => {
                  setBellOpen(false);
                  setUserMenuOpen(false);
                  setSidebarMenuOpen(false);
                  setDrawerOpen(false);
                  setQuickSearchOpen(true);
                }}
                className="inline-flex min-h-[44px] sm:min-h-[38px] items-center justify-between gap-3 rounded-[10px] border border-[var(--color-input-border)] bg-[var(--color-surface)] px-3 text-[13px] text-[var(--color-text-muted)] hover:border-[var(--color-primary)] hover:text-[var(--color-text)] cursor-pointer"
              >
                <span className="inline-flex items-center gap-2">
                  <Search className="h-4 w-4 text-[var(--color-text-muted)]" />
                  <span className="hidden sm:inline">
                    {mode === 'candidate'
                      ? t('palette.triggerCandidate')
                      : t('palette.triggerStaff')}
                  </span>
                  <span className="sm:hidden">{t('palette.triggerShort')}</span>
                </span>
                <kbd className="hidden md:inline-flex items-center rounded border border-[var(--color-border)] bg-[var(--color-sunken)] px-1.5 py-0.5 text-[11px] font-medium text-[var(--color-text-muted)]">
                  {typeof navigator !== 'undefined' && /Mac|iPhone|iPad/i.test(navigator.platform)
                    ? 'Cmd+K'
                    : 'Ctrl+K'}
                </kbd>
              </button>

              <button
                type="button"
                aria-label="Keyboard shortcuts"
                onClick={() => window.dispatchEvent(new CustomEvent('ats:open-shortcuts'))}
                className="hidden sm:inline-flex h-[38px] w-[38px] items-center justify-center rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-muted)] hover:bg-[var(--color-sunken)] hover:text-[var(--color-text)] cursor-pointer"
              >
                <Keyboard className="h-[18px] w-[18px]" />
              </button>

              <LanguageSwitcher />

              {/* Theme toggle */}
              <button
                type="button"
                aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
                onClick={toggleTheme}
                className="inline-flex h-[44px] w-[44px] sm:h-[38px] sm:w-[38px] items-center justify-center rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-muted)] hover:bg-[var(--color-sunken)] hover:text-[var(--color-text)] cursor-pointer"
              >
                {theme === 'dark' ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px]" />}
              </button>

              {/* Notification bell */}
              <div ref={bellRef} className="relative">
                <button
                  type="button"
                  aria-label="Notifications"
                  aria-expanded={bellOpen}
                  onClick={() => {
                    setBellOpen((v) => !v);
                    setUserMenuOpen(false);
                  }}
                  className="relative inline-flex h-[44px] w-[44px] sm:h-[38px] sm:w-[38px] items-center justify-center rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)] hover:bg-[var(--color-sunken)] cursor-pointer"
                >
                  <Bell className="h-[18px] w-[18px]" />
                  {bellCount > 0 && (
                    <span
                      data-testid="notification-count"
                      className="absolute -right-1.5 -top-1.5 inline-flex min-w-[20px] items-center justify-center rounded-full bg-[var(--color-primary-solid)] px-1.5 py-0.5 text-[11px] font-semibold leading-none text-white tabular-nums"
                    >
                      {bellCount}
                    </span>
                  )}
                </button>

                {bellOpen && (
                  <div
                    role="region"
                    aria-label="Notifications list"
                    className="absolute right-0 mt-2 w-[310px] max-w-[calc(100vw-32px)] rounded-[16px] border border-[var(--color-border)] bg-[var(--color-surface)] p-3 z-50"
                    style={{ boxShadow: 'var(--shadow-overlay)' }}
                  >
                    <div className="mb-2 flex items-center justify-between px-1">
                      <p className="text-[13px] font-semibold text-[var(--color-text)]">
                        Notifications
                      </p>
                      <span className="text-[12px] text-[var(--color-text-muted)] tabular-nums">
                        {bellCount} active
                      </span>
                    </div>
                    {bellCount === 0 ? (
                      <p className="rounded-[10px] bg-[var(--color-canvas)] px-3 py-4 text-center text-[13px] text-[var(--color-text-muted)]">
                        No active notifications right now.
                      </p>
                    ) : (
                      <div className="max-h-[300px] space-y-1.5 overflow-y-auto">
                        {unreadInAppItems.map((item) => (
                          <Link
                            key={item.id}
                            to={item.linkUrl ?? '/notifications'}
                            onClick={() => {
                              markInAppReadMutation.mutate(item.id);
                              setBellOpen(false);
                            }}
                            className="block rounded-[10px] border border-[var(--color-primary)]/40 bg-[var(--color-accent-soft)]/35 px-3 py-2 hover:border-[var(--color-primary)]"
                          >
                            <p className="text-[13px] font-medium text-[var(--color-text)]">
                              {item.title}
                            </p>
                            <p className="mt-0.5 text-[12px] text-[var(--color-text-muted)]">
                              {item.body}
                            </p>
                          </Link>
                        ))}
                        {notifications.map((n) => (
                          <Link
                            key={n.id}
                            to={n.href}
                            onClick={() => setBellOpen(false)}
                            className="block rounded-[10px] border border-[var(--color-border)] bg-[var(--color-canvas)] px-3 py-2 hover:border-[var(--color-primary)]"
                          >
                            <p className="text-[13px] font-medium text-[var(--color-text)]">
                              {n.title}
                            </p>
                            <p className="mt-0.5 text-[12px] text-[var(--color-text-muted)]">
                              {n.detail}
                            </p>
                          </Link>
                        ))}
                      </div>
                    )}
                    <div className="mt-2 border-t border-[var(--color-border)] pt-2">
                      <Link
                        to="/notifications"
                        onClick={() => setBellOpen(false)}
                        className="block rounded-[8px] px-2 py-1.5 text-center text-[12px] font-medium text-[var(--color-primary)] hover:bg-[var(--color-sunken)]"
                      >
                        Open notification centre
                      </Link>
                    </div>
                  </div>
                )}
              </div>

              {/* User menu */}
              <div ref={userMenuRef} className="relative">
                <button
                  type="button"
                  aria-label="Account menu"
                  aria-expanded={userMenuOpen}
                  onClick={() => {
                    setUserMenuOpen((v) => !v);
                    setBellOpen(false);
                  }}
                  className="inline-flex min-h-[44px] sm:min-h-[38px] items-center gap-2 rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 text-[13px] font-medium text-[var(--color-text)] hover:bg-[var(--color-sunken)] cursor-pointer"
                >
                  <PersonAvatar name={user?.fullName ?? 'User'} size="sm" photoUrl={candidatePhotoUrl} />
                  <span className="hidden md:inline max-w-[130px] truncate">
                    {user?.fullName ?? 'Account'}
                  </span>
                  <ChevronDown className="h-3.5 w-3.5 text-[var(--color-text-muted)]" />
                </button>

                {userMenuOpen && (
                  <div
                    role="menu"
                    className="absolute right-0 mt-2 w-[220px] rounded-[16px] border border-[var(--color-border)] bg-[var(--color-surface)] p-2 z-50"
                    style={{ boxShadow: 'var(--shadow-overlay)' }}
                  >
                    <div className="border-b border-[var(--color-border)] px-3 py-2 mb-1">
                      <p className="truncate text-[13px] font-semibold text-[var(--color-text)]">
                        {user?.fullName}
                      </p>
                      <p className="truncate text-[12px] text-[var(--color-text-muted)]">
                        {user?.email}
                      </p>
                    </div>
                    {mode === 'candidate' && (
                      <>
                        <Link
                          to="/candidate/profile"
                          onClick={() => setUserMenuOpen(false)}
                          className="flex min-h-[36px] items-center gap-2 rounded-[10px] px-3 text-[13px] text-[var(--color-text)] hover:bg-[var(--color-sunken)]"
                        >
                          <UserCheck className="h-4 w-4 text-[var(--color-text-muted)]" />
                          {t('nav.myProfile')}
                        </Link>
                        <Link
                          to="/candidate/referrals"
                          onClick={() => setUserMenuOpen(false)}
                          className="flex min-h-[36px] items-center gap-2 rounded-[10px] px-3 text-[13px] text-[var(--color-text)] hover:bg-[var(--color-sunken)]"
                        >
                          <Users className="h-4 w-4 text-[var(--color-text-muted)]" />
                          {t('nav.referrals')}
                        </Link>
                        <Link
                          to="/candidate/assessments"
                          onClick={() => setUserMenuOpen(false)}
                          className="flex min-h-[36px] items-center gap-2 rounded-[10px] px-3 text-[13px] text-[var(--color-text)] hover:bg-[var(--color-sunken)]"
                        >
                          <ClipboardList className="h-4 w-4 text-[var(--color-text-muted)]" />
                          {t('nav.assessments')}
                        </Link>
                      </>
                    )}
                    {user?.role === 'ADMIN' && (
                      <Link
                        to="/admin/company"
                        onClick={() => setUserMenuOpen(false)}
                        className="flex min-h-[36px] items-center gap-2 rounded-[10px] px-3 text-[13px] text-[var(--color-text)] hover:bg-[var(--color-sunken)]"
                      >
                        <Building2 className="h-4 w-4 text-[var(--color-text-muted)]" />
                        {t('nav.companySettings')}
                      </Link>
                    )}
                    <Link
                      to="/notifications"
                      onClick={() => setUserMenuOpen(false)}
                      className="flex min-h-[36px] items-center gap-2 rounded-[10px] px-3 text-[13px] text-[var(--color-text)] hover:bg-[var(--color-sunken)]"
                    >
                      <Bell className="h-4 w-4 text-[var(--color-text-muted)]" />
                      Notifications & preferences
                    </Link>
                    <Link
                      to="/accessibility"
                      onClick={() => setUserMenuOpen(false)}
                      className="flex min-h-[36px] items-center gap-2 rounded-[10px] px-3 text-[13px] text-[var(--color-text)] hover:bg-[var(--color-sunken)]"
                    >
                      <Eye className="h-4 w-4 text-[var(--color-text-muted)]" />
                      {t('nav.accessibility')}
                    </Link>
                    <Link
                      to="/change-password"
                      onClick={() => setUserMenuOpen(false)}
                      className="flex min-h-[36px] items-center gap-2 rounded-[10px] px-3 text-[13px] text-[var(--color-text)] hover:bg-[var(--color-sunken)]"
                    >
                      <KeyRound className="h-4 w-4 text-[var(--color-text-muted)]" />
                      Change password
                    </Link>
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="mt-1 flex min-h-[36px] w-full items-center gap-2 rounded-[10px] px-3 text-[13px] text-[var(--color-danger)] hover:bg-[var(--color-danger-soft)] cursor-pointer"
                    >
                      <LogOut className="h-4 w-4" />
                      {t('nav.signOut')}
                    </button>
                  </div>
                )}
              </div>

              {primaryAction}
            </div>
          </div>
        </header>

        <main className={`min-w-0 flex-1 overflow-x-clip p-4 lg:p-8 ${mode === 'candidate' ? 'pb-24 lg:pb-24' : ''}`}>
          <div
            key={location.pathname}
            className={`ats-page-transition ${fullWidth ? 'w-full' : 'mx-auto max-w-[1200px]'}`}
          >
            {children}
          </div>
        </main>
      </div>

      {mode === 'candidate' && <CareerAssistantWidget />}

      <QuickSearchDialog
        open={quickSearchOpen}
        onOpenChange={setQuickSearchOpen}
        role={user?.role}
        pages={quickSearchPages}
        quickActions={
          mode === 'candidate'
            ? ([
                {
                  id: 'browse-jobs',
                  label: t('palette.actionBrowseJobs'),
                  subtitle: t('palette.actionBrowseJobsSub'),
                  onSelect: () => navigate('/jobs'),
                },
                {
                  id: 'update-profile',
                  label: t('palette.actionUpdateProfile'),
                  subtitle: t('palette.actionUpdateProfileSub'),
                  onSelect: () => navigate('/candidate/profile'),
                },
                {
                  id: 'start-practice',
                  label: t('palette.actionStartPractice'),
                  subtitle: t('palette.actionStartPracticeSub'),
                  onSelect: () => navigate('/candidate/practice'),
                },
                {
                  id: 'open-assistant',
                  label: t('palette.actionOpenAssistant'),
                  subtitle: t('palette.actionOpenAssistantSub'),
                  onSelect: () => window.dispatchEvent(new CustomEvent('ats:open-assistant')),
                },
                {
                  id: 'toggle-theme',
                  label: t('palette.actionToggleTheme'),
                  subtitle:
                    theme === 'dark'
                      ? t('palette.actionToggleThemeLight')
                      : t('palette.actionToggleThemeDark'),
                  onSelect: () => toggleTheme(),
                },
              ] satisfies QuickActionEntry[])
            : ([
                {
                  id: 'open-pipeline',
                  label: t('palette.actionOpenPipeline'),
                  subtitle: t('palette.actionOpenPipelineSub'),
                  onSelect: () => navigate('/hr/pipeline'),
                },
                {
                  id: 'post-job',
                  label: t('palette.actionPostJob'),
                  subtitle: t('palette.actionPostJobSub'),
                  onSelect: () => navigate('/hr/jobs/new'),
                },
                {
                  id: 'toggle-theme',
                  label: t('palette.actionToggleTheme'),
                  subtitle:
                    theme === 'dark'
                      ? t('palette.actionToggleThemeLight')
                      : t('palette.actionToggleThemeDark'),
                  onSelect: () => toggleTheme(),
                },
              ] satisfies QuickActionEntry[])
        }
      />
    </div>
  );
}

export function StaffShell({
  title,
  primaryAction,
  fullWidth = false,
  children,
}: {
  title: string;
  primaryAction?: React.ReactNode;
  fullWidth?: boolean;
  children: React.ReactNode;
}) {
  return (
    <UnifiedShell mode="staff" title={title} primaryAction={primaryAction} fullWidth={fullWidth}>
      {children}
    </UnifiedShell>
  );
}

export function CandidateShell({
  title,
  primaryAction,
  fullWidth = false,
  children,
}: {
  title: string;
  primaryAction?: React.ReactNode;
  fullWidth?: boolean;
  children: React.ReactNode;
}) {
  return (
    <UnifiedShell
      mode="candidate"
      title={title}
      primaryAction={primaryAction}
      fullWidth={fullWidth}
    >
      {children}
    </UnifiedShell>
  );
}
