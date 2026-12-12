import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, motion, MotionConfig } from 'motion/react';
import { DESKTOP_VIEW_SPRING, useIsDesktop } from './lib/motionPresets';
import { LoginPage } from './pages/LoginPage';
import { authService, type NotificationModule, type User, type UserRole } from './services';
import { AppLayout, type ActiveTab } from './components/layout/AppLayout';
import { RealtimeSyncProvider } from './context/RealtimeSyncContext';
import { useRealtimeSync } from './context/realtimeSyncStore';
import { useUiFeedback } from './context/uiFeedbackStore';
import { ForceChangePasswordModal, SkeletonDashboard } from './components/ui';
import { INTRO_SEEN_KEY, PanteraIntroSplash } from './components/common/PanteraIntroSplash';
import { clearAuthStorage, isValidPanteraRole } from './lib/session';
import { isOnboardingPath, shouldShowTour, startTour } from './components/onboarding/startTour';
import { clearUrlParams, notifyUrlChange, useUrlId } from './lib/urlState';

// Halaman Administrator
import { AdministratorUsersPage } from './pages/administrator/AdministratorUsersPage';

// Halaman Direktur
import { DirekturBerandaPage } from './pages/direktur/DirekturBerandaPage';
import { DirekturDetailPage } from './pages/direktur/DirekturDetailPage';
import { DirekturProyekPage } from './pages/direktur/DirekturProyekPage';
import { DirekturArsipPage } from './pages/direktur/DirekturArsipPage';

// Halaman Keuangan
import { SekretarisBerandaPage } from './pages/sekretaris/SekretarisBerandaPage';
import { SekretarisValidasiPage } from './pages/sekretaris/SekretarisValidasiPage';
import { SekretarisArsipPage } from './pages/sekretaris/SekretarisArsipPage';
import { SekretarisTerminListPage } from './pages/sekretaris/SekretarisTerminListPage';
import { SekretarisTerminDetailPage } from './pages/sekretaris/SekretarisTerminDetailPage';
import { SekretarisContactPage } from './pages/sekretaris/SekretarisContactPage';

// Halaman Project Manager (PM)
import { AdminBerandaPage } from './pages/admin/AdminBerandaPage';
import { AdminProyekDetailPage } from './pages/admin/AdminProyekDetailPage';
import { AdminKendalaPage } from './pages/admin/AdminKendalaPage';
import { AdminArsipPage } from './pages/admin/AdminArsipPage';

const OnboardingSandbox = lazy(() => import('./components/onboarding/OnboardingSandbox'));

const ROLE_PREFIX: Record<UserRole, string> = {
  Administrator: 'administrator',
  Direktur: 'direktur',
  Keuangan: 'keuangan',
  ProjectManager: 'pm',
};

const ROLE_TABS: Record<UserRole, ActiveTab[]> = {
  Administrator: ['users'],
  Direktur: ['beranda', 'proyek', 'arsip'],
  Keuangan: ['beranda', 'termin', 'arsip', 'contact'],
  ProjectManager: ['beranda', 'kendala', 'arsip'],
};

function getDefaultTab(role: UserRole): ActiveTab {
  return ROLE_TABS[role][0] ?? 'beranda';
}

function getPathForRoleTab(role: UserRole, tab: ActiveTab): string {
  const allowed = ROLE_TABS[role];
  const safeTab = allowed.includes(tab) ? tab : getDefaultTab(role);
  return `/${ROLE_PREFIX[role]}/${safeTab}`;
}

function resolveTabFromPath(
  role: UserRole,
  pathname: string
): { tab: ActiveTab; needsCanonical: boolean } {
  const segments = pathname.split('/').filter(Boolean);
  const expectedPrefix = ROLE_PREFIX[role];
  const rawPrefix = segments[0] ?? '';
  const rawTab = segments[1] ?? getDefaultTab(role);
  if (isOnboardingPath(role, pathname)) {
    return { tab: getDefaultTab(role), needsCanonical: false };
  }

  const isLegacyKeuangan = role === 'Keuangan' && rawPrefix === 'sekretaris';
  const isLegacyPm = role === 'ProjectManager' && rawPrefix === 'admin';

  if (rawPrefix !== expectedPrefix && !isLegacyKeuangan && !isLegacyPm) {
    return { tab: getDefaultTab(role), needsCanonical: true };
  }

  if (role === 'Keuangan' && rawTab === 'validasi') {
    return { tab: 'beranda', needsCanonical: isLegacyKeuangan };
  }

  if (ROLE_TABS[role].includes(rawTab as ActiveTab)) {
    return { tab: rawTab as ActiveTab, needsCanonical: isLegacyKeuangan || isLegacyPm };
  }

  return { tab: getDefaultTab(role), needsCanonical: true };
}

