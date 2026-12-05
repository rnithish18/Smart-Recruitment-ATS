import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { StaffShell } from '../components/layout/AppShell';
import {
  Badge,
  Button,
  Dialog,
  ErrorState,
  Input,
  Pagination,
  Select,
  Table,
  TableSkeleton,
  useToast,
} from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { ApiClientError, apiRequest } from '../lib/api';

interface StaffUserRow {
  id: string;
  email: string;
  fullName: string;
  roleCode: 'ADMIN' | 'HR';
  isActive: boolean;
  mustChangePassword: boolean;
  lastLoginAt: string | null;
}

export function AdminUsersPage() {
  const { user: currentUser } = useAuth();
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  const [createOpen, setCreateOpen] = useState(false);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [roleCode, setRoleCode] = useState<'ADMIN' | 'HR'>('HR');
  const [tempCreds, setTempCreds] = useState<{ email: string; password: string } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const pageSize = 20;

  const usersQuery = useQuery({
    queryKey: ['admin', 'users'],
    queryFn: () => apiRequest<{ data: StaffUserRow[] }>('/api/admin/users'),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      apiRequest<{ user: StaffUserRow; temporaryPassword: string }>('/api/admin/users', {
        method: 'POST',
        body: JSON.stringify({ fullName, email, roleCode }),
      }),
    onSuccess: async (res) => {
      setErrorMsg(null);
      setCreateOpen(false);
      setFullName('');
      setEmail('');
      setTempCreds({ email: res.user.email, password: res.temporaryPassword });
      await queryClient.invalidateQueries({ queryKey: ['admin', 'users'] });
      await queryClient.invalidateQueries({ queryKey: ['admin', 'overview'] });
    },
    onError: (err) => {
      setErrorMsg(err instanceof ApiClientError ? err.message : 'Could not create user.');
    },
  });

  const updateMutation = useMutation({
    mutationFn: (vars: { id: string; roleCode?: 'ADMIN' | 'HR'; isActive?: boolean }) =>
      apiRequest(`/api/admin/users/${vars.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          ...(vars.roleCode ? { roleCode: vars.roleCode } : {}),
          ...(vars.isActive !== undefined ? { isActive: vars.isActive } : {}),
        }),
      }),
    onSuccess: async () => {
      setErrorMsg(null);
      showToast('User updated');
      await queryClient.invalidateQueries({ queryKey: ['admin', 'users'] });
      await queryClient.invalidateQueries({ queryKey: ['admin', 'overview'] });
    },
    onError: (err) => {
      setErrorMsg(err instanceof ApiClientError ? err.message : 'Could not update user.');
    },
  });

  return (
    <StaffShell
      title="Users and roles"
      fullWidth
      primaryAction={
        <Button
          variant="primary"
          onClick={() => {
            setErrorMsg(null);
            setCreateOpen(true);
          }}
        >
          Create staff user
        </Button>
      }
    >
      <div className="space-y-4">
        {errorMsg && <ErrorState message={errorMsg} />}
        {usersQuery.isLoading && <TableSkeleton rows={4} />}
        {usersQuery.isError && (
          <ErrorState message="Could not load users." onRetry={() => usersQuery.refetch()} />
        )}

        {usersQuery.data && (
          <div className="space-y-2">
            <Table
              data={usersQuery.data.data.slice((page - 1) * pageSize, page * pageSize)}
              rowKey={(r) => r.id}
            columns={[
              {
                key: 'fullName',
                header: 'Name',
                render: (r) => (
                  <div>
                    <p className="font-medium">{r.fullName}</p>
                    <p className="text-[12px] text-[var(--color-text-muted)]">{r.email}</p>
                  </div>
                ),
              },
              {
                key: 'role',
                header: 'Role',
                render: (r) => <Badge tone={r.roleCode === 'ADMIN' ? 'accent' : 'info'}>{r.roleCode}</Badge>,
              },
              {
                key: 'status',
                header: 'Status',
                render: (r) => (
                  <div className="flex items-center gap-1.5">
                    <Badge tone={r.isActive ? 'success' : 'danger'}>
                      {r.isActive ? 'Active' : 'Inactive'}
                    </Badge>
                    {r.mustChangePassword && <Badge tone="warning">Temp password</Badge>}
                  </div>
                ),
              },
              {
                key: 'actions',
                header: 'Actions',
                align: 'right',
                render: (r) => {
                  const isSelf = r.id === currentUser?.id;
                  return (
                    <div className="inline-flex items-center gap-2">
                      {!isSelf && (
                        <>
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() =>
                              updateMutation.mutate({
                                id: r.id,
                                roleCode: r.roleCode === 'ADMIN' ? 'HR' : 'ADMIN',
                              })
                            }
                          >
                            {r.roleCode === 'ADMIN' ? 'Make HR' : 'Make Admin'}
                          </Button>
                          <Button
                            variant={r.isActive ? 'danger' : 'secondary'}
                            size="sm"
                            onClick={() =>
                              updateMutation.mutate({
                                id: r.id,
                                isActive: !r.isActive,
                              })
                            }
                          >
                            {r.isActive ? 'Deactivate' : 'Activate'}
                          </Button>
                        </>
                      )}
                      {isSelf && (
                        <span className="text-[12px] text-[var(--color-text-muted)]">Current user</span>
                      )}
                    </div>
                  );
                },
              },
            ]}
          />
          <Pagination
            page={page}
            pageSize={pageSize}
            total={usersQuery.data.data.length}
            onPageChange={setPage}
          />
          </div>
        )}
      </div>

      <Dialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        title="Create staff account"
        description="A one-time temporary password will be shown once and is not emailed."
      >
        <div className="space-y-3">
          {errorMsg && <ErrorState message={errorMsg} />}
          <Input label="Full name" value={fullName} onChange={(e) => setFullName(e.target.value)} />
          <Input
            label="Work email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <Select
            label="Role"
            value={roleCode}
            onValueChange={(v) => setRoleCode(v as 'ADMIN' | 'HR')}
            options={[
              { value: 'HR', label: 'HR Recruiter' },
              { value: 'ADMIN', label: 'Administrator' },
            ]}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="quiet" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              loading={createMutation.isPending}
              onClick={() => createMutation.mutate()}
            >
              Create user
            </Button>
          </div>
        </div>
      </Dialog>

      <Dialog
        open={tempCreds !== null}
        onOpenChange={(o) => !o && setTempCreds(null)}
        title="Temporary password created"
        description="Copy this password now. It cannot be retrieved again after closing this dialog."
      >
        {tempCreds && (
          <div className="space-y-4">
            <div className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-canvas)] p-3.5 text-[13px] space-y-1">
              <p>
                <span className="text-[var(--color-text-muted)]">Email:</span> {tempCreds.email}
              </p>
              <p className="font-mono-id text-[14px]">
                <span className="font-sans text-[13px] text-[var(--color-text-muted)]">
                  Temporary password:{' '}
                </span>
                {tempCreds.password}
              </p>
            </div>
            <div className="flex justify-end">
              <Button variant="primary" onClick={() => setTempCreds(null)}>
                Done
              </Button>
            </div>
          </div>
        )}
      </Dialog>
    </StaffShell>
  );
}
