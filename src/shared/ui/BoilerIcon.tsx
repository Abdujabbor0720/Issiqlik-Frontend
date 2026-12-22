import { forwardRef, type SVGProps } from 'react';
import type { LucideIcon, LucideProps } from 'lucide-react';
import boiler3d46 from '@/assets/map/boiler-3d-46.webp';
import boiler3d60 from '@/assets/map/boiler-3d-60.webp';
import boiler3d92 from '@/assets/map/boiler-3d-92.webp';
import boiler3d120 from '@/assets/map/boiler-3d-120.webp';
import boiler3d138 from '@/assets/map/boiler-3d-138.webp';
import boiler3d180 from '@/assets/map/boiler-3d-180.webp';

/*
 * KOTYOL BELGISI — tizimning yagona qozon piktogrammasi.
 *
 * Manba: «Energy Icons» to'plamidagi `boiler-48-bold` — issiqlik-energetika
 * sohasi uchun maxsus chizilgan professional to'plam (gaz qozoni: korpus,
 * displey, olov kamerasi, quvurlar). Iconify katalogidan tanlangan.
 *
 *   Energy Icons — https://github.com/Sam-r-passmore/energy-icons
 *   MIT License. Copyright (c) 2026 Sam Passmore (ItsSam)
 *
 *   Permission is hereby granted, free of charge, to any person obtaining a
 *   copy of this software and associated documentation files (the
 *   "Software"), to deal in the Software without restriction, including
 *   without limitation the rights to use, copy, modify, merge, publish,
 *   distribute, sublicense, and/or sell copies of the Software, and to permit
 *   persons to whom the Software is furnished to do so, subject to the
 *   following conditions: The above copyright notice and this permission
 *   notice shall be included in all copies or substantial portions of the
 *   Software. THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND.
 *
 * IKKI KO'RINISH:
 *   • `BoilerIcon` — bir rangli (menyu, 16 px): asl `boiler-48-bold` shakli;
 *   • `Boiler3D` / `boiler3dImg` — 3D RENDER (xarita pini, KPI, kotyollar
 *     sahifasi): pastdagi izohga qarang.
 *
 * ⚠️⚠️ BITTA manba: menyu, KPI, kotyollar sahifasi va xarita pini shu
 * fayldan oladi — ikki joyda chizilsa, birinchi tuzatishdayoq ajralib ketardi.
 *
 * ⚠️⚠️ HOZIR ZAXIRADA (2026-12-22 dan joriy belgi — termometr). Ekranlar bu
 * faylni to'g'ridan-to'g'ri emas, `KotyolBelgi.tsx` orqali oladi; shu 3D
 * qozonni qaytarish uchun o'sha yerdagi `KOTYOL_BELGI` ni 'qozon3d' qiling.
 * Fayl, rasmlar (`assets/map/boiler-3d-*.webp`) va CSS ataylab o'chirilmagan.
 */

/*
 * 3D RENDER — xarita pini, KPI va kotyollar sahifasi uchun ASOSIY belgi.
 *
 * Bu rasm emas, haqiqiy 3D model: `design/boiler-3d/scene.html` (three.js,
 * PBR materiallar, studiya yorug'ligi, ~100 ming uchburchak) va undan
 * eksport qilingan `design/boiler-3d/boiler.glb` (Blender va boshqa 3D
 * dasturlarda ochiladi). Zamonaviy devoriy gaz qozoni: emal korpus va old
 * qopqoq, koaksial mo'ri, xrom halqali katta oynada qatlamli alanga (ko'k
 * asos, to'q sariq tana), pastki qora panelda «65°C» LCD, tugmalar va
 * manometr; quvurlar — QIZIL (issiq oqim), SARIQ (gaz), KO'K (qaytish),
 * mis fitinglar va rangli jo'mraklar. Sahna o'zimizniki — litsenziya
 * cheklovi yo'q.
 *
 * ⚠️ Displey va oyna JOYLASHUVI ataylab: displey + katta tugma tepada,
 * dumaloq oyna pastda bo'lganda kichik o'lchamda kir yuvish mashinasiga
 * o'xshab qolardi. Panel pastga, olovli oyna yuqoriga olingan.
 *
 * ⚠️ Qayta render: sahnani headless Chrome'da `?size=2048&yaw=0.55` bilan
 * ochib, shaffof fon bilan skrinshot oling, qozon chegarasiga (2% chekka
 * bilan) kesib, 46/60/92/120/138/180 px bo'yli WebP'larga (juft en, yengil
 * o'tkirlashtirish) kichraytiring; nisbat o'zgarsa `BOILER_3D_ASPECT` va
 * `BOILER_3D_SOURCES` dagi enlar ham yangilanadi.
 */
/**
 * ⚠️⚠️ TINIQLIK — har ekran zichligi uchun OLDINDAN tayyorlangan o'lcham.
 * Bitta katta rasmni brauzer 3 baravar kichraytirsa, u «yumshoq» (xira)
 * chiqadi. Endi 1x/2x/3x (oddiy pin 60 px, telefon 46 px) Lanczos bilan
 * bosqichma-bosqich kichraytirilib, yengil o'tkirlashtirilgan; brauzer
 * `srcset` dan kerakligini o'zi tanlaydi. Eni har doim JUFT — markaz butun
 * pikselga tushadi (toq enda yarim piksel siljish rasmni xiralashtirardi).
 */
