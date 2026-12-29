/**
 * SERVER BILAN SHARTNOMA.
 *
 * ⚠️ Tiplar QO'LDA yozilgan va backend DTO'lari bilan mos turishi
 * kerak. Avtomatik generatsiya (openapi-typescript) qo'shilmadi:
 * u build bosqichiga backend'ning ISHLAB TURISHINI talab qilardi va
 * frontend'ni backend'siz qurib bo'lmasdi.
 */

export type BoilerStatus = 'active' | 'medium' | 'inactive' | 'offline';
export type UserRole =
  | 'super_admin'
  | 'admin'
  | 'operator'
  | 'viewer'
  /** Tashkilot (boshqarma) mas'uli — faqat o'z idorasining XAVF lari. */
  | 'agency_officer'
  /** Obyekt javobgari — faqat o'zi biriktirilgan obyektlar. */
  | 'responsible';
export type FuelType = 'gas' | 'electric' | 'coal' | 'diesel' | 'other';
export type AlertType =
  | 'offline'
  | 'low_temperature'
  | 'critical_temperature'
  | 'overheat'
  /** Chiqish datchigi qiymat bermayapti — harorat NOMA'LUM. */
  | 'sensor_fault'
  /** Kirish va chiqish harorati deyarli teng — suv aylanmayapti. */
  | 'no_circulation'
  /**
   * XONA SOVUQ — havo harorati sozlamadagi minimumdan past.
   * ⚠️ Kotyol ogohlantirishlaridan ALOHIDA: `room` maydoni to'ldirilgan.
   */
  | 'room_cold';

/**
 * O'LCHOVDA QAYSI DATCHIK QATNASHGANI.
 *
 * ⚠️ `inlet` — chiqish datchigi NOSOZ: harorat noma'lum, shuning uchun
 * grafikda chiqish chizig'ida bu nuqta bo'lmaydi.
 * ⚠️ `unknown` — eski proshivka: bitta harorat yubordi, qaysi quvur
 * ekanini aytmadi. Chiqish deb qabul qilinadi, lekin bu TAXMIN.
 */
export type ProbeKind = 'both' | 'inlet' | 'outlet' | 'unknown';

export type RolloutStatus = 'active' | 'paused' | 'done' | 'cancelled';
export type RolloutTargetType =
  'all' | 'districts' | 'object_types' | 'devices';
export type OtaEventStatus =
  'offered' | 'installed' | 'ok' | 'failed' | 'rolled_back';
export type AlertSeverity = 'info' | 'warning' | 'critical';
export type AlertState = 'open' | 'acknowledged' | 'resolved';

/** Hamma javob shu konvertda keladi. */
export interface ApiEnvelope<T> {
  success: true;
  data: T;
  meta?: PaginationMeta;
  timestamp: string;
}

export interface ApiError {
  success: false;
  statusCode: number;
  error: { code: string; message: string; details?: unknown };
  path: string;
  timestamp: string;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNext: boolean;
  hasPrev: boolean;
}

export interface Paged<T> {
  items: T[];
  meta: PaginationMeta;
}

// ───────────────── Auth ─────────────────

export interface AuthUser {
  id: string;
  login: string;
  role: UserRole;
  permissions: string[];
  districtId: string | null;
  /** Tashkilot mas'uli uchun — biriktirilgan tashkilot. */
  agencyId: string | null;
  fullName: string;
}

export interface LoginResponse {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  user: AuthUser;
}

// ───────────────── Hududlar ─────────────────

export interface DistrictOption {
  id: string;
  /**
   * PROSHIVKA KALITI (`asaka`, `andijon-sh`) — plata shu kalitni yuboradi;
   * muassasa va MFY katalogi ham tumanga SHU kalit bilan bog'lanadi.
   */
  key: string;
  code: string;
  name: string;
  shortName: string;
  kind: string;
}

export interface DistrictStats {
  districtId: string;
  code: string;
  name: string;
  shortName: string;
  kind: string;
  centerLat: number;
  centerLng: number;
  total: number;
  boilerUnits: number;
  active: number;
  medium: number;
  inactive: number;
  offline: number;
  workingPercent: number;
  avgTemperature: number | null;
  dominantStatus: BoilerStatus;
}

export interface DistrictGeoJson {
  type: 'FeatureCollection';
  bbox: number[] | null;
  features: Array<{
    type: 'Feature';
    properties: DistrictStats;
    geometry: GeoJSON.Geometry | null;
  }>;
}

export interface BoilerPoint {
  id: string;
  lotNumber: string | null;
  organizationName: string | null;
  districtId: string;
  districtName: string;
  lat: number;
  lng: number;
  status: BoilerStatus;
  temperature: number | null;
  boilerCount: number;
  lastReadingAt: string | null;
  /**
   * Xonalar — faqat NAZORATDAGI va DOLZARB o'lchovlilar.
   * `null` — xona yo'q yoki hammasining o'lchovi eskirgan.
   */
  rooms: {
    count: number;
    avg: number | null;
    min: number | null;
    /** Minimumdan past xonalar soni. */
    cold: number;
  } | null;
}

// ───────────────── Xonalar (havo harorati) ─────────────────

/**
 * Xona holati — sozlamadagi chegaralarga nisbatan:
 *   • `cold`   — minimumdan past (qizil, ogohlantirish);
 *   • `cool`   — minimum bilan me'yor orasida (sariq);
 *   • `normal` — me'yorda (yashil).
 * `null` — o'lchov ESKIRGAN: holat noma'lum.
 */
export type RoomCondition = 'cold' | 'cool' | 'normal';

export interface Room {
  id: string;
  boilerId: string;
  /** Datchik manzili — o'zgarmaydi. */
  sensorKey: string;
  name: string;
  note: string | null;
  sortOrder: number;
  /** Datchikdan avtomatik yaratilgan va hali nomlanmagan. */
  isAutoCreated: boolean;
  /** `false` — o'rtachaga va ogohlantirishga kirmaydi. */
  isMonitored: boolean;
  temperature: number | null;
  lastReadingAt: string | null;
  isFresh: boolean;
  condition: RoomCondition | null;
}

