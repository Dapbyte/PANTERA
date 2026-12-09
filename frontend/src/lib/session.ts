import { VALID_ROLES_PANTERA, type RolePantera } from '../types/contracts';

export const TOKEN_KEY = 'pantera_token';
export const USER_KEY = 'pantera_user';

export function isValidPanteraRole(role: unknown): role is RolePantera {
  return typeof role === 'string' && (VALID_ROLES_PANTERA as readonly string[]).includes(role);
}

export function clearAuthStorage(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(TOKEN_KEY);
    window.localStorage.removeItem(USER_KEY);
  } catch {
    // Abaikan kegagalan storage pada mode terbatas
  }
}

export function broadcastUnauthorized(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('pantera:unauthorized'));
  }
}

export function broadcastForbidden(message: string): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent<{ message: string }>('pantera:forbidden', { detail: { message } })
    );
  }
}
