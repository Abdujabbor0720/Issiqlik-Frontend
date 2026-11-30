import type {
  ExpressionSpecification,
  LayerSpecification,
  StyleSpecification,
} from 'maplibre-gl';
import { BASEMAP } from '@/shared/constants/basemap';

/**
 * FON XARITASI USLUBI — «nazorat markazi» kartografiyasi.
 *
 * ⚠️⚠️ ASOS BETARAF, MA'LUMOT RANGLI. Premium kartografiyaning asosiy
 * qoidasi: fon (yo'l, suv, aholi punkti) sokin kulrang-ko'k va past
 * kontrastda; rang FAQAT bizning ma'lumotimizda (kotyol holati, harorat).
 * Rangli OSM uslubida to'q sariq yo'llar va yashil parklar holat
 * ranglari bilan raqobatlashardi — yashil «faol» nuqta yashil park ustida
 * yo'qolib ketardi.
 *
 * ⚠️ Har qatlam ATAYLAB tanlangan (OpenMapTiles sxemasi): ekin maydonlari,
 * do'konlar, avtobus bekatlari, uy raqamlari — yo'q. Viloyat masshtabida
 * ular faqat shovqin; ta'mirchiga kerak bo'lgan narsa — yo'l va mahalla nomi.
 *
 * ⚠️ Yozuvlar LOTINDA: `name:latin`, bo'lmasa `name`. Qo'shni Qirg'iziston
 * tomonidagi nomlar OSM'da kirillda va ular lotin yozuvlar orasida
 * «boshqa xarita bo'lagi» bo'lib ko'rinardi.
 */

export interface MapTheme {
  dark: boolean;
  background: string;
  water: string;
  waterLine: string;
  wood: string;
  residential: string;
  building: string;
  roadMajor: string;
  roadMajorCase: string;
  roadMid: string;
  roadMinor: string;
  rail: string;
  boundaryCountry: string;
  boundaryRegion: string;
  label: string;
  labelStrong: string;
  labelHalo: string;
  /** Tumanlar orasidagi chiziq. */
  districtLine: string;
  /** Tanlangan / sichqoncha ostidagi tuman chizig'i (brend). */
  accent: string;
  /** Viloyat tashqarisini xiralashtiruvchi niqob. */
  mask: string;
  maskOpacity: number;
}

export function mapTheme(dark: boolean): MapTheme {
  return dark
    ? {
        dark,
        background: '#0a121c',
        water: '#0c1f31',
        waterLine: '#123251',
        wood: '#0d1a1b',
        residential: '#101b28',
        building: '#152232',
        roadMajor: '#2a3d58',
        roadMajorCase: '#0a121c',
        roadMid: '#203048',
        roadMinor: '#18263a',
        rail: '#1f2c3d',
        boundaryCountry: '#4a5f7a',
        boundaryRegion: '#2b3b51',
        label: '#7387a0',
        labelStrong: '#b7c5d8',
        labelHalo: 'rgba(10,18,28,0.92)',
        districtLine: '#0a121c',
        accent: '#72b3fb',
        mask: '#060b13',
        maskOpacity: 0.62,
      }
    : {
        dark,
        background: '#e8edf2',
        water: '#c7dbef',
        waterLine: '#a9c8e6',
        wood: '#e2eae3',
        residential: '#e5eaf0',
        building: '#dbe2ea',
        roadMajor: '#ffffff',
        roadMajorCase: '#c3cedb',
        roadMid: '#ffffff',
        roadMinor: '#fbfcfd',
        rail: '#cdd5df',
        boundaryCountry: '#8d9db1',
        boundaryRegion: '#b4c0ce',
        label: '#5b6c82',
        labelStrong: '#26344a',
        labelHalo: 'rgba(255,255,255,0.94)',
        districtLine: '#ffffff',
        accent: '#0b5bb5',
        mask: '#e9eef4',
        maskOpacity: 0.58,
      };
}

/** Fon qatlamlari shu prefiks bilan — yoqish/o'chirish bitta filtr bilan. */
export const BASEMAP_PREFIX = 'bm-';
const SOURCE = 'basemap';

const LATIN_NAME: ExpressionSpecification = [
  'coalesce',
  ['get', 'name:latin'],
  ['get', 'name'],
];

const classIn = (...values: string[]): ExpressionSpecification => [
  'match',
  ['get', 'class'],
  values,
  true,
  false,
];

const notTunnel: ExpressionSpecification = [
  '!=',
  ['coalesce', ['get', 'brunnel'], ''],
  'tunnel',
];

const FONT_REGULAR = ['Noto Sans Regular'];
const FONT_BOLD = ['Noto Sans Bold'];

/**
 * Vektor fon qatlamlari. ⚠️ Faqat `paint` mavzuga bog'liq — `layout` va
 * `filter` o'zgarmaydi. Mavzu almashganda `applyBasemapTheme` faqat
 * `paint` ni qayta yozadi; uslubni qayta yuklash (`setStyle`) bizning
 * ma'lumot qatlamlarimizni ham o'chirib yuborardi.
 */