/**
 * «XONA HARORATI» QATORINING HOLATI — server hisoblaydi, har qator aynan
 * bittasida. `unbound` — binoga biriktirilmagan xona moduli, `stale` —
 * dolzarb o'lchov yo'q, `off` — nazoratdan chiqarilgan.
 */
export type RoomListState = RoomCondition | 'stale' | 'off' | 'unbound';

/**
 * «XONA HARORATI» RO'YXATI QATORI (`GET /rooms`): xona, uning moduli yoki
 * ikkalasi. Biriktirilmagan modulda `roomId` va `boiler` — `null`.
 */
export interface RoomListRow {
  key: string;
  state: RoomListState;
  roomId: string | null;
  name: string | null;
  note: string | null;
  isAutoCreated: boolean;
  isMonitored: boolean;
  temperature: number | null;
  humidity: number | null;
  lastReadingAt: string | null;
  isFresh: boolean;
  condition: RoomCondition | null;
  /**
   * Moduli yo'q xona — yangi modul qo'yish mumkin. `module: null` va bu
   * `false` bo'lsa, xonani kotyol modulining datchigi o'lchayapti.
   */
  canTakeModule: boolean;
  boiler: { id: string; lotNumber: string | null } | null;
  district: { id: string; name: string; shortName: string } | null;
  institution: string | null;
  /** Biriktirilmagan modulda plata aytgan joy (hali tasdiqlanmagan). */
  reported: { district: string | null; institution: string | null };
  module: {
    id: string;
    deviceId: string;
    seqNo: number | null;
    deviceType: DeviceType;
    name: string | null;
    online: boolean;
  } | null;
}

export interface RoomListPage {
  items: RoomListRow[];
  meta: PaginationMeta & {
    /** Holat filtridan mustaqil — kartalardagi sonlar. */
    counts: Record<RoomListState, number>;
    thresholds: { minC: number; normC: number };
  };
}

/** Kotyol xonalari + grafik chiziqlari uchun chegaralar. */
export interface BoilerRooms {
  thresholds: { minC: number; normC: number };
  rooms: Room[];
}

export interface RoomHistorySeries {
  roomId: string;
  name: string;
  points: Array<{ t: number; at: string }>;
}

export interface RoomsSummary {
  measured: number;
  stale: number;
  avg: number | null;
  min: number | null;
  cold: number;
  cool: number;
  normal: number;
  buildingsWithCold: number;
  minC: number;
  normC: number;
  coldest: Array<{
    roomId: string;
    roomName: string;
    temperature: number;
    boilerId: string;
    lotNumber: string | null;
    organizationName: string | null;
    districtName: string;
  }>;
}

// ───────────────── Kataloglar ─────────────────

export interface CatalogItem {
  id: string;
  name: string;
  /** ⚠️ MFYda izoh ustuni yo'q — maydon kelmaydi. */
  note?: string | null;
  isArchived: boolean;
  // ── marka ──
  country?: string | null;
  // ── DXSH firma ──
  tin?: string | null;
  phone?: string | null;
  directorName?: string | null;
  // ── muassasa ──
  objectTypeId?: string | null;
  objectType?: { id: string; name: string; code: string } | null;
  /**
   * ── muassasa va MFY ── tuman KALITI (`DistrictOption.key`), id EMAS.
   * MFYda majburiy, muassasada `null` bo'lishi mumkin (eski yozuv).
   */
  districtKey?: string | null;
  /** Faqat muassasa: MFY (shu tumandagi). */
  mahallaId?: string | null;
  mahalla?: { id: string; name: string } | null;
  /** Faqat muassasa: qaysi tashkilot/boshqarmaga qarashli (XAVF shu idoraga ham boradi). */
  agencyId?: string | null;
  agency?: { id: string; name: string } | null;
  /**
   * ⚠️ Faqat OBYEKT TURIDA: mashina kaliti (`school`, `hospital`).
   * Seed va import aynan shu kalit bo'yicha moslanadi — nom
   * tahrirlanadi, kalit esa o'zgarmas.
   */
  code?: string;
}

// ───────────────── Kotyol ─────────────────

/**
 * BUTUNLAY O'CHIRISHDAN OLDIN (`GET /boilers/:id/delete-preview`).
 * Faqat arxivdagi kotyol o'chiriladi; platalar o'chmaydi — bo'shatiladi.
 */
export interface BoilerDeletePreview {
  id: string;
  name: string;
  isArchived: boolean;
  readings: number;
  incidents: number;
  alerts: number;
  rooms: number;
  devices: number;
}

export interface BoilerDeleteResult {
  id: string;
  name: string;
  readings: number;
  incidents: number;
  devicesReleased: number;
}

export interface Boiler {
  id: string;
  /**
   * Tartib raqami («№») — qo'shilgan navbati (1, 2, 3…). Bazada avtomat
   * beriladi, tahrirlanmaydi va qayta ishlatilmaydi.
   */
  seqNo: number;
  createdAt: string;
  updatedAt: string;
  districtId: string;
  district?: { id: string; name: string; shortName: string; kind: string };
  address: string | null;
  lat: number | null;
  lng: number | null;
  lotNumber: string | null;
  firmId: string | null;
  firm?: { id: string; name: string; phone: string | null } | null;
  organizationId: string | null;
  organization?: { id: string; name: string; kind: string } | null;
  brandId: string | null;
  brand?: { id: string; name: string; country: string | null } | null;
  boilerCount: number;
  normAt60: number | null;
  fuelType: FuelType;
  capacityKw: number | null;
  installedYear: number | null;
  responsibleName: string | null;
  responsiblePhone: string | null;
  note: string | null;
  currentStatus: BoilerStatus;
  lastTemperature: number | null;
  lastReadingAt: string | null;
  statusChangedAt: string | null;
  todayAvgTemperature: number | null;
  isArchived: boolean;
  archiveNote: string | null;
  devices?: DeviceBrief[];
}