function readValidInitialUser(): User | null {
  const cached = authService.getCurrentUser();
  if (!cached) return null;
  if (!isValidPanteraRole(cached.peran)) {
    clearAuthStorage();
    return null;
  }
  return cached;
}

interface AuthenticatedShellProps {
  user: User;
  showIntro: boolean;
  currentTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  onUserUpdated: (user: User) => void;
  onLogout: () => void;
}

function AuthenticatedShell({
  user,
  showIntro,
  currentTab,
  onSelectTab,
  onUserUpdated,
  onLogout,
}: AuthenticatedShellProps) {
  const [selectedPengajuanId, setSelectedPengajuanId] = useUrlId('pengajuan');
  const [selectedProyekId, setSelectedProyekId] = useUrlId('proyek');
  const { markTabSeen } = useRealtimeSync();
  const { showToast } = useUiFeedback();

  useEffect(() => {
    if (showIntro || user.must_change_password || !shouldShowTour(user)) return;

    const frame = requestAnimationFrame(() => startTour(user));
    return () => cancelAnimationFrame(frame);
  }, [user, showIntro]);

  useEffect(() => {
    void markTabSeen(currentTab as NotificationModule);
  }, [currentTab, markTabSeen]);

  useEffect(() => {
    const onForbidden = (ev: Event) => {
      const detail = (ev as CustomEvent<{ message?: string }>).detail;
      showToast({
        type: 'error',
        message: detail?.message || 'Akses ditolak untuk data atau aksi tersebut.',
      });
    };
    window.addEventListener('pantera:forbidden', onForbidden);
    return () => window.removeEventListener('pantera:forbidden', onForbidden);
  }, [showToast]);

  const handleSelectTab = (tab: ActiveTab) => {
    clearUrlParams(['pengajuan', 'proyek', 'pantau', 'view'], { replace: true });
    onSelectTab(tab);
    void markTabSeen(tab as NotificationModule);
  };

  const role = user.peran;

  const isDesktop = useIsDesktop();
  const routeProyekId = role === 'Keuangan' || role === 'ProjectManager' ? selectedProyekId : null;
  const viewKey = `${role}-${currentTab}-${routeProyekId ?? 'none'}-${selectedPengajuanId ?? 'none'}`;

  const activeContent = (
    <>
      {/* VIEW: ROLE ADMINISTRATOR */}
      {role === 'Administrator' && <AdministratorUsersPage currentUserId={user.id_pengguna} />}

      {/* VIEW: ROLE DIREKTUR */}
      {role === 'Direktur' &&
        (selectedPengajuanId !== null ? (
          <DirekturDetailPage
            idRequest={selectedPengajuanId}
            onBack={() => setSelectedPengajuanId(null)}
            onDecisionSuccess={() => setSelectedPengajuanId(null)}
          />
        ) : currentTab === 'beranda' ? (
          <DirekturBerandaPage
            onSelectPengajuan={(id) => setSelectedPengajuanId(id)}
            onGoToProyek={() => handleSelectTab('proyek')}
          />
        ) : currentTab === 'proyek' ? (
          <DirekturProyekPage />
        ) : (
          <DirekturArsipPage />
        ))}

      {/* VIEW: ROLE KEUANGAN */}
      {role === 'Keuangan' &&
        (selectedPengajuanId !== null ? (
          <SekretarisValidasiPage
            idRequest={selectedPengajuanId}
            onBack={() => setSelectedPengajuanId(null)}
            onValidated={() => setSelectedPengajuanId(null)}
          />
        ) : currentTab === 'beranda' ? (
          <SekretarisBerandaPage onSelectPengajuan={(id) => setSelectedPengajuanId(id)} />
        ) : currentTab === 'arsip' ? (
          <SekretarisArsipPage />
        ) : currentTab === 'termin' ? (
          selectedProyekId !== null ? (
            <SekretarisTerminDetailPage
              proyekId={selectedProyekId}
              onBack={() => setSelectedProyekId(null)}
              onOpenBankCoordination={() => handleSelectTab('contact')}
            />
          ) : (
            <SekretarisTerminListPage onSelectProyek={(id) => setSelectedProyekId(id)} />
          )
        ) : (
          <SekretarisContactPage />
        ))}

      {/* VIEW: ROLE PROJECT MANAGER */}
      {role === 'ProjectManager' &&
        (currentTab === 'beranda' ? (
          selectedProyekId !== null ? (
            <AdminProyekDetailPage
              proyekId={selectedProyekId}
              onBack={() => setSelectedProyekId(null)}
              onGoToKendala={() => handleSelectTab('kendala')}
            />
          ) : (
            <AdminBerandaPage onSelectProyek={(id) => setSelectedProyekId(id)} />
          )
        ) : currentTab === 'kendala' ? (
          <AdminKendalaPage />
        ) : (
          <AdminArsipPage />
        ))}
    </>
  );

  return (
    <>
      {user.must_change_password && (
        <ForceChangePasswordModal
          user={user}
          onSuccess={(updated) => onUserUpdated(updated)}
          onLogout={onLogout}
        />
      )}

      <AppLayout
        user={user}
        currentTab={currentTab}
        onSelectTab={handleSelectTab}
        onLogout={onLogout}
      >
        {isDesktop ? (
          <AnimatePresence mode="wait">
            <motion.div
              key={viewKey}
              initial={{ opacity: 0, y: 18, scale: 0.985 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -12, scale: 0.99 }}
              transition={DESKTOP_VIEW_SPRING}
            >
              {activeContent}
            </motion.div>
          </AnimatePresence>
        ) : (
          activeContent
        )}
      </AppLayout>
    </>
  );
}