export function vectorBasemapLayers(t: MapTheme): LayerSpecification[] {
  const id = (name: string): string => `${BASEMAP_PREFIX}${name}`;
  return [
    {
      id: id('wood'),
      type: 'fill',
      source: SOURCE,
      'source-layer': 'landcover',
      minzoom: 8,
      filter: classIn('wood', 'forest'),
      paint: { 'fill-color': t.wood, 'fill-opacity': 0.7 },
    },
    {
      id: id('residential'),
      type: 'fill',
      source: SOURCE,
      'source-layer': 'landuse',
      minzoom: 9,
      filter: classIn('residential', 'suburb', 'neighbourhood'),
      paint: {
        'fill-color': t.residential,
        'fill-opacity': ['interpolate', ['linear'], ['zoom'], 9, 0.4, 12, 0.9],
      },
    },
    {
      id: id('water'),
      type: 'fill',
      source: SOURCE,
      'source-layer': 'water',
      filter: notTunnel,
      paint: { 'fill-color': t.water },
    },
    {
      id: id('waterway'),
      type: 'line',
      source: SOURCE,
      'source-layer': 'waterway',
      minzoom: 8,
      filter: [
        'all',
        notTunnel,
        [
          'any',
          classIn('river'),
          ['all', classIn('canal'), ['>=', ['zoom'], 9]],
          ['all', classIn('stream'), ['>=', ['zoom'], 12]],
        ],
      ],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': t.waterLine,
        'line-width': [
          'interpolate',
          ['exponential', 1.4],
          ['zoom'],
          8,
          0.6,
          12,
          1.6,
          15,
          3,
        ],
      },
    },
    {
      id: id('building'),
      type: 'fill',
      source: SOURCE,
      'source-layer': 'building',
      minzoom: 14,
      paint: {
        'fill-color': t.building,
        'fill-opacity': ['interpolate', ['linear'], ['zoom'], 14, 0, 15, 0.85],
      },
    },
    {
      id: id('rail'),
      type: 'line',
      source: SOURCE,
      'source-layer': 'transportation',
      minzoom: 10,
      filter: ['all', classIn('rail'), notTunnel],
      paint: {
        'line-color': t.rail,
        'line-width': 1,
        'line-dasharray': [3, 2],
      },
    },
    {
      id: id('road-minor'),
      type: 'line',
      source: SOURCE,
      'source-layer': 'transportation',
      minzoom: 12,
      filter: ['all', classIn('minor', 'service'), notTunnel],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': t.roadMinor,
        'line-width': [
          'interpolate',
          ['exponential', 1.5],
          ['zoom'],
          12,
          0.6,
          16,
          5,
        ],
      },
    },
    {
      id: id('road-mid-case'),
      type: 'line',
      source: SOURCE,
      'source-layer': 'transportation',
      minzoom: 10,
      filter: ['all', classIn('secondary', 'tertiary'), notTunnel],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': t.roadMajorCase,
        'line-opacity': 0.7,
        'line-width': [
          'interpolate',
          ['exponential', 1.5],
          ['zoom'],
          10,
          1.6,
          12,
          2.8,
          16,
          9,
        ],
      },
    },
    {
      id: id('road-mid'),
      type: 'line',
      source: SOURCE,
      'source-layer': 'transportation',
      minzoom: 9,
      filter: ['all', classIn('secondary', 'tertiary'), notTunnel],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': t.roadMid,
        'line-width': [
          'interpolate',
          ['exponential', 1.5],
          ['zoom'],
          9,
          0.5,
          12,
          1.6,
          16,
          7,
        ],
      },
    },
    {
      id: id('road-major-case'),
      type: 'line',
      source: SOURCE,
      'source-layer': 'transportation',
      minzoom: 7,
      filter: ['all', classIn('motorway', 'trunk', 'primary'), notTunnel],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': t.roadMajorCase,
        'line-width': [
          'interpolate',
          ['exponential', 1.5],
          ['zoom'],
          7,
          1,
          12,
          3.4,
          16,
          11,
        ],
      },
    },
    {
      id: id('road-major'),
      type: 'line',
      source: SOURCE,
      'source-layer': 'transportation',
      minzoom: 7,
      filter: ['all', classIn('motorway', 'trunk', 'primary'), notTunnel],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': t.roadMajor,
        'line-width': [
          'interpolate',
          ['exponential', 1.5],
          ['zoom'],
          7,
          0.5,
          12,
          2,
          16,
          8,
        ],
      },
    },
    {
      id: id('boundary-region'),
      type: 'line',
      source: SOURCE,
      'source-layer': 'boundary',
      minzoom: 6,
      filter: [
        'all',
        ['==', ['get', 'admin_level'], 4],
        ['!=', ['get', 'maritime'], 1],
      ],
      paint: {
        'line-color': t.boundaryRegion,
        'line-width': 1,
        'line-dasharray': [1, 2],
      },
    },
    {
      id: id('boundary-country'),
      type: 'line',
      source: SOURCE,
      'source-layer': 'boundary',
      filter: [
        'all',
        ['==', ['get', 'admin_level'], 2],
        ['!=', ['get', 'maritime'], 1],
      ],
      layout: { 'line-join': 'round' },
      paint: {
        'line-color': t.boundaryCountry,
        'line-width': ['interpolate', ['linear'], ['zoom'], 6, 1, 12, 2],
        'line-dasharray': [4, 2, 1, 2],
      },
    },
    {
      id: id('place-village'),
      type: 'symbol',
      source: SOURCE,
      'source-layer': 'place',
      minzoom: 11,
      filter: classIn('village', 'suburb'),
      layout: {
        'text-field': LATIN_NAME,
        'text-font': FONT_REGULAR,
        'text-size': ['interpolate', ['linear'], ['zoom'], 11, 10, 15, 12.5],
        'text-max-width': 8,
      },
      paint: {
        'text-color': t.label,
        'text-halo-color': t.labelHalo,
        'text-halo-width': 1.4,
      },
    },
    {
      id: id('place-town'),
      type: 'symbol',
      source: SOURCE,
      'source-layer': 'place',
      minzoom: 8.5,
      filter: classIn('town'),
      layout: {
        'text-field': LATIN_NAME,
        'text-font': FONT_REGULAR,
        'text-size': ['interpolate', ['linear'], ['zoom'], 8.5, 10, 13, 13.5],
        'text-max-width': 8,
      },
      paint: {
        'text-color': t.label,
        'text-halo-color': t.labelHalo,
        'text-halo-width': 1.5,
      },
    },
    {
      id: id('place-city'),
      type: 'symbol',
      source: SOURCE,
      'source-layer': 'place',
      minzoom: 5,
      filter: classIn('city'),
      layout: {
        'text-field': LATIN_NAME,
        'text-font': FONT_BOLD,
        'text-size': ['interpolate', ['linear'], ['zoom'], 6, 11, 12, 15],
        'text-max-width': 8,
        'text-letter-spacing': 0.02,
      },
      paint: {
        'text-color': t.labelStrong,
        'text-halo-color': t.labelHalo,
        'text-halo-width': 1.6,
      },
    },
    {
      id: id('country'),
      type: 'symbol',
      source: SOURCE,
      'source-layer': 'place',
      minzoom: 4,
      maxzoom: 10,
      filter: classIn('country'),
      layout: {
        'text-field': ['upcase', LATIN_NAME],
        'text-font': FONT_BOLD,
        'text-size': 11,
        'text-letter-spacing': 0.24,
      },
      paint: {
        'text-color': t.label,
        'text-halo-color': t.labelHalo,
        'text-halo-width': 1.5,
        'text-opacity': 0.75,
      },
    },
  ];
}

