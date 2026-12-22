import {
  forwardRef,
  useId,
  useMemo,
  type CSSProperties,
  type SVGProps,
} from 'react';
import type { LucideIcon, LucideProps } from 'lucide-react';
import { THERMAL_NONE, thermalHex } from '@/shared/constants/thermal';
import { cn } from '@/shared/utils/cn';

/*
 * TERMOMETR — kotyol belgisining JONLI ko'rinishi.
 *
 * Shisha naycha, simob ustuni, shkala chiziqlari va o'ng tomonda ↑/↓
 * strelkalar. Belgi HARORATNI O'ZI AYTADI:
 *   • simob BALANDLIGI va RANGI — joriy harorat (termal shkala, `thermal.ts`);
 *   • shkala chiziqlari simob yetgan joygacha harorat rangida yonadi;
 *   • harorat KO'TARILSA — ↑ strelka issiq rangda, ustundan yuqoriga oqim;
 *     TUSHSA — ↓ strelka sovuq rangda, oqim pastga; o'zgarmasa — tinch.
 *
 * ⚠️⚠️ BITTA chizma: React (`Thermometer`) ham, xarita pini (React'siz,
 * `thermoHtml`) ham `thermoSvgMarkup` dan oladi. Ikki joyda chizilsa,
 * birinchi tuzatishdayoq xaritadagi termometr KPI'dagidan farq qilib qolardi.
 *
 * ⚠️⚠️ Ma'lumot SVG ichiga YOZILMAYDI — faqat o'rama elementdagi CSS
 * o'zgaruvchilari (`--lvl` daraja 0…1, `--tc` rang) va `data-trend` /
 * `data-state`. Shu tufayli yangi o'lchov kelganda SVG qayta qurilmaydi,
 * simob ESKI darajadan yangisiga silliq suriladi (`@property` bilan
 * ro'yxatdan o'tgan `--lvl` — simob va shkala chiziqlari AYNI qiymatdan
 * o'qiydi, shuning uchun chiziq simob unga yetgan lahzada yonadi).
 */

export type ThermoTrend = 'up' | 'down' | 'flat';
export type ThermoState = 'live' | 'none' | 'offline';

export interface ThermoReading {
  temperature: number | null | undefined;
  trend?: ThermoTrend;
  /** Aloqa yo'q — belgi «so'nadi» (rangsiz, strelkalar xira). */
  offline?: boolean;
}

/* ─────────────────────────── Geometriya ─────────────────────────── */

const VIEW_W = 40;
const VIEW_H = 64;

/** Nisbat (eni / bo'yi). */
export const THERMO_ASPECT = VIEW_W / VIEW_H;

/** Berilgan bo'y uchun JUFT en, px — markaz butun pikselga tushsin. */
export function thermoWidth(height: number): number {
  return 2 * Math.round((height * THERMO_ASPECT) / 2);
}

/*
 * Simob yo'li: daraja 1 da ustun cho'qqisi y=6, daraja 0 da y=46 (kolba
 * tepasi). ⚠️ `COLUMN_SPAN` CSS dagi `translateY(... * 40px)` bilan AYNI.
 */
const COLUMN_TOP = 6;
const COLUMN_SPAN = 40;

/** Shkala chiziqlari (pastdan yuqoriga) — y koordinatasi. */
const TICKS = [43, 38, 33, 28, 23, 18, 13, 8] as const;

/* ─────────────────────────── Shkala ─────────────────────────── */

/**
 * Harorat → simob darajasi. 10 °C — kolba tepasi, 85 °C — naycha cho'qqisi:
 * me'yordagi qozon (55–70 °C) ustunning uchdan ikki qismida turadi va
 * yuqoriga ham, pastga ham o'zgarish ko'rinadigan joy qoladi.
 */
const SCALE_MIN = 10;
const SCALE_MAX = 85;
/** O'lchov yo'q — kolba ustida ozgina kulrang simob (bo'sh naycha «buzuq» ko'rinardi). */
const LEVEL_FLOOR = 0.06;

export function thermoLevel(t: number | null | undefined): number {
  if (t === null || t === undefined || !Number.isFinite(t)) return LEVEL_FLOOR;
  const k = (t - SCALE_MIN) / (SCALE_MAX - SCALE_MIN);
  return Math.min(1, Math.max(LEVEL_FLOOR, k));
}

/* ─────────────────────────── Yo'nalish ─────────────────────────── */

