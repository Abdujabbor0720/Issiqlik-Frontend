import type {
  ExpressionSpecification,
  LayerSpecification,
  Map as MaplibreMap,
} from 'maplibre-gl';
import { BOILER_STATUS, ROOM_CONDITION } from '@/shared/constants/status';
import { THERMAL_STOPS } from '@/shared/constants/thermal';
import type { MapTheme } from './style';

/**
 * MA'LUMOT QATLAMLARI — tumanlar, viloyat konturi, kotyollar.
 *
 * ⚠️⚠️ DEKLARATIV: qatlamlar ro'yxati HAR DOIM bir xil (faqat ko'rinish,
 * rang, filtr o'zgaradi) va `syncLayers` farqni o'zi topib qo'llaydi.
 * Qatlam olib tashlanib qayta qo'shilsa, uning tartibi buzilib (kotyol
 * nuqtalari tuman ostiga tushib) qolardi va har o'zgarishda xarita
 * «miltillardi».
 */

export type MapMode = 'status' | 'thermal';
export type MapView = 'region' | 'district';

export interface LayerState {
  theme: MapTheme;
  mode: MapMode;
  view: MapView;
  selectedId: string | null;
  threeD: boolean;
  basemap: boolean;
}

export const SOURCES = {
  districts: 'iss-districts',
  mask: 'iss-mask',
  outline: 'iss-outline',
  boilers: 'iss-boilers',
  columns: 'iss-columns',
} as const;

export const LAYERS = {
  mask: 'iss-mask',
  districtFill: 'iss-district-fill',
  districtLine: 'iss-district-line',
  outlineGlow: 'iss-outline-glow',
  outline: 'iss-outline',
  districtHover: 'iss-district-hover',
  selectedGlow: 'iss-selected-glow',
  selected: 'iss-selected',
  thermal: 'iss-thermal',
  columns: 'iss-columns',
  cold: 'iss-boiler-cold',
  alarm: 'iss-boiler-alarm',
  dot: 'iss-boiler-dot',
} as const;

/**
 * TERMAL SHKALA — `shared/constants/thermal.ts` (dashboard bilan AYNI).
 * ⚠️ Termal rejimda holat nuqtalari termal rangga o'tadi va afsona ham
 * almashadi — bitta ekranda ikki xil «qizil» (ishlamayapti / issiq) bo'lmaydi.
 */
export { THERMAL_STOPS };
const NO_READING = '#8494a9';

function thermalColor(value: ExpressionSpecification): ExpressionSpecification {
  return [
    'interpolate',
    ['linear'],
    value,
    ...THERMAL_STOPS.flat(),
  ] as unknown as ExpressionSpecification;
}

/** Kotyol harorati: `-999` — o'lchov yo'q (`geometry.ts` ga qarang). */
const TEMP: ExpressionSpecification = ['get', 'temperature'];
const HAS_TEMP: ExpressionSpecification = ['>', TEMP, -100];

const STATUS_COLOR: ExpressionSpecification = [
  'match',
  ['get', 'status'],
  'active',
  BOILER_STATUS.active.hex,
  'medium',
  BOILER_STATUS.medium.hex,
  'inactive',
  BOILER_STATUS.inactive.hex,
  BOILER_STATUS.offline.hex,
];

const HOVER: ExpressionSpecification = [
  'boolean',
  ['feature-state', 'hover'],
  false,
];

/**
 * Tuman to'ldirmasi — HOLAT rejimida «ishlayotganlar ulushi».
 *
 * ⚠️ Chegaralar (80% / 55%) jadval va chiziqlardagi foiz chipi bilan AYNI:
 * xaritada «sariq» tuman jadvalda ham sariq chip bilan turadi.
 * ⚠️ Rang juda xira (alfa) — u fon, asosiy gap kotyol nuqtalarida.
 */
function workingTint(dark: boolean): ExpressionSpecification {
  /* ⚠️ To'q fonda RANG YORQINROQ, shaffoflik esa pastroq: to'q sariq to'q
     ko'k ustida xira alfa bilan loyqa-jigarrang bo'lib qolardi. */
  return [
    'case',
    ['==', ['get', 'total'], 0],
    NO_READING,
    ['>=', ['get', 'workingPercent'], 80],
    dark ? '#34c486' : '#1f9d63',
    ['>=', ['get', 'workingPercent'], 55],
    dark ? '#f2bd4b' : '#e7a232',
    dark ? '#f2665a' : '#d9483d',
  ];
}

