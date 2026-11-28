/**
 * XARITA GEOMETRIYASI — sof funksiyalar (DOM'ga ham, MapLibre'ga ham bog'liq emas).
 *
 * ⚠️ Bu modul MapLibre'ni IMPORT QILMAYDI: undan boshqa sahifalar ham
 * foydalanadi (`stablePhase` — muassasa kartalari) va ular xarita
 * kutubxonasini (≈ 1 MB) bekorga yuklab o'tirmasligi kerak.
 */
import type { BoilerPoint, DistrictGeoJson } from '@/shared/api/types';

/**
 * HTML QOCHIRISH — marker va ko'rsatmalar xom HTML satr bilan quriladi.
 *
 * ⚠️⚠️ Tashkilot nomlari bazadan keladi va ular tahrirlanadigan maydon:
 * `<img src=x onerror=…>` nomli tashkilot xaritada ishga tushardi.
 * Qochirish arzon va butun xavf sinfini yopadi.
 */
export function esc(value: string | number | null | undefined): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Barqaror faza [0, 1) — identifikatordan.
 *
 * ⚠️ `Math.random` EMAS: qayta chizishda animatsiyalar sakrab ketmasligi va
 * yonma-yon ikki belgi sinxron «miltillamasligi» uchun. Bir xil obyekt —
 * har doim bir xil faza.
 */
export function stablePhase(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i += 1) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 10000) / 10000;
}

/** `#rrggbb` → `r,g,b` (`rgba()` uchun). */
export function hexToRgb(hex: string): string {
  const value = hex.replace('#', '');
  const full =
    value.length === 3
      ? value
          .split('')
          .map((c) => c + c)
          .join('')
      : value;
  const n = Number.parseInt(full, 16);
  return `${(n >> 16) & 255},${(n >> 8) & 255},${n & 255}`;
}

export type LngLatBox = [[number, number], [number, number]];

/**
 * GEOMETRIYANING CHEGARALOVCHI TO'RTBURCHAGI — `[[minLng,minLat],[maxLng,maxLat]]`.
 *
 * ⚠️ TUMAN ko'rinishi uchun SHART: serverdagi `bbox` butun VILOYATNIKI va u
 * bilan tumanni ochsak, xarita viloyat masshtabida qolib, «tumanni ochdim»
 * degan amal hech narsani o'zgartirmasdi. Hisob mijozda: geometriya
 * allaqachon yuklangan.
 *
 * ⚠️ Tartib — GeoJSON / MapLibre `[lng, lat]` (Leaflet'dagi `[lat, lng]` EMAS).
 */
export function geometryBounds(
  geometry: GeoJSON.Geometry | null | undefined,
): LngLatBox | null {
  if (!geometry) return null;
  let minLng = Infinity;
  let minLat = Infinity;
  let maxLng = -Infinity;
  let maxLat = -Infinity;

  const visit = (coords: unknown): void => {
    if (
      Array.isArray(coords) &&
      typeof coords[0] === 'number' &&
      typeof coords[1] === 'number'
    ) {
      const [lng, lat] = coords as [number, number];
      if (lng < minLng) minLng = lng;
      if (lng > maxLng) maxLng = lng;
      if (lat < minLat) minLat = lat;
      if (lat > maxLat) maxLat = lat;
      return;
    }
    if (Array.isArray(coords)) coords.forEach(visit);
  };

  visit((geometry as { coordinates?: unknown }).coordinates);
  if (minLng === Infinity) return null;
  return [
    [minLng, minLat],
    [maxLng, maxLat],
  ];
}

/** Serverdagi `bbox` (`[minLng,minLat,maxLng,maxLat]`) → quti; yaroqsiz bo'lsa `null`. */
export function bboxToBox(bbox: number[] | null | undefined): LngLatBox | null {
  if (!bbox || bbox.length < 4 || bbox.some((v) => !Number.isFinite(v))) {
    return null;
  }
  return [
    [bbox[0], bbox[1]],
    [bbox[2], bbox[3]],
  ];
}

