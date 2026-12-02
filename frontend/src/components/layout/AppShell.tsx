import React, { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  Briefcase,
  Building2,
  Calendar,
  CheckSquare,
  FileText,
  Kanban,
  LogOut,
  Mail,
  Menu,
  Shield,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { Button } from '../ui';

interface NavItem {
  to: string;
  label: string;
  icon: React.ReactNode;
  end?: boolean;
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
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const hrNav: NavItem[] = [
    { to: '/hr', label: 'Needs attention', icon: <CheckSquare className="h-4 w-4" />, end: true },
    { to: '/hr/jobs', label: 'Jobs', icon: <Briefcase className="h-4 w-4" /> },
    { to: '/hr/pipeline', label: 'Pipeline', icon: <Kanban className="h-4 w-4" /> },
    { to: '/hr/candidates', label: 'Candidates', icon: <Users className="h-4 w-4" /> },
    { to: '/hr/interviews', label: 'Interviews', icon: <Calendar className="h-4 w-4" /> },
    { to: '/hr/offers', label: 'Offers', icon: <FileText className="h-4 w-4" /> },
    { to: '/hr/offer-templates', label: 'Offer templates', icon: <FileText className="h-4 w-4" /> },
    { to: '/hr/onboarding', label: 'Onboarding', icon: <CheckSquare className="h-4 w-4" /> },
    { to: '/hr/analytics', label: 'Analytics', icon: <BarChart3 className="h-4 w-4" /> },
  ];

  const adminNav: NavItem[] = [
    { to: '/admin', label: 'Admin overview', icon: <Shield className="h-4 w-4" />, end: true },
    { to: '/admin/users', label: 'Users and roles', icon: <Users className="h-4 w-4" /> },
    { to: '/admin/company', label: 'Company settings', icon: <Building2 className="h-4 w-4" /> },
    { to: '/admin/activity', label: 'Activity log', icon: <Activity className="h-4 w-4" /> },
    { to: '/admin/notifications', label: 'Email log', icon: <Mail className="h-4 w-4" /> },
  ];

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between bg-[var(--color-surface)] border-r border-[var(--color-border)]">
      <div className="p-4 space-y-5 overflow-y-auto">
        <div>
          <p className="text-[14px] font-semibold text-[var(--color-text)]">
            {user?.companyName ?? 'Company Workspace'}
          </p>
          <p className="text-[12px] text-[var(--color-text-muted)]">
            {user?.role === 'ADMIN' ? 'Admin & HR' : 'HR Recruiter'}
          </p>
        </div>

        <nav aria-label="Staff navigation" className="space-y-1">
          {hrNav.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={() => setDrawerOpen(false)}
              className={({ isActive }) =>
                `flex min-h-[36px] items-center gap-2.5 rounded-[6px] px-3 text-[13px] font-medium transition-colors duration-150 ${
                  isActive
                    ? 'bg-[var(--color-accent-soft)] text-[var(--color-accent)]'
                    : 'text-[var(--color-text-muted)] hover:bg-[var(--color-sunken)] hover:text-[var(--color-text)]'
                }`
              }
            >
              {item.icon}
              <span>{item.label}</span>
            </NavLink>
          ))}
        </nav>

        {user?.role === 'ADMIN' && (
          <div className="border-t border-[var(--color-border)] pt-4">
            <p className="mb-2 px-3 text-[11px] font-semibold uppercase tracking-wide text-[var(--color-text-muted)]">
              Administration
            </p>
            <nav aria-label="Admin navigation" className="space-y-1">
              {adminNav.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  onClick={() => setDrawerOpen(false)}
                  className={({ isActive }) =>
                    `flex min-h-[36px] items-center gap-2.5 rounded-[6px] px-3 text-[13px] font-medium transition-colors duration-150 ${
                      isActive
                        ? 'bg-[var(--color-accent-soft)] text-[var(--color-accent)]'
                        : 'text-[var(--color-text-muted)] hover:bg-[var(--color-sunken)] hover:text-[var(--color-text)]'
                    }`
                  }
                >
                  {item.icon}
                  <span>{item.label}</span>
                </NavLink>
              ))}
            </nav>
          </div>
        )}
      </div>

      <div className="border-t border-[var(--color-border)] p-4 space-y-2">
        <div className="text-[13px]">
          <p className="font-medium text-[var(--color-text)] truncate">{user?.fullName}</p>
          <p className="text-[12px] text-[var(--color-text-muted)] truncate">{user?.email}</p>
        </div>
        <div className="flex items-center gap-2">
          <Link
            to="/change-password"
            className="text-[12px] text-[var(--color-text-muted)] hover:text-[var(--color-text)] underline"
          >
            Password
          </Link>
          <span className="text-[var(--color-border)]">·</span>
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-1 text-[12px] text-[var(--color-text-muted)] hover:text-[var(--color-text)] cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign out
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[var(--color-canvas)] lg:flex">
      {/* Desktop 232px sidebar */}
      <aside className="hidden lg:block lg:w-[232px] lg:shrink-0">{sidebarContent}</aside>

      {/* Mobile drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="w-[260px] max-w-[80vw]">{sidebarContent}</div>
          <button
            type="button"
            aria-label="Close navigation"
            className="flex-1 bg-[#17202A]/40"
            onClick={() => setDrawerOpen(false)}
          />
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--color-border)] bg-[var(--color-surface)] px-4 py-3 lg:px-8">
          <div className="flex items-center gap-3">
            <Button
              variant="quiet"
              size="sm"
              aria-label={drawerOpen ? 'Close menu' : 'Open menu'}
              className="lg:hidden"
              onClick={() => setDrawerOpen((v) => !v)}
            >
              {drawerOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </Button>
            <h1 className="text-[20px] font-semibold text-[var(--color-text)]">{title}</h1>
          </div>
          {primaryAction}
        </header>

        <main className="flex-1 p-4 lg:p-8">
          <div className={fullWidth ? 'w-full' : 'mx-auto max-w-[1200px]'}>{children}</div>
        </main>
      </div>
    </div>
  );
}

export function CandidateShell({
  title,
  primaryAction,
  children,
}: {
  title: string;
  primaryAction?: React.ReactNode;
  children: React.ReactNode;
}) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <div className="min-h-screen bg-[var(--color-canvas)]">
      <header className="border-b border-[var(--color-border)] bg-[var(--color-surface)]">
        <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-6">
            <Link to="/" className="text-[15px] font-semibold text-[var(--color-text)]">
              Smart Recruitment ATS
            </Link>
            <nav aria-label="Candidate navigation" className="flex flex-wrap items-center gap-1">
              {[
                { to: '/candidate', label: 'Overview', end: true },
                { to: '/candidate/profile', label: 'Profile' },
                { to: '/candidate/applications', label: 'Applications' },
                { to: '/candidate/interviews', label: 'Interviews' },
                { to: '/candidate/onboarding', label: 'Onboarding' },
                { to: '/jobs', label: 'Browse jobs' },
              ].map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) =>
                    `rounded-[6px] px-3 py-1.5 text-[13px] font-medium ${
                      isActive
                        ? 'bg-[var(--color-accent-soft)] text-[var(--color-accent)]'
                        : 'text-[var(--color-text-muted)] hover:bg-[var(--color-sunken)] hover:text-[var(--color-text)]'
                    }`
                  }
                >
                  {item.label}
                </NavLink>
              ))}
            </nav>
          </div>
          <div className="flex items-center gap-3 text-[13px]">
            <span className="hidden sm:inline text-[var(--color-text-muted)]">{user?.fullName}</span>
            <Link
              to="/change-password"
              className="text-[var(--color-text-muted)] hover:text-[var(--color-text)] underline"
            >
              Password
            </Link>
            <Button variant="quiet" size="sm" onClick={handleLogout}>
              Sign out
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1200px] px-4 py-6 sm:px-6">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-[24px] font-semibold text-[var(--color-text)]">{title}</h1>
          {primaryAction}
        </div>
        {children}
      </main>
    </div>
  );
}
