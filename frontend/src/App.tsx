import React, { Component, Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { RoleCode } from '@ats/shared';
import { ErrorState, Skeleton, ToastProvider } from './components/ui';
import { AuthProvider, useAuth } from './context/AuthContext';
import { LanguageProvider } from './context/LanguageContext';
import { AccessibilityProvider } from './context/AccessibilityContext';
import { RuntimeProvider } from './context/RuntimeContext';
import { ThemeProvider } from './context/ThemeContext';
import { GlobalStatusBanners } from './components/layout/GlobalStatusBanners';
import { KeyboardShortcutsDialog } from './components/layout/KeyboardShortcutsDialog';

const AccessibilityPage = lazy(() =>
  import('./pages/AccessibilityPage').then((m) => ({ default: m.AccessibilityPage })),
);
const AdminActivityPage = lazy(() =>
  import('./pages/AdminActivityPage').then((m) => ({ default: m.AdminActivityPage })),
);
const AdminCompanyPage = lazy(() =>
  import('./pages/AdminCompanyPage').then((m) => ({ default: m.AdminCompanyPage })),
);
const AdminDashboardPage = lazy(() =>
  import('./pages/AdminDashboardPage').then((m) => ({ default: m.AdminDashboardPage })),
);
const AdminNotificationsPage = lazy(() =>
  import('./pages/AdminNotificationsPage').then((m) => ({ default: m.AdminNotificationsPage })),
);
const AdminUsersPage = lazy(() =>
  import('./pages/AdminUsersPage').then((m) => ({ default: m.AdminUsersPage })),
);
const CandidateApplicationDetailPage = lazy(() =>
  import('./pages/CandidateApplicationDetailPage').then((m) => ({
    default: m.CandidateApplicationDetailPage,
  })),
);
const CandidateApplicationsPage = lazy(() =>
  import('./pages/CandidateApplicationsPage').then((m) => ({ default: m.CandidateApplicationsPage })),
);
const CandidateAssessmentsPage = lazy(() =>
  import('./pages/CandidateAssessmentsPage').then((m) => ({ default: m.CandidateAssessmentsPage })),
);
const CandidateApplyPage = lazy(() =>
  import('./pages/CandidateApplyPage').then((m) => ({ default: m.CandidateApplyPage })),
);
const CandidateCareerPage = lazy(() =>
  import('./pages/CandidateCareerPage').then((m) => ({ default: m.CandidateCareerPage })),
);
const CandidateDashboardPage = lazy(() =>
  import('./pages/CandidateDashboardPage').then((m) => ({ default: m.CandidateDashboardPage })),
);
const CandidateInterviewsPage = lazy(() =>
  import('./pages/CandidateInterviewsPage').then((m) => ({ default: m.CandidateInterviewsPage })),
);
const CandidateOfferPage = lazy(() =>
  import('./pages/CandidateOfferPage').then((m) => ({ default: m.CandidateOfferPage })),
);
const CandidateOnboardingPage = lazy(() =>
  import('./pages/CandidateOnboardingPage').then((m) => ({ default: m.CandidateOnboardingPage })),
);
const CandidatePracticePage = lazy(() =>
  import('./pages/CandidatePracticePage').then((m) => ({ default: m.CandidatePracticePage })),
);
const CandidateProfilePage = lazy(() =>
  import('./pages/CandidateProfilePage').then((m) => ({ default: m.CandidateProfilePage })),
);
const CandidateReferralsPage = lazy(() =>
  import('./pages/CandidateReferralsPage').then((m) => ({ default: m.CandidateReferralsPage })),
);
const CandidateSavedJobsPage = lazy(() =>
  import('./pages/CandidateSavedJobsPage').then((m) => ({ default: m.CandidateSavedJobsPage })),
);
const ChangePasswordPage = lazy(() =>
  import('./pages/ChangePasswordPage').then((m) => ({ default: m.ChangePasswordPage })),
);
const ForbiddenPage = lazy(() =>
  import('./pages/ErrorPages').then((m) => ({ default: m.ForbiddenPage })),
);
const NotFoundPage = lazy(() =>
  import('./pages/ErrorPages').then((m) => ({ default: m.NotFoundPage })),
);
const ForgotPasswordPage = lazy(() =>
  import('./pages/ForgotPasswordPage').then((m) => ({ default: m.ForgotPasswordPage })),
);
const HrApplicationDetailPage = lazy(() =>
  import('./pages/HrApplicationDetailPage').then((m) => ({ default: m.HrApplicationDetailPage })),
);
const HrAssessmentsPage = lazy(() =>
  import('./pages/HrAssessmentsPage').then((m) => ({ default: m.HrAssessmentsPage })),
);
const HrAnalyticsPage = lazy(() =>
  import('./pages/HrAnalyticsPage').then((m) => ({ default: m.HrAnalyticsPage })),
);
const HrCandidatesPage = lazy(() =>
  import('./pages/HrCandidatesPage').then((m) => ({ default: m.HrCandidatesPage })),
);
const HrDashboardPage = lazy(() =>
  import('./pages/HrDashboardPage').then((m) => ({ default: m.HrDashboardPage })),
);
const HrInterviewsPage = lazy(() =>
  import('./pages/HrInterviewsPage').then((m) => ({ default: m.HrInterviewsPage })),
);
const HrJobEditorPage = lazy(() =>
  import('./pages/HrJobEditorPage').then((m) => ({ default: m.HrJobEditorPage })),
);
const HrJobsPage = lazy(() =>
  import('./pages/HrJobsPage').then((m) => ({ default: m.HrJobsPage })),
);
const HrMessageTemplatesPage = lazy(() =>
  import('./pages/HrMessageTemplatesPage').then((m) => ({ default: m.HrMessageTemplatesPage })),
);
const HrOfferTemplatesPage = lazy(() =>
  import('./pages/HrOfferTemplatesPage').then((m) => ({ default: m.HrOfferTemplatesPage })),
);
const HrOffersPage = lazy(() =>
  import('./pages/HrOffersPage').then((m) => ({ default: m.HrOffersPage })),
);
const HrOnboardingPage = lazy(() =>
  import('./pages/HrOnboardingPage').then((m) => ({ default: m.HrOnboardingPage })),
);
const HrPipelinePage = lazy(() =>
  import('./pages/HrPipelinePage').then((m) => ({ default: m.HrPipelinePage })),
);
const LoginPage = lazy(() => import('./pages/LoginPage').then((m) => ({ default: m.LoginPage })));
const NotificationsPage = lazy(() =>
  import('./pages/NotificationsPage').then((m) => ({ default: m.NotificationsPage })),
);
const PublicApiDocsPage = lazy(() =>
  import('./pages/PublicApiDocsPage').then((m) => ({ default: m.PublicApiDocsPage })),
);
const PublicHomePage = lazy(() =>
  import('./pages/PublicHomePage').then((m) => ({ default: m.PublicHomePage })),
);
const PublicJobDetailPage = lazy(() =>
  import('./pages/PublicJobDetailPage').then((m) => ({ default: m.PublicJobDetailPage })),
);
const PublicJobsPage = lazy(() =>
  import('./pages/PublicJobsPage').then((m) => ({ default: m.PublicJobsPage })),
);
const PublicReferencePage = lazy(() =>
  import('./pages/PublicReferencePage').then((m) => ({ default: m.PublicReferencePage })),
);
const PrivacyNoticePage = lazy(() =>
  import('./pages/PrivacyNoticePage').then((m) => ({ default: m.PrivacyNoticePage })),
);
const RegisterPage = lazy(() =>
  import('./pages/RegisterPage').then((m) => ({ default: m.RegisterPage })),
);
const ResetPasswordPage = lazy(() =>
  import('./pages/ResetPasswordPage').then((m) => ({ default: m.ResetPasswordPage })),
);
const StyleguidePage = lazy(() =>
  import('./pages/StyleguidePage').then((m) => ({ default: m.StyleguidePage })),
);
const VerifyEmailPage = lazy(() =>
  import('./pages/VerifyEmailPage').then((m) => ({ default: m.VerifyEmailPage })),
);

function RouteLoadingFallback() {
  return (
    <div
      role="status"
      aria-label="Loading page"
      className="mx-auto max-w-[1100px] space-y-4 p-6"
    >
      <Skeleton className="h-10 w-64" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Skeleton className="h-28" />
        <Skeleton className="h-28" />
        <Skeleton className="h-28" />
        <Skeleton className="h-28" />
      </div>
      <Skeleton className="h-64 w-full" />
    </div>
  );
}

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
  const { user, isLoading, isError, retryAuth } = useAuth();

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--color-canvas)] text-[14px] text-[var(--color-text-muted)]">
        Loading workspace...
      </div>
    );
  }

  if (isError && !user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--color-canvas)] p-6">
        <div className="w-full max-w-[460px]">
          <ErrorState
            message="Could not reach the server. It may still be waking up."
            onRetry={retryAuth}
          />
        </div>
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
  const { user, isLoading, isError, retryAuth } = useAuth();
  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--color-canvas)] text-[14px] text-[var(--color-text-muted)]">
        Loading...
      </div>
    );
  }
  if (isError && !user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--color-canvas)] p-6">
        <div className="w-full max-w-[460px]">
          <ErrorState
            message="Could not reach the server. It may still be waking up."
            onRetry={retryAuth}
          />
        </div>
      </div>
    );
  }
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  return <>{children}</>;
}