/**
 * QURILMA TURI — plata o'zi aytadi (yoki yukidan aniqlanadi).
 *
 * ⚠️ OTA shu bo'yicha ajratiladi: kotyol proshivkasi xona moduliga hech
 * qachon berilmaydi. Qiymatlar backend bilan AYNI (`kotyol` / `xona`).
 */
export type DeviceType = 'kotyol' | 'xona';

/** Oxirgi so'rovdagi token turi; hali so'rov bo'lmasa `null`. */
export type TokenKind = 'personal' | 'shared';

/** Kotyol kartasidagi qisqa qurilma yozuvi (`Boiler.devices[]`). */
export interface DeviceBrief {
  id: string;
  /** Tuman ichidagi nomer — `deviceNumber()` bilan ko'rsatiladi. */
  seqNo: number | null;
  deviceId: string;
  name: string | null;
  isActive: boolean;
  lastSeenAt: string | null;
  deviceType: DeviceType;
  lastRoomTemperature?: number | null;
  lastRoomReadingAt?: string | null;
}

/** Tuman havolasi — qurilma qatorida. */
export interface DeviceDistrictRef {
  id: string;
  key: string;
  name: string;
  shortName: string;
}

/** Pasport maydonlari — kalitlar admin API (`/api/admin`) bilan AYNI. */
export interface DevicePassportValues {
  org_name: string | null;
  boiler_brand: string | null;
  fuel_type: FuelType | null;
  address: string | null;
  lat: number | null;
  lng: number | null;
  power_kw: number | null;
  install_year: number | null;
  responsible_name: string | null;
  /** `responsibles.contacts` ruxsati bo'lmasa server niqoblab beradi. */
  responsible_phone: string | null;
  device_kind: DeviceType | null;
}

export type DevicePassportField = keyof DevicePassportValues;

/** Qurilma pasporti (`GET /devices/:id/passport`). */
export interface DevicePassport {
  deviceId: string;
  hardwareKind: DeviceType;
  district: { key: string; name: string } | null;
  objectType: { key: string; name: string } | null;
  /** Amaldagi qiymatlar: qo'lda kiritilgani birinchi. */
  values: DevicePassportValues;
  /** Bot orqali tahrirlangan maydonlar: qachon va kim. */
  manual: Partial<
    Record<DevicePassportField | 'institution', { at: string; by: string }>
  >;
  /** Plata yuborgan XOM qiymatlar. */
  reported: {
    district: string | null;
    objectType: string | null;
    institution: string | null;
  };
}

/**
 * «QURILMALAR» SAHIFASINING BITTA QATORI (`GET /devices`).
 *
 * ⚠️ `location` — AMALDAGI joylashuv (kotyolga ulangan bo'lsa kotyolniki,
 * aks holda qurilmaning o'ziniki). `suggestion` — plata aytgan, lekin
 * panelda BO'SH maydonlar: admin «Tasdiqlash» bilan qabul qiladi.
 * `reported` — plata yuborgan xom qiymatlar, faqat ko'rsatish uchun.
 */
export interface DeviceRow {
  id: string;
  /**
   * Modul nomeri — HAR TUMANDA ALOHIDA, qo'shilgan navbati (1, 2, 3…),
   * ekranda `ID001`. Bazada avtomat beriladi, tahrirlanmaydi. `null` —
   * modulning tumani hali noma'lum.
   */
  seqNo: number | null;
  deviceId: string;
  name: string | null;
  /** Plata o'zi aytgan tur — OTA va o'lchovlar shu bilan ishlaydi. */
  deviceType: DeviceType;
  /** Sozlar botida QO'LDA belgilangan tur; ekranda shu ustun turadi. */
  manualDeviceType?: DeviceType | null;
  /** Bot orqali kiritilgan pasport bormi. */
  hasPassport?: boolean;
  isActive: boolean;
  firmwareVersion: string | null;
  lastSeenAt: string | null;
  /** OTA tekshiruvi oxirgi marta qachon bo'lgan. */
  lastCheckAt: string | null;
  lastIpAddress: string | null;
  /** Oxirgi telemetriya 5 daqiqadan yangi (server hisoblaydi). */
  online: boolean;
  readingsCount: string;
  note: string | null;
  apiKeyPreview: string;
  allowSharedToken: boolean;
  tokenKind: TokenKind | null;
  tokenIssuedAt: string | null;
  boilerId: string | null;
  /** Paneldagi tuman (qurilmaning o'zi). */
  districtId: string | null;
  /** Paneldagi muassasa (qurilmaning o'zi). */
  organizationId: string | null;
  boiler: {
    id: string;
    lotNumber: string | null;
    districtId: string;
    organization: { id: string; name: string } | null;
  } | null;
  /** Qurilmaning o'z (paneldagi) tumani. */
  district: DeviceDistrictRef | null;
  location: {
    source: 'boiler' | 'device' | null;
    district: DeviceDistrictRef | null;
    objectType: { id: string; code: string; name: string } | null;
    institution: { id: string; name: string } | null;
  };
  suggestion: {
    district: { key: string; name: string } | null;
    objectType: { code: string; name: string } | null;
    /**
     * Ko'rsatish uchun TAYYOR matn (server quradi):
     * «yangi muassasa: MBSI (Baliqchi tumani, Maktab)» / «katalogdan: …» /
     * «arxivlangan muassasa: … — katalogda tiklang».
     */
    institution: string | null;
    institutionMatch?: {
      status: 'new' | 'existing' | 'archived';
      name: string;
      organizationId: string | null;
      districtName: string | null;
      objectTypeName: string | null;
    } | null;
    /**
     * Tasdiqlash nimani to'ldiradi: kotyolga ulangan qurilmada — kotyolning
     * BO'SH muassasasi (joylashuv kotyoldan olinadi), aks holda qurilmaniki.
     */
    target?: 'device' | 'boiler';
    /** «Tasdiqlash» tugmasi ma'noga egami — server hal qiladi. */
    canConfirm?: boolean;
  } | null;
  reported: {
    district: string | null;
    objectType: string | null;
    institution: string | null;
    mfy: string | null;
    institutionHint: string | null;
  };
  lastOta: {
    status: OtaEventStatus;
    targetVersion: string | null;
    runningVersion: string | null;
    message: string | null;
    at: string;
  } | null;
  lastRoomTemperature: number | null;
  lastHumidity: number | null;
  lastRoomReadingAt: string | null;
  createdAt: string;
  updatedAt: string;
}

