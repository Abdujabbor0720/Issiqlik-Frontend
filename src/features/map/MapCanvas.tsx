import maplibregl, {
  type GeoJSONSource,
  type MapGeoJSONFeature,
  type MapMouseEvent,
  type PaddingOptions,
} from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import {
  ArrowLeft,
  Box,
  Layers,
  Maximize2,
  Minimize2,
  Minus,
  Plus,
} from 'lucide-react';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type {
  BoilerPoint,
  DistrictGeoJson,
  DistrictStats,
} from '@/shared/api/types';
import { BASEMAP_DEFAULT_ON } from '@/shared/constants/basemap';
import {
  BOILER_STATUS,
  ROOM_CONDITION,
  STATUS_ORDER,
} from '@/shared/constants/status';
import { usePrefersReducedMotion } from '@/shared/hooks/useMediaQuery';
import { StatusRing } from '@/shared/ui/StatusRing';
import { cn } from '@/shared/utils/cn';
import { formatNumber, formatTemperature } from '@/shared/utils/format';
import { useUiStore } from '@/store/ui.store';
import {
  bboxToBox,
  boilersCollection,
  columnsCollection,
  geometryBounds,
  maskPolygon,
  regionOutline,
  type LngLatBox,
} from './engine/geometry';
import {
  LAYERS,
  SOURCES,
  THERMAL_STOPS,
  dataLayers,
  syncLayers,
  type MapMode,
} from './engine/layers';
import {
  boilerCardHtml,
  boilerPinElement,
  districtBadgeElement,
  districtBadgeSize,
  districtCardHtml,
  fillPin,
  pinMetrics,
  updateDistrictBadge,
  updatePinTemperature,
  neighbourElement,
  pinSignature,
  rippleElement,
  sonarElement,
  thermalHex,
} from './engine/markers';
import { FlowOverlay, type FlowHub, type FlowItem } from './engine/flow';
import { thermalHex as thermalColorOf } from '@/shared/constants/thermal';
import { basemapLayers, buildStyle, mapTheme } from './engine/style';

export interface DistrictMapProps {
  geojson: DistrictGeoJson;
  /** Kotyol nuqtalari (tanlov bo'lsa — faqat o'sha tumanniki). */
  points?: BoilerPoint[];
  /** Tanlangan tuman (umumiy filtrdan). `null` — butun viloyat. */
  selectedId: string | null;
  /** Tuman tanlandi / tanlov bekor qilindi (`null`). */
  onSelectDistrict: (id: string | null) => void;
  /** Kotyol bosildi. */
  onPointClick?: (point: BoilerPoint) => void;
  heightClass?: string;
  className?: string;
}

/** Qo'shni hududlar — mo'ljal uchun yorliqlar (`[lng, lat]`). */
const NEIGHBOURS: Array<{ label: string; at: [number, number] }> = [
  { label: 'Namangan viloyati', at: [72.62, 41.055] },
  { label: 'Farg‘ona viloyati', at: [71.86, 40.43] },
  { label: 'Qirg‘iziston', at: [72.98, 40.36] },
];

/** Tor xarita (telefon) — belgilar kichikroq, tuman paneli yashiriladi. */
const COMPACT_WIDTH = 640;

/** 3D ko'rinish kamerasi. */
const PITCH_3D = 54;
const BEARING_3D = -18;

/**
 * Ko'rsatma siljishi — MapLibre uni qaysi tomonga AG'DARSA ham (xarita
 * chetida tepaga joy bo'lmasa — pastga) belgining USTIGA tushmasin.
 * ⚠️ Bitta `[x, y]` siljish ag'darilganda ham «yuqoriga» qo'llanib, karta
 * pinning ustiga tushardi va sichqoncha ostida titrash paydo bo'lardi.
 */
function aroundOffset(
  dx: number,
  dy: number,
  { up, down, side }: { up: number; down: number; side: number },
): maplibregl.Offset {
  return {
    center: [dx, dy - up],
    top: [dx, dy + down],
    'top-left': [dx, dy + down],
    'top-right': [dx, dy + down],
    bottom: [dx, dy - up],
    'bottom-left': [dx, dy - up],
    'bottom-right': [dx, dy - up],
    left: [dx + side, dy - up / 2],
    right: [dx - side, dy - up / 2],
  };
}

/** MapLibre'ning ichki matnlari — o'zbekcha. */
const UZ_LOCALE: Record<string, string> = {
  'CooperativeGesturesHandler.WindowsHelpText':
    'Xaritani kattalashtirish uchun Ctrl + g‘ildirakdan foydalaning',
  'CooperativeGesturesHandler.MacHelpText':
    'Xaritani kattalashtirish uchun ⌘ + g‘ildirakdan foydalaning',
  'CooperativeGesturesHandler.MobileHelpText':
    'Xaritani surish uchun ikki barmoqdan foydalaning',
  'AttributionControl.ToggleAttribution': 'Xarita manbalari',
  'Map.Title': 'Xarita',
  'Marker.Title': 'Belgi',
  'Popup.Close': 'Yopish',
};

/**
 * WebGL bormi. ⚠️ Sinov konteksti darhol YO'Q QILINADI: brauzer bir vaqtda
 * ~16 ta WebGL kontekstiga ruxsat beradi va tashlab qo'yilgani xaritaning
 * o'zini «kontekst yo'qoldi» holatiga tushirishi mumkin edi.
 */
function hasWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = (canvas.getContext('webgl2') ??
      canvas.getContext('webgl')) as WebGLRenderingContext | null;
    if (!gl) return false;
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return true;
  } catch {
    return false;
  }
}

type MarkerEntry = {
  marker: maplibregl.Marker;
  el: HTMLElement;
  sig: string;
  /** Ekrandagi siljish (yonma-yon pinlar yelpig'ichi), px. */
  offset?: [number, number];
};

/** Pinlarni joylashtirish tartibi — eng muhimi (ishlamayapti) o'z joyida qoladi. */
const PIN_PRIORITY: Record<string, number> = {
  inactive: 0,
  medium: 1,
  offline: 2,
  active: 3,
};

/**
 * ANDIJON VILOYATI XARITASI — MapLibre GL (WebGL, vektor).
 *
 * ⚠️⚠️ VILOYAT va TUMAN ko'rinishi BITTA komponentda (ikkinchi xarita
 * yozilsa, rang, afsona va kamera ikki joyda alohida tuzatilib, birinchi
 * tuzatishdayoq ajralib ketardi):
 *   • `region`   — 16 tuman: holat halqali belgilar, kotyollar — WebGL nuqta;
 *   • `district` — tanlangan tuman: kotyollar — bosiladigan pin, qolgan
 *                  tumanlar xira kontekst (bosilsa — o'shanga o'tiladi).
 *
 * ⚠️ Tuman bosilganda SAHIFA ALMASHMAYDI — u umumiy tanlovga yoziladi
 * (`filters.store`): dashboard, ro'yxat va hisobot o'sha tanlovga ergashadi.
 *
 * ⚠️ ANIMATSIYALAR MA'NOLI va ARZON: kotyoldan tuman markaziga doimiy OQIM
 * (`engine/flow.ts` — tezligi holatga bog'liq, aloqasi yo'qda oqim yo'q),
 * «ishlamayapti» kotyol atrofida sonar, holati SHU DAQIQADA o'zgargan
 * kotyolda bir martalik to'lqin, kamera parvozi. Oqim — yengil canvas
 * (xarita bekorga qayta chizilmaydi), qolgani CSS (kompozitor).
 */
