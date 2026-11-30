import {
  Component,
  lazy,
  Suspense,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { DistrictGeoJson } from '@/shared/api/types';
import { cn } from '@/shared/utils/cn';
import type { DistrictMapProps } from './MapCanvas';

type Props = Omit<DistrictMapProps, 'geojson'> & {
  geojson: DistrictGeoJson | undefined;
};

/**
 * ANDIJON VILOYATI XARITASI — ommaviy kirish nuqtasi.
 *
 * ⚠️ Shartnoma (props) avvalgidek: dashboard va «Xarita» sahifasi uni
 * o'zgarishsiz chaqiradi. Ichki dvigatel — `MapCanvas.tsx`.
 *
 * ⚠️⚠️ Xarita dvigateli (MapLibre GL, ≈ 1 MB) KECHIKTIRIB yuklanadi:
 * dashboard'dagi raqamlar va jadval uni KUTMAYDI. `import type` faqat tip —
 * u bo'lakni oldindan yuklab yubormaydi.
 *
 * ⚠️ Bo'lak yuklanmasa (internet uzildi, yoki yangi deploy eski bo'lak
 * nomini o'chirdi) — xato CHEGARADA ushlanadi va «Qayta urinish» chiqadi.
 * Usiz rad etilgan `import()` butun dashboard'ni yiqitardi. Qayta urinishda
 * `lazy` YANGIDAN yaratiladi: React rad etilgan va'dani keshlab qoladi.
 */
export function DistrictMap(props: Props) {
  const { geojson, heightClass = 'h-[560px]', className } = props;
  const [attempt, setAttempt] = useState(0);
  const MapCanvas = useMemo(
    () => lazy(() => import('./MapCanvas')),
    // `attempt` — ataylab: har urinishda yangi `lazy`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [attempt],
  );

  if (!geojson) {
    return <MapSkeleton heightClass={heightClass} className={className} />;
  }
  return (
    <MapErrorBoundary
      key={attempt}
      onRetry={() => setAttempt((value) => value + 1)}
      heightClass={heightClass}
      className={className}
    >
      <Suspense
        fallback={
          <MapSkeleton heightClass={heightClass} className={className} />
        }
      >
        <MapCanvas {...props} geojson={geojson} />
      </Suspense>
    </MapErrorBoundary>
  );
}

class MapErrorBoundary extends Component<
  {
    children: ReactNode;
    onRetry: () => void;
    heightClass: string;
    className?: string;
  },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  componentDidCatch(error: unknown): void {
    console.warn('[xarita] yuklanmadi', error);
  }

  render(): ReactNode {
    if (!this.state.failed) return this.props.children;
    return (
      <div
        className={cn(
          'grid place-items-center rounded-card bg-[var(--surface-sunken)] p-6 text-center shadow-[inset_0_0_0_1px_var(--border-subtle)]',
          this.props.heightClass,
          this.props.className,
        )}
      >
        <div className="max-w-sm">
          <p className="font-display text-[15px] font-[720] text-strong">
            Xarita yuklanmadi
          </p>
          <p className="mt-1 text-meta text-muted">
            Tarmoq uzilgan yoki tizim yangilangan bo‘lishi mumkin. Qolgan
            ko‘rsatkichlar ishlashda davom etadi.
          </p>
          <button
            type="button"
            onClick={this.props.onRetry}
            className="mt-3 inline-flex h-8 items-center rounded-lg bg-brand-600 px-3 text-micro font-semibold text-white hover:bg-brand-700"
          >
            Qayta urinish
          </button>
        </div>
      </div>
    );
  }
}

function MapSkeleton({
  heightClass,
  className,
}: {
  heightClass: string;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'skeleton grid place-items-center rounded-card',
        heightClass,
        className,
      )}
    >
      <span className="label-eyebrow relative z-[1]">Xarita yuklanmoqda…</span>
    </div>
  );
}
