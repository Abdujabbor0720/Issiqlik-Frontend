/**
 * FON XARITASI (basemap) — vektor taylar manbasi.
 *
 * ⚠️⚠️ VEKTOR, rastr EMAS. Xarita MapLibre GL (WebGL) bilan chiziladi va
 * fon — tayyor rasm bo'laklari emas, XOM geometriya (yo'llar, suv, aholi
 * punktlari). Uslubni (ranglar, qaysi yo'l qaysi zoomda, yozuv tili) biz
 * O'ZIMIZ belgilaymiz — `features/map/engine/style.ts`. Shu tufayli:
 *   • yozuvlar BIR alifboda (lotin): rastr OSM'da qo'shni Qirg'iziston
 *     tomonidagi nomlar kirillda chiqib, xarita aralash ko'rinardi;
 *   • qorong'i rejim — haqiqiy to'q uslub, rasmni teskari bo'yash emas;
 *   • zoom silliq (kasrli), yozuvlar har masshtabda tiniq.
 *
 * ⚠️ Sukut — OpenFreeMap: BEPUL, API kalit va ro'yxatdan o'tish KERAK EMAS,
 * tijoriy foydalanishga ruxsat bor. Ma'lumot — OpenStreetMap (ODbL),
 * sxema — OpenMapTiles.
 *
 * ⚠️⚠️ ATRIBUTSIYA MAJBURIY va olib tashlanmaydi: MapLibre uni manbaning
 * TileJSON'idan o'zi oladi va xarita burchagida ko'rsatadi.
 */

export interface BasemapConfig {
  /**
   * `vector` — OpenMapTiles sxemasidagi vektor taylar (sukut);
   * `raster` — `.env` da berilgan XYZ rasm manzili (eski sozlama bilan moslik).
   */
  kind: 'vector' | 'raster';
  /** Vektor: TileJSON manzili. Rastr: `{z}/{x}/{y}` shablonli manzil. */
  url: string;
  /** Yozuv shriftlari (`{fontstack}/{range}.pbf`). */
  glyphs: string;
  /** Rastr manba uchun atributsiya (vektorda TileJSON'dan olinadi). */
  attribution: string;
}

const OPENFREEMAP_TILES = 'https://tiles.openfreemap.org/planet';
const OPENFREEMAP_GLYPHS =
  'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf';

const env = import.meta.env;
const RASTER_URL = (env.VITE_BASEMAP_URL ?? '').trim();
const RASTER_ATTRIBUTION = (env.VITE_BASEMAP_ATTRIBUTION ?? '').trim();
const VECTOR_URL = (env.VITE_MAP_TILES_URL ?? '').trim();
const GLYPHS_URL = (env.VITE_MAP_GLYPHS_URL ?? '').trim();

/**
 * ⚠️ `.env` dagi ESKI rastr sozlamasi (`VITE_BASEMAP_URL`) hamon ishlaydi va
 * u vektor fondan USTUN: kimdir o'z rastr serverini ulagan bo'lsa, yangilanish
 * uni jimgina OpenFreeMap'ga almashtirib qo'ymasligi kerak.
 *
 * ⚠️ O'z vektor serveringiz (masalan, tashqi internetga chiqmaydigan
 * tarmoqda) — `VITE_MAP_TILES_URL` (TileJSON) va `VITE_MAP_GLYPHS_URL`.
 */
export const BASEMAP: BasemapConfig = RASTER_URL
  ? {
      kind: 'raster',
      url: RASTER_URL,
      glyphs: GLYPHS_URL || OPENFREEMAP_GLYPHS,
      /* ⚠️ Bo'sh qoldirilmaydi: deyarli har bir tayl xizmati atributsiyani
         talab qiladi va bo'sh satr «talab bajarilmadi» degani. */
      attribution: RASTER_ATTRIBUTION || 'Fon xaritasi manbasi',
    }
  : {
      kind: 'vector',
      url: VECTOR_URL || OPENFREEMAP_TILES,
      glyphs: GLYPHS_URL || OPENFREEMAP_GLYPHS,
      attribution: '',
    };

/**
 * Fon xaritasi sukut bo'yicha YOQILGANMI.
 *
 * ⚠️ Yoqilgan: «bu qozonxona aynan qayerda» degan savolga javob faqat
 * yo'llar va aholi punktlari bilan paydo bo'ladi. Toza ko'rinish (faqat
 * tumanlar) xarita ustidagi tugma bilan qaytariladi.
 */
export const BASEMAP_DEFAULT_ON = true;