export default function MapCanvas({
  geojson,
  points,
  selectedId,
  onSelectDistrict,
  onPointClick,
  heightClass = 'h-[560px]',
  className,
}: DistrictMapProps) {
  const outerRef = useRef<HTMLDivElement>(null);
  const mapNodeRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const [ready, setReady] = useState(false);
  const [unsupported, setUnsupported] = useState(false);

  const [fullscreen, setFullscreen] = useState(false);
  /*
   * ⚠️ Fon, rejim va 3D — xaritaning ICHKI holati, sahifaning qarori emas:
   * prop bo'lsa, har chaqiruv joyi o'z tugmalarini qo'shishi kerak bo'lardi.
   */
  const [showBasemap, setShowBasemap] = useState(BASEMAP_DEFAULT_ON);
  const [mode, setMode] = useState<MapMode>('status');
  const [threeD, setThreeD] = useState(false);
  const [compact, setCompact] = useState(false);
  const dark = useUiStore((state) => state.theme === 'dark');
  const reducedMotion = usePrefersReducedMotion();

  const selectedFeature = useMemo(
    () =>
      selectedId
        ? (geojson.features.find(
            (feature) => feature.properties.districtId === selectedId,
          ) ?? null)
        : null,
    [geojson, selectedId],
  );
  const view = selectedFeature ? 'district' : 'region';
  const theme = useMemo(() => mapTheme(dark), [dark]);

  /* Hodisa ishlovchilari (bir marta ulanadi) ENG SO'NGGI qiymatlarni o'qiydi. */
  const latest = useRef({
    onSelectDistrict,
    onPointClick,
    selectedId,
    view,
    pointsById: new Map<string, BoilerPoint>(),
    districtsById: new Map<string, DistrictStats>(),
  });
  latest.current.onSelectDistrict = onSelectDistrict;
  latest.current.onPointClick = onPointClick;
  latest.current.selectedId = selectedId;
  latest.current.view = view;

  const pointsById = useMemo(
    () => new Map((points ?? []).map((point) => [point.id, point])),
    [points],
  );
  const districtsById = useMemo(
    () =>
      new Map(
        geojson.features.map((feature) => [
          feature.properties.districtId,
          feature.properties,
        ]),
      ),
    [geojson],
  );
  latest.current.pointsById = pointsById;
  latest.current.districtsById = districtsById;

  /* ───────────────────────── Kamera maqsadi ───────────────────────── */

  /*
   * ⚠️ BOG'LIQLIK — QIYMAT, massiv identifikatori EMAS: react-query har
   * yangilanishda YANGI massiv beradi va obyektga bog'lansa, fonda bitta
   * qayta so'rov foydalanuvchi kattalashtirgan ko'rinishni boshiga
   * qaytarib yuborardi.
   */
  const bboxKey = geojson.bbox?.join(',') ?? '';
  const targetBox = useMemo<LngLatBox | null>(() => {
    if (selectedFeature) return geometryBounds(selectedFeature.geometry);
    const fromServer = bboxToBox(
      bboxKey ? bboxKey.split(',').map(Number) : null,
    );
    if (fromServer) return fromServer;
    // Zaxira: server `bbox` bermasa — barcha tumanlar geometriyasidan.
    let box: LngLatBox | null = null;
    for (const feature of geojson.features) {
      const b = geometryBounds(feature.geometry);
      if (!b) continue;
      box = box
        ? [
            [Math.min(box[0][0], b[0][0]), Math.min(box[0][1], b[0][1])],
            [Math.max(box[1][0], b[1][0]), Math.max(box[1][1], b[1][1])],
          ]
        : b;
    }
    return box;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bboxKey, selectedFeature]);
  const targetKey = targetBox ? targetBox.flat().join(',') : '';

  const userMoved = useRef(false);
  const fittedOnce = useRef(false);

  /**
   * Xarita ustidagi boshqaruvlar egallagan joy — DOM'dagi HAQIQIY o'lcham.
   * ⚠️ Bir xil chekinish yetmaydi: chapda tugmalar, pastda afsona, tuman
   * ko'rinishida o'ngda panel turadi va chegara ular OSTIGA tushardi.
   */
  const measurePadding = useCallback((): PaddingOptions => {
    const outer = outerRef.current;
    const gap = 20;
    if (!outer) return { top: gap, bottom: gap, left: gap, right: gap };
    const box = outer.getBoundingClientRect();
    let left = gap;
    let bottom = gap;
    let right = gap;
    const top = gap;
    const controls = outer.querySelector('[data-map-chrome="controls"]');
    if (controls) {
      left = Math.max(
        left,
        controls.getBoundingClientRect().right - box.left + gap * 0.6,
      );
    }
    const legend = outer.querySelector('[data-map-chrome="legend"]');
    if (legend) {
      bottom = Math.max(
        bottom,
        box.bottom - legend.getBoundingClientRect().top + gap * 0.6,
      );
    }
    const panel = outer.querySelector('[data-map-chrome="panel"]');
    if (panel) {
      right = Math.max(
        right,
        box.right - panel.getBoundingClientRect().left + gap * 0.6,
      );
    }
    return {
      top,
      left: Math.min(left, box.width * 0.3),
      bottom: Math.min(bottom, box.height * 0.3),
      right: Math.min(right, box.width * 0.42),
    };
  }, []);

  const fitView = useCallback(
    (animate: boolean) => {
      const map = mapRef.current;
      if (!map || !targetBox) return;
      /*
       * ⚠️ Kamera TEKIS holat uchun hisoblanadi, keyin qiyalik qo'shiladi.
       * `fitBounds` qiya kamerada perspektiva qisqarishini hisobga olmaydi
       * va 3D da viloyat ekran o'rtasida kichkina orolcha bo'lib qolardi.
       */
      const camera = map.cameraForBounds(targetBox, {
        padding: measurePadding(),
        bearing: threeD ? BEARING_3D : 0,
        maxZoom: 15,
      });
      if (!camera) return;
      const options = {
        center: camera.center,
        zoom: (camera.zoom ?? map.getZoom()) + (threeD ? 0.42 : 0),
        bearing: threeD ? BEARING_3D : 0,
        pitch: threeD ? PITCH_3D : 0,
        essential: true,
      };
      if (animate && !reducedMotion)
        map.flyTo({ ...options, duration: 1300, curve: 1.2 });
      else map.jumpTo(options);
    },
    [targetBox, threeD, measurePadding, reducedMotion],
  );
  const fitRef = useRef(fitView);
  fitRef.current = fitView;

  /* ───────────────────────── Xaritani yaratish ───────────────────────── */

  const initial = useRef({ theme, showBasemap, reducedMotion, targetBox });
  useEffect(() => {
    const node = mapNodeRef.current;
    if (!node) return;
    if (!hasWebGL()) {
      setUnsupported(true);
      return;
    }
    const start = initial.current;
    /*
     * ⚠️ Konstruktor ham YIQILISHI mumkin (masalan brauzer WebGL kontekstlari
     * chegarasiga yetganda) — `hasWebGL()` buni oldindan bilolmaydi. Xato
     * effektdan tashqariga chiqsa, BUTUN sahifa (dashboard) yopilardi;
     * buning o'rniga xarita joyida tushunarli xabar chiqadi.
     */
    let map: maplibregl.Map;
    try {
      map = new maplibregl.Map({
        container: node,
        style: buildStyle(start.theme, start.showBasemap),
        bounds: start.targetBox ?? undefined,
        fitBoundsOptions: { padding: 40 },
        attributionControl: false,
        /* ⚠️ Kooperativ jestlar: sahifani aylantirayotgan odam xarita ustidan
         o'tganda u «tutib olib» kattalashib ketmaydi — Ctrl + g'ildirak.
         To'liq ekranda o'chiriladi (u yerda aylantiradigan sahifa yo'q). */
        cooperativeGestures: true,
        dragRotate: false,
        pitchWithRotate: false,
        touchPitch: false,
        maxPitch: 62,
        minZoom: 6,
        maxZoom: 17,
        renderWorldCopies: false,
        fadeDuration: 160,
        locale: UZ_LOCALE,
        reduceMotion: start.reducedMotion,
        /* ⚠️ Piksel zichligi 2 bilan cheklanadi: 3x ekranda kanvas 9 baravar
         katta bo'lib, farqi sezilmagan holda xotira va GPU'ni yerdi. */
        pixelRatio: Math.min(2, window.devicePixelRatio || 1),
        canvasContextAttributes: { antialias: true },
      });
    } catch (error) {
      console.warn('[xarita] yaratib bo‘lmadi', error);
      setUnsupported(true);
      return;
    }
    map.touchZoomRotate.disableRotation();
    map.addControl(new maplibregl.AttributionControl(), 'bottom-right');

    /* ⚠️ Tayl/shrift yuklanmasa (internet yo'q) — xato KONSOLNI to'ldirmaydi:
       tumanlar va kotyollar fon xaritasiz ham to'liq ishlaydi. */
    map.on('error', (event) => {
      /*
       * ⚠️ FAQAT tarmoq xatolari jim (fon tayllari / shriftlar yetib kelmadi —
       * internet yo'q bo'lishi mumkin, ma'lumot qatlamlari baribir ishlaydi).
       * Qolgan hamma narsa — masalan noto'g'ri ifoda qatlamni bo'sh qoldirsa —
       * konsolga YOZILADI: aks holda xato jimgina yashirinib qolardi.
       */
      const detail = event as unknown as {
        sourceId?: string;
        tile?: unknown;
        error?: { status?: number; message?: string; name?: string };
      };
      const err = detail.error;
      const network =
        detail.sourceId === 'basemap' ||
        detail.tile !== undefined ||
        typeof err?.status === 'number' ||
        (err?.name === 'TypeError' && /fetch/i.test(err.message ?? '')) ||
        /glyph/i.test(err?.message ?? '');
      if (network) return;
      console.warn('[xarita]', err?.message ?? err);
    });

    map.on('movestart', (event) => {
      if ((event as { originalEvent?: Event }).originalEvent) {
        userMoved.current = true;
      }
    });

    /*
     * ⚠️⚠️ `style.load`, `load` EMAS. `load` fon tayllari serverining
     * (TileJSON) javobini KUTADI: tarmoq sekin yoki internet yo'q bo'lsa,
     * u umuman kelmaydi va tumanlar, kotyollar — butun ma'lumot qatlami —
     * chizilmay, xarita bo'sh qolardi. `style.load` uslub tahlil qilingan
     * zahoti keladi: bizning qatlamlar darhol, fon esa yetib kelganda chiqadi.
     */
    map.once('style.load', () => {
      const empty: GeoJSON.FeatureCollection = {
        type: 'FeatureCollection',
        features: [],
      };
      map.addSource(SOURCES.mask, { type: 'geojson', data: empty });
      map.addSource(SOURCES.outline, { type: 'geojson', data: empty });
      map.addSource(SOURCES.districts, {
        type: 'geojson',
        data: empty,
        promoteId: 'districtId',
      });
      map.addSource(SOURCES.boilers, {
        type: 'geojson',
        data: empty,
        promoteId: 'id',
      });
      map.addSource(SOURCES.columns, { type: 'geojson', data: empty });
      /* ⚠️ Tor xaritada (telefon) manbalar yozuvi «i» tugmasi ortida
         boshlanadi: ochiq holda u afsonaning ustiga chiqib qolardi. Manba
         YO'QOLMAYDI — tugma bosilganda to'liq ochiladi (MapLibre'ning o'z
         ixcham rejimi). */
      if (node.clientWidth < COMPACT_WIDTH) {
        node
          .querySelector('.maplibregl-ctrl-attrib')
          ?.classList.remove('maplibregl-compact-show');
      }
      setReady(true);
    });

    mapRef.current = map;
    /* Faqat ishlab chiqishda — konsoldan tashxis uchun (prod paketga tushmaydi). */
    if (import.meta.env.DEV) {
      (window as unknown as { __issMap?: maplibregl.Map }).__issMap = map;
    }
    return () => {
      mapRef.current = null;
      setReady(false);
      map.remove();
    };
  }, []);

  /* ───────────────────────── Ma'lumot manbalari ───────────────────────── */

  /*
   * ⚠️ GEOMETRIYA KALITI — har 1–2 daqiqalik qayta so'rovda react-query YANGI
   * obyekt beradi, chegaralar esa o'sha-o'sha. Kontur, niqob va ularning
   * `setData` si (MapLibre ularni qayta kesib chiqadi) faqat GEOMETRIYA
   * o'zgarganda qayta hisoblanadi; sanoqlar o'zgarsa — faqat tumanlar manbasi.
   */
  const geometryKey = useMemo(
    () =>
      geojson.features
        .map((feature) => {
          const coords = JSON.stringify(
            (feature.geometry as { coordinates?: unknown } | null)
              ?.coordinates ?? [],
          );
          return `${feature.properties.districtId}:${coords.length}:${coords.slice(0, 40)}`;
        })
        .join('|'),
    [geojson],
  );
  const geometryRef = useRef(geojson);
  geometryRef.current = geojson;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const outlineRings = useMemo(
    () => regionOutline(geometryRef.current),
    [geometryKey],
  );

  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    const districts: GeoJSON.FeatureCollection = {
      type: 'FeatureCollection',
      features: geojson.features
        .filter((feature) => feature.geometry)
        .map((feature) => ({
          type: 'Feature',
          geometry: feature.geometry as GeoJSON.Geometry,
          properties: { ...feature.properties },
        })),
    };
    (map.getSource(SOURCES.districts) as GeoJSONSource | undefined)?.setData(
      districts,
    );
  }, [ready, geojson]);

  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    (map.getSource(SOURCES.mask) as GeoJSONSource | undefined)?.setData(
      outlineRings.length > 0
        ? { type: 'FeatureCollection', features: [maskPolygon(outlineRings)] }
        : { type: 'FeatureCollection', features: [] },
    );
    (map.getSource(SOURCES.outline) as GeoJSONSource | undefined)?.setData({
      type: 'FeatureCollection',
      features: outlineRings.length
        ? [
            {
              type: 'Feature',
              properties: {},
              geometry: { type: 'MultiLineString', coordinates: outlineRings },
            },
          ]
        : [],
    });
  }, [ready, outlineRings]);

  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    (map.getSource(SOURCES.boilers) as GeoJSONSource | undefined)?.setData(
      boilersCollection(points),
    );
  }, [ready, points]);

  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    /* ⚠️ Ustunlar FAQAT 3D da quriladi: 2000 ta ko'pburchakni hech kim
       ko'rmaydigan paytda hisoblash — bekorga ishlatilgan protsessor. */
    (map.getSource(SOURCES.columns) as GeoJSONSource | undefined)?.setData(
      threeD
        ? columnsCollection(points, view === 'district' ? 120 : 650)
        : { type: 'FeatureCollection', features: [] },
    );
  }, [ready, points, threeD, view]);

  /* ───────────────────────── Uslub va qatlamlar ───────────────────────── */

  const appliedTheme = useRef(dark);
  const appliedLabelFilter = useRef('');
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    // Fon qatlamlari: mavzu (faqat `paint`) va ko'rinish.
    if (appliedTheme.current !== dark) {
      appliedTheme.current = dark;
      map.setPaintProperty('background', 'background-color', theme.background);
      for (const layer of basemapLayers(theme)) {
        if (!map.getLayer(layer.id)) continue;
        for (const [key, value] of Object.entries(
          (layer as { paint?: Record<string, unknown> }).paint ?? {},
        )) {
          map.setPaintProperty(layer.id, key, value);
        }
      }
    }
    /*
     * ⚠️ VILOYAT ko'rinishida fon yozuvlari faqat viloyat TASHQARISIDA
     * (`within` filtri): ichkarida gapni tuman belgilari aytadi va fondagi
     * «Andijon» shahar yozuvi «Andijon sh.» belgisi ostida aralashib qolardi.
     * Tuman ko'rinishida esa qishloq va mahalla nomlari — mo'ljal uchun kerak.
     */
    const labelFilterKey = `${view}|${outlineRings.length}`;
    if (appliedLabelFilter.current !== labelFilterKey) {
      appliedLabelFilter.current = labelFilterKey;
      const region =
        view === 'region' && outlineRings.length > 0
          ? ({
              type: 'MultiPolygon',
              coordinates: outlineRings.map((ring) => [ring]),
            } as GeoJSON.MultiPolygon)
          : null;
      for (const layer of basemapLayers(theme)) {
        if (layer.type !== 'symbol' || !layer.id.includes('place')) continue;
        if (!map.getLayer(layer.id)) continue;
        const base = (layer as { filter?: unknown }).filter;
        map.setFilter(
          layer.id,
          (region
            ? ['all', base, ['!', ['within', region]]]
            : base) as Parameters<typeof map.setFilter>[1],
        );
      }
    }

    const visibility = showBasemap ? 'visible' : 'none';
    /* ⚠️ `map.getStyle()` EMAS — u butun uslubni chuqur nusxalaydi;
       fon qatlamlari ro'yxati bizga oldindan ma'lum. */
    for (const layer of basemapLayers(theme)) {
      if (
        map.getLayer(layer.id) &&
        map.getLayoutProperty(layer.id, 'visibility') !== visibility
      ) {
        map.setLayoutProperty(layer.id, 'visibility', visibility);
      }
    }
    syncLayers(
      map,
      dataLayers({
        theme,
        mode,
        view,
        selectedId,
        threeD,
        basemap: showBasemap,
      }),
    );
  }, [
    ready,
    theme,
    dark,
    mode,
    view,
    selectedId,
    threeD,
    showBasemap,
    outlineRings,
  ]);

  /* ───────────────────────── Kamera ───────────────────────── */

  const fitKey = `${targetKey}|${fullscreen}|${threeD}`;
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    userMoved.current = false;
    map.resize();
    fitRef.current(fittedOnce.current);
    fittedOnce.current = true;
  }, [ready, fitKey]);

  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    if (threeD) {
      map.dragRotate.enable();
      map.touchPitch.enable();
    } else {
      map.dragRotate.disable();
      map.touchPitch.disable();
    }
  }, [ready, threeD]);

  /*
   * ⚠️ `ResizeObserver` — konteyner o'lchami CSS orqali o'zgarganini (grid
   * qatori, to'liq ekran) MapLibre o'zi sezmaydi va xarita yarim bo'sh
   * qolardi. Foydalanuvchi o'zi surmagan/kattalashtirmagan bo'lsa,
   * ko'rinish yangi o'lchamga qayta moslanadi.
   */
  useEffect(() => {
    const outer = outerRef.current;
    if (!outer) return;
    let frame = 0;
    const observer = new ResizeObserver((entries) => {
      const width = entries[0]?.contentRect.width ?? outer.clientWidth;
      setCompact(width < COMPACT_WIDTH);
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const map = mapRef.current;
        if (!map) return;
        map.resize();
        if (!userMoved.current && !map.isMoving()) fitRef.current(false);
      });
    });
    observer.observe(outer);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, []);

  /* To'liq ekran: Esc bilan chiqish va g'ildirak bilan erkin zoom. */
  useEffect(() => {
    const map = mapRef.current;
    if (ready && map) {
      if (fullscreen) map.cooperativeGestures.disable();
      else map.cooperativeGestures.enable();
    }
    if (!fullscreen) return;
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') setFullscreen(false);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [fullscreen, ready]);

  /* ───────────────────────── Ko'rsatma va sichqoncha ───────────────────────── */

  const popupRef = useRef<maplibregl.Popup | null>(null);
  const popupKey = useRef('');
  const hover = useRef<{ source: string; id: string } | null>(null);
  const overMarker = useRef(false);
  /* Bir marta ulanadigan marker ishlovchilari ENG SO'NGGI o'lchamni o'qisin. */
  const compactRef = useRef(compact);
  compactRef.current = compact;

  const setHover = useCallback(
    (next: { source: string; id: string } | null) => {
      const map = mapRef.current;
      if (!map) return;
      const prev = hover.current;
      if (
        prev &&
        (!next || prev.id !== next.id || prev.source !== next.source)
      ) {
        if (map.getSource(prev.source)) {
          map.setFeatureState(
            { source: prev.source, id: prev.id },
            { hover: false },
          );
        }
      }
      if (next && map.getSource(next.source)) {
        map.setFeatureState(
          { source: next.source, id: next.id },
          { hover: true },
        );
      }
      hover.current = next;
    },
    [],
  );

  const showPopup = useCallback(
    (
      key: string,
      at: [number, number],
      html: () => string,
      offset: maplibregl.Offset = 16,
    ) => {
      const map = mapRef.current;
      if (!map) return;
      let popup = popupRef.current;
      if (!popup) {
        popup = new maplibregl.Popup({
          closeButton: false,
          closeOnClick: false,
          closeOnMove: false,
          focusAfterOpen: false,
          className: 'iss-popup',
          maxWidth: 'none',
        });
        popupRef.current = popup;
      }
      popup.setOffset(offset);
      popup.setLngLat(at);
      if (popupKey.current !== key || !popup.isOpen()) {
        popupKey.current = key;
        popup.setHTML(html());
        if (!popup.isOpen()) popup.addTo(map);
      }
    },
    [],
  );

  const hidePopup = useCallback(() => {
    popupKey.current = '';
    popupRef.current?.remove();
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    const canvas = map.getCanvas();

    const queryBoiler = (
      event: MapMouseEvent,
    ): MapGeoJSONFeature | undefined => {
      if (!map.getLayer(LAYERS.dot)) return undefined;
      const { x, y } = event.point;
      /* ⚠️ Nuqta 6–10 px — bosish/sichqoncha uchun ±6 px tolerans, aks
         holda telefonda unga tegib bo'lmasdi. */
      return map.queryRenderedFeatures(
        [
          [x - 6, y - 6],
          [x + 6, y + 6],
        ],
        { layers: [LAYERS.dot] },
      )[0];
    };
    const queryDistrict = (
      event: MapMouseEvent,
    ): MapGeoJSONFeature | undefined =>
      map.getLayer(LAYERS.districtFill)
        ? map.queryRenderedFeatures(event.point, {
            layers: [LAYERS.districtFill],
          })[0]
        : undefined;

    let frame = 0;
    let pending: MapMouseEvent | null = null;
    const onMove = (event: MapMouseEvent): void => {
      pending = event;
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        const e = pending;
        pending = null;
        if (!e || overMarker.current) return;
        const boiler = queryBoiler(e);
        if (boiler) {
          const id = String(boiler.properties.id);
          const point = latest.current.pointsById.get(id);
          setHover({ source: SOURCES.boilers, id });
          canvas.style.cursor = 'pointer';
          if (point) {
            showPopup(
              `b:${id}:${point.status}:${point.temperature}`,
              [point.lng, point.lat],
              () => boilerCardHtml(point),
              12,
            );
          }
          return;
        }
        const district = queryDistrict(e);
        if (district) {
          const id = String(district.properties.districtId);
          const props = latest.current.districtsById.get(id);
          const isSelected = id === latest.current.selectedId;
          setHover({ source: SOURCES.districts, id });
          canvas.style.cursor = isSelected ? '' : 'pointer';
          if (props && !isSelected) {
            showPopup(
              `d:${id}:${props.total}:${props.workingPercent}:${props.avgTemperature}`,
              [e.lngLat.lng, e.lngLat.lat],
              () => districtCardHtml(props),
              18,
            );
          } else {
            hidePopup();
          }
          return;
        }
        setHover(null);
        canvas.style.cursor = '';
        hidePopup();
      });
    };
    /*
     * ⚠️⚠️ `mouseout` DOM'da KO'TARILADI: kursor pin ichida bir qismdan
     * ikkinchisiga (boshdan uchiga) o'tsa ham konteynerga yetib keladi va
     * MapLibre uni «xaritadan chiqildi» deb beradi — ko'rsatma sababsiz
     * yopilardi. Faqat kursor haqiqatan XARITADAN TASHQARIGA chiqsa yopiladi;
     * marker ustidagi holatni marker o'zi boshqaradi (`mouseleave`).
     */
    const onLeave = (event: MapMouseEvent): void => {
      const related = (event.originalEvent as MouseEvent | undefined)
        ?.relatedTarget as Node | null | undefined;
      if (related && map.getContainer().contains(related)) return;
      if (overMarker.current) return;
      setHover(null);
      canvas.style.cursor = '';
      hidePopup();
    };
    const onClick = (event: MapMouseEvent): void => {
      /* ⚠️⚠️ Marker (qozon pini, tuman belgisi) ustidagi bosish XARITAGA
         O'TMAYDI. MapLibre bosishni konteynerdagi `mousedown`/`mouseup`dan
         yig'adi va markerning `stopPropagation` i uni to'xtatmaydi — natijada
         qozonni bosganda ostidagi QO'SHNI tuman tanlanib qolardi. */
      const target = (event.originalEvent as MouseEvent | undefined)
        ?.target as Element | null | undefined;
      if (target?.closest?.('.maplibregl-marker')) return;
      const boiler = queryBoiler(event);
      if (boiler) {
        const point = latest.current.pointsById.get(
          String(boiler.properties.id),
        );
        if (point) latest.current.onPointClick?.(point);
        return;
      }
      const district = queryDistrict(event);
      if (!district) return;
      const id = String(district.properties.districtId);
      /* ⚠️ Tanlangan tuman ICHIDA bosish hech narsa qilmaydi: pin yonidan
         adashib bosilgan har bir bosish xaritani viloyatga qaytarib
         yuborardi. Qaytish — aniq tugma bilan. */
      if (id !== latest.current.selectedId) {
        hidePopup();
        latest.current.onSelectDistrict(id);
      }
    };

    map.on('mousemove', onMove);
    map.on('mouseout', onLeave);
    map.on('click', onClick);
    return () => {
      cancelAnimationFrame(frame);
      map.off('mousemove', onMove);
      map.off('mouseout', onLeave);
      map.off('click', onClick);
    };
  }, [ready, setHover, showPopup, hidePopup]);

  /* Ko'rinish almashganda ochiq ko'rsatma eski joyda osilib qolmasin. */
  useEffect(() => {
    hidePopup();
    setHover(null);
    /* ⚠️ Belgi bosilib ko'rinish almashsa, u olib tashlanadi va uning
       `mouseleave` i HECH QACHON kelmaydi — bayroq «belgi ustida» holida
       qolib, xaritadagi barcha ko'rsatma va ajratishni o'chirib qo'yardi. */
    overMarker.current = false;
  }, [view, selectedId, mode, hidePopup, setHover]);

  /* ───────────────────────── HTML markerlar ───────────────────────── */

  const badges = useRef(new Map<string, MarkerEntry>());
  const pins = useRef(new Map<string, MarkerEntry>());
  const sonars = useRef(new Map<string, maplibregl.Marker>());
  const neighbours = useRef<maplibregl.Marker[]>([]);

  /**
   * TUMAN NOMLARI — haqiqiy piksel to'qnashuvi bo'yicha. Avval hamma doira
   * joylashadi (ular doim ko'rinadi), keyin nomlar — kotyoli KO'P tumandan
   * boshlab; boshqasiga tegadigan nom yashiriladi (doira qoladi).
   */
  const layoutBadgeNames = useCallback(() => {
    const map = mapRef.current;
    if (!map) return;
    const entries = [...badges.current.entries()]
      .map(([id, entry]) => ({
        id,
        entry,
        props: latest.current.districtsById.get(id),
      }))
      .filter(
        (
          item,
        ): item is { id: string; entry: MarkerEntry; props: DistrictStats } =>
          Boolean(item.props),
      )
      .sort((a, b) => b.props.total - a.props.total);
    const placed: Array<[number, number, number, number]> = [];
    const hits = (r: [number, number, number, number]): boolean =>
      placed.some(
        (b) => r[0] < b[2] && r[2] > b[0] && r[1] < b[3] && r[3] > b[1],
      );
    const geometry = entries.map(({ entry, props }) => {
      const p = map.project([props.centerLng, props.centerLat]);
      const size = districtBadgeSize(props.total, compact);
      return { entry, props, p, r: size / 2 };
    });
    for (const g of geometry) {
      placed.push([g.p.x - g.r, g.p.y - g.r, g.p.x + g.r, g.p.y + g.r]);
    }
    for (const g of geometry) {
      const w = g.props.shortName.length * 6.3 + 16;
      const rect: [number, number, number, number] = [
        g.p.x - w / 2,
        g.p.y + g.r + 2,
        g.p.x + w / 2,
        g.p.y + g.r + 21,
      ];
      const show = !hits(rect);
      if (show) placed.push(rect);
      g.entry.el.classList.toggle('has-name', show);
    }
  }, [compact]);

  /**
   * YONMA-YON PINLAR — «yelpig'ich». Bir hovlida 2–3 qozonxona bo'lsa, ularning
   * pinlari AYNAN bir joyga tushib, bittasi qolganlarini butunlay yopardi va
   * yopilganini bosib bo'lmasdi. Endi ustma-ust tushgan pin ekranda yaqin
   * bo'sh joyga suriladi (geografik nuqta o'zgarmaydi); kattalashtirilganda
   * joy yetarli bo'lib, har biri o'z o'rniga qaytadi. Harorat chipi boshqa
   * pinga tegsa yashiriladi — u sichqoncha ko'rsatmasida baribir bor.
   */
  const layoutPins = useCallback(() => {
    const map = mapRef.current;
    if (!map || pins.current.size === 0) return;
    /*
     * ⚠️⚠️ SILJISH FAQAT MAHALLIY — ko'pi bilan BIR qozon eni. Ilgari pinlar
     * 3 baravar uzoqqa (≈ 120 px) surilardi va qozon QO'SHNI tuman hududida
     * turib qolardi: tanlangan tuman kotyoli «boshqa tumanda» ko'rinardi.
     * Endi joy topilmasa, pin O'Z joyida qoladi (ustma-ust bo'lsa ham);
     * surilgan pinning haqiqiy nuqtasi esa kichik nuqta + bog'lovchi chiziq
     * bilan ko'rsatiladi (`FlowOverlay`).
     */
    const { height: mh, body: mw } = pinMetrics(compact);
    const rx = mw + 4;
    const ry = mh * 0.42;
    const candidates: Array<[number, number]> = [
      [0, 0],
      [rx, 0],
      [-rx, 0],
      [rx * 0.7, -ry],
      [-rx * 0.7, -ry],
    ];
    const items = [...pins.current.entries()]
      .map(([id, entry]) => ({
        entry,
        point: latest.current.pointsById.get(id),
      }))
      .filter((item): item is { entry: MarkerEntry; point: BoilerPoint } =>
        Boolean(item.point),
      )
      .sort(
        (a, b) =>
          (PIN_PRIORITY[a.point.status] ?? 9) -
            (PIN_PRIORITY[b.point.status] ?? 9) ||
          a.point.id.localeCompare(b.point.id),
      );
    const heads: Array<[number, number, number, number]> = [];
    /* ⚠️ Markaz belgisi to'siq EMAS: qozonni haqiqiy joyidan uzoqlashtirish
       uni noto'g'ri joyda ko'rsatardi. Ustma-ust tushsa — qozon ustda. */
    const placed: Array<{ entry: MarkerEntry; x: number; top: number }> = [];
    const overlaps = (
      a: [number, number, number, number],
      b: [number, number, number, number],
    ): boolean => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
    for (const { entry, point } of items) {
      const p = map.project([point.lng, point.lat]);
      let chosen = candidates[0];
      for (const c of candidates) {
        const x = p.x + c[0];
        const top = p.y + c[1] - (mh + 6);
        const rect: [number, number, number, number] = [
          x - mw / 2 - 3,
          top - 2,
          x + mw / 2 + 3,
          top + mh + 6,
        ];
        if (!heads.some((h) => overlaps(rect, h))) {
          chosen = c;
          break;
        }
      }
      const x = p.x + chosen[0];
      const top = p.y + chosen[1] - (mh + 6);
      heads.push([x - mw / 2, top, x + mw / 2, top + mh + 6]);
      placed.push({ entry, x, top });
      const prev = entry.offset ?? [0, 0];
      if (prev[0] !== chosen[0] || prev[1] !== chosen[1]) {
        entry.marker.setOffset(chosen);
        entry.offset = chosen;
      }
    }
    const chips: Array<[number, number, number, number]> = [];
    for (const { entry, x, top } of placed) {
      const chip: [number, number, number, number] = [
        x + mw / 2 + 3,
        top + mh * 0.22,
        x + mw / 2 + 51,
        top + mh * 0.22 + 18,
      ];
      const free =
        !heads.some((h) => overlaps(chip, h)) &&
        !chips.some((c) => overlaps(chip, c));
      if (free) chips.push(chip);
      entry.el.classList.toggle('no-temp', !free);
    }
  }, [compact]);

  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    const onZoom = (): void => {
      layoutBadgeNames();
      layoutPins();
    };
    map.on('zoomend', onZoom);
    map.on('resize', onZoom);
    map.on('pitchend', onZoom);
    map.on('rotateend', onZoom);
    return () => {
      map.off('zoomend', onZoom);
      map.off('resize', onZoom);
      map.off('pitchend', onZoom);
      map.off('rotateend', onZoom);
    };
  }, [ready, layoutBadgeNames, layoutPins]);

  // Tuman belgilari — faqat viloyat ko'rinishida.
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    const store = badges.current;
    const wanted = new Set<string>();
    if (view === 'region') {
      geojson.features.forEach((feature, index) => {
        const props = feature.properties;
        if (
          !Number.isFinite(props.centerLat) ||
          !Number.isFinite(props.centerLng)
        )
          return;
        wanted.add(props.districtId);
        const size = districtBadgeSize(props.total, compact);
        const sig = `${size}|${props.total}|${props.active}|${props.medium}|${props.inactive}|${props.offline}|${props.workingPercent}|${props.shortName}`;
        const existing = store.get(props.districtId);
        if (existing) {
          existing.marker.setLngLat([props.centerLng, props.centerLat]);
          if (existing.sig !== sig) {
            updateDistrictBadge(existing.el, props, size);
            existing.marker.setOffset([0, -size / 2]);
            existing.sig = sig;
          }
          return;
        }
        const el = districtBadgeElement();
        updateDistrictBadge(el, props, size);
        /* ⚠️ O'rama — GURUH, tugma emas. Usiz MapLibre unga `role="button"`
           va «Belgi» nomini qo'yib, ichidagi haqiqiy tugma bilan ikki qavat
           «tugma ichida tugma» hosil qilardi (ekran o'quvchi uchun shovqin). */
        el.setAttribute('role', 'group');
        el.setAttribute('aria-label', props.name);
        el.style.setProperty('--i', String(index));
        el.style.zIndex = String(10 + props.total);
        const id = props.districtId;
        el.addEventListener('click', (event) => {
          event.stopPropagation();
          hidePopup();
          latest.current.onSelectDistrict(id);
        });
        el.addEventListener('mouseenter', () => {
          overMarker.current = true;
          const current = latest.current.districtsById.get(id);
          if (!current) return;
          setHover({ source: SOURCES.districts, id });
          showPopup(
            `badge:${id}:${current.total}:${current.workingPercent}`,
            [current.centerLng, current.centerLat],
            () => districtCardHtml(current),
            aroundOffset(0, 0, {
              up: districtBadgeSize(current.total, compactRef.current) / 2 + 6,
              down:
                districtBadgeSize(current.total, compactRef.current) / 2 + 26,
              side:
                districtBadgeSize(current.total, compactRef.current) / 2 + 8,
            }),
          );
        });
        el.addEventListener('mouseleave', () => {
          overMarker.current = false;
          setHover(null);
          hidePopup();
        });
        const marker = new maplibregl.Marker({
          element: el,
          anchor: 'top',
          offset: [0, -size / 2],
          /* ⚠️ Butun piksel: ulushda rasm/matn xiralashadi. */ subpixelPositioning: false,
        })
          .setLngLat([props.centerLng, props.centerLat])
          .addTo(map);
        store.set(id, { marker, el, sig });
      });
    }
    for (const [id, entry] of store) {
      if (!wanted.has(id)) {
        entry.marker.remove();
        store.delete(id);
        overMarker.current = false;
      }
    }
    layoutBadgeNames();
  }, [
    ready,
    geojson,
    view,
    compact,
    layoutBadgeNames,
    setHover,
    showPopup,
    hidePopup,
  ]);

  // Kotyol pinlari — faqat tuman ko'rinishida.
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    const store = pins.current;
    const wanted = new Set<string>();
    if (view === 'district') {
      for (const point of points ?? []) {
        if (point.districtId !== selectedId) continue;
        if (!Number.isFinite(point.lat) || !Number.isFinite(point.lng))
          continue;
        wanted.add(point.id);
        const sig = `${compact}|${pinSignature(point)}`;
        const existing = store.get(point.id);
        if (existing) {
          existing.marker.setLngLat([point.lng, point.lat]);
          if (existing.sig !== sig) {
            fillPin(existing.el, point, compact);
            existing.el.style.zIndex =
              point.status === 'inactive' ? '30' : '20';
            existing.sig = sig;
          } else {
            updatePinTemperature(existing.el, point);
          }
          continue;
        }
        const el = boilerPinElement(point, compact);
        el.setAttribute('role', 'group');
        el.setAttribute(
          'aria-label',
          point.organizationName ?? point.lotNumber ?? 'Qozonxona',
        );
        el.style.zIndex = point.status === 'inactive' ? '30' : '20';
        const id = point.id;
        el.addEventListener('click', (event) => {
          event.stopPropagation();
          const current = latest.current.pointsById.get(id);
          if (current) latest.current.onPointClick?.(current);
        });
        const enter = (): void => {
          overMarker.current = true;
          const current = latest.current.pointsById.get(id);
          if (!current) return;
          el.classList.add('is-hover');
          const shift = pins.current.get(id)?.offset ?? [0, 0];
          showPopup(
            `pin:${id}:${current.status}:${current.temperature}`,
            [current.lng, current.lat],
            () => boilerCardHtml(current),
            aroundOffset(shift[0], shift[1], {
              up: pinMetrics(compactRef.current).height + 14,
              down: 10,
              side: pinMetrics(compactRef.current).body / 2 + 14,
            }),
          );
        };
        const leave = (): void => {
          overMarker.current = false;
          el.classList.remove('is-hover');
          hidePopup();
        };
        el.addEventListener('mouseenter', enter);
        el.addEventListener('mouseleave', leave);
        el.addEventListener('focusin', enter);
        el.addEventListener('focusout', leave);
        const marker = new maplibregl.Marker({
          element: el,
          anchor: 'bottom',
          /* ⚠️ Butun piksel: ulushda rasm/matn xiralashadi. */ subpixelPositioning: false,
        })
          .setLngLat([point.lng, point.lat])
          .addTo(map);
        store.set(id, { marker, el, sig });
      }
    }
    for (const [id, entry] of store) {
      if (!wanted.has(id)) {
        entry.marker.remove();
        store.delete(id);
        overMarker.current = false;
      }
    }
    layoutPins();
  }, [
    ready,
    points,
    view,
    selectedId,
    compact,
    showPopup,
    hidePopup,
    layoutPins,
  ]);

  // Viloyat ko'rinishida — «ishlamayapti» kotyollar sonari.
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    const store = sonars.current;
    const wanted = new Set<string>();
    /* ⚠️ Termal rejimda sonar YO'Q: u yerda qizil — «issiq» degani va
       qizil «ishlamayapti» to'lqini o'qishni chalkashtirardi. */
    if (view === 'region' && mode === 'status' && !reducedMotion) {
      for (const point of points ?? []) {
        if (point.status !== 'inactive') continue;
        if (!Number.isFinite(point.lat) || !Number.isFinite(point.lng))
          continue;
        wanted.add(point.id);
        const existing = store.get(point.id);
        if (existing) {
          existing.setLngLat([point.lng, point.lat]);
          continue;
        }
        const marker = new maplibregl.Marker({
          element: sonarElement(point),
          /* ⚠️ Butun piksel: ulushda rasm/matn xiralashadi. */ subpixelPositioning: false,
        })
          .setLngLat([point.lng, point.lat])
          .addTo(map);
        store.set(point.id, marker);
      }
    }
    for (const [id, marker] of store) {
      if (!wanted.has(id)) {
        marker.remove();
        store.delete(id);
      }
    }
  }, [ready, points, view, mode, reducedMotion]);

  /* ───────────────────────── Oqim (kotyol → markaz) ───────────────────────── */

  const flowRef = useRef<FlowOverlay | null>(null);
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    const overlay = new FlowOverlay(map);
    /* Yonma-yon pinlar ekranda surilgan bo'lsa, kabel pin UCHIDAN chiqadi. */
    overlay.setOffsetResolver((id) => pins.current.get(id)?.offset);
    flowRef.current = overlay;
    return () => {
      overlay.destroy();
      flowRef.current = null;
    };
  }, [ready]);

  useEffect(() => {
    const overlay = flowRef.current;
    if (!ready || !overlay) return;
    const district = view === 'district';
    const hubs: FlowHub[] = [];
    if (district && selectedFeature) {
      hubs.push({
        id: selectedFeature.properties.districtId,
        lng: selectedFeature.properties.centerLng,
        lat: selectedFeature.properties.centerLat,
        radius:
          districtBadgeSize(selectedFeature.properties.total, compact) / 2 + 1,
      });
    } else if (!district) {
      for (const feature of geojson.features) {
        const props = feature.properties;
        if (
          !Number.isFinite(props.centerLat) ||
          !Number.isFinite(props.centerLng)
        )
          continue;
        hubs.push({
          id: props.districtId,
          lng: props.centerLng,
          lat: props.centerLat,
          radius: districtBadgeSize(props.total, compact) / 2 + 1,
        });
      }
    }
    const flows: FlowItem[] = [];
    for (const point of points ?? []) {
      if (!Number.isFinite(point.lat) || !Number.isFinite(point.lng)) continue;
      if (district && point.districtId !== selectedId) continue;
      flows.push({
        id: point.id,
        lng: point.lng,
        lat: point.lat,
        hubId: point.districtId,
        status: point.status,
        color:
          mode === 'thermal'
            ? thermalColorOf(point.temperature)
            : BOILER_STATUS[point.status].hex,
      });
    }
    overlay.setData({
      flows,
      hubs,
      detail: district ? 'district' : 'region',
      dark,
      reducedMotion,
      /* ⚠️ 3D da oqim YO'Q: qiya kamerada ekran tekisligidagi egri chiziqlar
         issiqlik ustunlarini kesib o'tib, «sim to'ri» bo'lib ko'rinardi. */
      enabled: !threeD,
    });
  }, [
    ready,
    points,
    geojson,
    view,
    selectedId,
    selectedFeature,
    mode,
    dark,
    reducedMotion,
    threeD,
    compact,
  ]);

  /*
   * Tuman ko'rinishida markaz — kabellar yig'iladigan TUGUN. ⚠️ Viloyat
   * ko'rinishidagi tuman belgisining AYNI o'zi (holat halqasi + son): ikki
   * ko'rinishda bitta «til». Ilgari alohida ko'k shar edi va u o'yinchoq
   * bo'lib ko'rinardi. Bosilmaydi — tuman allaqachon ochiq.
   */
  const hubMarker = useRef<maplibregl.Marker | null>(null);
  useEffect(() => {
    const map = mapRef.current;
    hubMarker.current?.remove();
    hubMarker.current = null;
    if (!ready || !map || view !== 'district' || !selectedFeature) return;
    const props = selectedFeature.properties;
    if (!Number.isFinite(props.centerLat) || !Number.isFinite(props.centerLng))
      return;
    const size = districtBadgeSize(props.total, compact);
    const el = districtBadgeElement();
    updateDistrictBadge(el, props, size);
    el.classList.add('is-hub');
    el.setAttribute('role', 'group');
    el.setAttribute('aria-label', `${props.name} — markaz`);
    el.style.zIndex = '15';
    hubMarker.current = new maplibregl.Marker({
      element: el,
      anchor: 'top',
      offset: [0, -size / 2],
      /* ⚠️ Butun piksel: ulushda rasm/matn xiralashadi. */ subpixelPositioning: false,
    })
      .setLngLat([props.centerLng, props.centerLat])
      .addTo(map);
    return () => {
      hubMarker.current?.remove();
      hubMarker.current = null;
    };
  }, [ready, view, selectedFeature, compact]);

  // Qo'shni hudud yorliqlari — faqat viloyat ko'rinishida.
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    for (const marker of neighbours.current) marker.remove();
    neighbours.current = [];
    if (view !== 'region' || threeD) return;
    neighbours.current = NEIGHBOURS.map((item) =>
      new maplibregl.Marker({ element: neighbourElement(item.label) })
        .setLngLat(item.at)
        .addTo(map),
    );
  }, [ready, view, threeD]);

  /*
   * JONLI O'ZGARISH — kotyol holati yangilanishda boshqacha kelsa, o'sha
   * joyda bir martalik to'lqin. Birinchi yuklanishda EMAS (u «o'zgarish»
   * emas), va faqat ekranda ko'rinib turgan bo'lsa.
   */
  const lastStatus = useRef<Map<string, string> | null>(null);
  useEffect(() => {
    const map = mapRef.current;
    if (!points) return;
    const previous = lastStatus.current;
    lastStatus.current = new Map(
      points.map((point) => [point.id, point.status]),
    );
    if (!ready || !map || !previous || reducedMotion) return;
    const bounds = map.getBounds();
    let budget = 12;
    for (const point of points) {
      const before = previous.get(point.id);
      if (!before || before === point.status || budget <= 0) continue;
      if (!bounds.contains([point.lng, point.lat])) continue;
      budget -= 1;
      const marker = new maplibregl.Marker({
        element: rippleElement(BOILER_STATUS[point.status].hex),
      })
        .setLngLat([point.lng, point.lat])
        .addTo(map);
      window.setTimeout(() => marker.remove(), 2600);
    }
  }, [ready, points, reducedMotion]);

  // Tozalash — komponent yopilganda barcha markerlar va ko'rsatma.
  useEffect(
    () => () => {
      for (const entry of badges.current.values()) entry.marker.remove();
      for (const entry of pins.current.values()) entry.marker.remove();
      for (const marker of sonars.current.values()) marker.remove();
      for (const marker of neighbours.current) marker.remove();
      badges.current.clear();
      pins.current.clear();
      sonars.current.clear();
      neighbours.current = [];
      popupRef.current?.remove();
    },
    [],
  );

  /* ───────────────────────── Render ───────────────────────── */

  const markUserZoom = (direction: 'in' | 'out'): void => {
    const map = mapRef.current;
    if (!map) return;
    userMoved.current = true;
    if (direction === 'in') map.zoomIn();
    else map.zoomOut();
  };

  return (
    <div
      ref={outerRef}
      className={cn(
        /* ⚠️⚠️ `isolate` — xarita qatlamlari shu konteyner ICHIDA qoladi:
           usiz ular oynalar (`z-50`) USTIDAN chizilib, nuqta bosilganda
           ochilgan xonalar oynasi xarita ostida qolardi. */
        'iss-map relative isolate overflow-hidden rounded-card',
        'bg-[var(--surface-sunken)] shadow-[inset_0_0_0_1px_var(--border-subtle)]',
        fullscreen
          ? 'fixed inset-3 z-50 h-auto shadow-[var(--shadow-pop),0_0_0_1px_var(--border-strong)]'
          : heightClass,
        className,
      )}
      data-view={view}
      data-mode={mode}
      data-3d={threeD ? 'true' : 'false'}
      data-compact={compact ? 'true' : 'false'}
    >
      {/* ⚠️⚠️ Xarita tuguni O'RAMA ichida. MapLibre CSS'i qatlamsiz va u
          tugunga `.maplibregl-map { position: relative }` beradi — bu
          Tailwind'ning (qatlamli) `absolute inset-0` sinfini BOSIB ketadi va
          xarita balandligi 0 bo'lib, hech narsa chizilmasdi. */}
      <div className="absolute inset-0">
        <div ref={mapNodeRef} className="h-full w-full" />
      </div>

      {/* Chetlardagi yumshoq vinyetka — xarita kartaga «kesilgan» emas,
          uning ichida joylashgandek ko'rinadi. Bosishni to'smaydi. */}
      <div
        aria-hidden
        className="iss-map-vignette pointer-events-none absolute inset-0 z-[2]"
      />

      {unsupported ? <WebGlFallback /> : null}

      <MapControls
        fullscreen={fullscreen}
        onToggleFullscreen={() => setFullscreen((value) => !value)}
        canReset={view === 'district'}
        onReset={() => onSelectDistrict(null)}
        showBasemap={showBasemap}
        onToggleBasemap={() => setShowBasemap((value) => !value)}
        threeD={threeD}
        onToggleThreeD={() => setThreeD((value) => !value)}
        onZoom={markUserZoom}
        compact={compact}
      />

      <ModeSwitch mode={mode} onChange={setMode} />

      {selectedFeature && !compact ? (
        <DistrictPanel props={selectedFeature.properties} />
      ) : null}

      <MapLegend mode={mode} view={view} threeD={threeD} compact={compact} />
    </div>
  );
}