/** Filtr uchun: proshivka versiyalari (`null` — versiyasiz). */
export interface DeviceVersionCount {
  version: string | null;
  count: number;
}

/** «Yangi qurilmalar» — ro'yxatdan o'tmagan, lekin so'rov yuborayotgan plata. */
export interface PendingDevice {
  id: string;
  deviceId: string;
  /** `null` — plata turini aytmagan: ro'yxatga olishda qo'lda tanlanadi. */
  deviceType: DeviceType | null;
  district: { id: string; key: string; name: string } | null;
  objectType: { id: string; code: string; name: string } | null;
  institutionName: string | null;
  /**
   * ⚠️ Shu `device_id` bilan TURLI tokenlar kelgan — bir bosishda ro'yxatga
   * olib bo'lmaydi (server 409), kalit qo'lda kiritiladi.
   */
  tokenConflict: boolean;
  tokenKind: TokenKind | null;
  tokenPreview: string | null;
  isDismissed: boolean;
  institutionHint: string | null;
  firmwareVersion: string | null;
  lastIpAddress: string | null;
  attempts: number;
  firstSeenAt: string;
  lastSeenAt: string;
}

/**
 * ⚠️ API kalit FAQAT yaratish/almashtirish javobida keladi.
 * `null` — kalit tizimga noma'lum (qurilmaning o'z tokeni qabul qilindi
 * yoki u umumiy token bilan ishlaydi): ko'rsatadigan narsa yo'q.
 */
export interface DeviceWithKey {
  device: DeviceRow;
  apiKey: string | null;
}

/** `POST /devices/pending/:id/register` javobi. */
export interface RegisterPendingResult extends DeviceWithKey {
  tokenSource: 'adopted' | 'shared' | 'provided';
}

/**
 * QURILMA GRAFIGI NUQTASI.
 *
 * ⚠️ `null` — o'lchov YO'Q (masalan yakka datchik o'lchovida ikkinchi
 * quvur), nol EMAS: grafikda uzilish bo'lib ko'rinadi.
 */
export interface DeviceSeriesPoint {
  t: string;
  /** Kirish (obratka), °C — kotyol moduli. */
  inlet: number | null;
  /** Chiqish (podacha), °C — kotyol moduli. */
  outlet: number | null;
  /** Xona havosi, °C — xona moduli. */
  room: number | null;
  /** Namlik, % — xona moduli. */
  humidity: number | null;
  count: number;
}

export interface DeviceSeries {
  deviceType: DeviceType;
  points: DeviceSeriesPoint[];
}

// ───────────────── Dashboard ─────────────────

export interface DashboardSummary {
  total: number;
  boilerUnits: number;
  working: number;
  workingPercent: number;
  active: number;
  activePercent: number;
  medium: number;
  mediumPercent: number;
  inactive: number;
  inactivePercent: number;
  offline: number;
  offlinePercent: number;
  avgTemperature: number | null;
  normTemperature: number;
  openAlerts: number;
  devicesTotal: number;
  devicesOnline: number;
  readingsLast24h: number;
  withoutCoordinates: number;
  withoutDevice: number;
  updatedAt: string;
}

/** Muassasalar shkalasi — bitta kotyol (qozonxona). */
export interface GaugeItem {
  boilerId: string;
  lotNumber: string | null;
  organizationName: string | null;
  objectTypeId: string | null;
  objectTypeName: string | null;
  objectTypeCode: string | null;
  districtId: string;
  districtName: string;
  districtShortName: string;
  status: BoilerStatus;
  /** Kirish (qaytuvchi suv), °C. */
  inlet: number | null;
  /** Chiqish (uzatuvchi suv), °C. */
  outlet: number | null;
  /** Oldingi o'lchovga nisbatan o'zgarish, °C (`null` — noma'lum). */
  inletDelta: number | null;
  outletDelta: number | null;
  lastReadingAt: string | null;
  hasDevice: boolean;
}

/**
 * Qozonxonasi YO'Q muassasa (masalan, platasi ro'yxatdan o'tgan IDUM):
 * shkala yo'q — harorat qozonxonaga yoziladi.
 */
export interface UnassignedInstitution {
  organizationId: string;
  organizationName: string;
  objectTypeId: string | null;
  objectTypeName: string | null;
  objectTypeCode: string | null;
  districtId: string;
  districtName: string;
  districtShortName: string;
  /** Shu muassasaga yozilgan, qozonxonaga ulanmagan kotyol moduli bor. */
  hasDevice: boolean;
  deviceLastSeenAt: string | null;
}

export interface GaugeBoard {
  normTemperature: number;
  items: GaugeItem[];
  /**
   * Qozonxona biriktirilmagan muassasalar — kartalardan ALOHIDA.
   * ⚠️ Ixtiyoriy: eski server javobida yo'q (frontend oldin chiqsa ham
   * sahifa yiqilmasin).
   */
  unassigned?: UnassignedInstitution[];
  updatedAt: string;
}

export interface DistrictRow {
  districtId: string;
  /** Proshivka kaliti (`asaka`). */
  districtKey: string;
  name: string;
  shortName: string;
  /** Faol qurilmalar (amaldagi tumani shu tuman). */
  devicesTotal: number;
  /** Oxirgi telemetriya 5 daqiqadan yangi. */
  devicesOnline: number;
  devicesOffline: number;
  /** O'lchovi bor va chiqish harorati me'yordan past kotyollar. */
  belowNorm: number;
  /** Ochiq ogohlantirishlar (kotyol va xona). */
  openAlerts: number;
  total: number;
  boilerUnits: number;
  active: number;
  medium: number;
  inactive: number;
  offline: number;
  workingPercent: number;
  avgTemperature: number | null;
}

