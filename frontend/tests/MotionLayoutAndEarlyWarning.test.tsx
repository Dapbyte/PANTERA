import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AppLayout } from '../src/components/layout/AppLayout';
import { RealtimeSyncProvider } from '../src/context/RealtimeSyncContext';
import { UiFeedbackProvider } from '../src/context/UiFeedbackContext';
import type { User } from '../src/types/api';

const MOCK_PM: User = {
  id_pengguna: 2,
  nama: 'Odd Dellarobia',
  email: 'pm@pantera.local',
  peran: 'ProjectManager',
  status_aktif: true,
};

describe('AppLayout Collapsible Sidebar & Animated Mobile Bottom Bar', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  it('collapses desktop sidebar to icon-only mode and persists collapsed state in localStorage', () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={queryClient}>
        <RealtimeSyncProvider>
          <UiFeedbackProvider>
            <AppLayout
              user={MOCK_PM}
              currentTab="beranda"
              onSelectTab={vi.fn()}
              onLogout={vi.fn()}
            >
              <div>Konten Uji</div>
            </AppLayout>
          </UiFeedbackProvider>
        </RealtimeSyncProvider>
      </QueryClientProvider>
    );

    const closeBtn = screen.getByRole('button', { name: 'Tutup sidebar' });
    fireEvent.click(closeBtn);

    expect(localStorage.getItem('pantera_sidebar_collapsed')).toBe('1');
    expect(screen.getByRole('button', { name: 'Buka sidebar' })).toBeInTheDocument();
    expect(screen.queryByText('Kendala Proyek')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Buka sidebar' }));
    expect(localStorage.getItem('pantera_sidebar_collapsed')).toBe('0');
    expect(screen.getByText('Kendala Proyek')).toBeInTheDocument();
  });

  it('renders white mobile bottom nav with active blue floating circle and switches tabs', () => {
    const onSelectTab = vi.fn();
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={queryClient}>
        <RealtimeSyncProvider>
          <UiFeedbackProvider>
            <AppLayout
              user={MOCK_PM}
              currentTab="beranda"
              onSelectTab={onSelectTab}
              onLogout={vi.fn()}
            >
              <div>Konten Uji</div>
            </AppLayout>
          </UiFeedbackProvider>
        </RealtimeSyncProvider>
      </QueryClientProvider>
    );

    const mobileNav = screen.getByRole('navigation', { name: 'Navigasi bawah mobile' });
    expect(mobileNav.className).toContain('bg-white');
    expect(mobileNav.querySelector('.bg-\\[\\#245EDF\\]')).not.toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Kendala' }));
    expect(onSelectTab).toHaveBeenCalledWith('kendala');
  });
});