/**
 * Yo'nalish chegarasi, °C. ⚠️ Undan kichik tebranish (datchik shovqini
 * ±0,1°) strelkani qimirlatmaydi — aks holda belgi har daqiqada «isiyapti
 * / soviyapti» deb almashib, nazorat ekranida asabiy ko'rinardi.
 */
export const TREND_STEP = 0.3;

export function thermoTrend(
  prev: number | null | undefined,
  next: number | null | undefined,
  step = TREND_STEP,
): ThermoTrend {
  if (
    prev === null ||
    prev === undefined ||
    next === null ||
    next === undefined
  )
    return 'flat';
  if (!Number.isFinite(prev) || !Number.isFinite(next)) return 'flat';
  const delta = next - prev;
  if (delta >= step) return 'up';
  if (delta <= -step) return 'down';
  return 'flat';
}

/** Qator (masalan, soatlik o'rtacha) → oxirgi ikki o'lchov yo'nalishi. */
export function seriesTrend(
  series: ReadonlyArray<number | null> | undefined,
): ThermoTrend {
  const values = (series ?? []).filter(
    (v): v is number => v !== null && Number.isFinite(v),
  );
  if (values.length < 2) return 'flat';
  return thermoTrend(values[values.length - 2], values[values.length - 1]);
}

/*
 * JONLI YO'NALISH XOTIRASI — xarita pinlari uchun (serverda trend yo'q,
 * faqat joriy harorat keladi).
 *
 * ⚠️ «Langar» bilan: yangi o'lchov oldingisiga emas, OXIRGI YO'NALISH
 * BELGILANGAN qiymatga solishtiriladi. Daqiqasiga 0,1° dan sekin isiyotgan
 * qozon ham bir necha daqiqada chegaradan o'tib «↑» oladi; oldingisiga
 * solishtirilsa u hech qachon o'tmasdi.
 * ⚠️ Yo'nalish `TREND_HOLD_MS` davomida yangilanmasa — tinch holatga
 * qaytadi: to'xtagan isish abadiy «↑» bo'lib turmasin.
 * ⚠️ Modul darajasida: tumanni almashtirib qaytganda pin qayta quriladi,
 * lekin yo'nalish yo'qolmaydi.
 */
const TREND_HOLD_MS = 6 * 60_000;
const trendMemory = new Map<
  string,
  { anchor: number; trend: ThermoTrend; at: number }
>();

export function trackTrend(
  key: string,
  temperature: number | null | undefined,
  now = Date.now(),
): ThermoTrend {
  if (
    temperature === null ||
    temperature === undefined ||
    !Number.isFinite(temperature)
  ) {
    trendMemory.delete(key);
    return 'flat';
  }
  const memo = trendMemory.get(key);
  if (!memo) {
    trendMemory.set(key, { anchor: temperature, trend: 'flat', at: now });
    return 'flat';
  }
  const step = thermoTrend(memo.anchor, temperature);
  if (step !== 'flat') {
    memo.anchor = temperature;
    memo.trend = step;
    memo.at = now;
  } else if (memo.trend !== 'flat' && now - memo.at > TREND_HOLD_MS) {
    memo.trend = 'flat';
  }
  return memo.trend;
}

/* ─────────────────────────── Holat → CSS ─────────────────────────── */

interface ThermoVars {
  lvl: string;
  tc: string;
  state: ThermoState;
  trend: ThermoTrend;
}

function thermoVars({
  temperature,
  trend = 'flat',
  offline,
}: ThermoReading): ThermoVars {
  const known =
    temperature !== null &&
    temperature !== undefined &&
    Number.isFinite(temperature);
  const state: ThermoState = offline ? 'offline' : known ? 'live' : 'none';
  return {
    lvl: thermoLevel(temperature).toFixed(4),
    tc: state === 'live' ? thermalHex(temperature) : THERMAL_NONE,
    state,
    /* Jonli o'lchovsiz yo'nalish yo'q — «so'ngan» qozonda strelka o'ynamaydi. */
    trend: state === 'live' ? trend : 'flat',
  };
}

/* ─────────────────────────── Chizma ─────────────────────────── */

/**
 * SVG belgisi — ma'lumotsiz, faqat geometriya. `uid` — gradiyent va kesish
 * id'lari uchun: xaritada 40 ta pin bo'lsa, bitta id'ni bo'lishsa, birinchi
 * pin o'chirilganda qolganlarining gradiyenti yo'qolardi.
 */
