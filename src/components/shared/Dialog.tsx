import { useEffect, type ReactNode } from 'react';

interface DialogProps {
  open: boolean;
  onClose: () => void;
  labelledBy: string;
  children: ReactNode;
  width?: number;
}

export function Dialog({
  open,
  onClose,
  labelledBy,
  children,
  width = 520,
}: DialogProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/30 grid place-items-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby={labelledBy}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="bg-canvas border border-rule rounded-xl p-6 w-full max-h-[88vh] overflow-y-auto"
        style={{
          maxWidth: width,
          boxShadow: '0 24px 48px -12px rgba(0, 0, 0, 0.18)',
        }}
      >
        {children}
      </div>
    </div>
  );
}