export interface TrendPoint {
  t: string;
  avg: number | null;
  min: number | null;
  max: number | null;
  active: number;
  medium: number;
  inactive: number;
  offline: number;
}

export interface AttentionRow {
  id: string;
  lotNumber: string | null;
  status: BoilerStatus;
  temperature: number | null;
  lastReadingAt: string | null;
  statusChangedAt: string | null;
  boilerCount: number;
  address: string | null;
  districtId: string;
  districtName: string;
  organizationName: string | null;
}

export interface BrandRow {
  name: string;
  total: number;
  working: number;
  workingPercent: number;
  avgTemperature: number | null;
}

// ───────────────── Ogohlantirish ─────────────────

export interface Alert {
  id: string;
  createdAt: string;
  boilerId: string;
  type: AlertType;
  severity: AlertSeverity;
  state: AlertState;
  message: string;
  temperature: number | null;
  lastSeenAt: string;
  resolvedAt: string | null;
  acknowledgedAt: string | null;
  ackNote: string | null;
  boiler?: {
    id: string;
    lotNumber: string | null;
    address: string | null;
    districtId: string;
    lastTemperature: number | null;
    district?: { id: string; name: string; shortName: string };
    organization?: { id: string; name: string } | null;
  };
  acknowledgedBy?: { id: string; fullName: string } | null;
  /** Faqat xona ogohlantirishida (`room_cold`). */
  room?: { id: string; name: string } | null;
}

// ───────────────── Telemetriya ─────────────────

export interface SeriesPoint {
  t: string;
  /** CHIQISH haroratining o'rtachasi - grafikning asosiy chizigi. */
  avg: number | null;
  min: number | null;
  max: number | null;
  count: number;
  /**
   * KIRISH (obratka) haroratining o'rtachasi.
   *
   * WARN: `null` - bu davrda birorta qurilma kirish haroratini
   * yubormagan (eski proshivka). Grafik ikkinchi chiziqni CHIZMAYDI,
   * nol bilan to'ldirmaydi.
   */
  inletAvg: number | null;
}

export interface TelemetryReading {
  id: string;
  /** CHIQISH harorati — `outletTemperature` bilan AYNI qiymat. */
  temperature: number | null;
  inletTemperature: number | null;
  outletTemperature: number | null;
  probe: ProbeKind;
  status: BoilerStatus | null;
  recordedAt: string;
  /** Qurilma aytgan o'lchov vaqti (oflayn navbatdan kelgan bo'lsa). */
  measuredAt: string | null;
}

// ───────────────── Proshivka (OTA) ─────────────────

export interface FirmwareRelease {
  id: string;
  version: string;
  /** Qaysi qurilma turi uchun. */
  deviceType: DeviceType;
  /** `marker` — tur `.bin` ichidagi belgidan; `manual` — yuklovchi tanlagan. */
  typeSource: 'marker' | 'manual';
  /** Versiya qaysi prefiksdan o'qilgani (`ANDIJON`, `XONOBOD`, …). */
  markerPrefix: string | null;
  size: number;
  sha256: string;
  note: string | null;
  isArchived: boolean;
  createdAt: string;
  uploadedBy: string | null;
}

/**
 * `POST /firmware/releases/inspect` — yuklashdan OLDIN ko'rish.
 * ⚠️ Fayl saqlanmaydi; panel tur tanlovini shu bilan to'ldiradi.
 */
export interface FirmwareInspection {
  version: string | null;
  prefix: string | null;
  /** `.bin` ichidagi modul belgisi bo'yicha tur. */
  markedType: DeviceType | null;
  /** Belgisiz eski fayl uchun TAKLIF. */
  suggestedType: DeviceType | null;
  /** Belgi yo'q — tur qo'lda tanlanishi SHART. */
  needsManualType: boolean;
  /** Fayl qabul qilinmasa — sababi (o'zbekcha). */
  error: string | null;
  size: number;
  sha256: string;
  isEsp32Image: boolean;
  fitsPartition: boolean;
  maxSize: number;
}

export interface FirmwareRollout {
  id: string;
  version: string;
  deviceType: DeviceType;
  status: RolloutStatus;
  targetType: RolloutTargetType;
  targetIds: string[];
  /** Bosqich — bir vaqtda nechta qurilma; `null` — hammasi. */
  maxDevices: number | null;
  note: string | null;
  createdAt: string;
  finishedAt: string | null;
}

export interface RolloutProgress {
  version: string;
  status: RolloutStatus;
  total: number;
  /** Holat → qurilmalar soni (`pending` ham bor). */
  counts: Record<string, number>;
  devices: Array<{
    deviceId: string;
    name: string | null;
    state: OtaEventStatus | 'pending';
    message: string | null;
    at: string | null;
  }>;
}

export interface FirmwareBlock {
  id: string;
  deviceId: string;
  version: string;
  failCount: number;
  isBlocked: boolean;
  reason: string | null;
  createdAt: string;
}

// ───────────────── Foydalanuvchi ─────────────────

export interface User {
  id: string;
  createdAt: string;
  login: string;
  fullName: string;
  email: string | null;
  phone: string | null;
  position: string | null;
  role: UserRole;
  districtId: string | null;
  district?: { id: string; name: string; shortName: string } | null;
  agencyId?: string | null;
  agency?: { id: string; name: string } | null;
  isActive: boolean;
  lastLoginAt: string | null;
  /** Telegram raqami (`998901234567`) — ixtiyoriy. */
  telegramPhone?: string | null;
  /** Telegram username (kichik harfda, `@` siz) — ixtiyoriy. */
  telegramUsername?: string | null;
  /** Telegram ulanish holati; `null` — ulanmagan. */
  telegram?: TelegramLink | null;
}

