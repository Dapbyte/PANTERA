export const COMPRESS_THRESHOLD_BYTES = 4 * 1024 * 1024; // 4 MB (aman untuk batas entri TiDB 6 MB setelah base64)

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
  }
  return null;
}

/**
 * Mengompres gambar di sisi klien jika melebihi 10 MB sebelum dikirim ke server.
 * Berkas PDF > 10 MB diteruskan ke server untuk dikompres oleh backend.
 */
export async function prepareUploadFile(
  file: File,
  targetBytes = 3.8 * 1024 * 1024
): Promise<File> {
  if (file.size <= COMPRESS_THRESHOLD_BYTES) {
    return file;
  }

  const ext = getExt(file.name);
  if (!IMAGE_EXTENSIONS.includes(ext) || typeof document === 'undefined') {
    return file;
  }

  try {
    const imgUrl = URL.createObjectURL(file);
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Gagal membaca gambar'));
      el.src = imgUrl;
    });
    URL.revokeObjectURL(imgUrl);

    const maxDim = 2400;
    let width = img.naturalWidth || img.width;
    let height = img.naturalHeight || img.height;
    if (width > maxDim || height > maxDim) {
      const ratio = Math.min(maxDim / width, maxDim / height);
      width = Math.max(1, Math.round(width * ratio));
      height = Math.max(1, Math.round(height * ratio));
    }

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;
    ctx.drawImage(img, 0, 0, width, height);

    const baseName = file.name.replace(/\.[^.]+$/, '');
    for (const quality of [0.85, 0.72, 0.58, 0.45]) {
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, 'image/jpeg', quality)
      );
      if (blob && (blob.size <= targetBytes || quality === 0.45) && blob.size < file.size) {
        return new File([blob], `${baseName}.jpg`, {
          type: 'image/jpeg',
          lastModified: Date.now(),
        });
      }
    }
  } catch {
    return file;
  }

  return file;
}

export async function prepareUploadImages(files: File[]): Promise<File[]> {
  return Promise.all(files.map((f) => prepareUploadFile(f)));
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
