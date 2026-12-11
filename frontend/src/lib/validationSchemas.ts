import { z } from 'zod';
import { validatePhoneContact } from './fileValidation';

/**
 * Schema email ketat berbasis Zod v4 (menolak titik akhir, titik ganda, dan domain tanpa TLD).
 */
export const emailSchema = z
  .string()
  .trim()
  .min(1, 'Alamat email wajib diisi.')
  .pipe(z.email({ error: 'Masukkan alamat email yang valid.' }));

export const phoneContactSchema = z
  .string()
  .superRefine((val, ctx) => {
    const err = validatePhoneContact(val);
    if (err) {
      ctx.addIssue({ code: 'custom', message: err });
    }
  });

export const USER_ROLE_VALUES = [
  'Administrator',
  'Direktur',
  'Keuangan',
  'ProjectManager',
] as const;

export const userFormSchema = z.object({
  nama: z.string().trim().min(1, 'Nama lengkap wajib diisi.'),
  email: emailSchema,
  peran: z.enum(USER_ROLE_VALUES),
  divisi: z.string(),
  lokasi_tugas: z.string(),
  nomor_kontak: phoneContactSchema,
});

export type UserFormValues = z.infer<typeof userFormSchema>;

export const loginFormSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, 'Masukkan alamat email perusahaan yang valid.')
    .pipe(z.email({ error: 'Masukkan alamat email perusahaan yang valid.' })),
  password: z.string().min(1, 'Kata sandi wajib diisi.'),
});

export type LoginFormValues = z.infer<typeof loginFormSchema>;

export const forceChangePasswordSchema = z
  .object({
    password: z.string().min(6, 'Kata sandi baru minimal 6 karakter.'),
    password_confirmation: z.string().min(1, 'Konfirmasi kata sandi wajib diisi.'),
  })
  .refine((data) => data.password === data.password_confirmation, {
    path: ['password_confirmation'],
    message: 'Konfirmasi kata sandi tidak sama.',
  });

export type ForceChangePasswordValues = z.infer<typeof forceChangePasswordSchema>;
