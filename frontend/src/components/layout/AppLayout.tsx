
import { useState, type ReactNode } from 'react';
import { motion } from 'motion/react';
import { PanteraLogo } from '../common/PanteraLogo';
import { startTour } from '../onboarding/startTour';
import { useRealtimeSync } from '../../context/realtimeSyncStore';
import { useUiFeedback } from '../../context/uiFeedbackStore';
import { DESKTOP_BUTTON_SPRING, DESKTOP_SPRING, MOBILE_BAR_SPRING } from '../../lib/motionPresets';
import type { NotificationModule, User, UserRole } from '../../types/api';
import {
  Home,
  Archive,
  ClipboardList,
  Landmark,
  AlertTriangle,
  LogOut,
  BookOpen,
  FolderKanban,
  Users,
  PanelLeftClose,
} from 'lucide-react';

export type ActiveTab =
  | 'beranda'
  | 'proyek'
  | 'arsip'
  | 'termin'
  | 'contact'
  | 'kendala'
  | 'users';

interface AppLayoutProps {
  user: User;
  currentTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  onLogout: () => void;
  children: ReactNode;
}

const roleTitleMap: Record<UserRole, string> = {
  Administrator: 'Administrator',
  Direktur: 'Direktur',
  Keuangan: 'Keuangan',
  ProjectManager: 'Project Manager',
};