export function thermoSvgMarkup(uid: string): string {
  const id = (s: string): string => `${uid}-${s}`;

  const ticks = TICKS.map((y, i) => {
    const major = i % 2 === 0;
    const x1 = major ? 4 : 7;
    /* Chiziq simob cho'qqisi shu y ga yetganda yonadi: y = 6 + (1 − lvl)·40. */
    const at = (1 - (y - COLUMN_TOP) / COLUMN_SPAN).toFixed(3);
    const cls = major ? 'th-tick is-major' : 'th-tick';
    return `<line class="${cls}" x1="${x1}" y1="${y}" x2="12" y2="${y}"/><line class="${cls} is-on" style="--at:${at}" x1="${x1}" y1="${y}" x2="12" y2="${y}"/>`;
  }).join('');

  const up = 'M33 14.2 38.2 22.6H27.8Z';
  const down = 'M27.8 29.4H38.2L33 37.8Z';

  return `<svg viewBox="0 0 ${VIEW_W} ${VIEW_H}" aria-hidden="true" focusable="false"><defs><linearGradient id="${id('g')}" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stop-color="#a7b2c1"/><stop offset=".3" stop-color="#e4e9f0"/><stop offset=".48" stop-color="#fbfcfe"/><stop offset=".72" stop-color="#dce3eb"/><stop offset="1" stop-color="#a1adbd"/></linearGradient><linearGradient id="${id('l')}" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stop-color="#000" stop-opacity=".26"/><stop offset=".34" stop-color="#fff" stop-opacity=".34"/><stop offset=".56" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".22"/></linearGradient><radialGradient id="${id('b')}" cx=".36" cy=".32" r=".74"><stop offset="0" stop-color="#fff" stop-opacity=".72"/><stop offset=".24" stop-color="#fff" stop-opacity=".16"/><stop offset=".6" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".3"/></radialGradient><linearGradient id="${id('f')}" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".62"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient><clipPath id="${id('c')}"><rect x="17.5" y="5.5" width="5" height="48" rx="2.5"/></clipPath></defs><g class="th-ticks">${ticks}</g><path class="th-glass" fill="url(#${id('g')})" d="M14.5 45.25V7.5a5.5 5.5 0 0 1 11 0v37.75a9.5 9.5 0 1 1-11 0Z"/><rect class="th-groove" x="17.1" y="5.1" width="5.8" height="44" rx="2.9"/><circle class="th-groove" cx="20" cy="53" r="7.3"/><g clip-path="url(#${id('c')})"><g class="th-col"><rect class="th-liq" x="17.5" y="${COLUMN_TOP}" width="5" height="50"/><rect x="17.5" y="${COLUMN_TOP}" width="5" height="50" fill="url(#${id('l')})"/><rect class="th-flow" x="17.5" y="0" width="5" height="12" fill="url(#${id('f')})"/><rect class="th-meniscus" x="17.9" y="${COLUMN_TOP}" width="4.2" height="1.3" rx=".65"/></g></g><circle class="th-liq" cx="20" cy="53" r="6.6"/><circle cx="20" cy="53" r="6.6" fill="url(#${id('b')})"/><rect class="th-shine" x="16.1" y="7.6" width="1.3" height="35" rx=".65"/><ellipse class="th-shine is-spot" cx="16.9" cy="49.6" rx="2.1" ry="1.25" transform="rotate(-40 16.9 49.6)"/><g class="th-arrows"><path class="th-arrow th-up th-echo" d="${up}"/><path class="th-arrow th-down th-echo" d="${down}"/><path class="th-arrow th-up" d="${up}"/><path class="th-arrow th-down" d="${down}"/></g></svg>`;
}

/* ─────────────────────── Xarita pini (React'siz) ─────────────────────── */

let uidSeq = 0;
function nextUid(): string {
  uidSeq += 1;
  return `issth${uidSeq.toString(36)}`;
}

/**
 * Termometr — HTML satri (MapLibre markeri oddiy DOM oladi). `intro` —
 * birinchi chiqishda simob kolbadan ko'tarilib to'ladi; holat o'zgarib pin
 * QAYTA qurilganda (`intro: false`) darhol joyida turadi.
 */
