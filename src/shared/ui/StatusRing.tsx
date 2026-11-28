import type { ReactNode } from 'react';
import { cn } from '@/shared/utils/cn';

export interface RingSegment {
  value: number;
  color: string;
  label: string;
}

/**
 * HOLAT HALQASI (donut) — butunning qismlari doira bo'ylab.
 *
 * ⚠️ Bo'laklar orasida kichik TIRQISH bor: yonma-yon yashil va sariq
 * bo'lak tirqishsiz bitta «aralash» yoyga qo'shilib ketardi.
 * ⚠️ Yoylar CSS bilan «chiziladi» (`iss-ring-draw` — faqat `from` kalit
 * kadri): animatsiya elementning O'Z yakuniy qiymatiga boradi va
 * ma'lumot yangilanganda yoy sakramasdan siljiydi (`transition`).
 * ⚠️ Bo'sh (hammasi 0) — faqat iz halqasi: «0%» ni yashil yoy bilan
 * ko'rsatish yolg'on bo'lardi.
 */
export function StatusRing({
  segments,
  size = 120,
  thickness = 10,
  children,
  className,
  title,
}: {
  segments: RingSegment[];
  size?: number;
  thickness?: number;
  children?: ReactNode;
  className?: string;
  /** Ekran o'quvchi uchun qisqa tavsif. */
  title?: string;
}) {
  const r = (size - thickness) / 2 - 1;
  const c = 2 * Math.PI * r;
  const visible = segments.filter((segment) => segment.value > 0);
  const sum = visible.reduce((acc, segment) => acc + segment.value, 0);
  const gap = visible.length > 1 ? Math.min(c * 0.012, 4) : 0;

  let offset = 0;
  const arcs = visible.map((segment) => {
    const len = (segment.value / sum) * c;
    const dash = Math.max(0.8, len - gap);
    const arc = (
      <circle
        key={segment.label}
        className="iss-ring-arc"
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke={segment.color}
        strokeWidth={thickness}
        strokeLinecap="butt"
        strokeDasharray={`${dash} ${c - dash}`}
        strokeDashoffset={-offset}
        style={{ ['--c' as string]: `${c}` }}
      >
        <title>{`${segment.label}: ${segment.value}`}</title>
      </circle>
    );
    offset += len;
    return arc;
  });

  return (
    <div
      className={cn('relative grid shrink-0 place-items-center', className)}
      style={{ width: size, height: size }}
      role={title ? 'img' : undefined}
      aria-label={title}
    >
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="absolute inset-0"
        aria-hidden
      >
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="var(--surface-sunken)"
          strokeWidth={thickness}
        />
        <g transform={`rotate(-90 ${size / 2} ${size / 2})`}>{arcs}</g>
      </svg>
      <div className="relative z-[1] flex flex-col items-center justify-center text-center">
        {children}
      </div>
    </div>
  );
}
