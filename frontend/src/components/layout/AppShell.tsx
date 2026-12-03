import React, { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Activity,
  BarChart3,
  Bell,
  Briefcase,
  Building2,
  Calendar,
  CheckSquare,
  ChevronDown,
  ClipboardList,
  Compass,
  FileText,
  Kanban,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  Search,
  Shield,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { apiRequest } from '../../lib/api';
import { PersonAvatar } from '../ui';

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

function UnifiedShell({
  mode,
  title,
  primaryAction,
  fullWidth = false,
  children,
}: UnifiedShellProps) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [bellOpen, setBellOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const bellRef = useRef<HTMLDivElement>(null);
  const userMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (bellRef.current && !bellRef.current.contains(target)) {
        setBellOpen(false);
      }
      if (userMenuRef.current && !userMenuRef.current.contains(target)) {
        setUserMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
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
      apiRequest<{ notifications?: BellNotificationItem[] }>(notifEndpoint),
    enabled: Boolean(user),
    staleTime: 30_000,
  });

  const notifications = notifQuery.data?.notifications ?? [];

  const hrNav: NavItem[] = [
    { to: '/hr', label: 'Dashboard', icon: <LayoutDashboard className="h-[18px] w-[18px]" />, end: true },
    { to: '/hr/jobs', label: 'Jobs', icon: <Briefcase className="h-[18px] w-[18px]" /> },
    { to: '/hr/pipeline', label: 'Pipeline', icon: <Kanban className="h-[18px] w-[18px]" /> },
    { to: '/hr/candidates', label: 'Candidates', icon: <Users className="h-[18px] w-[18px]" /> },
    { to: '/hr/interviews', label: 'Interviews', icon: <Calendar className="h-[18px] w-[18px]" /> },
    { to: '/hr/offers', label: 'Offers', icon: <FileText className="h-[18px] w-[18px]" /> },
    {
      to: '/hr/offer-templates',
      label: 'Offer templates',
      icon: <ClipboardList className="h-[18px] w-[18px]" />,
    },
    { to: '/hr/onboarding', label: 'Onboarding', icon: <CheckSquare className="h-[18px] w-[18px]" /> },
    { to: '/hr/analytics', label: 'Analytics', icon: <BarChart3 className="h-[18px] w-[18px]" /> },
  ];

  const adminNav: NavItem[] = [
    { to: '/admin', label: 'Admin overview', icon: <Shield className="h-[18px] w-[18px]" />, end: true },
    { to: '/admin/users', label: 'Users and roles', icon: <Users className="h-[18px] w-[18px]" /> },
    { to: '/admin/company', label: 'Company settings', icon: <Building2 className="h-[18px] w-[18px]" /> },
    { to: '/admin/activity', label: 'Activity log', icon: <Activity className="h-[18px] w-[18px]" /> },
    { to: '/admin/notifications', label: 'Email log', icon: <Bell className="h-[18px] w-[18px]" /> },
  ];

  const candidateNav: NavItem[] = [
    { to: '/candidate', label: 'Dashboard', icon: <LayoutDashboard className="h-[18px] w-[18px]" />, end: true },
    { to: '/jobs', label: 'Browse jobs', icon: <Compass className="h-[18px] w-[18px]" /> },
    { to: '/candidate/applications', label: 'My applications', icon: <FileText className="h-[18px] w-[18px]" /> },
    { to: '/candidate/interviews', label: 'My interviews', icon: <Calendar className="h-[18px] w-[18px]" /> },
    { to: '/candidate/onboarding', label: 'Onboarding', icon: <CheckSquare className="h-[18px] w-[18px]" /> },
    {
      to: '/candidate/practice',
      label: 'Practice interview',
      icon: <MessageSquare className="h-[18px] w-[18px]" />,
    },
    { to: '/candidate/profile', label: 'My profile', icon: <UserCheck className="h-[18px] w-[18px]" /> },
  ];

  const handleLogout = async () => {
    setUserMenuOpen(false);
    await logout();
    navigate('/login');
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchTerm.trim();
    if (mode === 'candidate') {
      navigate(q ? `/jobs?q=${encodeURIComponent(q)}` : '/jobs');
    } else {
      navigate(q ? `/hr/candidates?q=${encodeURIComponent(q)}` : '/hr/candidates');
    }
  };

  const renderNavLink = (item: NavItem) => (
    <NavLink
      key={item.to}
      to={item.to}
      end={item.end}
      onClick={() => setDrawerOpen(false)}
      className={({ isActive }) =>
        `flex min-h-[40px] items-center gap-3 rounded-[10px] px-3 text-[13px] font-medium transition-colors duration-150 ${
          isActive
            ? 'text-white'
            : 'text-[var(--sidebar-text-muted)] hover:bg-white/10 hover:text-[var(--sidebar-text)]'
        }`
      }
      style={({ isActive }) =>
        isActive ? { background: 'var(--gradient-brand)' } : undefined
      }
    >
      {item.icon}
      <span>{item.label}</span>
    </NavLink>
  );

  const sidebarContent = (
    <div
      className="flex h-full flex-col justify-between text-[var(--sidebar-text)]"
      style={{ background: 'var(--gradient-sidebar)' }}
    >
      <div className="flex-1 overflow-y-auto px-4 py-5 space-y-6">
        <Link
          to={mode === 'candidate' ? '/candidate' : user?.role === 'ADMIN' ? '/admin' : '/hr'}
          onClick={() => setDrawerOpen(false)}
          className="flex items-center gap-3 px-1"
        >
          <div
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] text-white"
            style={{ background: 'var(--gradient-brand)' }}
          >
            <Briefcase className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-[14px] font-semibold text-white">
              {mode === 'candidate'
                ? 'Smart Recruitment'
                : (user?.companyName ?? 'Smart Recruitment')}
            </p>
            <p className="truncate text-[12px] text-[var(--sidebar-text-muted)]">
              {mode === 'candidate'
                ? 'Candidate Workspace'
                : user?.role === 'ADMIN'
                  ? 'Admin & HR'
                  : 'HR Workspace'}
            </p>
          </div>
        </Link>

        {mode === 'candidate' ? (
          <nav aria-label="Candidate navigation" className="space-y-1">
            {candidateNav.map(renderNavLink)}
          </nav>
        ) : (
          <>
            <nav aria-label="Staff navigation" className="space-y-1">
              {hrNav.map(renderNavLink)}
            </nav>
            {user?.role === 'ADMIN' && (
              <div className="border-t border-white/15 pt-4">
                <p className="mb-2 px-3 text-[11px] font-semibold uppercase tracking-wide text-[var(--sidebar-text-muted)]">
                  Administration
                </p>
                <nav aria-label="Admin navigation" className="space-y-1">
                  {adminNav.map(renderNavLink)}
                </nav>
              </div>
            )}
          </>
        )}
      </div>

      {/* User card at bottom */}
      <div className="border-t border-white/15 p-4">
        <div className="flex items-center gap-3 rounded-[10px] bg-white/8 px-3 py-2.5">
          <PersonAvatar name={user?.fullName ?? 'User'} size="md" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13px] font-medium text-white">
              {user?.fullName ?? 'User'}
            </p>
            <p className="truncate text-[12px] text-[var(--sidebar-text-muted)]">
              {user?.role ? ROLE_LABELS[user.role] : 'Member'}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          className="mt-2.5 flex min-h-[36px] w-full items-center justify-center gap-2 rounded-[10px] border border-white/20 px-3 text-[12px] font-medium text-[var(--sidebar-text)] hover:bg-white/10 cursor-pointer"
        >
          <LogOut className="h-3.5 w-3.5" />
          Sign out
        </button>
      </div>
    </div>
  );

  const searchPlaceholder =
    mode === 'candidate' ? 'Search open jobs...' : 'Search candidates...';
  const searchLabel = mode === 'candidate' ? 'Search open jobs' : 'Search candidates';

  return (
    <div className="min-h-screen bg-[var(--color-canvas)] lg:flex">
      {/* 248px Desktop left sidebar */}
      <aside className="hidden lg:block lg:w-[248px] lg:shrink-0">{sidebarContent}</aside>

      {/* Mobile slide-over drawer below 1024px */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="w-[260px] max-w-[82vw]">{sidebarContent}</div>
          <button
            type="button"
            aria-label="Close navigation"
            className="flex-1 bg-[#111A33]/45"
            onClick={() => setDrawerOpen(false)}
          />
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 border-b border-[var(--color-border)] bg-[var(--color-surface)] px-4 py-3 lg:px-8">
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
              <form onSubmit={handleSearchSubmit} className="relative">
                <Search
                  aria-hidden="true"
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-text-muted)]"
                />
                <input
                  type="search"
                  aria-label={searchLabel}
                  placeholder={searchPlaceholder}
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="min-h-[44px] sm:min-h-[38px] w-[180px] sm:w-[220px] rounded-[10px] border border-[var(--color-input-border)] bg-[var(--color-surface)] pl-9 pr-3 text-[13px] text-[var(--color-text)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-primary)] focus:outline-none"
                />
              </form>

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
                  {notifications.length > 0 && (
                    <span
                      data-testid="notification-count"
                      className="absolute -right-1.5 -top-1.5 inline-flex min-w-[20px] items-center justify-center rounded-full bg-[var(--color-primary)] px-1.5 py-0.5 text-[11px] font-semibold leading-none text-white tabular-nums"
                    >
                      {notifications.length}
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
                        {notifications.length} active
                      </span>
                    </div>
                    {notifications.length === 0 ? (
                      <p className="rounded-[10px] bg-[var(--color-canvas)] px-3 py-4 text-center text-[13px] text-[var(--color-text-muted)]">
                        No active notifications right now.
                      </p>
                    ) : (
                      <div className="max-h-[320px] space-y-1.5 overflow-y-auto">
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
                  <PersonAvatar name={user?.fullName ?? 'User'} size="sm" />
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
                      <Link
                        to="/candidate/profile"
                        onClick={() => setUserMenuOpen(false)}
                        className="flex min-h-[36px] items-center gap-2 rounded-[10px] px-3 text-[13px] text-[var(--color-text)] hover:bg-[var(--color-sunken)]"
                      >
                        <UserCheck className="h-4 w-4 text-[var(--color-text-muted)]" />
                        My profile
                      </Link>
                    )}
                    {user?.role === 'ADMIN' && (
                      <Link
                        to="/admin/company"
                        onClick={() => setUserMenuOpen(false)}
                        className="flex min-h-[36px] items-center gap-2 rounded-[10px] px-3 text-[13px] text-[var(--color-text)] hover:bg-[var(--color-sunken)]"
                      >
                        <Building2 className="h-4 w-4 text-[var(--color-text-muted)]" />
                        Company settings
                      </Link>
                    )}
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
                      Sign out
                    </button>
                  </div>
                )}
              </div>

              {primaryAction}
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-8">
          <div className={fullWidth ? 'w-full' : 'mx-auto max-w-[1200px]'}>{children}</div>
        </main>
      </div>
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