const AVG_THERMAL: ExpressionSpecification = [
  'case',
  ['==', ['typeof', ['get', 'avgTemperature']], 'number'],
  thermalColor(['to-number', ['get', 'avgTemperature']]),
  NO_READING,
];

const visible = (on: boolean): 'visible' | 'none' => (on ? 'visible' : 'none');

/**
 * Holatdan qatlamlar ro'yxati. Tartib — pastdan yuqoriga.
 */
export function dataLayers(s: LayerState): LayerSpecification[] {
  const { theme: t, mode, view, selectedId, threeD, basemap } = s;
  const district = view === 'district';
  const sel = selectedId ?? '';
  const thermal = mode === 'thermal';

  /* ⚠️ Shaffoflik fon xaritasiga qarab: ko'chalar ustida to'ldirma xira
     bo'lmasa, «qozonxona qaysi ko'chada» degan savol javobsiz qolardi. */
  const base = thermal
    ? basemap
      ? t.dark
        ? 0.3
        : 0.26
      : 0.5
    : basemap
      ? t.dark
        ? 0.13
        : 0.15
      : t.dark
        ? 0.17
        : 0.24;

  const fillOpacity: ExpressionSpecification = district
    ? [
        'case',
        ['==', ['get', 'districtId'], sel],
        basemap ? 0.06 : base * 0.7,
        ['case', HOVER, base * 0.7, base * 0.25],
      ]
    : ['case', HOVER, Math.min(0.9, base + 0.14), base];

  return [
    {
      id: LAYERS.mask,
      type: 'fill',
      source: SOURCES.mask,
      layout: { visibility: visible(basemap) },
      paint: { 'fill-color': t.mask, 'fill-opacity': t.maskOpacity },
    },
    {
      id: LAYERS.districtFill,
      type: 'fill',
      source: SOURCES.districts,
      paint: {
        'fill-color': thermal ? AVG_THERMAL : workingTint(t.dark),
        'fill-opacity': fillOpacity,
        'fill-opacity-transition': { duration: 260, delay: 0 },
        'fill-color-transition': { duration: 420, delay: 0 },
      },
    },
    {
      id: LAYERS.districtLine,
      type: 'line',
      source: SOURCES.districts,
      layout: { 'line-join': 'round' },
      paint: {
        'line-color': t.districtLine,
        'line-width': district ? 1 : basemap ? 1.4 : 1.6,
        'line-opacity': district ? 0.7 : basemap ? 0.95 : 1,
      },
    },
    {
      id: LAYERS.outlineGlow,
      type: 'line',
      source: SOURCES.outline,
      layout: { 'line-join': 'round', 'line-cap': 'round' },
      paint: {
        'line-color': t.accent,
        'line-width': district ? 5 : 9,
        'line-blur': district ? 4 : 7,
        'line-opacity': t.dark ? 0.34 : 0.22,
      },
    },
    {
      id: LAYERS.outline,
      type: 'line',
      source: SOURCES.outline,
      layout: { 'line-join': 'round', 'line-cap': 'round' },
      paint: {
        'line-color': t.accent,
        'line-width': district ? 1.1 : 1.8,
        'line-opacity': district ? 0.55 : 0.9,
      },
    },
    {
      id: LAYERS.districtHover,
      type: 'line',
      source: SOURCES.districts,
      layout: { 'line-join': 'round' },
      paint: {
        'line-color': t.accent,
        'line-width': ['case', HOVER, 2.2, 0],
        'line-opacity': ['case', HOVER, 0.9, 0],
      },
    },
    {
      id: LAYERS.selectedGlow,
      type: 'line',
      source: SOURCES.districts,
      filter: ['==', ['get', 'districtId'], sel],
      layout: { 'line-join': 'round', visibility: visible(district) },
      paint: {
        'line-color': t.accent,
        'line-width': 10,
        'line-blur': 8,
        'line-opacity': t.dark ? 0.45 : 0.3,
      },
    },
    {
      id: LAYERS.selected,
      type: 'line',
      source: SOURCES.districts,
      filter: ['==', ['get', 'districtId'], sel],
      layout: { 'line-join': 'round', visibility: visible(district) },
      paint: { 'line-color': t.accent, 'line-width': 2.6 },
    },
    {
      /* ⚠️ TERMAL «NUR» — har kotyol O'Z harorati rangida tarqaladi
         (issiqlik kamerasi ko'rinishi). Zichlik xaritasi (`heatmap`) EMAS:
         unda rang kotyollar SONIDAN chiqadi va 20 ta sovuq kotyol bitta
         issiq kotyoldan «issiqroq» ko'rinib qolardi. */
      id: LAYERS.thermal,
      type: 'circle',
      source: SOURCES.boilers,
      layout: { visibility: visible(thermal) },
      paint: {
        'circle-color': ['case', HAS_TEMP, thermalColor(TEMP), NO_READING],
        'circle-radius': [
          'interpolate',
          ['exponential', 1.6],
          ['zoom'],
          7,
          13,
          9,
          23,
          11,
          42,
          14,
          96,
        ],
        'circle-blur': 0.9,
        'circle-opacity': ['case', HAS_TEMP, t.dark ? 0.62 : 0.55, 0.22],
        'circle-pitch-alignment': 'map',
      },
    },
    {
      /* ⚠️ 3D ISSIQLIK USTUNLARI — balandlik = harorat. Rang ham termal:
         uzun qizil ustun — qizigan qozon, past ko'k — sovuq. O'lchovi yo'q
         kotyol — yerdagi kulrang «tanga» (yo'qolib qolmaydi). */
      id: LAYERS.columns,
      type: 'fill-extrusion',
      source: SOURCES.columns,
      layout: { visibility: visible(threeD) },
      paint: {
        'fill-extrusion-color': [
          'case',
          HAS_TEMP,
          thermalColor(TEMP),
          NO_READING,
        ],
        'fill-extrusion-height': [
          'case',
          HAS_TEMP,
          ['*', ['max', TEMP, 4], district ? 34 : 190],
          district ? 40 : 220,
        ],
        'fill-extrusion-base': 0,
        'fill-extrusion-opacity': 0.92,
        'fill-extrusion-vertical-gradient': true,
      },
    },
    {
      /* Sovuq xonasi bor bino — nuqtadan uzoqroqda ingichka KO'K halqa
         (afsonada bor). Nishon-halqadan kattaroq: ikkalasi bitta kotyolda
         uchrashsa ham bir-birini yopmaydi. */
      id: LAYERS.cold,
      type: 'circle',
      source: SOURCES.boilers,
      filter: ['>', ['get', 'cold'], 0],
      layout: { visibility: visible(!district) },
      paint: {
        'circle-radius': ['interpolate', ['linear'], ['zoom'], 7, 7.4, 9, 9.2, 11, 11.6],
        'circle-color': 'rgba(0,0,0,0)',
        'circle-stroke-color': ROOM_CONDITION.cold.hex,
        'circle-stroke-width': 1,
        'circle-stroke-opacity': 0.85,
        'circle-pitch-alignment': 'map',
      },
    },
    {
      /* ⚠️ «ISHLAMAYAPTI» — nuqta atrofida ingichka NISHON-halqa (qat'iy,
         harakatsiz). Ilgari katta qizil to'lqin doiralari edi va ular
         xaritani «o'yinchoq» qilib qo'yardi; endi signal — shakl orqali,
         sokin kichik to'lqin esa faqat qo'shimcha (CSS, `iss-sonar`). */
      id: LAYERS.alarm,
      type: 'circle',
      source: SOURCES.boilers,
      filter: ['==', ['get', 'status'], 'inactive'],
      layout: { visibility: visible(!district && !thermal) },
      paint: {
        'circle-radius': ['interpolate', ['linear'], ['zoom'], 7, 5, 9, 6.4, 11, 8.4],
        'circle-color': 'rgba(0,0,0,0)',
        'circle-stroke-color': BOILER_STATUS.inactive.hex,
        'circle-stroke-width': 1.1,
        'circle-stroke-opacity': 0.9,
        'circle-pitch-alignment': 'map',
      },
    },
    {
      /* ⚠️ Viloyat ko'rinishida kotyol — WebGL nuqta (DOM emas): 2000 ta
         kotyol ham xaritani qotirmaydi. Tuman ko'rinishida uning o'rnini
         3D qozon pini egallaydi (`markers.ts`).
         ⚠️ USLUB — kartografik, «konfet» emas: kichik to'liq nuqta va nozik
         to'q hoshiya; ALOQA YO'Q — ichi bo'sh kulrang halqa («signal yo'q»).
         Holat rang VA shakl bilan beriladi — rangni ajratmaydigan odam uchun
         ham o'qiladi. */
      id: LAYERS.dot,
      type: 'circle',
      source: SOURCES.boilers,
      layout: { visibility: visible(!district) },
      paint: {
        'circle-color': [
          'case',
          ['==', ['get', 'status'], 'offline'],
          'rgba(0,0,0,0)',
          thermal ? ['case', HAS_TEMP, thermalColor(TEMP), NO_READING] : STATUS_COLOR,
        ],
        'circle-radius': [
          'interpolate',
          ['linear'],
          ['zoom'],
          7,
          ['case', HOVER, 3.8, 2.3],
          9,
          ['case', HOVER, 4.8, 3.1],
          11,
          ['case', HOVER, 6.4, 4.4],
        ],
        'circle-stroke-color': [
          'case',
          ['==', ['get', 'status'], 'offline'],
          t.dark ? '#8a9ab0' : '#7a8aa0',
          t.dark ? 'rgba(6,11,19,0.95)' : '#ffffff',
        ],
        'circle-stroke-width': [
          'case',
          ['==', ['get', 'status'], 'offline'],
          1.3,
          1,
        ],
        'circle-opacity': 0.96,
        'circle-pitch-alignment': 'map',
      },
    },
  ];
}