/**
 * Rastr fon (`.env` dagi eski `VITE_BASEMAP_URL`). ⚠️ Rangli tayllar
 * KUMUSHRANGGA tushiriladi, qorong'i rejimda esa xiralashtiriladi —
 * sababi yuqorida: asos betaraf bo'lishi kerak.
 */
function rasterBasemapLayers(t: MapTheme): LayerSpecification[] {
  return [
    {
      id: `${BASEMAP_PREFIX}raster`,
      type: 'raster',
      source: SOURCE,
      paint: t.dark
        ? {
            'raster-saturation': -0.85,
            'raster-brightness-max': 0.32,
            'raster-contrast': 0.1,
          }
        : {
            'raster-saturation': -0.85,
            'raster-brightness-min': 0.12,
            'raster-contrast': -0.08,
          },
    },
  ];
}

export function basemapLayers(t: MapTheme): LayerSpecification[] {
  return BASEMAP.kind === 'raster'
    ? rasterBasemapLayers(t)
    : vectorBasemapLayers(t);
}

/**
 * BOSHLANG'ICH USLUB — fon va manba. Bizning ma'lumot qatlamlari (tumanlar,
 * kotyollar) uslub yuklangach `layers.ts` orqali QO'SHILADI.
 */
export function buildStyle(
  t: MapTheme,
  showBasemap: boolean,
): StyleSpecification {
  const visibility = showBasemap ? 'visible' : 'none';
  return {
    version: 8,
    glyphs: BASEMAP.glyphs,
    sources: {
      [SOURCE]:
        BASEMAP.kind === 'raster'
          ? {
              type: 'raster',
              tiles: [BASEMAP.url],
              tileSize: 256,
              maxzoom: 19,
              attribution: BASEMAP.attribution,
            }
          : { type: 'vector', url: BASEMAP.url },
    },
    layers: [
      {
        id: 'background',
        type: 'background',
        paint: { 'background-color': t.background },
      },
      ...basemapLayers(t).map(
        (layer) =>
          ({
            ...layer,
            layout: { ...(layer.layout ?? {}), visibility },
          }) as LayerSpecification,
      ),
    ],
  };
}
