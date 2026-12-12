import type { AxiosAdapter } from 'axios';

// Keep the guard tiny and eager; training fixtures and Driver.js remain lazy-loaded.
let active: AxiosAdapter | null = null;
export const isTrainingLocation = () => /^\/(pm|keuangan|direktur|administrator)\/onboarding\/?$/.test(window.location.pathname);
export function getTrainingAdapter(): AxiosAdapter | null { return active; }
export function installTrainingAdapter(adapter: AxiosAdapter): () => void {
  active = adapter;
  return () => { if (active === adapter) active = null; };
}