/** Qutini har tomonga `ratio` ulushga kengaytirish (surish chegarasi uchun). */
export function expandBox(box: LngLatBox, ratio: number): LngLatBox {
  const dx = (box[1][0] - box[0][0]) * ratio;
  const dy = (box[1][1] - box[0][1]) * ratio;
  return [
    [box[0][0] - dx, box[0][1] - dy],
    [box[1][0] + dx, box[1][1] + dy],
  ];
}

function polygonsOf(geometry: GeoJSON.Geometry | null): GeoJSON.Position[][][] {
  if (!geometry) return [];
  if (geometry.type === 'Polygon') return [geometry.coordinates];
  if (geometry.type === 'MultiPolygon') return geometry.coordinates;
  return [];
}

function signedArea(ring: GeoJSON.Position[]): number {
  let sum = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    sum += (ring[j][0] - ring[i][0]) * (ring[i][1] + ring[j][1]);
  }
  return sum / 2;
}

/**
 * VILOYAT KONTURI — 16 tumanning TASHQI chegarasi (birlashma).
 *
 * ⚠️⚠️ Kutubxonasiz va aniq: qo'shni tumanlar chegarasi bitta manbadan
 * (OSM) olingan, ya'ni umumiy qirralar uchlari AYNAN mos keladi. Ikki
 * tumanga tegishli qirra — ichki chegara; FAQAT BIR MARTA uchraydigan
 * qirra — viloyat konturi. Ular zanjirga ulanib, halqalar hosil qiladi.
 *
 * ⚠️ Qirralar mos kelmasa (manba o'zgarsa), zanjir yopilmay qoladi va
 * bunday halqa TASHLANADI — natijada konturning bir qismi chizilmaydi,
 * lekin xarita yiqilmaydi va noto'g'ri «niqob» paydo bo'lmaydi.
 */
export function regionOutline(geojson: DistrictGeoJson): GeoJSON.Position[][] {
  const key = (p: GeoJSON.Position): string =>
    `${p[0].toFixed(7)},${p[1].toFixed(7)}`;
  const count = new Map<string, number>();
  const coords = new Map<string, GeoJSON.Position>();

  const edgeKey = (a: string, b: string): string =>
    a < b ? `${a}|${b}` : `${b}|${a}`;

  for (const feature of geojson.features) {
    for (const polygon of polygonsOf(feature.geometry)) {
      for (const ring of polygon) {
        for (let i = 1; i < ring.length; i += 1) {
          const a = key(ring[i - 1]);
          const b = key(ring[i]);
          if (a === b) continue;
          coords.set(a, ring[i - 1]);
          coords.set(b, ring[i]);
          const k = edgeKey(a, b);
          count.set(k, (count.get(k) ?? 0) + 1);
        }
      }
    }
  }

  // Faqat bir marta uchragan qirralar — qo'shnilar ro'yxati.
  const adjacency = new Map<string, string[]>();
  const link = (from: string, to: string): void => {
    const list = adjacency.get(from);
    if (list) list.push(to);
    else adjacency.set(from, [to]);
  };
  for (const [k, n] of count) {
    if (n !== 1) continue;
    const [a, b] = k.split('|');
    link(a, b);
    link(b, a);
  }

  const used = new Set<string>();
  const rings: GeoJSON.Position[][] = [];
  for (const [start, neighbours] of adjacency) {
    for (const first of neighbours) {
      if (used.has(edgeKey(start, first))) continue;
      const ring: GeoJSON.Position[] = [coords.get(start)!];
      let prev = start;
      let current = first;
      used.add(edgeKey(start, first));
      let closed = false;
      // Halqa uzunligi qirralar sonidan oshmaydi — cheksiz sikl imkonsiz.
      for (let guard = 0; guard <= count.size; guard += 1) {
        ring.push(coords.get(current)!);
        if (current === start) {
          closed = true;
          break;
        }
        const options = adjacency.get(current) ?? [];
        const next =
          options.find(
            (candidate) =>
              candidate !== prev && !used.has(edgeKey(current, candidate)),
          ) ??
          options.find((candidate) => !used.has(edgeKey(current, candidate)));
        if (!next) break;
        used.add(edgeKey(current, next));
        prev = current;
        current = next;
      }
      if (closed && ring.length >= 4) rings.push(ring);
    }
  }
  return rings;
}

