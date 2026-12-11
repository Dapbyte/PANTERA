
import { driver } from 'driver.js';
import 'driver.js/dist/driver.css';
import type { User } from '../../types/api';
import { getTourSteps } from './tourSteps';

const TOUR_VERSION = 2;

const storageKey = (user: User) =>
  `pantera_tour_${TOUR_VERSION}_${user.id_pengguna}_${user.peran}`;

export function shouldShowTour(user: User): boolean {
  try {
    return localStorage.getItem(storageKey(user)) !== '1';
  } catch {
    return true;
  }
}

export function startTour(user: User): void {
  const tour = driver({
    steps: getTourSteps(user.peran),
    popoverClass: 'pantera-tour',
    showProgress: true,
    progressText: 'Langkah {{current}} dari {{total}}',
    nextBtnText: 'Selanjutnya',
    prevBtnText: 'Kembali',
    doneBtnText: 'Selesai',
    closeBtnLabel: 'Tutup panduan',
    showButtons: ['previous', 'next', 'close'],
    overlayColor: '#0f172a',
    overlayOpacity: 0.55,
    stagePadding: 10,
    stageRadius: 14,
    smoothScroll: true,
    onPopoverRender: (popover) => {
      const skip = document.createElement('button');
      skip.type = 'button';
      skip.textContent = 'Lewati Tutorial';
      skip.className = 'pantera-tour-skip';
      skip.addEventListener('click', () => tour.destroy());
      popover.footerButtons.prepend(skip);
    },
    onDestroyed: () => {
      try {
        localStorage.setItem(storageKey(user), '1');
      } catch {
        // Penyimpanan browser mungkin tidak tersedia.
      }
    },
  });

  tour.drive();
}