/* ═══════════════════════════ Boshqaruvlar ═══════════════════════════ */

/**
 * Xarita ustidagi boshqaruv yuzasi — «shisha»: yarim shaffof va xiralashtirilgan.
 * ⚠️ To'liq oq bo'lsa, tugmalar xaritadan «kesib olingan» to'rtburchak
 * bo'lib turardi.
 */
const GLASS =
  'bg-[color-mix(in_srgb,var(--surface)_84%,transparent)] shadow-[var(--shadow-card),inset_0_0_0_1px_color-mix(in_srgb,var(--border-strong)_55%,transparent)] backdrop-blur-xl backdrop-saturate-150 dark:bg-[color-mix(in_srgb,var(--surface)_74%,transparent)]';

function ChromeButton({
  active,
  label,
  title,
  onClick,
  children,
  wide,
}: {
  active?: boolean;
  label: string;
  title?: string;
  onClick: () => void;
  children: ReactNode;
  wide?: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      aria-label={label}
      title={title ?? label}
      className={cn(
        'group/cb inline-flex h-9 items-center justify-center gap-1.5 rounded-[10px] text-muted transition-[background-color,color,box-shadow,scale] duration-200 ease-out-quint hover:text-strong active:scale-95',
        wide ? 'pr-3 pl-2.5 text-micro font-semibold' : 'w-9',
        active
          ? 'bg-linear-to-b from-brand-500 to-brand-600 text-white shadow-[var(--shadow-brand),inset_0_1px_0_rgb(255_255_255/0.22)] hover:text-white'
          : GLASS,
      )}
    >
      {children}
      {wide}
    </button>
  );
}

