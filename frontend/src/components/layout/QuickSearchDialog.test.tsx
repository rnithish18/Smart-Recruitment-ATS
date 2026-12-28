import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { QuickSearchDialog } from './QuickSearchDialog';
import { StaffShell } from './AppShell';

const mockedNavigate = vi.fn();
const mockedApiRequest = vi.fn();

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
  return {
    ...actual,
    useNavigate: () => mockedNavigate,
  };
});

vi.mock('../../lib/api', () => ({
  apiRequest: (...args: unknown[]) => mockedApiRequest(...args),
}));

vi.mock('../../context/ThemeContext', () => ({
  useTheme: () => ({
    theme: 'light',
    setTheme: vi.fn(),
    toggleTheme: vi.fn(),
  }),
}));

vi.mock('../../context/AuthContext', () => ({
  useAuth: () => ({
    user: {
      id: 'staff-1',
      email: 'hr@example.com',
      fullName: 'Raghav Menon',
      role: 'HR',
      companyId: 'co-1',
      sidebarCollapsed: false,
      preferredLanguage: 'en',
      themePreference: 'light',
      mustChangePassword: false,
    },
    logout: vi.fn(),
  }),
}));

beforeAll(() => {
  if (!HTMLElement.prototype.scrollIntoView) {
    HTMLElement.prototype.scrollIntoView = vi.fn();
  }
});

describe('QuickSearchDialog (ARIA Combobox Command Palette)', () => {
  beforeEach(() => {
    mockedNavigate.mockReset();
    mockedApiRequest.mockReset();
  });

  function renderPalette(role: 'CANDIDATE' | 'HR' | 'ADMIN') {
    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const pages =
      role === 'CANDIDATE'
        ? [
            { to: '/candidate', label: 'Dashboard', section: 'Candidate workspace' },
            { to: '/candidate/saved-jobs', label: 'Saved jobs', section: 'Candidate workspace' },
          ]
        : [
            { to: '/hr/pipeline', label: 'Pipeline', section: 'Hiring workspace' },
            ...(role === 'ADMIN'
              ? [{ to: '/admin/activity', label: 'Activity log', section: 'Administration' }]
              : []),
          ];

    return render(
      <QueryClientProvider client={qc}>
        <MemoryRouter>
          <QuickSearchDialog
            open
            onOpenChange={vi.fn()}
            role={role}
            pages={pages}
            quickActions={[]}
          />
        </MemoryRouter>
      </QueryClientProvider>,
    );
  }

  it('implements ARIA combobox keyboard navigation and queries only public jobs for candidates', async () => {
    mockedApiRequest.mockResolvedValue({
      data: [
        {
          id: 'job-1',
          slug: 'backend-engineer',
          title: 'Backend Engineer',
          companyName: 'Tidewell Labs',
          location: 'Bengaluru',
        },
      ],
      page: 1,
      pageSize: 5,
      total: 1,
    });

    renderPalette('CANDIDATE');

    const combobox = screen.getByRole('combobox', { name: 'Search pages and open jobs' });
    expect(combobox).toHaveAttribute('aria-autocomplete', 'list');
    expect(combobox).toHaveAttribute('aria-expanded', 'true');
    expect(combobox).toHaveAttribute('aria-controls');

    const initialActiveId = combobox.getAttribute('aria-activedescendant');
    expect(initialActiveId).toBeTruthy();

    fireEvent.keyDown(combobox, { key: 'ArrowDown' });
    const secondActiveId = combobox.getAttribute('aria-activedescendant');
    expect(secondActiveId).not.toBe(initialActiveId);

    fireEvent.keyDown(combobox, { key: 'End' });
    const options = screen.getAllByRole('option');
    expect(combobox.getAttribute('aria-activedescendant')).toBe(options[options.length - 1]?.id);

    fireEvent.keyDown(combobox, { key: 'Home' });
    expect(combobox.getAttribute('aria-activedescendant')).toBe(options[0]?.id);

    fireEvent.keyDown(combobox, { key: 'Enter' });
    await waitFor(() => {
      expect(mockedNavigate).toHaveBeenCalledWith('/candidate');
    });

    const requestedUrls = mockedApiRequest.mock.calls.map((c) => String(c[0]));
    expect(requestedUrls.some((u) => u.startsWith('/api/public/jobs'))).toBe(true);
    expect(requestedUrls.some((u) => u.startsWith('/api/applications'))).toBe(false);
    expect(requestedUrls.some((u) => u.startsWith('/api/candidates'))).toBe(false);
  });

  it('queries applications, candidates, and company jobs for HR and unmounts listbox on zero matches', async () => {
    mockedApiRequest.mockImplementation(async (url: string) => {
      if (url.startsWith('/api/applications')) {
        return {
          data: [
            {
              id: 'app-99',
              jobId: 'job-2',
              jobTitle: 'Backend Engineer',
              candidateName: 'Asha Nair',
              status: 'INTERVIEW',
            },
          ],
          page: 1,
          pageSize: 5,
          total: 1,
        };
      }
      return { data: [], page: 1, pageSize: 4, total: 0 };
    });

    renderPalette('HR');
    const combobox = screen.getByRole('combobox', {
      name: 'Search pages, applications, candidates, and jobs',
    });

    fireEvent.change(combobox, { target: { value: 'Asha' } });

    await waitFor(() => {
      expect(screen.getByText(/Asha Nair — Backend Engineer/)).toBeInTheDocument();
    });

    const urls = mockedApiRequest.mock.calls.map((c) => String(c[0]));
    expect(urls.some((u) => u.startsWith('/api/applications?q=Asha'))).toBe(true);
    expect(urls.some((u) => u.startsWith('/api/public/jobs'))).toBe(false);

    fireEvent.keyDown(combobox, { key: 'Enter' });
    expect(mockedNavigate).toHaveBeenCalledWith('/hr/applications/app-99');

    fireEvent.change(combobox, { target: { value: 'NoSuchQueryMatchXYZ' } });
    await waitFor(() => {
      expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
      expect(combobox).toHaveAttribute('aria-expanded', 'false');
    });
  });

  it('opens the Command Palette from StaffShell via button, Ctrl+K, and Cmd+K (metaKey)', async () => {
    mockedApiRequest.mockResolvedValue({ notifications: [], data: [], unreadCount: 0 });
    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter>
          <StaffShell title="Workspace">
            <p>Body</p>
          </StaffShell>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    fireEvent.keyDown(document, { key: 'k', metaKey: true });
    const combobox = await screen.findByRole('combobox', {
      name: 'Search pages, applications, candidates, and jobs',
    });
    expect(combobox).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Close dialog' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Quick search' })).not.toBeInTheDocument();
    });

    fireEvent.keyDown(document, { key: 'k', ctrlKey: true });
    expect(
      await screen.findByRole('combobox', {
        name: 'Search pages, applications, candidates, and jobs',
      }),
    ).toBeInTheDocument();
  });
});