const BOILER_3D_SOURCES: Array<[string, number]> = [
  [boiler3d46, 22],
  [boiler3d60, 30],
  [boiler3d92, 46],
  [boiler3d120, 58],
  [boiler3d138, 68],
  [boiler3d180, 88],
];
const BOILER_3D_SRCSET = BOILER_3D_SOURCES.map(
  ([url, w]) => `${url} ${w}w`,
).join(', ');

/** Zaxira manba (srcset'ni bilmaydigan muhit uchun). */
export const BOILER_3D_URL: string = boiler3d120;

/** Render nisbati (eni / bo'yi) — rasm qozon siluetiga kesilgan, vertikal. */
export const BOILER_3D_ASPECT = 0.486;

/** Berilgan bo'y uchun JUFT en, px — tayyor rasmlar bilan AYNI qoida. */
export function boiler3dWidth(height: number): number {
  return 2 * Math.round((height * BOILER_3D_ASPECT) / 2);
}

/** 3D qozon — HTML satri (xarita pini React'siz chiziladi). `height` — bo'yi, px. */
export function boiler3dImg(height: number): string {
  const width = boiler3dWidth(height);
  return `<img class="iss-boiler-3d" src="${BOILER_3D_URL}" srcset="${BOILER_3D_SRCSET}" sizes="${width}px" width="${width}" height="${height}" style="width:${width}px;height:${height}px" alt="" draggable="false" decoding="async" />`;
}

/** 3D qozon — React (KPI, kotyollar sahifasi). `size` — BO'YI, px. */
export function Boiler3D({
  size = 32,
  className,
}: {
  size?: number;
  className?: string;
}) {
  const width = boiler3dWidth(size);
  return (
    <img
      src={BOILER_3D_URL}
      srcSet={BOILER_3D_SRCSET}
      sizes={`${width}px`}
      width={width}
      height={size}
      style={{ width, height: size }}
      alt=""
      aria-hidden="true"
      draggable={false}
      decoding="async"
      className={className}
    />
  );
}

/** Asl `energy-icons:boiler-48-bold` (viewBox 0 0 48 48). */
const BOILER_MONO_PATHS = [
  'M36.75 7A1.75 1.75 0 0 0 35 5.25H13A1.75 1.75 0 0 0 11.25 7v28c0 .967.783 1.75 1.75 1.75h22A1.75 1.75 0 0 0 36.75 35zm2.5 28A4.25 4.25 0 0 1 35 39.25H13A4.25 4.25 0 0 1 8.75 35V7A4.25 4.25 0 0 1 13 2.75h22A4.25 4.25 0 0 1 39.25 7z',
  'M17.25 13.75h13.5v-3.5h-13.5zm16 .25A2.25 2.25 0 0 1 31 16.25H17A2.25 2.25 0 0 1 14.75 14v-4A2.25 2.25 0 0 1 17 7.75h14A2.25 2.25 0 0 1 33.25 10zm-5.9 12.875c0-.868-.12-1.663-.343-2.357a6 6 0 0 1-.457.382a1.25 1.25 0 0 1-2-1c0-.859-.368-1.818-1.256-2.752c-.433 1.05-.97 1.9-1.411 2.632c-.697 1.154-1.133 1.985-1.133 3.095c0 .922.325 1.69.858 2.223c.53.53 1.338.902 2.442.902c1.103 0 1.912-.373 2.441-.902c.534-.534.859-1.3.859-2.223m2.5 0c0 1.527-.55 2.949-1.591 3.99c-1.046 1.046-2.513 1.635-4.21 1.635c-1.696 0-3.163-.59-4.208-1.635c-1.042-1.041-1.591-2.463-1.591-3.99c0-1.865.789-3.222 1.492-4.387c.718-1.189 1.381-2.232 1.682-3.733a1.252 1.252 0 0 1 1.92-.795c1.29.86 2.287 1.888 2.92 3.023a1.25 1.25 0 0 1 1.71.178c1.296 1.513 1.876 3.582 1.876 5.714M16.75 44v-6a1.25 1.25 0 1 1 2.5 0v6a1.25 1.25 0 1 1-2.5 0m12 0v-6a1.25 1.25 0 1 1 2.5 0v6a1.25 1.25 0 1 1-2.5 0',
] as const;

/**
 * BIR RANGLI belgi — `lucide-react` ikonkasi bilan AYNI shartnoma
 * (`size`, `className`, `color`), shuning uchun menyu uni boshqa ikonkalar
 * qatorida qabul qiladi. `strokeWidth` e'tiborsiz: piktogramma to'ldirilgan.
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
        viewBox="0 0 48 48"
        fill={color}
        aria-hidden="true"
        focusable="false"
        {...(rest as SVGProps<SVGSVGElement>)}
      >
        {BOILER_MONO_PATHS.map((d) => (
          <path key={d.slice(0, 12)} d={d} />
        ))}
      </svg>
    );
  },
) as unknown as LucideIcon;