function MapControls({
  fullscreen,
  onToggleFullscreen,
  canReset,
  onReset,
  showBasemap,
  onToggleBasemap,
  threeD,
  onToggleThreeD,
  onZoom,
  compact,
}: {
  fullscreen: boolean;
  onToggleFullscreen: () => void;
  canReset: boolean;
  onReset: () => void;
  showBasemap: boolean;
  onToggleBasemap: () => void;
  threeD: boolean;
  onToggleThreeD: () => void;
  onZoom: (direction: 'in' | 'out') => void;
  compact: boolean;
}) {
  return (
    <div
      data-map-chrome="controls"
      /* ⚠️ `items-start` SHART: flex ustunda bolalar sukut bo'yicha
         cho'ziladi va «Viloyatga qaytish» qo'shilgach, qolgan tugmalar ham
         uning kengligiga cho'zilib ketardi. */
      className="absolute top-3 left-3 z-[5] flex flex-col items-start gap-1.5"
    >
      <div
        className={cn('flex flex-col overflow-hidden rounded-[10px]', GLASS)}
      >
        <button
          type="button"
          aria-label="Kattalashtirish"
          onClick={() => onZoom('in')}
          className="grid size-9 place-items-center text-muted transition-colors hover:bg-[var(--surface-sunken)] hover:text-strong dark:hover:bg-white/[0.06]"
        >
          <Plus className="size-4" />
        </button>
        <span className="mx-2 block h-px bg-[var(--border-subtle)]" />
        <button
          type="button"
          aria-label="Kichiklashtirish"
          onClick={() => onZoom('out')}
          className="grid size-9 place-items-center text-muted transition-colors hover:bg-[var(--surface-sunken)] hover:text-strong dark:hover:bg-white/[0.06]"
        >
          <Minus className="size-4" />
        </button>
      </div>

      <ChromeButton
        active={showBasemap}
        label={
          showBasemap ? 'Fon xaritasini o‘chirish' : 'Fon xaritasini yoqish'
        }
        title={
          showBasemap
            ? 'Fon xaritasini o‘chirish (toza ko‘rinish)'
            : 'Yo‘llar va aholi punktlarini ko‘rsatish'
        }
        onClick={onToggleBasemap}
      >
        <Layers className="size-4" />
      </ChromeButton>

      <ChromeButton
        active={threeD}
        label={threeD ? '2D ko‘rinish' : '3D ko‘rinish'}
        title={
          threeD
            ? 'Tekis ko‘rinishga qaytish'
            : '3D: issiqlik ustunlari (balandlik — harorat)'
        }
        onClick={onToggleThreeD}
      >
        <Box className="size-4" />
      </ChromeButton>

      <ChromeButton
        label={fullscreen ? 'Oddiy ko‘rinish' : 'To‘liq ekran'}
        title={fullscreen ? 'Oddiy ko‘rinish (Esc)' : 'To‘liq ekran'}
        onClick={onToggleFullscreen}
      >
        {fullscreen ? (
          <Minimize2 className="size-4" />
        ) : (
          <Maximize2 className="size-4" />
        )}
      </ChromeButton>

      {/* ⚠️ Tuman ko'rinishida tugma YORLIQLI: xarita boshqa masshtabda va
          «qanday qaytaman» degan savolga darhol javob bo'lishi kerak.
          Tor xaritada — faqat ikonka. */}
      {canReset ? (
        <ChromeButton
          label="Viloyatga qaytish"
          onClick={onReset}
          wide={compact ? undefined : 'Viloyatga qaytish'}
        >
          <ArrowLeft className="size-4 text-brand-600 transition-transform duration-300 ease-out-expo group-hover/cb:-translate-x-0.5 dark:text-brand-300" />
        </ChromeButton>
      ) : null}
    </div>
  );
}

