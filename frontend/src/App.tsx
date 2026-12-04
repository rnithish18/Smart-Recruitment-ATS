import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { RoleCode } from '@ats/shared';
import { ToastProvider } from './components/ui';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { KeyboardShortcutsDialog } from './components/layout/KeyboardShortcutsDialog';
import { AdminActivityPage } from './pages/AdminActivityPage';
import { AdminCompanyPage } from './pages/AdminCompanyPage';
import { AdminDashboardPage } from './pages/AdminDashboardPage';
import { AdminNotificationsPage } from './pages/AdminNotificationsPage';
import { AdminUsersPage } from './pages/AdminUsersPage';
import { CandidateApplicationDetailPage } from './pages/CandidateApplicationDetailPage';
import { CandidateApplicationsPage } from './pages/CandidateApplicationsPage';
import { CandidateApplyPage } from './pages/CandidateApplyPage';
import { CandidateCareerPage } from './pages/CandidateCareerPage';
import { CandidateDashboardPage } from './pages/CandidateDashboardPage';
import { CandidateInterviewsPage } from './pages/CandidateInterviewsPage';
import { CandidateOfferPage } from './pages/CandidateOfferPage';
import { CandidateOnboardingPage } from './pages/CandidateOnboardingPage';
import { CandidatePracticePage } from './pages/CandidatePracticePage';
import { CandidateProfilePage } from './pages/CandidateProfilePage';
import { CandidateSavedJobsPage } from './pages/CandidateSavedJobsPage';
import { ChangePasswordPage } from './pages/ChangePasswordPage';
import { ForbiddenPage, NotFoundPage } from './pages/ErrorPages';
import { ForgotPasswordPage } from './pages/ForgotPasswordPage';
import { HrApplicationDetailPage } from './pages/HrApplicationDetailPage';
import { HrAnalyticsPage } from './pages/HrAnalyticsPage';
import { HrCandidatesPage } from './pages/HrCandidatesPage';
import { HrDashboardPage } from './pages/HrDashboardPage';
import { HrInterviewsPage } from './pages/HrInterviewsPage';
import { HrJobEditorPage } from './pages/HrJobEditorPage';
import { HrJobsPage } from './pages/HrJobsPage';
import { HrOfferTemplatesPage } from './pages/HrOfferTemplatesPage';
import { HrOffersPage } from './pages/HrOffersPage';
import { HrOnboardingPage } from './pages/HrOnboardingPage';
import { HrPipelinePage } from './pages/HrPipelinePage';
import { LoginPage } from './pages/LoginPage';
import { NotificationsPage } from './pages/NotificationsPage';
import { PublicHomePage } from './pages/PublicHomePage';
import { PublicJobDetailPage } from './pages/PublicJobDetailPage';
import { PublicJobsPage } from './pages/PublicJobsPage';
import { RegisterPage } from './pages/RegisterPage';
import { ResetPasswordPage } from './pages/ResetPasswordPage';
import { StyleguidePage } from './pages/StyleguidePage';
import { VerifyEmailPage } from './pages/VerifyEmailPage';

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
          <ThemeProvider>
            <BrowserRouter>
              <KeyboardShortcutsDialog />
              <Routes>
                <Route path="/" element={<PublicHomePage />} />
                <Route path="/jobs" element={<PublicJobsPage />} />
                <Route path="/jobs/:slug" element={<PublicJobDetailPage />} />
                <Route path="/login" element={<LoginPage />} />
                <Route path="/register" element={<RegisterPage />} />
                <Route path="/forgot-password" element={<ForgotPasswordPage />} />
                <Route path="/reset-password" element={<ResetPasswordPage />} />
                <Route path="/verify-email" element={<VerifyEmailPage />} />
                <Route
                  path="/notifications"
                  element={
                    <RequireAuth>
                      <NotificationsPage />
                    </RequireAuth>
                  }
                />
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
              <Route
                path="/candidate/interviews"
                element={
                  <RequireRole roles={['CANDIDATE']}>
                    <CandidateInterviewsPage />
                  </RequireRole>
                }
              />
              <Route
                path="/candidate/offers/:id"
                element={
                  <RequireRole roles={['CANDIDATE']}>
                    <CandidateOfferPage />
                  </RequireRole>
                }
              />
              <Route
                path="/candidate/onboarding"
                element={
                  <RequireRole roles={['CANDIDATE']}>
                    <CandidateOnboardingPage />
                  </RequireRole>
                }
              />
              <Route
                path="/candidate/saved-jobs"
                element={
                  <RequireRole roles={['CANDIDATE']}>
                    <CandidateSavedJobsPage />
                  </RequireRole>
                }
              />
              <Route
                path="/candidate/practice"
                element={
                  <RequireRole roles={['CANDIDATE']}>
                    <CandidatePracticePage />
                  </RequireRole>
                }
              />
              <Route
                path="/candidate/career"
                element={
                  <RequireRole roles={['CANDIDATE']}>
                    <CandidateCareerPage />
                  </RequireRole>
                }
              />
              <Route
                path="/candidate/career-dna"
                element={
                  <RequireRole roles={['CANDIDATE']}>
                    <CandidateCareerPage initialTab="dna" />
                  </RequireRole>
                }
              />
              <Route
                path="/candidate/career-path"
                element={
                  <RequireRole roles={['CANDIDATE']}>
                    <CandidateCareerPage initialTab="path" />
                  </RequireRole>
                }
              />
              <Route
                path="/candidate/cover-letters"
                element={
                  <RequireRole roles={['CANDIDATE']}>
                    <CandidateCareerPage initialTab="cover-letters" />
                  </RequireRole>
                }
              />
              <Route
                path="/candidate/resume-builder"
                element={
                  <RequireRole roles={['CANDIDATE']}>
                    <CandidateCareerPage initialTab="resume-builder" />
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
              <Route
                path="/hr/interviews"
                element={
                  <RequireRole roles={['HR', 'ADMIN']}>
                    <HrInterviewsPage />
                  </RequireRole>
                }
              />
              <Route
                path="/hr/offers"
                element={
                  <RequireRole roles={['HR', 'ADMIN']}>
                    <HrOffersPage />
                  </RequireRole>
                }
              />
              <Route
                path="/hr/offer-templates"
                element={
                  <RequireRole roles={['HR', 'ADMIN']}>
                    <HrOfferTemplatesPage />
                  </RequireRole>
                }
              />
              <Route
                path="/hr/onboarding"
                element={
                  <RequireRole roles={['HR', 'ADMIN']}>
                    <HrOnboardingPage />
                  </RequireRole>
                }
              />
              <Route
                path="/hr/analytics"
                element={
                  <RequireRole roles={['HR', 'ADMIN']}>
                    <HrAnalyticsPage />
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
              <Route
                path="/admin/users"
                element={
                  <RequireRole roles={['ADMIN']}>
                    <AdminUsersPage />
                  </RequireRole>
                }
              />
              <Route
                path="/admin/company"
                element={
                  <RequireRole roles={['ADMIN']}>
                    <AdminCompanyPage />
                  </RequireRole>
                }
              />
              <Route
                path="/admin/activity"
                element={
                  <RequireRole roles={['ADMIN']}>
                    <AdminActivityPage />
                  </RequireRole>
                }
              />
              <Route
                path="/admin/notifications"
                element={
                  <RequireRole roles={['ADMIN']}>
                    <AdminNotificationsPage />
                  </RequireRole>
                }
              />

              {import.meta.env.DEV && <Route path="/styleguide" element={<StyleguidePage />} />}

              <Route path="/403" element={<ForbiddenPage />} />
              <Route path="/404" element={<NotFoundPage />} />
              <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </BrowserRouter>
          </ThemeProvider>
        </AuthProvider>
      </ToastProvider>
    </QueryClientProvider>
  );
}