export function thermoHtml(
  height: number,
  reading: ThermoReading,
  { intro = true, delay = 0 }: { intro?: boolean; delay?: number } = {},
): string {
  const v = thermoVars(reading);
  const width = thermoWidth(height);
  return `<span class="iss-thermo${intro ? '' : ' no-intro'}" data-trend="${v.trend}" data-state="${v.state}" style="width:${width}px;height:${height}px;--lvl:${v.lvl};--tc:${v.tc};--th-delay:${delay.toFixed(2)}s" aria-hidden="true">${thermoSvgMarkup(nextUid())}</span>`;
}

/** Jonli o'lchov — JOYIDA yangilash (simob eski darajadan silliq suriladi). */
export function updateThermo(el: HTMLElement, reading: ThermoReading): void {
  const v = thermoVars(reading);
  if (el.style.getPropertyValue('--lvl') !== v.lvl)
    el.style.setProperty('--lvl', v.lvl);
  if (el.style.getPropertyValue('--tc') !== v.tc)
    el.style.setProperty('--tc', v.tc);
  if (el.dataset.state !== v.state) el.dataset.state = v.state;
  if (el.dataset.trend !== v.trend) el.dataset.trend = v.trend;
}

/* ─────────────────────────── React ─────────────────────────── */

/**
 * Termometr — React (KPI, kotyollar sahifasi). `size` — BO'YI, px.
 *
 * ⚠️ `dangerouslySetInnerHTML` ataylab: chizma xarita pini bilan BITTA
 * manbadan. Satr `uid` ga bog'liq va `useMemo` da — qayta render SVG'ni
 * qayta qurmaydi, faqat o'ramadagi CSS o'zgaruvchilari yangilanadi va
 * simob silliq suriladi. Satrda tashqi ma'lumot yo'q.
 */
export function Thermometer({
  size = 32,
  temperature,
  trend,
  offline,
  intro = true,
  className,
}: ThermoReading & { size?: number; intro?: boolean; className?: string }) {
  const rawId = useId();
  const markup = useMemo(
    () => ({
      __html: thermoSvgMarkup(`issth${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`),
    }),
    [rawId],
  );
  const v = thermoVars({ temperature, trend, offline });
  const style = {
    width: thermoWidth(size),
    height: size,
    '--lvl': v.lvl,
    '--tc': v.tc,
  } as CSSProperties;

  return (
    <span
      className={cn('iss-thermo', !intro && 'no-intro', className)}
      data-trend={v.trend}
      data-state={v.state}
      style={style}
      aria-hidden="true"
      dangerouslySetInnerHTML={markup}
    />
  );
}

/* ─────────────────────── Bir rangli (menyu) ─────────────────────── */

/**
 * BIR RANGLI termometr — `lucide-react` ikonkasi bilan AYNI shartnoma
 * (`size`, `color`, `strokeWidth`, `className`), menyu uni boshqa
 * ikonkalar qatorida qabul qiladi. Menyu bandiga sichqoncha kelganda yoki
 * band faol bo'lganda simob ko'tariladi (`index.css`, `.iss-thermo-mono`).
 */
export const ThermometerIcon = forwardRef<SVGSVGElement, LucideProps>(
  function ThermometerIcon(
    {
      size = 24,
      color = 'currentColor',
      strokeWidth = 2,
      absoluteStrokeWidth,
      className,
      ...rest
    },
    ref,
  ) {
    const sw = absoluteStrokeWidth
      ? (Number(strokeWidth) * 24) / Number(size)
      : Number(strokeWidth);
    return (
      <svg
        ref={ref}
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke={color}
        strokeWidth={sw}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        focusable="false"
        className={cn('iss-thermo-mono', className)}
        {...(rest as SVGProps<SVGSVGElement>)}
      >
        <path d="M7.75 13.64V4.75a2.25 2.25 0 0 1 4.5 0v8.89a4.25 4.25 0 1 1-4.5 0Z" />
        <path d="M3.5 6.25h1.6M3.5 10h1.6" />
        <path
          className="thm-merc"
          d="M10 16V7.6"
          pathLength={1}
          strokeWidth={sw * 0.85}
        />
        <circle cx="10" cy="17.25" r="1.75" fill={color} stroke="none" />
        <path
          className="thm-up"
          d="M18 3.9 20.4 7.9H15.6Z"
          fill={color}
          strokeWidth={1}
        />
        <path
          className="thm-down"
          d="M15.6 11.1H20.4L18 15.1Z"
          fill={color}
          strokeWidth={1}
        />
      </svg>
    );
  },
) as unknown as LucideIcon;