function getInitials(nama: string): string {
  const parts = nama.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export const AppLayout = ({
  user,
  currentTab,
  onSelectTab,
  onLogout,
  children,
}: AppLayoutProps) => {
  const SIDEBAR_STORAGE_KEY = 'pantera_sidebar_collapsed';
  // Mengatur kondisi sidebar desktop & mengingatnya saat pindah halaman
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    try {
      return window.localStorage.getItem(SIDEBAR_STORAGE_KEY) !== '1';
    } catch {
      return true;
    }
  });

  const setSidebarCollapsedState = (open: boolean) => {
    setSidebarOpen(open);
    try {
      if (!/\/onboarding\/?$/.test(window.location.pathname)) window.localStorage.setItem(SIDEBAR_STORAGE_KEY, open ? '0' : '1');
    } catch {
      // Abaikan jika storage tidak tersedia
    }
  };

  const role = user.peran;
  const isProjectManager = role === 'ProjectManager';
  const roleTitle = roleTitleMap[role] ?? role;
  const initials = getInitials(user.nama);
  const [hoveredDesktopTab, setHoveredDesktopTab] = useState<ActiveTab | null>(null);
  const { badges } = useRealtimeSync();
  const { confirm } = useUiFeedback();

  const handleRequestLogout = async () => {
    const ok = await confirm({
      title: 'Konfirmasi Keluar',
      message: 'Yakin ingin keluar dari sistem PANTERA?',
      confirmLabel: 'Ya, Keluar',
      cancelLabel: 'Batal',
      variant: 'danger',
    });
    if (ok) {
      onLogout();
    }
  };

  const menuItems: { tab: ActiveTab; label: string; icon: typeof Home; show: boolean }[] = [
    { tab: 'beranda', label: 'Beranda', icon: Home, show: role !== 'Administrator' },
    { tab: 'proyek', label: 'Pemantauan Proyek', icon: FolderKanban, show: role === 'Direktur' },
    {
      tab: 'termin',
      label: 'Keuangan & Termin',
      icon: ClipboardList,
      show: role === 'Keuangan',
    },
    { tab: 'kendala', label: 'Kendala Proyek', icon: AlertTriangle, show: isProjectManager },
    { tab: 'arsip', label: 'Arsip Keuangan', icon: Archive, show: role !== 'Administrator' },
    {
      tab: 'contact',
      label: 'Kredit & Dinas',
      icon: Landmark,
      show: role === 'Keuangan',
    },
    { tab: 'users', label: 'Kelola Akun', icon: Users, show: role === 'Administrator' },
  ];

  const desktopMenu = menuItems.filter((item) => item.show);
  const mobileMenu: { tab: ActiveTab; label: string; icon: typeof Home }[] =
    role === 'Administrator'
      ? [{ tab: 'users', label: 'Akun', icon: Users }]
      : [
          { tab: 'beranda', label: 'Beranda', icon: Home },
          ...(role === 'Direktur'
            ? [{ tab: 'proyek' as ActiveTab, label: 'Proyek', icon: FolderKanban }]
            : role === 'Keuangan'
              ? [{ tab: 'termin' as ActiveTab, label: 'Keuangan', icon: ClipboardList }]
              : [{ tab: 'kendala' as ActiveTab, label: 'Kendala', icon: AlertTriangle }]),
          { tab: 'arsip', label: 'Arsip', icon: Archive },
          ...(role === 'Keuangan'
            ? [{ tab: 'contact' as ActiveTab, label: 'Bank', icon: Landmark }]
            : []),
        ];

  const hasBadge = (tab: ActiveTab) =>
    tab !== currentTab && Boolean(badges[tab as NotificationModule]);

  return (
    <div className="flex min-h-screen flex-col bg-[#F8FAFC] font-sans text-gray-800 md:flex-row">
      {/* ============================= Mobile Header ============================= */}
      <header className="sticky top-0 z-40 bg-[#245EDF] text-white shadow-md md:hidden">
        <div className="flex items-center justify-between gap-3 px-4 py-3">
          <PanteraLogo variant="light" showText className="h-7 w-7" />

          <div className="flex min-w-0 items-center gap-2.5">
            <div className="min-w-0 text-right leading-tight">
              <div className="truncate text-xs font-semibold">{user.nama}</div>
              <div className="truncate text-[10px] text-white/75">{roleTitle}</div>
            </div>
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-xs font-bold text-[#245EDF] shadow ring-2 ring-white/30">
              {initials}
            </div>
            <button
              type="button"
              onClick={() => startTour(user)}
              title="Panduan Penggunaan"
              aria-label="Panduan Penggunaan"
              className="rounded-lg p-1.5 text-white/85 hover:bg-white/20 hover:text-white"
            >
              <BookOpen className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => void handleRequestLogout()}
              title="Keluar Sistem"
              aria-label="Keluar Sistem"
              className="rounded-lg p-1.5 text-white/85 hover:bg-white/20 hover:text-white"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      {/* ============================== Desktop Sidebar ========================== */}
      <motion.aside
        initial={false}
        animate={{ width: sidebarOpen ? 256 : 80 }}
        transition={DESKTOP_SPRING}
        className="hidden shrink-0 flex-col overflow-x-hidden bg-[#245EDF] text-white shadow-xl md:sticky md:top-0 md:flex md:h-screen md:overflow-y-auto scrollbar-thin"
      >
        <div className={sidebarOpen ? 'p-6 pb-2' : 'px-3 py-6'}>
          {/* Logo dan tombol buka/tutup */}
          <div
            className={`mb-7 flex items-center ${
              sidebarOpen ? 'justify-between gap-2' : 'justify-center'
            }`}
          >
            {sidebarOpen ? (
              <>
                <PanteraLogo variant="light" showText className="h-8 w-8" />
                <button
                  type="button"
                  onClick={() => setSidebarCollapsedState(false)}
                  title="Tutup sidebar"
                  aria-label="Tutup sidebar"
                  className="shrink-0 rounded-lg p-2 text-white/85 transition-colors hover:bg-white/20 hover:text-white"
                >
                  <PanelLeftClose className="h-5 w-5" />
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => setSidebarCollapsedState(true)}
                title="Buka sidebar"
                aria-label="Buka sidebar"
                className="flex h-11 w-11 items-center justify-center rounded-xl transition-colors hover:bg-white/20"
              >
                <PanteraLogo variant="light" showText={false} className="h-8 w-8" />
              </button>
            )}
          </div>

          {/* Profil pengguna */}
          <div
            className={`mb-7 flex items-center ${
              sidebarOpen ? 'gap-3 pl-1' : 'justify-center'
            }`}
          >
            <div
              title={sidebarOpen ? undefined : `${user.nama} - ${roleTitle}`}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white text-sm font-bold text-[#245EDF] shadow-sm ring-2 ring-white/30"
            >
              {initials}
            </div>

            {sidebarOpen && (
              <div className="min-w-0 overflow-hidden">
                <div className="truncate text-sm font-semibold tracking-wide text-white">
                  {user.nama}
                </div>
                <div className="truncate text-xs font-normal text-white/75">
                  {roleTitle}
                </div>
              </div>
            )}
          </div>

          {/* Menu navigasi */}
          <nav
            aria-label="Navigasi utama"
            onMouseLeave={() => setHoveredDesktopTab(null)}
            className="space-y-1.5 border-t border-white/15 pt-4"
          >
            {desktopMenu.map((item) => {
              const Icon = item.icon;
              const active = currentTab === item.tab;
              const isHovered = hoveredDesktopTab === item.tab;
              const showBadge = hasBadge(item.tab);

              return (
                <motion.button
                  key={item.tab}
                  data-tour-nav={item.tab}
                  type="button"
                  whileHover={{ x: sidebarOpen ? 6 : 0 }}
                  whileTap={{ scale: 0.97 }}
                  transition={DESKTOP_BUTTON_SPRING}
                  onMouseEnter={() => setHoveredDesktopTab(item.tab)}
                  onClick={() => onSelectTab(item.tab)}
                  title={sidebarOpen ? undefined : item.label}
                  aria-label={item.label}
                  aria-current={active ? 'page' : undefined}
                  className={`relative flex w-full items-center rounded-xl py-2.5 text-sm font-medium transition-colors ${
                    sidebarOpen ? 'justify-between px-4' : 'justify-center px-2'
                  } ${
                    active ? 'font-semibold text-white' : 'text-white/85 hover:text-white'
                  }`}
                >
                  {isHovered && !active && (
                    <motion.span
                      layoutId="desktop-sidebar-hover"
                      transition={DESKTOP_BUTTON_SPRING}
                      aria-hidden="true"
                      className="absolute inset-0 rounded-xl bg-white/15"
                    />
                  )}
                  {active && (
                    <motion.span
                      layoutId="desktop-sidebar-active"
                      transition={DESKTOP_SPRING}
                      aria-hidden="true"
                      className="absolute inset-0 rounded-xl bg-white/22 shadow-inner"
                    />
                  )}
                  <span
                    className={`relative z-10 flex items-center ${
                      sidebarOpen ? 'gap-3.5' : 'justify-center'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    {sidebarOpen && <span className="truncate">{item.label}</span>}
                  </span>

                  {showBadge && (
                    <span
                      aria-label={`Pembaruan baru pada ${item.label}`}
                      className={`relative z-10 h-2.5 w-2.5 shrink-0 rounded-full bg-rose-500 ring-2 ring-white shadow-sm ${
                        sidebarOpen ? '' : 'absolute right-1.5 top-1.5'
                      }`}
                    />
                  )}
                </motion.button>
              );
            })}
          </nav>
        </div>

        
      {/* Panduan dan Logout */}
      <div className={`mt-auto border-t border-white/15 ${sidebarOpen ? 'p-5' : 'p-3'}`}>
        <motion.button
          type="button"
          whileHover={{ x: sidebarOpen ? 6 : 0 }}
          whileTap={{ scale: 0.96 }}
          transition={DESKTOP_BUTTON_SPRING}
          onClick={() => startTour(user)}
          title={sidebarOpen ? undefined : 'Panduan Penggunaan'}
          aria-label="Panduan Penggunaan"
          className={`mb-2 flex w-full items-center rounded-xl py-2.5 text-xs font-medium text-white/85 transition-colors hover:bg-white/15 hover:text-white ${
            sidebarOpen ? 'gap-2.5 px-3.5' : 'justify-center px-2'
          }`}
        >
          <BookOpen className="h-4 w-4 shrink-0" />
          {sidebarOpen && <span>Panduan Penggunaan</span>}
        </motion.button>

        <motion.button
          type="button"
          whileHover={{ x: sidebarOpen ? 6 : 0 }}
          whileTap={{ scale: 0.96 }}
          transition={DESKTOP_BUTTON_SPRING}
          onClick={() => void handleRequestLogout()}
          title={sidebarOpen ? undefined : 'Keluar Sistem'}
          aria-label="Keluar Sistem"
          className={`flex w-full items-center rounded-xl py-2.5 text-xs font-medium text-white/85 transition-colors hover:bg-white/15 hover:text-white ${
            sidebarOpen ? 'gap-2.5 px-3.5' : 'justify-center px-2'
          }`}
        >
          <LogOut className="h-4 w-4 shrink-0" />
          {sidebarOpen && <span>Keluar Sistem</span>}
        </motion.button>
      </div>
      </motion.aside>

      {/* Main Content */}
      <main className="min-w-0 flex-1 bg-[#F9FBFF] px-4 pb-24 pt-5 sm:px-8 sm:pt-6 md:px-10 md:pb-10 md:pt-8">
        <div className="mx-auto w-full max-w-7xl">{children}</div>
      </main>

      {/* Mobile Bottom Nav — satu-satunya elemen beranimasi di mobile */}
      {(() => {
        const activeMobileIndex = Math.max(
          0,
          mobileMenu.findIndex((item) => item.tab === currentTab)
        );
        const itemCount = Math.max(1, mobileMenu.length);

        return (
          <nav
            aria-label="Navigasi bawah mobile"
            className="safe-bottom fixed inset-x-0 bottom-0 z-40 rounded-t-3xl border-t border-slate-200/80 bg-white pb-2 pt-2 shadow-[0_-6px_24px_rgba(15,23,42,0.08)] md:hidden"
          >
            {/* Bola biru mengambang yang bergeser halus ke arah tab aktif */}
            <motion.div
              aria-hidden="true"
              initial={false}
              animate={{ x: `${activeMobileIndex * 100}%` }}
              transition={MOBILE_BAR_SPRING}
              style={{ width: `${100 / itemCount}%` }}
              className="pointer-events-none absolute left-0 top-0 flex justify-center"
            >
              <div className="-mt-3 h-10 w-10 rounded-full bg-[#245EDF] shadow-[0_6px_16px_rgba(36,94,223,0.38)]" />
            </motion.div>

            <div className="relative z-10 flex items-end">
              {mobileMenu.map((item) => {
                const Icon = item.icon;
                const active = currentTab === item.tab;
                const showBadge = hasBadge(item.tab);

                return (
                  <button
                    key={item.tab}
                    data-tour-nav={item.tab}
                    type="button"
                    onClick={() => onSelectTab(item.tab)}
                    aria-current={active ? 'page' : undefined}
                    className="relative flex flex-1 flex-col items-center justify-end gap-1 py-1 focus:outline-none"
                  >
                    <motion.span
                      initial={false}
                      animate={active ? { y: -18, scale: 1.05 } : { y: 0, scale: 1 }}
                      transition={MOBILE_BAR_SPRING}
                      className={`relative z-20 flex h-7 w-7 items-center justify-center ${
                        active ? 'text-white' : 'text-gray-500'
                      }`}
                    >
                      <Icon className="h-5 w-5" />
                      {showBadge && (
                        <span
                          aria-label={`Pembaruan baru pada ${item.label}`}
                          className="absolute -right-1 -top-0.5 h-2.5 w-2.5 rounded-full bg-rose-500 ring-2 ring-white"
                        />
                      )}
                    </motion.span>
                    <span
                      className={`text-[11px] leading-none transition-colors ${
                        active ? 'font-bold text-[#245EDF]' : 'font-medium text-gray-500'
                      }`}
                    >
                      {item.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </nav>
        );
      })()}
    </div>
  );
};