// ───────────────── Telegram ─────────────────

/** Telegram ulanishi (chat id serverdan CHIQMAYDI). */
export interface TelegramLink {
  /** Qanday isbotlangan: login/parol, telefon raqami yoki username. */
  method: 'login' | 'phone' | 'username';
  linkedAt: string;
  username: string | null;
  firstName: string | null;
  /** Foydalanuvchi botni bloklagan — xabar bormayapti. */
  blocked: boolean;
}

export interface TelegramBotStatus {
  enabled: boolean;
  botUsername: string | null;
  botLink: string | null;
}

/** Tuman + unga biriktirilgan mas'ul(lar). */
export interface DistrictResponsible {
  districtId: string;
  code: string;
  name: string;
  shortName: string;
  kind: string;
  responsibles: User[];
}

// ───────────────── Sozlamalar ─────────────────

export interface SystemSettings {
  id: string;
  activeMinC: number;
  mediumMinC: number;
  criticalMinC: number;
  overheatC: number;
  offlineAfterMinutes: number;
  normTemperature: number;
  /** Xona: eng past ruxsat etilgan harorat, °C (sukut 15). */
  roomMinC: number;
  /** Xona: me'yoriy harorat, °C (sukut 25). */
  roomNormC: number;
  /** Xona tarixi necha daqiqada bir yoziladi (sukut 10). */
  roomSampleMinutes: number;
  retentionDays: number;
  seasonLabel: string | null;
  updatedAt: string;
}

// ───────────────── Realtime ─────────────────

export interface BoilerStatusEvent {
  boilerId: string;
  districtId: string;
  lotNumber: string | null;
  status: BoilerStatus;
  temperature: number | null;
  at: string;
}

export interface AlertEvent {
  alertId: string;
  boilerId: string;
  lotNumber: string | null;
  type: AlertType;
  severity: AlertSeverity;
  message: string;
  at: string;
}

// ───────────────── Excel import (qozonxonalar ro'yxati) ─────────────────

export interface BoilerImportRow {
  excelRow: number;
  sourceName: string;
  name: string;
  kind: 'school' | 'kindergarten';
  organizationId: string | null;
  /** Yaratiladigan qozonxonalar — har biri kotyol soni. */
  boilerCounts: number[];
  skipReason: string | null;
  serial: string | null;
}

export interface BoilerImportPlan {
  fileName: string;
  date: string | null;
  tag: string;
  district: { id: string; name: string; code: string; shortName: string };
  rows: BoilerImportRow[];
  totals: {
    institutions: number;
    newOrganizations: number;
    existingOrganizations: number;
    boilers: number;
    units: number;
    withoutBoiler: number;
  };
  warnings: string[];
  /** Faqat yozishdan keyin. */
  result?: {
    organizationsCreated: number;
    boilersCreated: number;
    /**
     * Yaratilgan qozonxonalarning tartib raqami («№», `Boiler.seqNo`) —
     * Excel qatori bo'yicha. Raqamni baza beradi, shuning uchun rejada yo'q.
     * Ixtiyoriy: eski server uni yubormaydi.
     */
    numbers?: Array<{ excelRow: number; seqNos: number[] }>;
  };
  /** Arxivga (DO Spaces, private) saqlangan asl fayllar — arxiv sozlangan bo'lsa. */
  archived?: Array<{ bucket: string; key: string; size: number }>;
}

// ═════════════════════════ XAVF (incident) ═════════════════════════

export type IncidentKind =
  | 'room_low_temperature'
  | 'boiler_low_temperature'
  | 'device_offline'
  | 'sensor_fault'
  | 'overheat'
  | 'no_circulation';

/**
 * XAVF HOLATI.
 * ⚠️ `resolved` — «bartaraf etildi» (javobgar yoki tizim da'vosi),
 * `closed` — yuqori mas'ul TEKSHIRIB yopdi. Ikkisi bir xil emas.
 */
export type IncidentStatus =
  'new' | 'acknowledged' | 'in_progress' | 'resolved' | 'closed';

export type ResponsibilityType =
  'director' | 'facilities' | 'heating_technician' | 'other';

export type NotifyAudience = 'responsible' | 'district' | 'agency' | 'region';

/** Hodisa paytidagi javobgar (muhrlangan) — telefon ruxsatsiz niqoblangan. */
export interface IncidentResponsible {
  responsibleId: string;
  fullName: string;
  position: string;
  employer: string | null;
  phone: string;
  email: string | null;
  responsibilityType: ResponsibilityType;
  responsibilityLabel: string;
  isPrimary: boolean;
  via: 'organization' | 'boiler';
  contactsMasked: boolean;
}

export interface IncidentScheduleSnapshot {
  source: string;
  mode: 'always' | 'schedule';
  activeDays: number[];
  heating: string;
  monitor: string;
  minRoomTemperature: number;
  observeHolidays: boolean;
}

export interface IncidentListItem {
  id: string;
  number: number;
  kind: IncidentKind;
  kindLabel: string;
  severity: AlertSeverity;
  status: IncidentStatus;
  statusLabel: string;
  title: string;
  district: { id: string; name: string };
  organization: { id: string; name: string | null } | null;
  agency: { id: string; name: string | null } | null;
  boiler: { id: string; lotNumber: string | null; address: string | null };
  room: { id: string | null; name: string } | null;
  device: { id: string | null; label: string } | null;
  temperature: number | null;
  currentTemperature: number | null;
  extremeTemperature: number | null;
  threshold: number | null;
  schedule: IncidentScheduleSnapshot | null;
  detectedAt: string;
  lastSeenAt: string;
  durationMinutes: number;
  acknowledgedAt: string | null;
  inProgressAt: string | null;
  resolvedAt: string | null;
  resolution: 'auto' | 'manual' | null;
  closedAt: string | null;
  escalationLevel: number;
  lastEscalatedAt: string | null;
  reopenCount: number;
  primaryResponsible: IncidentResponsible | null;
  responsibleCount: number;
}

