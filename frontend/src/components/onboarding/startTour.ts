import type { User, UserRole } from '../../types/api';

const prefixes: Record<UserRole, string> = {
  Administrator: 'administrator', Direktur: 'direktur', Keuangan: 'keuangan', ProjectManager: 'pm',
};
const key = (user: User) => `pantera_tour_2_${user.id_pengguna}_${user.peran}`;
export const onboardingPath = (role: UserRole) => `/${prefixes[role]}/onboarding`;
export const isOnboardingPath = (role: UserRole, path: string) => path.replace(/\/+$/, '') === onboardingPath(role);

export function shouldShowTour(user: User): boolean {
  try { return localStorage.getItem(key(user)) !== '1'; } catch { return false; }
}
export function startTour(user: User): void {
  if (user.must_change_password || isOnboardingPath(user.peran, window.location.pathname)) return;
  window.location.assign(onboardingPath(user.peran));
}
export function finishTour(user: User): void {
  try { localStorage.setItem(key(user), '1'); } catch { /* Storage may be unavailable. */ }
  window.location.replace(`/${prefixes[user.peran]}/${user.peran === 'Administrator' ? 'users' : 'beranda'}`);
}
