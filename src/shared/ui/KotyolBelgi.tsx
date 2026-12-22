import type { LucideIcon } from 'lucide-react';
import { Boiler3D, BoilerIcon, boiler3dImg, boiler3dWidth } from './BoilerIcon';
import {
  Thermometer,
  ThermometerIcon,
  thermoHtml,
  thermoWidth,
  trackTrend,
  updateThermo,
  type ThermoTrend,
} from './Thermometer';

/*
 * KOTYOL BELGISI — QAYSI ko'rinish ishlatilishini hal qiladigan YAGONA joy.
 *
 *   'termometr' — animatsiyali termometr (`Thermometer.tsx`): simob va rang
 *                 haroratdan, ↑/↓ strelkalar isish / sovishdan. JORIY.
 *   'qozon3d'   — avvalgi belgi (`BoilerIcon.tsx`): 3D qozon render'i
 *                 (xarita, KPI, kotyollar sahifasi) va Energy Icons menyu
 *                 belgisi. ZAXIRADA — fayl, rasmlar va CSS o'chirilmagan.
 *
 * ⚠️⚠️ ESKISIGA QAYTARISH: pastdagi `KOTYOL_BELGI` qiymatini 'qozon3d' ga
 * almashtiring — boshqa hech narsa o'zgarmaydi. Menyu, xarita pini, KPI va
 * kotyollar sahifasi shu fayldan oladi; to'g'ridan-to'g'ri `BoilerIcon` yoki
 * `Thermometer` import qilinsa, kalit u joyni almashtira olmay qolardi.
 */
export type KotyolBelgiTuri = 'termometr' | 'qozon3d';

export const KOTYOL_BELGI: KotyolBelgiTuri = 'termometr';

const THERMO = KOTYOL_BELGI === 'termometr';

export type { ThermoTrend };
export { seriesTrend } from './Thermometer';

/** Menyu belgisi — `lucide-react` shartnomasi (bir rangli). */
export const KotyolMenuIcon: LucideIcon = THERMO ? ThermometerIcon : BoilerIcon;

/** Rangli belgi — KPI va kotyollar sahifasi. `size` — BO'YI, px. */
export function KotyolBadge({
  size = 32,
  temperature,
  trend,
  offline,
  className,
}: {
  size?: number;
  temperature?: number | null;
  trend?: ThermoTrend;
  offline?: boolean;
  className?: string;
}) {
  return THERMO ? (
    <Thermometer
      size={size}
      temperature={temperature}
      trend={trend}
      offline={offline}
      className={className}
    />
  ) : (
    <Boiler3D size={size} className={className} />
  );
}

/* ─────────────────────── Xarita pini (React'siz) ─────────────────────── */

export interface KotyolPinReading {
  /** Yo'nalish xotirasi kaliti — kotyol id'si. */
  id: string;
  temperature: number | null;
  offline: boolean;
}

/** Berilgan bo'y uchun belgi ENI, px (juft). */
export function kotyolPinWidth(height: number): number {
  return THERMO ? thermoWidth(height) : boiler3dWidth(height);
}

/**
 * Pin ichidagi belgi — HTML satri. `intro` — birinchi chiqish animatsiyasi,
 * `delay` — pinlar bir vaqtda «otilib» chiqmasligi uchun kichik siljish, s.
 */
export function kotyolPinHtml(
  height: number,
  reading: KotyolPinReading,
  { intro, delay }: { intro: boolean; delay: number },
): string {
  if (!THERMO) return boiler3dImg(height);
  return thermoHtml(
    height,
    {
      temperature: reading.temperature,
      offline: reading.offline,
      trend: trackTrend(reading.id, reading.temperature),
    },
    { intro, delay },
  );
}

/** Jonli harorat — pin QAYTA qurilmasdan, joyida. 3D qozonda o'zgaradigan narsa yo'q. */
export function updateKotyolPin(
  root: HTMLElement,
  reading: KotyolPinReading,
): void {
  if (!THERMO) return;
  const el = root.querySelector<HTMLElement>('.iss-thermo');
  if (!el) return;
  updateThermo(el, {
    temperature: reading.temperature,
    offline: reading.offline,
    trend: trackTrend(reading.id, reading.temperature),
  });
}