/**
 * REJIM — «Holat» (kotyol toifasi) yoki «Harorat» (termal o'lchov).
 * ⚠️ Ikkalasi bir vaqtda EMAS: holatning qizili «ishlamayapti», haroratning
 * qizili «issiq» — bitta ekranda ikki xil qizil chalkashtirardi.
 */
function ModeSwitch({
  mode,
  onChange,
}: {
  mode: MapMode;
  onChange: (mode: MapMode) => void;
}) {
  const options: Array<{ value: MapMode; label: string }> = [
    { value: 'status', label: 'Holat' },
    { value: 'thermal', label: 'Harorat' },
  ];
  return (
    <div
      data-map-chrome="modes"
      role="radiogroup"
      aria-label="Xarita rejimi"
      className={cn(
        'absolute top-3 right-3 z-[5] flex gap-0.5 rounded-[11px] p-[3px]',
        GLASS,
      )}
    >
      {options.map((option) => {
        const active = option.value === mode;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(option.value)}
            className={cn(
              'relative inline-flex h-7 items-center gap-1.5 rounded-[8px] px-2.5 text-micro font-semibold transition-[background-color,color,box-shadow] duration-200',
              active
                ? 'bg-[var(--surface)] text-strong shadow-[0_1px_2px_rgb(8_20_40/0.18),0_0_0_1px_var(--border-subtle)]'
                : 'text-muted hover:text-strong',
            )}
          >
            <span
              aria-hidden
              className={cn(
                'size-2 rounded-full',
                option.value === 'thermal'
                  ? 'iss-thermal-dot'
                  : 'iss-status-dot',
              )}
            />
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

/** TANLANGAN TUMAN PANELI — tuman ko'rinishida o'ng tomonda. */
function DistrictPanel({ props }: { props: DistrictStats }) {
  const segments = STATUS_ORDER.map((status) => ({
    value: props[status],
    color: BOILER_STATUS[status].hex,
    label: BOILER_STATUS[status].label,
  }));
  return (
    <aside
      data-map-chrome="panel"
      className={cn(
        'iss-panel-in absolute top-14 right-3 z-[5] w-[244px] rounded-[14px] p-3.5',
        GLASS,
      )}
      aria-label={`${props.name} — qisqacha`}
    >
      <p className="font-mono text-[9.5px] font-semibold tracking-[0.16em] text-faint uppercase">
        {props.kind === 'city' ? 'Shahar' : 'Tuman'}
      </p>
      <p className="mt-0.5 font-display text-[16px] leading-tight font-[740] tracking-[-0.012em] text-strong [font-stretch:106%]">
        {props.name}
      </p>
      <div className="mt-3 flex items-center gap-3">
        <StatusRing
          segments={segments}
          size={88}
          thickness={7}
          title="Holatlar taqsimoti"
        >
          <span className="font-display text-[20px] leading-none font-[760] text-strong tabular-nums [font-stretch:108%]">
            {props.total === 0 ? '—' : `${props.workingPercent}%`}
          </span>
          <span className="mt-0.5 text-[8px] font-semibold tracking-[0.04em] text-faint uppercase">
            ishlayapti
          </span>
        </StatusRing>
        <ul className="flex min-w-0 flex-1 flex-col gap-1">
          {STATUS_ORDER.map((status) => (
            <li
              key={status}
              className="flex items-center justify-between gap-2 text-micro"
            >
              <span className="flex min-w-0 items-center gap-1.5 text-muted">
                <span
                  className="size-1.5 shrink-0 rounded-full"
                  style={{ background: BOILER_STATUS[status].hex }}
                />
                <span className="truncate">{BOILER_STATUS[status].short}</span>
              </span>
              <span
                className={cn(
                  'font-semibold tabular-nums',
                  props[status] === 0 ? 'text-faint' : 'text-strong',
                )}
              >
                {formatNumber(props[status])}
              </span>
            </li>
          ))}
        </ul>
      </div>
      <div className="mt-3 grid grid-cols-3 gap-1.5 border-t border-[var(--border-subtle)] pt-2.5">
        <PanelFigure label="Qozonxona" value={formatNumber(props.total)} />
        <PanelFigure label="Kotyol" value={formatNumber(props.boilerUnits)} />
        <PanelFigure
          label="O‘rtacha"
          value={formatTemperature(props.avgTemperature)}
          color={
            props.avgTemperature === null
              ? undefined
              : thermalHex(props.avgTemperature)
          }
        />
      </div>
    </aside>
  );
}

function PanelFigure({
  label,
  value,
  color,
}: {
  label: string;
  value: string;
  color?: string;
}) {
  return (
    <div className="min-w-0">
      <p className="truncate text-[9.5px] font-semibold tracking-[0.06em] text-faint uppercase">
        {label}
      </p>
      <p
        className="truncate font-display text-[13.5px] font-[720] text-strong tabular-nums [font-stretch:104%]"
        style={color ? { color } : undefined}
      >
        {value}
      </p>
    </div>
  );
}

/**
 * AFSONA — rejimga qarab: holat ranglari yoki harorat shkalasi.
 *
 * ⚠️ Xarita USTIDA, pastki chapda: u yerda Farg'ona tomonidagi bo'sh joy bor
 * va birorta tumanni yopmaydi. ⚠️ Elementlar GURUHLARDA (`LegendGroup`):
 * tor xaritada qator o'ralganda sarlavha («Tuman foni») o'z belgilaridan
 * ajralib, boshqa qatorda yolg'iz qolmasligi uchun.
 * ⚠️ O'ng tomonda atributsiya (manbalar) uchun joy qoldiriladi.
 */
function MapLegend({
  mode,
  view,
  threeD,
  compact,
}: {
  mode: MapMode;
  view: 'region' | 'district';
  threeD: boolean;
  compact: boolean;
}) {
  const span = THERMAL_STOPS[THERMAL_STOPS.length - 1][0] - THERMAL_STOPS[0][0];
  const gradient = `linear-gradient(90deg, ${THERMAL_STOPS.map(
    ([t, c]) =>
      `${c} ${(((t - THERMAL_STOPS[0][0]) / span) * 100).toFixed(1)}%`,
  ).join(', ')})`;
  /*
   * ⚠️ TOR XARITADA (telefon) — faqat eng zarur: holat ranglari yoki harorat
   * shkalasi, sarlavhasiz. To'liq afsona 330 px xaritaning uchdan birini
   * yopib qo'yardi.
   */
  if (compact) {
    return (
      <div
        data-map-chrome="legend"
        className={cn(
          'pointer-events-none absolute bottom-2 left-2 z-[5] flex max-w-[calc(100%-3.5rem)] flex-wrap items-center gap-x-2.5 gap-y-1 rounded-[9px] px-2 py-1.5',
          GLASS,
        )}
      >
        {mode === 'status' ? (
          STATUS_ORDER.map((status) => (
            <LegendItem key={status}>
              <StatusSwatch status={status} />
              {BOILER_STATUS[status].short}
            </LegendItem>
          ))
        ) : (
          <span className="flex items-center gap-1.5 font-mono text-[9px] font-semibold text-faint">
            15°
            <span
              className="block h-1.5 w-24 rounded-full"
              style={{ background: gradient }}
            />
            75°+
          </span>
        )}
      </div>
    );
  }

  return (
    <div
      data-map-chrome="legend"
      className={cn(
        'pointer-events-none absolute bottom-3 left-3 z-[5] flex flex-wrap items-center gap-x-4 gap-y-1.5 rounded-[11px] px-3 py-2',
        compact ? 'max-w-[calc(100%-4.5rem)]' : 'max-w-[calc(100%-22rem)]',
        GLASS,
      )}
    >
      {mode === 'status' ? (
        <>
          <LegendGroup title="Kotyol holati">
            {STATUS_ORDER.map((status) => (
              <LegendItem key={status}>
                <StatusSwatch status={status} />
                {BOILER_STATUS[status].short}
              </LegendItem>
            ))}
            <LegendItem>
              <span
                className="size-2.5 shrink-0 rounded-full"
                style={{
                  boxShadow: `inset 0 0 0 1.6px ${ROOM_CONDITION.cold.hex}`,
                }}
              />
              Sovuq xona
            </LegendItem>
          </LegendGroup>
          {view === 'region' && !threeD ? (
            <LegendGroup title="Tuman — ishlayapti">
              <LegendItem>
                <i className="h-2.5 w-3.5 rounded-[3px] bg-[#1f9d63]/40" />
                ≥80%
              </LegendItem>
              <LegendItem>
                <i className="h-2.5 w-3.5 rounded-[3px] bg-[#e7a232]/45" />
                55–80%
              </LegendItem>
              <LegendItem>
                <i className="h-2.5 w-3.5 rounded-[3px] bg-[#d9483d]/40" />
                &lt;55%
              </LegendItem>
            </LegendGroup>
          ) : null}
        </>
      ) : (
        <LegendGroup title="Chiqish harorati">
          <span className="flex flex-col gap-0.5">
            <span
              className="block h-2 w-[176px] rounded-full ring-1 ring-black/5"
              style={{ background: gradient }}
            />
            <span className="flex w-[176px] justify-between font-mono text-[9px] font-semibold text-faint">
              <span>15°</span>
              <span>40°</span>
              <span>50°</span>
              <span>60°</span>
              <span>75°+</span>
            </span>
          </span>
          <LegendItem>
            <span className="size-2.5 rounded-full bg-[#8494a9]" />
            O‘lchov yo‘q
          </LegendItem>
        </LegendGroup>
      )}
      {threeD && mode === 'status' ? (
        <LegendGroup title="3D ustun">
          <LegendItem>
            <span
              className="block h-2 w-12 rounded-full"
              style={{ background: gradient }}
            />
            balandligi va rangi — harorat
          </LegendItem>
        </LegendGroup>
      ) : null}
    </div>
  );
}

/**
 * Afsonadagi holat belgisi — xaritadagi nuqta bilan AYNI shakl: to'liq nuqta,
 * «ishlamayapti» — nishon-halqali nuqta, «aloqa yo'q» — ichi bo'sh halqa.
 */
function StatusSwatch({ status }: { status: (typeof STATUS_ORDER)[number] }) {
  const hex = BOILER_STATUS[status].hex;
  if (status === 'offline') {
    return (
      <span
        className="size-2.5 shrink-0 rounded-full"
        style={{ boxShadow: `inset 0 0 0 1.4px ${hex}` }}
      />
    );
  }
  if (status === 'inactive') {
    return (
      <span
        className="grid size-3.5 shrink-0 place-items-center rounded-full"
        style={{ boxShadow: `inset 0 0 0 1px ${hex}` }}
      >
        <span className="size-1.5 rounded-full" style={{ background: hex }} />
      </span>
    );
  }
  return (
    <span className="size-2 shrink-0 rounded-full" style={{ background: hex }} />
  );
}

function LegendGroup({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <span className="inline-flex flex-wrap items-center gap-x-3 gap-y-1">
      <LegendTitle>{title}</LegendTitle>
      {children}
    </span>
  );
}

function LegendItem({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-nano font-semibold whitespace-nowrap text-muted">
      {children}
    </span>
  );
}

function LegendTitle({ children }: { children: ReactNode }) {
  return (
    <span className="font-mono text-[9px] font-semibold tracking-[0.14em] text-faint uppercase">
      {children}
    </span>
  );
}

function WebGlFallback() {
  return (
    <div className="absolute inset-0 z-[6] grid place-items-center p-6 text-center">
      <div className="max-w-sm rounded-xl bg-[var(--surface)] p-5 shadow-[var(--shadow-card)]">
        <p className="font-display text-[15px] font-[720] text-strong">
          Xarita ochilmadi
        </p>
        <p className="mt-1.5 text-meta text-muted">
          Brauzeringizda WebGL (grafik tezlatgich) o‘chirilgan yoki
          qo‘llab-quvvatlanmaydi. Brauzerni yangilang yoki sozlamalarda
          «Hardware acceleration» ni yoqing. Tumanlar jadvali sahifada ishlashda
          davom etadi.
        </p>
      </div>
    </div>
  );
}