export default function App() {
  const queryClient = useQueryClient();
  const [showIntro, setShowIntro] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return window.sessionStorage.getItem(INTRO_SEEN_KEY) !== '1';
    } catch {
      return false;
    }
  });
  const [user, setUser] = useState<User | null>(() => readValidInitialUser());
  const [checkingSession, setCheckingSession] = useState(() => Boolean(readValidInitialUser()) && authService.isAuthenticated());
  const [currentTab, setCurrentTab] = useState<ActiveTab>(() => {
    const u = readValidInitialUser();
    if (!u || typeof window === 'undefined') return 'beranda';
    return resolveTabFromPath(u.peran, window.location.pathname).tab;
  });

  const clearSessionState = useCallback(() => {
    clearAuthStorage();
    queryClient.clear();
    setCurrentTab('beranda');
    setUser(null);
    if (typeof window !== 'undefined' && window.location.pathname !== '/') {
      window.history.replaceState(null, '', '/');
      notifyUrlChange();
    }
  }, [queryClient]);

  useEffect(() => {
    const handleUnauthorized = () => {
      clearSessionState();
    };
    const handleStorage = (e: StorageEvent) => {
      if (e.key === 'pantera_token' && !e.newValue) {
        clearSessionState();
      }
    };
    window.addEventListener('pantera:unauthorized', handleUnauthorized);
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener('pantera:unauthorized', handleUnauthorized);
      window.removeEventListener('storage', handleStorage);
    };
  }, [clearSessionState]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (!user) {
      if (!checkingSession && window.location.pathname !== '/') {
        window.history.replaceState(null, '', '/');
        notifyUrlChange();
      }
      const handleUnauthPopState = () => {
        if (!authService.isAuthenticated() && window.location.pathname !== '/') {
          window.history.replaceState(null, '', '/');
          notifyUrlChange();
        }
      };
      window.addEventListener('popstate', handleUnauthPopState);
      return () => window.removeEventListener('popstate', handleUnauthPopState);
    }

    const resolved = resolveTabFromPath(user.peran, window.location.pathname);
    if (resolved.needsCanonical || (user.must_change_password && isOnboardingPath(user.peran, window.location.pathname))) {
      window.history.replaceState(
        null,
        '',
        `${getPathForRoleTab(user.peran, resolved.tab)}${window.location.search}`
      );
      notifyUrlChange();
    }

    const handlePopState = () => {
      const next = resolveTabFromPath(user.peran, window.location.pathname);
      setCurrentTab(next.tab);
      if (next.needsCanonical) {
        window.history.replaceState(
          null,
          '',
          `${getPathForRoleTab(user.peran, next.tab)}${window.location.search}`
        );
        notifyUrlChange();
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [user, checkingSession]);

  useEffect(() => {
    if (!authService.isAuthenticated()) {
      return;
    }

    let active = true;
    authService
      .getMe()
      .then((freshUser) => {
        if (!active) return;
        if (!isValidPanteraRole(freshUser.peran)) {
          clearSessionState();
          return;
        }
        setUser(freshUser);
        if (typeof window !== 'undefined') {
          const resolved = resolveTabFromPath(freshUser.peran, window.location.pathname);
          setCurrentTab(resolved.tab);
          if (resolved.needsCanonical) {
            window.history.replaceState(
              null,
              '',
              `${getPathForRoleTab(freshUser.peran, resolved.tab)}${window.location.search}`
            );
            notifyUrlChange();
          }
        }
      })
      .catch(() => {
        if (active) clearSessionState();
      })
      .finally(() => {
        if (active) setCheckingSession(false);
      });

    return () => {
      active = false;
    };
  }, [clearSessionState]);

  const handleSelectTab = (tab: ActiveTab) => {
    setCurrentTab(tab);
    if (user && typeof window !== 'undefined') {
      const nextPath = getPathForRoleTab(user.peran, tab);
      if (window.location.pathname !== nextPath || window.location.search !== '') {
        window.history.pushState(null, '', nextPath);
        notifyUrlChange();
      }
    }
  };

  const handleLoginSuccess = (loggedInUser: User) => {
    if (!isValidPanteraRole(loggedInUser.peran)) {
      clearSessionState();
      return;
    }
    const defaultTab = getDefaultTab(loggedInUser.peran);
    queryClient.clear();
    setCurrentTab(defaultTab);
    setUser(loggedInUser);
    if (typeof window !== 'undefined') {
      window.history.replaceState(null, '', getPathForRoleTab(loggedInUser.peran, defaultTab));
      notifyUrlChange();
    }
  };

  const handleLogout = () => {
    void authService.logout().finally(() => {
      clearSessionState();
    });
  };

  const introOverlay = showIntro ? (
    <PanteraIntroSplash onComplete={() => setShowIntro(false)} />
  ) : null;

  if (checkingSession) {
    return (
      <>
        {introOverlay}
        <div className="min-h-screen bg-[#f4f7fb] p-6 sm:p-10">
          <div className="mx-auto max-w-6xl">
            <SkeletonDashboard />
          </div>
        </div>
      </>
    );
  }

  if (!user) {
    return (
      <>
        {introOverlay}
        <LoginPage onLoginSuccess={handleLoginSuccess} />
      </>
    );
  }

  if (!user.must_change_password && isOnboardingPath(user.peran, window.location.pathname)) {
    return (
      <MotionConfig reducedMotion="never">
        {introOverlay}
        <Suspense fallback={<div className="min-h-screen bg-[#f4f7fb] p-6">Memuat ruang latihan PANTERA...</div>}>
          {!showIntro && <OnboardingSandbox key={`${user.id_pengguna}-${user.peran}`} user={user}>
            {({ tab, onSelectTab, onExit }) => (
              <AuthenticatedShell
                user={user}
                showIntro={false}
                currentTab={tab}
                onSelectTab={onSelectTab}
                onUserUpdated={() => undefined}
                onLogout={onExit}
              />
            )}
          </OnboardingSandbox>}
        </Suspense>
      </MotionConfig>
    );
  }
  return (
    <MotionConfig reducedMotion="never">
      {introOverlay}
      <RealtimeSyncProvider enabled={Boolean(user)}>
        <AuthenticatedShell
          user={user}
          showIntro={showIntro}
          currentTab={currentTab}
          onSelectTab={handleSelectTab}
          onUserUpdated={(updated) => setUser(updated)}
          onLogout={handleLogout}
        />
      </RealtimeSyncProvider>
    </MotionConfig>
  );
}