export type IncidentEventType =
  | 'created'
  | 'notified'
  | 'status_changed'
  | 'comment'
  | 'action'
  | 'severity_raised'
  | 'auto_resolved'
  | 'reopened'
  | 'escalated';

export interface IncidentTimelineItem {
  id: string;
  at: string;
  type: IncidentEventType;
  fromStatus: IncidentStatus | null;
  toStatus: IncidentStatus | null;
  actor: string;
  note: string | null;
  payload: Record<string, unknown> | null;
}

export interface IncidentDetail extends IncidentListItem {
  resolutionNote: string | null;
  closeNote: string | null;
  responsibles: IncidentResponsible[];
  currentResponsibles: IncidentResponsible[];
  timeline: IncidentTimelineItem[];
  notifications: Array<{
    id: string;
    /** `null` — kontakt ruxsati yo'q (ism/login yashirilgan). */
    recipient: string | null;
    audience: NotifyAudience;
    level: number;
    sentAt: string;
    readAt: string | null;
  }>;
  escalations: Array<{
    at: string;
    note: string | null;
    level?: number;
    target?: NotifyAudience;
    condition?: string;
    afterMinutes?: number;
  }>;
}

export interface IncidentSummary {
  scope: 'all' | 'district' | 'agency' | 'responsible';
  active: number;
  unacknowledged: number;
  inProgress: number;
  critical: number;
  escalated: number;
  awaitingClose: number;
  oldestActiveAt: string | null;
  byKind: Array<{ kind: IncidentKind; label: string; count: number }>;
  byDistrict: Array<{
    districtId: string;
    name: string;
    active: number;
    critical: number;
    escalated: number;
  }> | null;
  byAgency: Array<{
    agencyId: string | null;
    agencyName: string;
    active: number;
    escalated: number;
  }> | null;
  last30Days: {
    avgAckMinutes: number | null;
    avgResolveMinutes: number | null;
  };
  last24Hours: { created: number; resolved: number };
}

export interface RecurringIncidentRow {
  boilerId: string;
  lotNumber: string | null;
  roomId: string | null;
  roomName: string | null;
  deviceLabel: string | null;
  kind: IncidentKind;
  kindLabel: string;
  organizationName: string | null;
  district: string;
  agencyName: string | null;
  incidents: number;
  reopens: number;
  occurrences: number;
  lowestTemperature: number | null;
  lastDetectedAt: string;
}

export type IncidentReportGroup =
  'district' | 'agency' | 'organization' | 'kind';

export interface IncidentReport {
  from: string;
  to: string;
  groupBy: IncidentReportGroup;
  rows: Array<{
    key: string | null;
    label: string;
    total: number;
    active: number;
    autoResolved: number;
    manuallyResolved: number;
    closed: number;
    escalated: number;
    reopens: number;
    avgAckMinutes: number | null;
    avgResolveMinutes: number | null;
  }>;
}

export interface IncidentNotificationItem {
  id: string;
  createdAt: string;
  readAt: string | null;
  level: number;
  audience: NotifyAudience;
  incidentId: string;
  number: number;
  title: string;
  kind: IncidentKind;
  severity: AlertSeverity;
  status: IncidentStatus;
}

/** Bildirishnomalar ro'yxati: `meta.unread` — o'qilmaganlar soni. */
export interface NotificationsPage {
  items: IncidentNotificationItem[];
  meta: PaginationMeta & { unread: number };
}

export interface EscalationRule {
  id?: string;
  severity: AlertSeverity | null;
  level: number;
  condition: 'not_acknowledged' | 'not_resolved';
  afterMinutes: number;
  target: Exclude<NotifyAudience, 'responsible'>;
  isActive: boolean;
}

// ───────────── Javobgar shaxslar ─────────────

export interface ResponsibleAssignment {
  id: string;
  organization: { id: string; name: string; districtKey: string | null } | null;
  boiler: { id: string; label: string } | null;
  responsibilityType: ResponsibilityType;
  responsibilityLabel: string;
  isPrimary: boolean;
  note: string | null;
}

export interface ResponsiblePerson {
  id: string;
  fullName: string;
  position: string;
  employer: string | null;
  phone: string;
  email: string | null;
  contactsMasked: boolean;
  district: { id: string; name: string } | null;
  user: { id: string; login: string } | null;
  isActive: boolean;
  note: string | null;
  assignments: ResponsibleAssignment[];
  updatedAt: string;
  /** Telegram raqami — `contactsMasked` bo'lsa niqoblangan. */
  telegramPhone: string | null;
  /** Kontakt ruxsati bo'lmasa `null`. */
  telegramUsername: string | null;
  telegram: TelegramLink | null;
}

export interface ResponsibleCoverage {
  total: number;
  withPrimary: number;
  withoutPrimary: number;
  missing: Array<{
    id: string;
    name: string;
    districtKey: string | null;
    agencyId: string | null;
    boilerCount: number;
    responsibleCount: number;
  }>;
}

// ───────────── Monitoring jadvali ─────────────

export type ScheduleScope =
  'global' | 'object_type' | 'organization' | 'boiler';

export interface MonitoringScheduleRow {
  id: string;
  scopeType: ScheduleScope;
  scopeId: string | null;
  scopeLabel: string;
  mode: 'always' | 'schedule';
  activeDays: number[];
  heatingStart: string;
  heatingEnd: string;
  monitorStart: string;
  monitorEnd: string;
  minRoomTemperature: number | null;
  observeHolidays: boolean;
  note: string | null;
  updatedAt: string;
}

export interface EffectiveSchedule extends IncidentScheduleSnapshot {
  scheduleId: string | null;
  minRoomTemperatureSource: 'schedule' | 'settings';
  inMonitorWindow: boolean;
  inHeatingWindow: boolean;
}

export interface MonitoringHoliday {
  id: string;
  day: string;
  name: string;
}

// ───────────── Realtime ─────────────

