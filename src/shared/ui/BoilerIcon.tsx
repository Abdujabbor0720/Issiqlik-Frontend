import { forwardRef, type SVGProps } from 'react';
import type { LucideIcon, LucideProps } from 'lucide-react';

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
 * IKKI KO'RINISH, BITTA SILUET:
 *   • `BoilerIcon` — bir rangli (menyu, 16 px): asl `boiler-48-bold` shakli;
 *   • `boilerIllustrationSvg` / `BoilerIllustration` — RANGLI (xarita pini,
 *     KPI): o'sha siluet asosida qatlamli chizma — metall korpus, yashil
 *     indikatorli displey, olov kamerasida to'q sariq alanga, QIZIL (issiq
 *     oqim, «chiqish») va KO'K (qaytish, «kirish») quvurlar. Rang bezak emas:
 *     tizim aynan shu ikki quvur haroratini o'lchaydi.
 *
 * ⚠️ Rangli chizmada GRADIENT YO'Q, faqat tekis ranglar: HTML markerlarda
 * bir xil `id` li gradient bir necha marta takrorlanadi va birinchi nusxa
 * yashirilsa (masalan `display:none` ota), qolganlarining rangi yo'qolardi.
 *
 * ⚠️⚠️ BITTA manba: menyu, KPI, kotyollar sahifasi va xarita pini shu
 * fayldan oladi — ikki joyda chizilsa, birinchi tuzatishdayoq ajralib ketardi.
 */

/** Asl `energy-icons:boiler-48-bold` (viewBox 0 0 48 48). */
const BOILER_MONO_PATHS = [
  'M36.75 7A1.75 1.75 0 0 0 35 5.25H13A1.75 1.75 0 0 0 11.25 7v28c0 .967.783 1.75 1.75 1.75h22A1.75 1.75 0 0 0 36.75 35zm2.5 28A4.25 4.25 0 0 1 35 39.25H13A4.25 4.25 0 0 1 8.75 35V7A4.25 4.25 0 0 1 13 2.75h22A4.25 4.25 0 0 1 39.25 7z',
  'M17.25 13.75h13.5v-3.5h-13.5zm16 .25A2.25 2.25 0 0 1 31 16.25H17A2.25 2.25 0 0 1 14.75 14v-4A2.25 2.25 0 0 1 17 7.75h14A2.25 2.25 0 0 1 33.25 10zm-5.9 12.875c0-.868-.12-1.663-.343-2.357a6 6 0 0 1-.457.382a1.25 1.25 0 0 1-2-1c0-.859-.368-1.818-1.256-2.752c-.433 1.05-.97 1.9-1.411 2.632c-.697 1.154-1.133 1.985-1.133 3.095c0 .922.325 1.69.858 2.223c.53.53 1.338.902 2.442.902c1.103 0 1.912-.373 2.441-.902c.534-.534.859-1.3.859-2.223m2.5 0c0 1.527-.55 2.949-1.591 3.99c-1.046 1.046-2.513 1.635-4.21 1.635c-1.696 0-3.163-.59-4.208-1.635c-1.042-1.041-1.591-2.463-1.591-3.99c0-1.865.789-3.222 1.492-4.387c.718-1.189 1.381-2.232 1.682-3.733a1.252 1.252 0 0 1 1.92-.795c1.29.86 2.287 1.888 2.92 3.023a1.25 1.25 0 0 1 1.71.178c1.296 1.513 1.876 3.582 1.876 5.714M16.75 44v-6a1.25 1.25 0 1 1 2.5 0v6a1.25 1.25 0 1 1-2.5 0m12 0v-6a1.25 1.25 0 1 1 2.5 0v6a1.25 1.25 0 1 1-2.5 0',
] as const;

/** Rangli chizmaning ichki qismi (viewBox 0 0 48 48). */
const ILLUSTRATION_BODY = `
<rect x="15.2" y="34" width="4.8" height="12" rx="2.4" fill="#e5483b"/>
<rect x="16.4" y="35.5" width="1.3" height="8.6" rx=".65" fill="#ff9e92"/>
<rect x="28" y="34" width="4.8" height="12" rx="2.4" fill="#2f80ed"/>
<rect x="29.2" y="35.5" width="1.3" height="8.6" rx=".65" fill="#93c3ff"/>
<rect x="8.4" y="2.4" width="31.2" height="35.6" rx="5.2" fill="#2b3d55"/>
<rect x="10.4" y="4.4" width="27.2" height="31.6" rx="3.5" fill="#f1f5f9"/>
<path d="M31.2 4.4h2.9a3.5 3.5 0 0 1 3.5 3.5v24.6a3.5 3.5 0 0 1-3.5 3.5h-2.9z" fill="#d7e0ea"/>
<rect x="14.4" y="8.2" width="19.2" height="8.4" rx="2.1" fill="#1b2a3e"/>
<rect x="16.7" y="10.9" width="8.6" height="3" rx="1" fill="#3ee08a"/>
<circle cx="29.7" cy="12.4" r="1.55" fill="#ffc247"/>
<circle cx="24" cy="26.8" r="7.9" fill="#1b2a3e"/>
<circle cx="24" cy="26.8" r="7.9" fill="none" stroke="#9fb0c4" stroke-width="1.1"/>
<path d="M24.3 19.9c1.1 2.4 4.25 3.75 4.25 7.5a4.55 4.55 0 0 1-9.1 0c0-1.7.74-2.95 1.73-3.95.2 1.24 1 2.08 2.08 2.33-.5-2.48.25-4.55 1.04-5.88Z" fill="#ff6b2c"/>
<path d="M24.15 24.3c.6 1.1 1.9 1.78 1.9 3.48a2 2 0 0 1-4 0c0-.9.45-1.55 1-2 .08.6.45 1 .95 1.15-.15-1 .05-1.88.15-2.63Z" fill="#ffd25a"/>`;

/** RANGLI chizma — HTML satri (xarita pini React'siz chiziladi). */
export function boilerIllustrationSvg(size: number): string {
  return `<svg class="iss-boiler-art" width="${size}" height="${size}" viewBox="0 0 48 48" aria-hidden="true" focusable="false">${ILLUSTRATION_BODY}</svg>`;
}

/** RANGLI chizma — React (KPI, kotyollar sahifasi). */
export function BoilerIllustration({
  size = 28,
  className,
}: {
  size?: number;
  className?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      aria-hidden="true"
      focusable="false"
      className={className}
      dangerouslySetInnerHTML={{ __html: ILLUSTRATION_BODY }}
    />
  );
}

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
