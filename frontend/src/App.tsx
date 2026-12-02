import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { RoleCode } from '@ats/shared';
import { ToastProvider } from './components/ui';
import { AuthProvider, useAuth } from './context/AuthContext';
import { AdminDashboardPage } from './pages/AdminDashboardPage';
import { CandidateApplicationDetailPage } from './pages/CandidateApplicationDetailPage';
import { CandidateApplicationsPage } from './pages/CandidateApplicationsPage';
import { CandidateApplyPage } from './pages/CandidateApplyPage';
import { CandidateDashboardPage } from './pages/CandidateDashboardPage';
import { CandidateProfilePage } from './pages/CandidateProfilePage';
import { ChangePasswordPage } from './pages/ChangePasswordPage';
import { ForbiddenPage, NotFoundPage } from './pages/ErrorPages';
import { HrApplicationDetailPage } from './pages/HrApplicationDetailPage';
import { HrCandidatesPage } from './pages/HrCandidatesPage';
import { HrDashboardPage } from './pages/HrDashboardPage';
import { HrJobEditorPage } from './pages/HrJobEditorPage';
import { HrJobsPage } from './pages/HrJobsPage';
import { HrPipelinePage } from './pages/HrPipelinePage';
import { LoginPage } from './pages/LoginPage';
import { PublicHomePage } from './pages/PublicHomePage';
import { PublicJobDetailPage } from './pages/PublicJobDetailPage';
import { PublicJobsPage } from './pages/PublicJobsPage';
import { RegisterPage } from './pages/RegisterPage';
import { StyleguidePage } from './pages/StyleguidePage';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

function RequireRole({
  roles,
  children,
}: {
  roles: RoleCode[];
  children: React.ReactNode;
}) {
  const { user, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--color-canvas)] text-[14px] text-[var(--color-text-muted)]">
        Loading workspace...
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (user.mustChangePassword) {
    return <Navigate to="/change-password" replace />;
  }

  if (!roles.includes(user.role)) {
    return <Navigate to="/403" replace />;
  }

  return <>{children}</>;
}

function RequireAuth({ children }: { children: React.ReactNode }) {
  const { user, isLoading } = useAuth();
  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--color-canvas)] text-[14px] text-[var(--color-text-muted)]">
        Loading...
      </div>
    );
  }
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  return <>{children}</>;
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <AuthProvider>
          <BrowserRouter>
            <Routes>
              <Route path="/" element={<PublicHomePage />} />
              <Route path="/jobs" element={<PublicJobsPage />} />
              <Route path="/jobs/:slug" element={<PublicJobDetailPage />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
              <Route
                path="/change-password"
                element={
                  <RequireAuth>
                    <ChangePasswordPage />
                  </RequireAuth>
                }
              />

              {/* Candidate */}
              <Route
                path="/candidate"
                element={
                  <RequireRole roles={['CANDIDATE']}>
                    <CandidateDashboardPage />
                  </RequireRole>
                }
              />
              <Route
                path="/candidate/profile"
                element={
                  <RequireRole roles={['CANDIDATE']}>
                    <CandidateProfilePage />
                  </RequireRole>
                }
              />
              <Route
                path="/candidate/apply/:jobId"
                element={
                  <RequireRole roles={['CANDIDATE']}>
                    <CandidateApplyPage />
                  </RequireRole>
                }
              />
              <Route
                path="/candidate/applications"
                element={
                  <RequireRole roles={['CANDIDATE']}>
                    <CandidateApplicationsPage />
                  </RequireRole>
                }
              />
              <Route
                path="/candidate/applications/:id"
                element={
                  <RequireRole roles={['CANDIDATE']}>
                    <CandidateApplicationDetailPage />
                  </RequireRole>
                }
              />

              {/* HR */}
              <Route
                path="/hr"
                element={
                  <RequireRole roles={['HR', 'ADMIN']}>
                    <HrDashboardPage />
                  </RequireRole>
                }
              />
              <Route
                path="/hr/jobs"
                element={
                  <RequireRole roles={['HR', 'ADMIN']}>
                    <HrJobsPage />
                  </RequireRole>
                }
              />
              <Route
                path="/hr/jobs/new"
                element={
                  <RequireRole roles={['HR', 'ADMIN']}>
                    <HrJobEditorPage />
                  </RequireRole>
                }
              />
              <Route
                path="/hr/jobs/:id"
                element={
                  <RequireRole roles={['HR', 'ADMIN']}>
                    <HrJobEditorPage />
                  </RequireRole>
                }
              />
              <Route
                path="/hr/pipeline"
                element={
                  <RequireRole roles={['HR', 'ADMIN']}>
                    <HrPipelinePage />
                  </RequireRole>
                }
              />
              <Route
                path="/hr/candidates"
                element={
                  <RequireRole roles={['HR', 'ADMIN']}>
                    <HrCandidatesPage />
                  </RequireRole>
                }
              />
              <Route
                path="/hr/applications/:id"
                element={
                  <RequireRole roles={['HR', 'ADMIN']}>
                    <HrApplicationDetailPage />
                  </RequireRole>
                }
              />

              {/* Admin */}
              <Route
                path="/admin"
                element={
                  <RequireRole roles={['ADMIN']}>
                    <AdminDashboardPage />
                  </RequireRole>
                }
              />

              {import.meta.env.DEV && <Route path="/styleguide" element={<StyleguidePage />} />}

              <Route path="/403" element={<ForbiddenPage />} />
              <Route path="/404" element={<NotFoundPage />} />
              <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </BrowserRouter>
        </AuthProvider>
      </ToastProvider>
    </QueryClientProvider>
  );
}
