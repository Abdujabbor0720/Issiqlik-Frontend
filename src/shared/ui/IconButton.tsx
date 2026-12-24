import type { ReactNode } from 'react';
import { cn } from '@/shared/utils/cn';

/**
 * JADVAL QATORIDAGI AMAL TUGMASI — faqat ikonka.
 * ⚠️ `label` majburiy: ikonkaning ma'nosi ekran o'quvchisiga ham aytiladi.
 */
export function IconButton({
  label,
  onClick,
  danger,
  children,
}: {
  label: string;
  onClick: () => void;
  danger?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className={cn(
        'grid size-7 place-items-center rounded-md text-muted outline-none',
        'transition-[background-color,color,transform] duration-200 focus-visible:ring-2 focus-visible:ring-brand-400 active:scale-90',
        danger
          ? 'hover:bg-danger-50 hover:text-danger-600 dark:hover:bg-danger-500/12 dark:hover:text-danger-300'
          : 'hover:bg-[var(--surface-sunken)] hover:text-strong dark:hover:bg-white/[0.06]',
      )}
    >
      {children}
    </button>
  );
}