/**
 * NIQOB — butun dunyo, viloyat o'rnida TESHIK.
 *
 * ⚠️ MapLibre halqalarni AYLANISH yo'nalishi bo'yicha ajratadi: birinchi
 * halqa bilan bir xil yo'nalishdagisi yangi ko'pburchak, teskarisi —
 * teshik. Shuning uchun teshiklar majburan teskari yo'nalishga buriladi:
 * aks holda niqob viloyat USTIGA ham tushib, uni xiralashtirardi.
 */
export function maskPolygon(rings: GeoJSON.Position[][]): GeoJSON.Feature {
  const world: GeoJSON.Position[] = [
    [-179.9, -85],
    [179.9, -85],
    [179.9, 85],
    [-179.9, 85],
    [-179.9, -85],
  ];
  const worldSign = Math.sign(signedArea(world));
  const holes = rings.map((ring) =>
    Math.sign(signedArea(ring)) === worldSign ? [...ring].reverse() : ring,
  );
  return {
    type: 'Feature',
    properties: {},
    geometry: { type: 'Polygon', coordinates: [world, ...holes] },
  };
}

/**
 * 3D USTUN asosi — nuqta atrofida muntazam ko'pburchak (metrda).
 *
 * ⚠️ Radius METRDA va ko'rinishga qarab beriladi: viloyat masshtabida
 * ingichka «nayza», tuman masshtabida esa xuddi shu metr qiymati ekranni
 * yopib qo'yadigan yo'g'on silindr bo'lardi.
 */
export function columnRing(
  lng: number,
  lat: number,
  radiusMeters: number,
  sides = 14,
): GeoJSON.Position[] {
  const dLat = radiusMeters / 111_320;
  const dLng = radiusMeters / (111_320 * Math.cos((lat * Math.PI) / 180));
  const ring: GeoJSON.Position[] = [];
  for (let i = 0; i <= sides; i += 1) {
    const a = (i / sides) * Math.PI * 2;
    ring.push([lng + Math.cos(a) * dLng, lat + Math.sin(a) * dLat]);
  }
  return ring;
}

/** Kotyol nuqtalari → GeoJSON (MapLibre manbasi). Koordinatasizlar tashlanadi. */
export function boilersCollection(
  points: BoilerPoint[] | undefined,
): GeoJSON.FeatureCollection<GeoJSON.Point> {
  const features: GeoJSON.Feature<GeoJSON.Point>[] = [];
  for (const point of points ?? []) {
    if (!Number.isFinite(point.lat) || !Number.isFinite(point.lng)) continue;
    features.push({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [point.lng, point.lat] },
      properties: {
        id: point.id,
        districtId: point.districtId,
        status: point.status,
        /* ⚠️ `null` harorat — `-999`: MapLibre ifodalari `null` bilan
           `interpolate` qila olmaydi va butun qatlam chizilmay qolardi.
           Ifodalar bu qiymatni «o'lchov yo'q» deb alohida ushlaydi. */
        temperature: point.temperature ?? -999,
        cold: point.rooms?.cold ?? 0,
      },
    });
  }
  return { type: 'FeatureCollection', features };
}

/** 3D issiqlik ustunlari — har kotyol uchun bitta ko'pburchak. */
export function columnsCollection(
  points: BoilerPoint[] | undefined,
  radiusMeters: number,
): GeoJSON.FeatureCollection<GeoJSON.Polygon> {
  const features: GeoJSON.Feature<GeoJSON.Polygon>[] = [];
  for (const point of points ?? []) {
    if (!Number.isFinite(point.lat) || !Number.isFinite(point.lng)) continue;
    features.push({
      type: 'Feature',
      geometry: {
        type: 'Polygon',
        coordinates: [columnRing(point.lng, point.lat, radiusMeters)],
      },
      properties: {
        id: point.id,
        status: point.status,
        temperature: point.temperature ?? -999,
      },
    });
  }
  return { type: 'FeatureCollection', features };
}
