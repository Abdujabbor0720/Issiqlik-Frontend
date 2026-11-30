import { forwardRef, type SVGProps } from 'react';
import type { LucideIcon, LucideProps } from 'lucide-react';

/**
 * KOTYOL BELGISI — tizimning yagona qozon piktogrammasi.
 *
 * Shakl — POL QOZONI: korpus, tepada MO'RI (tutun quvuri), korpusda katta
 * ALANGA (ichida ikkinchi, kichik alanga — olov «yonib turibdi»), boshqaruv
 * paneli chizig'i, ostida oyoqchalar. ⚠️ Dumaloq olov oynasi ATAYLAB yo'q:
 * kichik pinda u kir yuvish mashinasiga o'xshab qolardi. Qozonxonadagi
 * isitish qozonining eng tanish siluetti: bir qarashda «olov yonayotgan
 * qozon» bo'lib o'qiladi.
 *
 * ⚠️ Ilgari Pictogrammers MDI `water-boiler` (devoriy suv isitgich) asosida
 * edi — kichik pinda u «robot» ga o'xshab, kotyol ekanligi bilinmasdi
 * (foydalanuvchi e'tirozi, 2026-11-30). Bu chizma — o'zimizniki.
 *
 * ⚠️⚠️ BITTA manba: xarita pini (HTML satri), menyu va KPI kartasi shu
 * yo'llardan foydalanadi. Ikki joyda alohida chizilsa, ular birinchi
 * tuzatishdayoq ajralib ketardi va tizim ikki xil «kotyol» ko'rsatardi.
 *
 * ⚠️ To'ldirilgan (fill) piktogramma, konturli EMAS: xarita pinida u 20–24 px
 * o'lchamda rangli fon ustida turadi va ingichka kontur u yerda erib ketardi.
 * Mayda tafsilot (manometr, bir nechta tugma) ATAYLAB yo'q — o'sha o'lchamda
 * ular faqat «dog'» bo'lib, siluetni buzardi.
 */
export const BOILER_GLYPH_PATHS = {
  /** Korpus + mo'ri; boshqaruv paneli va alanga KESIB olingan (`evenodd`). */
  body: 'M14.6 1.5h3.8V6h-3.8zM5.9 6h12.2a2.4 2.4 0 0 1 2.4 2.4v9.8a2.4 2.4 0 0 1-2.4 2.4H5.9a2.4 2.4 0 0 1-2.4-2.4V8.4A2.4 2.4 0 0 1 5.9 6ZM6.6 8.1h4.6v1.4H6.6zM12.25 10.3c.75 1.7 2.95 2.7 2.95 5.35a3.2 3.2 0 0 1-6.4 0c0-1.2.53-2.1 1.23-2.82.14.88.7 1.47 1.47 1.65-.35-1.75.16-3.22.75-4.18Z',
  /** Ichki (kichik) alanga va oyoqchalar. */
  details:
    'M12.05 15.1c.42.75 1.25 1.2 1.25 2.2a1.3 1.3 0 0 1-2.6 0c0-.6.3-1.05.68-1.35.05.42.3.7.62.78-.08-.62.02-1.17.05-1.63ZM5.6 20.6h2.9v1.9H5.6Zm9.9 0h2.9v1.9h-2.9Z',
} as const;

/** HTML satri uchun (MapLibre markerlari React'siz chiziladi). */
export function boilerGlyphSvg(size: number, color = 'currentColor'): string {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="${color}" aria-hidden="true" focusable="false"><path fill-rule="evenodd" d="${BOILER_GLYPH_PATHS.body}"/><path d="${BOILER_GLYPH_PATHS.details}"/></svg>`;
}

/**
 * React komponenti — `lucide-react` ikonkasi bilan AYNI shartnoma
 * (`size`, `className`), shuning uchun `StatCard`, menyu va tugmalar uni
 * boshqa ikonkalar qatorida qabul qiladi. `strokeWidth` e'tiborsiz
 * qoldiriladi: piktogramma to'ldirilgan.
 */
export const BoilerIcon = forwardRef<SVGSVGElement, LucideProps>(
  function BoilerIcon(
    {
      size = 24,
      color = 'currentColor',
      strokeWidth: _strokeWidth,
      absoluteStrokeWidth: _absolute,
      ...rest
    },
    ref,
  ) {
    return (
      <svg
        ref={ref}
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill={color}
        aria-hidden="true"
        focusable="false"
        {...(rest as SVGProps<SVGSVGElement>)}
      >
        <path fillRule="evenodd" d={BOILER_GLYPH_PATHS.body} />
        <path d={BOILER_GLYPH_PATHS.details} />
      </svg>
    );
  },
) as unknown as LucideIcon;
