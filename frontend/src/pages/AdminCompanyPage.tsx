import React, { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { StaffShell } from '../components/layout/AppShell';
import { Button, ErrorState, Input, Skeleton, useToast } from '../components/ui';
import { ApiClientError, apiRequest } from '../lib/api';

interface CompanyData {
  id: string;
  name: string;
  slug: string;
  timeZone: string;
  currency: string;
}

export function AdminCompanyPage() {
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  const [name, setName] = useState('');
  const [timeZone, setTimeZone] = useState('');
  const [currency, setCurrency] = useState('');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['admin', 'company'],
    queryFn: () => apiRequest<{ company: CompanyData }>('/api/admin/company'),
  });

  useEffect(() => {
    if (data?.company) {
      setName(data.company.name);
      setTimeZone(data.company.timeZone);
      setCurrency(data.company.currency);
    }
  }, [data]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSaving(true);
    try {
      await apiRequest('/api/admin/company', {
        method: 'PATCH',
        body: JSON.stringify({ name, timeZone, currency }),
      });
      await queryClient.invalidateQueries({ queryKey: ['admin', 'company'] });
      await queryClient.invalidateQueries({ queryKey: ['auth', 'me'] });
      showToast('Company settings updated');
    } catch (err) {
      setErrorMsg(err instanceof ApiClientError ? err.message : 'Could not update settings.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <StaffShell title="Company settings">
      {isLoading && <Skeleton className="h-64 max-w-[640px]" />}
      {isError && (
        <ErrorState message="Could not load company settings." onRetry={() => refetch()} />
      )}
      {data && (
        <form
          onSubmit={handleSave}
          className="max-w-[640px] space-y-4 rounded-[8px] border border-[var(--color-border)] bg-[var(--color-surface)] p-6"
        >
          {errorMsg && <ErrorState message={errorMsg} />}
          <Input label="Company name" value={name} onChange={(e) => setName(e.target.value)} />
          <Input
            label="Time zone"
            hint="Used for analytics date ranges (e.g. Asia/Kolkata)"
            value={timeZone}
            onChange={(e) => setTimeZone(e.target.value)}
          />
          <Input
            label="Default currency"
            hint="3-letter ISO currency code (e.g. INR, USD)"
            value={currency}
            onChange={(e) => setCurrency(e.target.value)}
          />
          <Button type="submit" variant="primary" loading={saving} loadingText="Saving...">
            Save settings
          </Button>
        </form>
      )}
    </StaffShell>
  );
}
