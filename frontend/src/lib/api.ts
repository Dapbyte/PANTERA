import axios, { type AxiosError, type InternalAxiosRequestConfig } from 'axios';
import type { FieldValues, Path, UseFormSetError } from 'react-hook-form';
import type { ApiResponse } from '../types/api';
import { getTrainingAdapter, isTrainingLocation } from '../components/onboarding/trainingTransport';
import {
  TOKEN_KEY,
  USER_KEY,
  broadcastForbidden,
  broadcastUnauthorized,
  clearAuthStorage,
} from './session';

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || '/api',
  headers: {
    'Accept': 'application/json',
    'Content-Type': 'application/json',
  },
});

// Request Interceptor: Otomatis menyematkan Bearer token jika tersedia di localStorage
api.interceptors.request.use(
  (config: InternalAxiosRequestConfig) => {
    const trainingAdapter = getTrainingAdapter();
    // Keep training fail-closed even if browser history changes during a render.
    if (trainingAdapter) {
      config.adapter = trainingAdapter;
      config.headers.delete('Authorization');
      return config;
    }
    if (isTrainingLocation()) {
      // Only session verification is permitted before the training shell mounts.
      if (config.method !== 'get' || config.url !== '/auth/me') {
        return Promise.reject(new Error('Ruang latihan belum siap; permintaan tidak dikirim.'));
      }
    }
    const token = localStorage.getItem(TOKEN_KEY);
    if (token && config.headers) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error: AxiosError) => {
    return Promise.reject(error);
  }
);

// Response Interceptor: Menangani respons dan error terpusat
api.interceptors.response.use(
  (response) => {
    return response;
  },
  (error: AxiosError<ApiResponse<unknown>>) => {
    const status = error.response?.status;
    if (status === 401) {
      // Token tidak valid atau kedaluwarsa -> bersihkan sesi dan kabari shell agar redirect ke Login
      console.warn('[PANTERA API] Sesi autentikasi telah berakhir.');
      const url = error.config?.url ?? '';
      const isAuthLifecycleRequest = url.includes('/auth/login') || url.includes('/auth/logout');
      if (!isAuthLifecycleRequest) {
        clearAuthStorage();
        broadcastUnauthorized();
      }
    } else if (status === 403) {
      const msg =
        error.response?.data?.message ||
        'Akses ditolak: Anda tidak memiliki izin untuk membuka data ini.';
      broadcastForbidden(msg);
    }
    return Promise.reject(error);
  }
);

// ==========================================
// TOKEN & SESSION MANAGEMENT HELPERS
// ==========================================

export const getAuthToken = (): string | null => {
  return localStorage.getItem(TOKEN_KEY);
};

export const setAuthToken = (token: string | null): void => {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
};

export const removeAuthToken = (): void => {
  clearAuthStorage();
  localStorage.removeItem(USER_KEY);
};

export function extractApiError(error: unknown, fallback = 'Terjadi kesalahan pada sistem.'): string {
  if (axios.isAxiosError<ApiResponse<unknown>>(error)) {
    const errors = error.response?.data?.errors;
    if (errors && typeof errors === 'object') {
      const firstKey = Object.keys(errors)[0];
      if (firstKey && Array.isArray(errors[firstKey]) && errors[firstKey].length > 0) {
        return errors[firstKey][0];
      }
    }
    if (error.response?.data?.message) {
      return error.response.data.message;
    }
    if (error.message) {
      return error.message;
    }
  }
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return fallback;
}

export function extractApiFieldErrors(error: unknown): Record<string, string> {
  if (!axios.isAxiosError<ApiResponse<unknown>>(error)) {
    return {};
  }
  const errors = error.response?.data?.errors;
  if (!errors || typeof errors !== 'object') {
    return {};
  }
  const mapped: Record<string, string> = {};
  for (const [key, messages] of Object.entries(errors)) {
    if (Array.isArray(messages) && messages.length > 0) {
      mapped[key] = messages[0];
    }
  }
  return mapped;
}

/**
 * Memetakan error validasi HTTP 422 dari Laravel ke field React Hook Form.
 * Mengembalikan true jika minimal satu field error berhasil dipetakan.
 */
export function applyServerErrorsToForm<TFieldValues extends FieldValues>(
  error: unknown,
  setError: UseFormSetError<TFieldValues>,
  allowedFields?: ReadonlyArray<Path<TFieldValues>>,
  fieldAliases?: Record<string, Path<TFieldValues>>
): boolean {
  const apiFields = extractApiFieldErrors(error);
  let applied = false;

  for (const [rawKey, message] of Object.entries(apiFields)) {
    const mappedKey = (fieldAliases?.[rawKey] ?? rawKey) as Path<TFieldValues>;
    if (allowedFields && !allowedFields.includes(mappedKey)) {
      continue;
    }
    setError(mappedKey, { type: 'server', message });
    applied = true;
  }

  return applied;
}

/**
 * Memastikan nilai dari API selalu berupa array yang aman sebelum dipetakan.
 */
export function ensureArray<T>(value: readonly T[] | null | undefined): T[];
export function ensureArray<T>(value: unknown): T[];
export function ensureArray<T>(value: unknown): T[] {
  return Array.isArray(value) ? (value as T[]) : [];
}
