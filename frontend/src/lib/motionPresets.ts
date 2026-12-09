import { useEffect, useState } from 'react';
import type { Transition } from 'motion/react';

const DESKTOP_MEDIA_QUERY = '(min-width: 768px)';

/**
 * Mengembalikan true hanya pada viewport desktop (>= 768px).
 * Digunakan agar animasi halaman, card, folder, dan tombol hanya aktif di desktop,
 * sementara di mobile hanya bottom bar yang beranimasi.
 */
export function useIsDesktop(): boolean {
  const [isDesktop, setIsDesktop] = useState<boolean>(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return true;
    }
    return window.matchMedia(DESKTOP_MEDIA_QUERY).matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }
    const mq = window.matchMedia(DESKTOP_MEDIA_QUERY);
    const handleChange = () => setIsDesktop(mq.matches);
    handleChange();
    mq.addEventListener('change', handleChange);
    return () => mq.removeEventListener('change', handleChange);
  }, []);

  return isDesktop;
}

export const DESKTOP_VIEW_SPRING: Transition = {
  type: 'spring',
  duration: 0.45,
  bounce: 0.22,
};

export const DESKTOP_SPRING: Transition = {
  type: 'spring',
  duration: 0.42,
  bounce: 0.3,
};

export const DESKTOP_BUTTON_SPRING: Transition = {
  type: 'spring',
  duration: 0.38,
  bounce: 0.36,
};

export const DESKTOP_CARD_SPRING: Transition = {
  type: 'spring',
  duration: 0.46,
  bounce: 0.28,
};

export const DESKTOP_FOLDER_SPRING: Transition = {
  type: 'spring',
  duration: 0.55,
  bounce: 0.34,
};

export const MOBILE_BAR_SPRING: Transition = {
  type: 'spring',
  duration: 0.44,
  bounce: 0.32,
};
