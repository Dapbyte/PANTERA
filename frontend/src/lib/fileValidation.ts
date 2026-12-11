export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB

const DOCUMENT_EXTENSIONS = ['pdf', 'jpg', 'jpeg', 'png'];
const IMAGE_EXTENSIONS = ['jpg', 'jpeg', 'png'];

function getExt(filename: string): string {
  const parts = filename.toLowerCase().split('.');
  return parts.length > 1 ? parts[parts.length - 1] : '';
}

export function formatBytesToMb(bytes: number): string {
  const mb = bytes / (1024 * 1024);
  return `${mb.toFixed(1).replace('.', ',')} MB`;
}

export function validateDocumentFile(file: File): string | null {
  const ext = getExt(file.name);
  if (!DOCUMENT_EXTENSIONS.includes(ext)) {
    return 'Format file dokumen harus berupa PDF, JPG, JPEG, atau PNG.';
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return `Ukuran file melebihi batas maksimal 10 MB (ukuran file Anda ${formatBytesToMb(file.size)}).`;
  }
  return null;
}

export function validateImageFiles(files: File[], maxCount = 10): string | null {
  if (files.length > maxCount) {
    return `Maksimal ${maxCount} foto yang dapat diunggah sekaligus.`;
  }
  for (const file of files) {
    const ext = getExt(file.name);
    if (!IMAGE_EXTENSIONS.includes(ext)) {
      return `Format foto "${file.name}" tidak didukung. Gunakan JPG, JPEG, atau PNG.`;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      return `Ukuran foto "${file.name}" melebihi batas maksimal 10 MB (ukuran file ${formatBytesToMb(file.size)}).`;
    }
  }
  return null;
}

export function validatePhoneContact(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;

  if (!/^[0-9+\-\s()]{8,20}$/.test(trimmed)) {
    return 'Nomor kontak hanya boleh berisi angka (8-20 digit) dan simbol +, -, spasi, atau tanda kurung.';
  }
  const digitsOnly = trimmed.replace(/\D/g, '');
  if (digitsOnly.length < 8 || digitsOnly.length > 20) {
    return 'Nomor kontak harus memiliki 8 sampai 20 digit angka.';
  }
  return null;
}