export interface IncidentRealtimeEvent {
  incidentId: string;
  number: number;
  change: string;
  kind: IncidentKind;
  severity: AlertSeverity;
  status: IncidentStatus;
  title: string;
  boilerId: string;
  districtId: string;
  agencyId: string | null;
  escalationLevel: number;
  at: string;
}

export interface NotificationRealtimeEvent {
  notificationId: string;
  incidentId: string;
  number: number;
  title: string;
  severity: AlertSeverity;
  level: number;
  audience: NotifyAudience;
  at: string;
}

// ════════════════════════ KOTYOLGA KIM JAVOB BERADI ════════════════════════

/** Tuman mas'uli (`operator` hisobi) — kotyol kartasida. */
export interface AccountabilityDistrictResponsible {
  id: string;
  fullName: string;
  login: string;
  position: string | null;
  /** `responsibles.contacts` ruxsatisiz — niqoblangan. */
  phone: string | null;
  email: string | null;
  lastLoginAt: string | null;
}

/**
 * `GET /boilers/:id/accountability` — tuman mas'uli, obyekt javobgari,
 * xizmat ko'rsatuvchi (DXSH) firma, muassasa va boshqarma bitta javobda.
 */
export interface BoilerAccountability {
  district: { id: string; name: string } | null;
  districtResponsibles: AccountabilityDistrictResponsible[];
  objectResponsibles: IncidentResponsible[];
  firm: {
    id: string;
    name: string;
    directorName: string | null;
    phone: string | null;
    tin: string | null;
  } | null;
  organization: {
    id: string;
    name: string;
    objectType: string | null;
    mahalla: string | null;
    phone: string | null;
  } | null;
  agency: { id: string; name: string; phone: string | null } | null;
  contactsMasked: boolean;
}

// ───────────────────────── Boshqarish (Sozlamalar ichida) ─────────────────────────

/**
 * QO'LDA BOSHQARILADIGAN KOTYOL (`GET /simulation`).
 *
 * ⚠️ `status` — kotyolning HOZIRGI holati (xarita bilan AYNI), maqsad
 * emas: harorat yangi maqsadga bir necha daqiqada egilib yetadi, aloqa
 * esa darhol uziladi.
 */
export interface SimulationRow {
  id: string;
  boilerId: string;
  name: string;
  objectTypeCode: string | null;
  objectTypeName: string | null;
  districtName: string | null;
  deviceCode: string;
  targetOutletC: number;
  targetInletC: number;
  currentOutletC: number;
  connected: boolean;
  /** Haqiqiy plata ulangan — sun'iy o'lchov to'xtagan. */
  realDevice: boolean;
  status: BoilerStatus;
  lastOutletC: number | null;
  lastInletC: number | null;
  lastReadingAt: string | null;
  statusChangedAt: string | null;
  updatedAt: string;
  updatedByLabel: string | null;
}

/** Botga ruxsat etilgan Telegram foydalanuvchisi. */
export interface RegistryBotUser {
  userId: string;
  label: string | null;
  telegramName: string | null;
  username: string | null;
  addedBy: string | null;
  createdAt: string;
  /** Hozir botga kirgan holatda. */
  active: boolean;
}

/** «Bot sozlamalari» (`GET /registry-bot`) — faqat bosh administrator. */
export interface RegistryBotOverview {
  status: {
    state: 'off' | 'error' | 'connecting' | 'running';
    username: string | null;
    message: string | null;
  };
  /** Kirish kodining o'zi. `null` — hali o'rnatilmagan. */
  code: string | null;
  codeUpdatedAt: string | null;
  codeUpdatedBy: string | null;
  users: RegistryBotUser[];
  requests: Array<
    Pick<RegistryBotUser, 'userId' | 'telegramName' | 'username'> & {
      requestedAt: string;
    }
  >;
}

export interface SimulationThresholds {
  activeMinC: number;
  mediumMinC: number;
  criticalMinC: number;
  overheatC: number;
  minDeltaC: number;
}

export interface SimulationList {
  items: SimulationRow[];
  thresholds: SimulationThresholds;
}

export type AndijonRowState =
  'new' | 'attach' | 'simulated' | 'real_device' | 'new_boiler';

export interface AndijonPreview {
  district: string;
  rows: Array<{
    name: string;
    kind: 'school' | 'kindergarten';
    state: AndijonRowState;
  }>;
  totals: Record<AndijonRowState, number>;
}

export interface AndijonReport {
  organizationsCreated: number;
  boilersCreated: number;
  simulated: Array<{ name: string; status: BoilerStatus }>;
  skipped: Array<{ name: string; reason: string }>;
  /** Xaritaga joylashtirilgan (koordinatasi yo'q edi) kotyollar soni. */
  placed: number;
}

/**
 * ANDIJON DEMO MA'LUMOTLARINI OLIB TASHLASH (`GET /simulation/andijon/removal`).
 *
 * ⚠️ Faqat shu demo kod yozgani va faqat Andijon tumani: oldindan bor
 * (haqiqiy) qozonxona `boilersKept` da — undan faqat demo plata uziladi.
 */
export type AndijonKeptReason = 'existing' | 'real_data';

export interface AndijonRemovalPlan {
  district: string;
  boilersRemoved: Array<{ id: string; name: string }>;
  boilersKept: Array<{ id: string; name: string; reason: AndijonKeptReason }>;
  organizationsRemoved: number;
  devices: number;
  readings: number;
  incidents: number;
  alerts: number;
  /** Andijon tumanidan tashqarida mos kelgan — tegilmaydi (normal holatda 0). */
  outsideDistrict: number;
}

export interface AndijonRemovalReport extends AndijonRemovalPlan {
  finishedAt: string;
}

export interface AndijonRemovalJob {
  state: 'running' | 'done' | 'failed';
  startedAt: string;
  finishedAt: string | null;
  actorLabel: string;
  readingsDeleted: number;
  report: AndijonRemovalReport | null;
  error: string | null;
}

export interface AndijonRemovalState {
  plan: AndijonRemovalPlan;
  job: AndijonRemovalJob | null;
}