/* ───────────────────────── Moslovchi (reconciler) ───────────────────────── */

const applied = new WeakMap<MaplibreMap, Map<string, string>>();

function remember(map: MaplibreMap, key: string, value: unknown): boolean {
  let cache = applied.get(map);
  if (!cache) {
    cache = new Map();
    applied.set(map, cache);
  }
  const json = JSON.stringify(value ?? null);
  if (cache.get(key) === json) return false;
  cache.set(key, json);
  return true;
}

/**
 * Qatlamlarni holatga keltirish: yo'g'ini qo'shadi, borining FAQAT
 * o'zgargan xususiyatini yozadi.
 *
 * ⚠️ Har xususiyat alohida taqqoslanadi: `setPaintProperty` har chaqiruvda
 * qatlamni qayta hisoblaydi va o'zgarmagan rangni qayta yozish ham kadrni
 * qimmatlashtirardi.
 */
export function syncLayers(
  map: MaplibreMap,
  specs: LayerSpecification[],
): void {
  for (const spec of specs) {
    if (!map.getLayer(spec.id)) {
      map.addLayer(spec);
      const cache = applied.get(map) ?? new Map<string, string>();
      applied.set(map, cache);
      for (const [k, v] of Object.entries(
        (spec as { paint?: object }).paint ?? {},
      )) {
        cache.set(`${spec.id}|p|${k}`, JSON.stringify(v ?? null));
      }
      for (const [k, v] of Object.entries(
        (spec as { layout?: object }).layout ?? {},
      )) {
        cache.set(`${spec.id}|l|${k}`, JSON.stringify(v ?? null));
      }
      cache.set(
        `${spec.id}|f`,
        JSON.stringify((spec as { filter?: unknown }).filter ?? null),
      );
      continue;
    }
    const paint = (spec as { paint?: Record<string, unknown> }).paint ?? {};
    for (const [k, v] of Object.entries(paint)) {
      if (remember(map, `${spec.id}|p|${k}`, v)) {
        map.setPaintProperty(spec.id, k, v);
      }
    }
    const layout = (spec as { layout?: Record<string, unknown> }).layout ?? {};
    for (const [k, v] of Object.entries(layout)) {
      if (remember(map, `${spec.id}|l|${k}`, v)) {
        map.setLayoutProperty(spec.id, k, v);
      }
    }
    const filter = (spec as { filter?: unknown }).filter ?? null;
    if (remember(map, `${spec.id}|f`, filter)) {
      map.setFilter(spec.id, filter as Parameters<MaplibreMap['setFilter']>[1]);
    }
  }
}

/** Uslub butunlay qayta yuklansa (mavzu emas — `setStyle`), kesh tozalanadi. */
export function forgetLayers(map: MaplibreMap): void {
  applied.delete(map);
}
