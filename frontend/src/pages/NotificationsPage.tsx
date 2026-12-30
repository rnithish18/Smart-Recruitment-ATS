import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, CheckCheck, Lock, Mail, SlidersHorizontal } from 'lucide-react';
import { Link } from 'react-router-dom';
import type {
  InAppNotificationPreferenceCategory,
  NotificationEventType,
  PaginatedResponse,
} from '@ats/shared';
import { CandidateShell, StaffShell } from '../components/layout/AppShell';
import {
  Badge,
  Button,
  EmptyState,
  ErrorState,
  TableSkeleton,
  useToast,
} from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { useRuntimeConfig } from '../context/RuntimeContext';
import type { TranslationKey } from '../i18n/translations';
import { ApiClientError, apiRequest } from '../lib/api';

interface InAppNotificationItem {
  id: string;
  kind: string;
  title: string;
  body: string;
  linkUrl: string | null;
  readAt: string | null;
  createdAt: string;
}

interface NotificationPreferenceRow {
  eventType: NotificationEventType;
  label: string;
  description: string;
  enabled: boolean;
}

interface InAppNotificationPreferenceRow {
  category: InAppNotificationPreferenceCategory;
  label: string;
  description: string;
  locked: boolean;
  enabled: boolean;
}

export function NotificationsPage() {
  const { user } = useAuth();
  const { t } = useLanguage();
  const { mailMode } = useRuntimeConfig();
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const [page, setPage] = useState(1);
  const [verifyNotice, setVerifyNotice] = useState<string | null>(null);

  const listQuery = useQuery({
    queryKey: ['notifications', 'page', page],
    queryFn: () =>
      apiRequest<PaginatedResponse<InAppNotificationItem> & { unreadCount: number }>(
        `/api/notifications?page=${page}&pageSize=15`,
      ),
  });

  const inAppPrefsQuery = useQuery({
    queryKey: ['me', 'in-app-notification-preferences'],
    queryFn: () =>
      apiRequest<{ data: InAppNotificationPreferenceRow[] }>(
        '/api/me/in-app-notification-preferences',
      ),
  });

  const prefsQuery = useQuery({
    queryKey: ['me', 'notification-preferences'],
    queryFn: () =>
      apiRequest<{ data: NotificationPreferenceRow[] }>('/api/me/notification-preferences'),
  });

  const markReadMutation = useMutation({
    mutationFn: (id: string) =>
      apiRequest(`/api/notifications/${id}/read`, { method: 'PATCH' }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['notifications'] });
      await queryClient.invalidateQueries({ queryKey: ['in-app-notifications'] });
    },
  });

  const markAllMutation = useMutation({
    mutationFn: () =>
      apiRequest<{ markedCount: number }>('/api/notifications/read-all', { method: 'POST' }),
    onSuccess: async (res) => {
      showToast(
        res.markedCount > 0
          ? `Marked ${res.markedCount} notification${res.markedCount === 1 ? '' : 's'} as read`
          : 'All notifications are already read',
      );
      await queryClient.invalidateQueries({ queryKey: ['notifications'] });
      await queryClient.invalidateQueries({ queryKey: ['in-app-notifications'] });
    },
  });

  const savePrefsMutation = useMutation({
    mutationFn: (next: Array<{ eventType: NotificationEventType; enabled: boolean }>) =>
      apiRequest<{ data: NotificationPreferenceRow[] }>('/api/me/notification-preferences', {
        method: 'PUT',
        body: JSON.stringify({ preferences: next }),
      }),
    onSuccess: async () => {
      showToast(t('notifications.emailSaved'));
      await queryClient.invalidateQueries({ queryKey: ['me', 'notification-preferences'] });
    },
    onError: (err) => {
      showToast(
        err instanceof ApiClientError ? err.message : 'Could not update preferences.',
        'error',
      );
    },
  });

  const saveInAppPrefsMutation = useMutation({
    mutationFn: (
      next: Array<{ category: InAppNotificationPreferenceCategory; enabled: boolean }>,
    ) =>
      apiRequest<{ data: InAppNotificationPreferenceRow[] }>(
        '/api/me/in-app-notification-preferences',
        {
          method: 'PUT',
          body: JSON.stringify({ preferences: next }),
        },
      ),
    onSuccess: async () => {
      showToast(t('notifications.inAppSaved'));
      await queryClient.invalidateQueries({ queryKey: ['me', 'in-app-notification-preferences'] });
    },
    onError: (err) => {
      showToast(
        err instanceof ApiClientError ? err.message : 'Could not update preferences.',
        'error',
      );
    },
  });

  const requestVerifyMutation = useMutation({
    mutationFn: () =>
      apiRequest<{
        alreadyVerified: boolean;
        simulated: boolean;
        statusLabel: string;
        message: string;
      }>('/api/auth/verify-email/request', { method: 'POST' }),
    onSuccess: (res) => {
      setVerifyNotice(`${res.message} (${res.statusLabel})`);
      showToast(res.alreadyVerified ? 'Email is already verified' : 'Verification request recorded');
    },
    onError: (err) => {
      showToast(err instanceof ApiClientError ? err.message : 'Request failed.', 'error');
    },
  });

  const handleTogglePref = (targetType: NotificationEventType) => {
    const current = prefsQuery.data?.data ?? [];
    const updated = current.map((row) => ({
      eventType: row.eventType,
      enabled: row.eventType === targetType ? !row.enabled : row.enabled,
    }));
    savePrefsMutation.mutate(updated);
  };

  const handleToggleInAppPref = (targetCategory: InAppNotificationPreferenceCategory) => {
    const current = inAppPrefsQuery.data?.data ?? [];
    const target = current.find((row) => row.category === targetCategory);
    if (!target || target.locked) return;
    const updated = current.map((row) => ({
      category: row.category,
      enabled: row.locked ? true : row.category === targetCategory ? !row.enabled : row.enabled,
    }));
    saveInAppPrefsMutation.mutate(updated);
  };

  const unreadCount = listQuery.data?.unreadCount ?? 0;
  const items = listQuery.data?.data ?? [];
  const totalPages = Math.max(1, Math.ceil((listQuery.data?.total ?? 0) / 15));
  const inAppPrefs = inAppPrefsQuery.data?.data ?? [];
  const prefs = prefsQuery.data?.data ?? [];

  const Shell = user?.role === 'CANDIDATE' ? CandidateShell : StaffShell;

  return (
    <Shell
      title={t('notifications.title')}
      primaryAction={
        unreadCount > 0 ? (
          <Button
            variant="secondary"
            size="sm"
            loading={markAllMutation.isPending}
            onClick={() => markAllMutation.mutate()}
          >
            <CheckCheck className="h-4 w-4" />
            {t('notifications.markAll')} ({unreadCount})
          </Button>
        ) : undefined
      }
    >
      <div className="space-y-6">
        {user && !user.emailVerified && (
          <section className="saas-card flex flex-wrap items-center justify-between gap-3 border-[var(--color-warning)]/40 bg-[var(--color-warning-soft)]/50 px-5 py-4">
            <div className="space-y-0.5">
              <div className="flex items-center gap-2">
                <Badge tone="warning">Email verification: Pending</Badge>
                <span className="text-[12px] text-[var(--color-text-muted)]">
                  {mailMode === 'simulated'
                    ? 'Simulated mode (not emailed externally)'
                    : 'Delivered via configured SMTP'}
                </span>
              </div>
              <p className="text-[13px] text-[var(--color-text)]">
                Verify your account address ({user.email}) so verification status is confirmed across exports and account security.
              </p>
              {verifyNotice && (
                <p className="text-[12px] font-medium text-[var(--color-info)]">{verifyNotice}</p>
              )}
            </div>
            <Button
              variant="secondary"
              size="sm"
              loading={requestVerifyMutation.isPending}
              onClick={() => requestVerifyMutation.mutate()}
            >
              Send verification email
            </Button>
          </section>
        )}

        <div className="grid gap-6 lg:grid-cols-[1.45fr_1fr]">
          {/* In-app updates */}
          <section className="saas-card p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Bell className="h-4 w-4 text-[var(--color-primary)]" />
                <h2 className="text-[16px] font-semibold text-[var(--color-text)]">
                  {t('notifications.recentTitle')}
                </h2>
              </div>
              <span className="text-[12px] text-[var(--color-text-muted)] tabular-nums">
                {unreadCount} {t('notifications.unreadSuffix')}
              </span>
            </div>

            {listQuery.isLoading && <TableSkeleton rows={4} />}
            {listQuery.isError && (
              <ErrorState
                message={t('notifications.loadError')}
                onRetry={() => listQuery.refetch()}
              />
            )}
            {listQuery.data && items.length === 0 && (
              <EmptyState
                illustration="clipboard"
                message={t('notifications.emptyBody')}
              />
            )}

            {items.length > 0 && (
              <div className="space-y-2.5">
                {items.map((item) => {
                  const isUnread = !item.readAt;
                  return (
                    <div
                      key={item.id}
                      className={`rounded-[12px] border p-3.5 transition-colors ${
                        isUnread
                          ? 'border-[var(--color-primary)]/40 bg-[var(--color-accent-soft)]/35'
                          : 'border-[var(--color-border)] bg-[var(--color-canvas)]/50'
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-[14px] font-semibold text-[var(--color-text)]">
                              {item.title}
                            </p>
                            <Badge tone={isUnread ? 'accent' : 'neutral'}>
                              {isUnread ? 'Unread' : 'Read'}
                            </Badge>
                          </div>
                          <p className="text-[13px] text-[var(--color-text-muted)]">{item.body}</p>
                          <p className="text-[11px] text-[var(--color-text-muted)] tabular-nums">
                            {new Date(item.createdAt).toLocaleString('en-IN')}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          {item.linkUrl && (
                            <Link
                              to={item.linkUrl}
                              className="inline-flex min-h-[34px] items-center rounded-[8px] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-[12px] font-medium text-[var(--color-text)] hover:bg-[var(--color-sunken)]"
                            >
                              View
                            </Link>
                          )}
                          {isUnread && (
                            <Button
                              variant="quiet"
                              size="sm"
                              onClick={() => markReadMutation.mutate(item.id)}
                            >
                              Mark as read
                            </Button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {totalPages > 1 && (
              <div className="flex items-center justify-between border-t border-[var(--color-border)] pt-3 text-[13px]">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  Previous
                </Button>
                <span className="text-[var(--color-text-muted)] tabular-nums">
                  Page {page} of {totalPages}
                </span>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </Button>
              </div>
            )}
          </section>

          <div className="space-y-6">
            {/* In-app notification preferences */}
            <section
              aria-labelledby="in-app-prefs-heading"
              className="saas-card p-5 space-y-4"
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <SlidersHorizontal className="h-4 w-4 text-[var(--color-primary)]" />
                  <h2
                    id="in-app-prefs-heading"
                    className="text-[16px] font-semibold text-[var(--color-text)]"
                  >
                    {t('notifications.inAppTitle')}
                  </h2>
                </div>
                <p className="text-[12px] text-[var(--color-text-muted)]">
                  {t('notifications.inAppSubtitle')}
                </p>
              </div>

              {inAppPrefsQuery.isLoading && <TableSkeleton rows={5} />}
              {inAppPrefsQuery.isError && (
                <ErrorState
                  message={t('notifications.inAppError')}
                  onRetry={() => inAppPrefsQuery.refetch()}
                />
              )}
              {inAppPrefs.length > 0 && (
                <div className="divide-y divide-[var(--color-border)]">
                  {inAppPrefs.map((pref) => {
                    const labelKey =
                      `notifications.category.${pref.category}.label` as TranslationKey;
                    const descKey =
                      `notifications.category.${pref.category}.desc` as TranslationKey;
                    const labelText = t(labelKey) || pref.label;
                    const descText = t(descKey) || pref.description;
                    const descId = `in-app-pref-desc-${pref.category}`;

                    return (
                      <div
                        key={pref.category}
                        className="flex items-center justify-between gap-3 py-3 first:pt-1 last:pb-1"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-[13px] font-medium text-[var(--color-text)]">
                              {labelText}
                            </p>
                            {pref.locked && (
                              <Badge tone="info">
                                <Lock className="mr-1 inline h-3 w-3" aria-hidden="true" />
                                {t('notifications.alwaysOn')}
                              </Badge>
                            )}
                          </div>
                          <p id={descId} className="text-[12px] text-[var(--color-text-muted)]">
                            {descText}
                          </p>
                        </div>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={pref.locked ? true : pref.enabled}
                          aria-label={labelText}
                          aria-describedby={descId}
                          disabled={pref.locked || saveInAppPrefsMutation.isPending}
                          onClick={() => handleToggleInAppPref(pref.category)}
                          className="inline-flex min-h-[44px] sm:min-h-[36px] shrink-0 items-center justify-center rounded-[10px] px-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-focus)] disabled:cursor-not-allowed"
                        >
                          <span
                            className={`relative inline-flex h-6 w-11 items-center rounded-full border transition-colors ${
                              pref.locked
                                ? 'border-[var(--color-primary-solid)] bg-[var(--color-primary-solid)] opacity-80'
                                : pref.enabled
                                  ? 'border-[var(--color-primary-solid)] bg-[var(--color-primary-solid)]'
                                  : 'border-[var(--color-input-border)] bg-[var(--color-sunken)]'
                            }`}
                          >
                            <span
                              className={`inline-block h-4 w-4 rounded-full bg-white transition-transform ${
                                pref.locked || pref.enabled ? 'translate-x-5' : 'translate-x-1'
                              }`}
                            />
                          </span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Email notification preferences */}
            <section className="saas-card p-5 space-y-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <Mail className="h-4 w-4 text-[var(--color-violet)]" />
                  <h2 className="text-[16px] font-semibold text-[var(--color-text)]">
                    {t('notifications.emailTitle')}
                  </h2>
                </div>
                <p className="text-[12px] text-[var(--color-text-muted)]">
                  {mailMode === 'simulated'
                    ? t('notifications.emailSimNote')
                    : t('notifications.emailLiveNote')}
                </p>
              </div>

              {prefsQuery.isLoading && <TableSkeleton rows={5} />}
              {prefsQuery.isError && (
                <ErrorState
                  message={t('notifications.emailError')}
                  onRetry={() => prefsQuery.refetch()}
                />
              )}
              {prefs.length > 0 && (
                <div className="divide-y divide-[var(--color-border)]">
                  {prefs.map((pref) => (
                    <div
                      key={pref.eventType}
                      className="flex items-center justify-between gap-3 py-3 first:pt-1 last:pb-1"
                    >
                      <div className="min-w-0">
                        <p className="text-[13px] font-medium text-[var(--color-text)]">
                          {pref.label}
                        </p>
                        <p className="text-[12px] text-[var(--color-text-muted)]">
                          {pref.description}
                        </p>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={pref.enabled}
                        aria-label={pref.label}
                        disabled={savePrefsMutation.isPending}
                        onClick={() => handleTogglePref(pref.eventType)}
                        className="inline-flex min-h-[44px] sm:min-h-[36px] shrink-0 cursor-pointer items-center justify-center rounded-[10px] px-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-focus)] disabled:cursor-not-allowed"
                      >
                        <span
                          className={`relative inline-flex h-6 w-11 items-center rounded-full border transition-colors ${
                            pref.enabled
                              ? 'border-[var(--color-primary-solid)] bg-[var(--color-primary-solid)]'
                              : 'border-[var(--color-input-border)] bg-[var(--color-sunken)]'
                          }`}
                        >
                          <span
                            className={`inline-block h-4 w-4 rounded-full bg-white transition-transform ${
                              pref.enabled ? 'translate-x-5' : 'translate-x-1'
                            }`}
                          />
                        </span>
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </div>
      </div>
    </Shell>
  );
}
