import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { DESKTOP_SPRING, useIsDesktop } from '../../lib/motionPresets';

interface MotionModalProps {
  open: boolean;
  onClose?: () => void;
  children: React.ReactNode;
  className?: string;
  backdropClassName?: string;
  closeOnBackdropClick?: boolean;
  ariaLabel?: string;
}

/**
 * Pembungkus modal beranimasi Framer Motion khusus desktop (instan di mobile).
 */
export const MotionModal: React.FC<MotionModalProps> = ({
  open,
  onClose,
  children,
  className = 'w-full max-w-lg rounded-3xl bg-white p-6 shadow-2xl',
  backdropClassName = 'fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm',
  closeOnBackdropClick = true,
  ariaLabel,
}) => {
  const isDesktop = useIsDesktop();

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={isDesktop ? { opacity: 0 } : false}
          animate={{ opacity: 1 }}
          exit={isDesktop ? { opacity: 0 } : undefined}
          transition={{ duration: 0.18 }}
          role="dialog"
          aria-modal="true"
          aria-label={ariaLabel}
          onClick={() => {
            if (closeOnBackdropClick && onClose) {
              onClose();
            }
          }}
          className={backdropClassName}
        >
          <motion.div
            initial={isDesktop ? { opacity: 0, scale: 0.94, y: 14 } : false}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={isDesktop ? { opacity: 0, scale: 0.95, y: 10 } : undefined}
            transition={DESKTOP_SPRING}
            onClick={(e) => e.stopPropagation()}
            className={className}
          >
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
