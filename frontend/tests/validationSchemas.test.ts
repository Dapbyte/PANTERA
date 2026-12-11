import { describe, expect, it } from 'vitest';
import {
  emailSchema,
  forceChangePasswordSchema,
  loginFormSchema,
  userFormSchema,
} from '../src/lib/validationSchemas';

describe('validationSchemas', () => {
  describe('emailSchema', () => {
    it('accepts valid company email addresses', () => {
      expect(emailSchema.safeParse('admin@pantera.id').success).toBe(true);
      expect(emailSchema.safeParse('  user.name+01@djasipa.co.id ').success).toBe(true);
    });

    it('rejects trailing dot, missing TLD, and consecutive dots', () => {
      expect(emailSchema.safeParse('fafae@oantea.id.').success).toBe(false);
      expect(emailSchema.safeParse('fafae@oante').success).toBe(false);
      expect(emailSchema.safeParse('fafae@oantea..id').success).toBe(false);
      expect(emailSchema.safeParse('').success).toBe(false);
    });
  });

  describe('userFormSchema', () => {
    it('validates complete user payload and rejects invalid phone contact', () => {
      const valid = userFormSchema.safeParse({
        nama: 'Budi Santoso',
        email: 'budi@pantera.id',
        peran: 'ProjectManager',
        divisi: 'Lapangan',
        lokasi_tugas: 'Surabaya',
        nomor_kontak: '081234567890',
      });
      expect(valid.success).toBe(true);

      const badPhone = userFormSchema.safeParse({
        nama: 'Budi Santoso',
        email: 'budi@pantera.id',
        peran: 'ProjectManager',
        divisi: '',
        lokasi_tugas: '',
        nomor_kontak: '0818uhefiuheauif',
      });
      expect(badPhone.success).toBe(false);
    });
  });

  describe('loginFormSchema', () => {
    it('requires valid email and non-empty password', () => {
      expect(
        loginFormSchema.safeParse({ email: 'fafae@oantea.id.', password: 'secret' }).success
      ).toBe(false);
      expect(
        loginFormSchema.safeParse({ email: 'admin@pantera.id', password: '' }).success
      ).toBe(false);
      expect(
        loginFormSchema.safeParse({ email: 'admin@pantera.id', password: 'password123' }).success
      ).toBe(true);
    });
  });

  describe('forceChangePasswordSchema', () => {
    it('enforces minimum length and password confirmation match', () => {
      expect(
        forceChangePasswordSchema.safeParse({
          password: '123',
          password_confirmation: '123',
        }).success
      ).toBe(false);

      expect(
        forceChangePasswordSchema.safeParse({
          password: 'password123',
          password_confirmation: 'different123',
        }).success
      ).toBe(false);

      expect(
        forceChangePasswordSchema.safeParse({
          password: 'password123',
          password_confirmation: 'password123',
        }).success
      ).toBe(true);
    });
  });
});
