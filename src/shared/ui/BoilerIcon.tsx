import { forwardRef, type SVGProps } from 'react';
import type { LucideIcon, LucideProps } from 'lucide-react';

/**
 * KOTYOL BELGISI — tizimning yagona qozon piktogrammasi.
 *
 * Asos — Pictogrammers «Material Design Icons» to'plamidagi `water-boiler`
 * (Apache-2.0, https://pictogrammers.com/library/mdi/icon/water-boiler/):
 * devoriy gaz kotyoli siluetti va ostidagi ikki quvur. ⚠️ O'ZGARTIRILGAN:
 * korpusdagi manometr doirasi o'rniga ALANGA oynasi qo'yilgan — belgi bir
 * qarashda «suv isitgich» emas, «isitish qozoni» bo'lib o'qilsin.
 *
 * ⚠️⚠️ BITTA manba: xarita pini (HTML satri), menyu va KPI kartasi shu
 * yo'llardan foydalanadi. Ikki joyda alohida chizilsa, ular birinchi
 * tuzatishdayoq ajralib ketardi va tizim ikki xil «kotyol» ko'rsatardi.
 *
 * ⚠️ To'ldirilgan (fill) piktogramma, konturli EMAS: xarita pinida u 15–20 px
 * o'lchamda rangli fon ustida turadi va ingichka kontur u yerda erib ketardi.
 */
export const BOILER_GLYPH_PATHS = {
  /** Korpus — alanga va displey chizig'i KESIB olingan (`evenodd`). */
  body: 'M8 2h8a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2Zm4.1 2.6c.1 1.05.68 1.78 1.36 2.5.7.74 1.29 1.5 1.29 2.62a2.75 2.75 0 0 1-5.5 0c0-.86.36-1.55.9-2.15.07.62.42 1.05.95 1.2-.2-1.47.33-2.9 1-4.17ZM10 14.5h4V16h-4z',
  /** Quvurlar — korpus ostidan chapga va o'ngga. */
  pipes:
    'M9 18h2v2a2 2 0 0 1-2 2H6v-2h3v-2Zm4 0h2v2h3v2h-3a2 2 0 0 1-2-2v-2Z',
} as const;

/** HTML satri uchun (MapLibre markerlari React'siz chiziladi). */
export function boilerGlyphSvg(size: number, color = 'currentColor'): string {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="${color}" aria-hidden="true" focusable="false"><path fill-rule="evenodd" d="${BOILER_GLYPH_PATHS.body}"/><path d="${BOILER_GLYPH_PATHS.pipes}"/></svg>`;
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
        <path d={BOILER_GLYPH_PATHS.pipes} />
      </svg>
    );
  },
) as unknown as LucideIcon;