class AppErrorBoundary extends Component<
  { children: React.ReactNode },
  { hasError: boolean }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): { hasError: boolean } {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[var(--color-canvas)] p-6">
          <div className="w-full max-w-[460px]">
            <ErrorState
              message="Could not load this view. Please retry."
              onRetry={() => window.location.reload()}
            />
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <RuntimeProvider>
          <AuthProvider>
            <LanguageProvider>
              <ThemeProvider>
                <AccessibilityProvider>
                <BrowserRouter>
                  <GlobalStatusBanners />
                  <KeyboardShortcutsDialog />
                <AppErrorBoundary>
                  <Suspense fallback={<RouteLoadingFallback />}>
                    <Routes>
                <Route path="/" element={<PublicHomePage />} />
                <Route path="/jobs" element={<PublicJobsPage />} />
                <Route path="/jobs/:slug" element={<PublicJobDetailPage />} />
                <Route path="/privacy" element={<PrivacyNoticePage />} />
                <Route path="/reference/:token" element={<PublicReferencePage />} />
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
                  path="/accessibility"
                  element={
                    <RequireAuth>
                      <AccessibilityPage />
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
                  path="/candidate/referrals"
                  element={
                    <RequireRole roles={['CANDIDATE']}>
                      <CandidateReferralsPage />
                    </RequireRole>
                  }
                />
                <Route
                  path="/candidate/assessments"
                  element={
                    <RequireRole roles={['CANDIDATE']}>
                      <CandidateAssessmentsPage />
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
                path="/hr/assessments"
                element={
                  <RequireRole roles={['HR', 'ADMIN']}>
                    <HrAssessmentsPage />
                  </RequireRole>
                }
              />
              <Route
                path="/hr/api-docs"
                element={
                  <RequireRole roles={['HR', 'ADMIN']}>
                    <PublicApiDocsPage />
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
                path="/hr/message-templates"
                element={
                  <RequireRole roles={['HR', 'ADMIN']}>
                    <HrMessageTemplatesPage />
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
              <Route
                path="/hr/api-docs"
                element={
                  <RequireRole roles={['HR', 'ADMIN']}>
                    <PublicApiDocsPage />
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
                path="/admin/api-docs"
                element={
                  <RequireRole roles={['ADMIN']}>
                    <PublicApiDocsPage />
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
                  </Suspense>
                </AppErrorBoundary>
              </BrowserRouter>
                </AccessibilityProvider>
              </ThemeProvider>
            </LanguageProvider>
          </AuthProvider>
        </RuntimeProvider>
      </ToastProvider>
    </QueryClientProvider>
  );
}
