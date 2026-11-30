import { useId, useMemo } from 'react';
import { cn } from '@/shared/utils/cn';

/**
 * MONOTON KUB EGRI (Fritsch–Carlson) — SVG yo'li.
 *
 * ⚠️ Oddiy Catmull-Rom EMAS: u nuqtalar orasida «oshib ketadi» va 0% ulush
 * chizig'i manfiyga, 100% esa undan yuqoriga chiqib qolardi — raqam bilan
 * chiziq bir-biriga zid ko'rinardi. Monoton egri hech qachon qo'shni
 * nuqtalardan tashqariga chiqmaydi.
 */
function monotonePath(xs: number[], ys: number[]): string {
  const n = xs.length;
  if (n === 0) return '';
  if (n === 1) return `M${xs[0]},${ys[0]}`;
  const dx: number[] = [];
  const slope: number[] = [];
  for (let i = 0; i < n - 1; i += 1) {
    dx.push(xs[i + 1] - xs[i]);
    slope.push((ys[i + 1] - ys[i]) / (dx[i] || 1));
  }
  const m: number[] = [slope[0]];
  for (let i = 1; i < n - 1; i += 1) {
    if (slope[i - 1] * slope[i] <= 0) m.push(0);
    else {
      const w1 = 2 * dx[i] + dx[i - 1];
      const w2 = dx[i] + 2 * dx[i - 1];
      m.push((w1 + w2) / (w1 / slope[i - 1] + w2 / slope[i]));
    }
  }
  m.push(slope[n - 2]);
  let d = `M${xs[0].toFixed(2)},${ys[0].toFixed(2)}`;
  for (let i = 0; i < n - 1; i += 1) {
    const h = dx[i] / 3;
    d += `C${(xs[i] + h).toFixed(2)},${(ys[i] + m[i] * h).toFixed(2)} ${(xs[i + 1] - h).toFixed(2)},${(ys[i + 1] - m[i + 1] * h).toFixed(2)} ${xs[i + 1].toFixed(2)},${ys[i + 1].toFixed(2)}`;
  }
  return d;
}

/**
 * SPARKLINE — kartadagi mayda trend chizig'i.
 *
 * ⚠️ SVG `preserveAspectRatio="none"` bilan kartaning ENIGA cho'ziladi va
 * chiziq qalinligi `non-scaling-stroke` bilan saqlanadi. Oxirgi nuqta (jonli
 * puls) esa SVG ichida EMAS — HTML: cho'zilgan SVG'da doira ellipsga
 * aylanib qolardi.
 *
 * ⚠️ `null` qiymatlar tashlanadi (bo'sh soat chiziqni uzmaydi): bu yerda
 * gap «yo'nalish»da; uzilishlarni katta grafik ko'rsatadi.
 */
export function Sparkline({
  values,
  color,
  height = 34,
  domain,
  live = true,
  className,
  label,
}: {
  values: Array<number | null>;
  color: string;
  height?: number;
  /** Qat'iy o'q oralig'i (masalan ulush uchun [0, 100]). Bo'lmasa — ma'lumotdan. */
  domain?: [number, number];
  /** Oxirgi nuqtada «jonli» puls. */
  live?: boolean;
  className?: string;
  /** Ekran o'quvchi uchun. */
  label?: string;
}) {
  const gradientId = `spark-${useId().replace(/:/g, '')}`;
  const geometry = useMemo(() => {
    const points = values
      .map((value, index) => ({ value, index }))
      .filter(
        (p): p is { value: number; index: number } =>
          p.value !== null && Number.isFinite(p.value),
      );
    if (points.length < 2) return null;
    let lo = domain ? domain[0] : Math.min(...points.map((p) => p.value));
    let hi = domain ? domain[1] : Math.max(...points.map((p) => p.value));
    if (hi - lo < 1e-6) {
      lo -= 1;
      hi += 1;
    }
    const pad = domain ? 0 : (hi - lo) * 0.12;
    lo -= pad;
    hi += pad;
    const last = values.length - 1 || 1;
    const xs = points.map((p) => (p.index / last) * 100);
    // 2 px ichki chekka — chiziq yuqori/pastki chetda kesilmasin.
    const ys = points.map(
      (p) => 2 + (1 - (p.value - lo) / (hi - lo)) * (height - 4),
    );
    const line = monotonePath(xs, ys);
    const area = `${line}L${xs[xs.length - 1].toFixed(2)},${height}L${xs[0].toFixed(2)},${height}Z`;
    return {
      line,
      area,
      endX: xs[xs.length - 1],
      endY: ys[ys.length - 1],
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [values, domain?.[0], domain?.[1], height]);

  if (!geometry) {
    return (
      <div
        className={cn('flex items-end', className)}
        style={{ height }}
        aria-hidden
      >
        <span className="h-px w-full bg-[var(--border-subtle)]" />
      </div>
    );
  }

  return (
    <div
      className={cn('relative', className)}
      style={{ height }}
      role={label ? 'img' : undefined}
      aria-label={label}
    >
      <svg
        className="spark-svg absolute inset-0 h-full w-full overflow-visible"
        viewBox={`0 0 100 ${height}`}
        preserveAspectRatio="none"
        aria-hidden
      >
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity={0.26} />
            <stop offset="100%" stopColor={color} stopOpacity={0} />
          </linearGradient>
        </defs>
        <path d={geometry.area} fill={`url(#${gradientId})`} />
        <path
          d={geometry.line}
          fill="none"
          stroke={color}
          strokeWidth={1.75}
          strokeLinecap="round"
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      {live ? (
        <span
          aria-hidden
          className="spark-dot absolute size-[7px] -translate-x-1/2 -translate-y-1/2 rounded-full"
          style={{
            left: `${geometry.endX}%`,
            top: geometry.endY,
            background: color,
            ['--spark' as string]: color,
          }}
        />
      ) : null}
    </div>
  );
}
