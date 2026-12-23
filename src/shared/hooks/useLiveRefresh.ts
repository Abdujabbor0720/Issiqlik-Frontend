import {
  focusManager,
  onlineManager,
  useQueryClient,
  type Query,
  type QueryClient,
  type QueryKey,
} from '@tanstack/react-query';
import axios from 'axios';
import { useEffect } from 'react';
import {
  holdLiveRefresh,
  isLiveRefreshHeld,
  markLiveRefreshPaused,
  useLiveRefreshStore,
} from '@/store/liveRefresh.store';

/** Ekrandagi ma'lumot shu oraliqda fonda yangilanadi. */
export const LIVE_REFRESH_MS = 5_000;

/**
 * Tarix grafiklari (soatlik/kunlik bo'laklar) — daqiqada bir.
 *
 * ⚠️ Bu so'rovlar telemetriya jadvalini 24 soatdan 30 kungacha
 * `GROUP BY` qiladi va oxirgi bo'lak 5 soniyada deyarli o'zgarmaydi:
 * har 5 soniyada so'ralsa, har bir ochiq ekran bazani bekordan-bekor
 * band qilardi.
 */
export const LIVE_REFRESH_HISTORY_MS = 60_000;

/**
 * Shundan uzoq `staleTime` — MA'LUMOTNOMA (tumanlar, kataloglar, rollar):
 * ular faqat kimdir tahrirlaganda o'zgaradi va tahrir o'zi keshni bekor
 * qiladi. Har 5 soniyada so'ralsa, sahifadagi so'rovlar ikki baravar
 * ko'payardi.
 */
const REFERENCE_STALE_MS = 60_000;

/** Tahrir tugagach yangilanishdan oldingi kutish (oyna yopilish animatsiyasi). */
const RESUME_GRACE_MS = 600;
/** Server javob bermasa oraliq ikki baravardan oshib boradi, lekin shundan oshmaydi. */
const MAX_BACKOFF_MS = 60_000;
/** Taymer millisoniyalar farqi bilan «ertaroq» uyg'onishi mumkin. */
const AGE_TOLERANCE_MS = 500;

/**
 * SO'ROVNING YANGILANISH SOZLAMASI — `useQuery({ meta: { liveRefresh } })`.
 *
 * - berilmagan — `staleTime` qisqa bo'lsa har 5 soniyada, uzun bo'lsa
 *   (ma'lumotnoma) yangilanmaydi;
 * - son — o'z oralig'i (ms), 5 soniyadan tez emas;
 * - `false` — fonda umuman yangilanmaydi.
 */
export interface LiveQueryMeta extends Record<string, unknown> {
  liveRefresh?: false | number;
}

declare module '@tanstack/react-query' {
  interface Register {
    queryMeta: LiveQueryMeta;
  }
}

/**
 * FON YANGILANISHI — butun ilovada BITTA taymer.
 *
 * Ekranda ko'rinib turgan (faol) har bir so'rov har 5 soniyada jimgina
 * qayta so'raladi: eski ma'lumot javob kelguncha ekranda qoladi,
 * «yuklanmoqda» holati chiqmaydi.
 *
 * ⚠️⚠️ Har so'rovga `refetchInterval` BERILMAYDI — bitta jadvalchi bor.
 * TanStack'ning o'z taymerini «forma to'ldirilyapti» degan holatda
 * to'xtatib bo'lmaydi: u o'z vaqtida ishlab, forma ochiq turganda ham
 * ma'lumotni yangilab qo'yardi.
 *
 * YANGILANMAYDI:
 * - forma to'ldirilayotganda (`useLiveRefreshHold`, `Modal`, matn maydoni
 *   fokusda) — tahrir tugagach darhol yetishib olinadi;
 * - vkladka yashirin bo'lsa yoki internet yo'q bo'lsa — qaytganda darhol;
 * - ma'lumot yozilayotganda (mutatsiya) — eski javob yangi yozuvni bir
 *   lahza «orqaga qaytarib» ko'rsatmasligi uchun.
 *
 * ⚠️ Keyingi qadam OLDINGISI TUGAGACH rejalanadi (`setInterval` emas):
 * server sekinlashsa so'rovlar ustma-ust to'planmaydi.
 *
 * ⚠️ Yaqinda yangilangan so'rov qayta so'ralmaydi: WebSocket hodisasi
 * yoki saqlash tugmasi uni 2 soniya oldin yangilagan bo'lsa, ikkinchi
 * bir xil so'rov ketmaydi.
 */
export function useLiveRefresh(): void {
  const queryClient = useQueryClient();

  useEffect(() => {
    let disposed = false;
    let running = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    /* Sahifa endigina ochildi — so'rovlar hozir yuklanmoqda. */
    let lastRunAt = Date.now();
    let interval = LIVE_REFRESH_MS;
    let failures = 0;

    const schedule = (delay: number): void => {
      if (disposed) return;
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => void tick(), Math.max(0, delay));
    };

    /** To'xtash sababi yo'qolgach — kechikkan bo'lsa tez, aks holda navbati bilan. */
    const resume = (): void => {
      if (running) return;
      schedule(Math.max(RESUME_GRACE_MS, lastRunAt + interval - Date.now()));
    };

    /* ─── Matn maydoni fokusda — foydalanuvchi yozyapti ─── */
    let releaseTyping: (() => void) | null = null;
    const stopTyping = (): void => {
      releaseTyping?.();
      releaseTyping = null;
    };
    const onFocusIn = (event: FocusEvent): void => {
      if (isTextEntry(event.target)) {
        releaseTyping ??= holdLiveRefresh();
      } else {
        stopTyping();
      }
    };
    /* ⚠️ Fokus bir maydondan ikkinchisiga o'tsa bo'shatilmaydi: Tab
       bosilgan lahzada yangilanish «sirg'alib» o'tib ketmasligi kerak. */
    const onFocusOut = (event: FocusEvent): void => {
      if (!isTextEntry(event.relatedTarget)) stopTyping();
    };

    async function tick(): Promise<void> {
      timer = null;
      if (disposed || running) return;

      /*
       * ⚠️ Fokusdagi maydon DOMdan olib tashlansa (oyna yopildi,
       * qator o'chdi) brauzer `focusout` ni har doim ham yubormaydi —
       * tekshiruvsiz yangilanish abadiy to'xtab qolardi.
       */
      if (releaseTyping && !isTextEntry(document.activeElement)) stopTyping();

      /* Yashirin vkladka / internet yo'q — qaytganda obunalar uyg'otadi. */
      if (!focusManager.isFocused() || !onlineManager.isOnline()) return;

      if (isLiveRefreshHeld()) {
        markLiveRefreshPaused();
        /* Taymer to'xtamaydi — tarmoqqa chiqmasdan holatni qayta tekshiradi. */
        schedule(LIVE_REFRESH_MS);
        return;
      }
      if (queryClient.isMutating() > 0) {
        schedule(1_000);
        return;
      }

      const startedAt = Date.now();
      const due = queryClient
        .getQueryCache()
        .findAll({
          type: 'active',
          predicate: (query) => isDue(query, startedAt),
        });

      if (due.length > 0) {
        const dueSet = new Set<Query>(due);
        running = true;
        try {
          await queryClient.refetchQueries(
            { type: 'active', predicate: (query) => dueSet.has(query) },
            /* ⚠️ Yo'lda turgan so'rov bekor qilinmaydi — u javobni olib keladi. */
            { cancelRefetch: false },
          );
        } finally {
          running = false;
        }
        if (disposed) return;
      }

      lastRunAt = Date.now();
      interval = nextInterval(due, startedAt);
      schedule(interval);
    }

    /**
     * ⚠️⚠️ SERVER YUKLANGAN (429) yoki JAVOB BERMAYAPTI — oraliq ortadi.
     * Panel so'rovlari har foydalanuvchiga, har endpoint uchun daqiqasiga
     * 300 ta bilan cheklangan (`THROTTLE_LIMIT`, backend
     * `UserThrottlerGuard`). Oddiy ishda bu ≈ 12/daqiqa, lekin bir
     * foydalanuvchi ko'p vkladka ochsa yoki server chegarani tushirsa
     * 429 keladi. Shu holatda ham 5 soniyada urinilsa, cheklov hech
     * qachon tushmasdi va har ekranda xato kartalari turib qolardi.
     */
    function nextInterval(due: Query[], startedAt: number): number {
      const failed = due.filter(
        (query) => query.state.errorUpdatedAt >= startedAt,
      );
      const throttled = failed.find(
        (query) => statusOf(query.state.error) === 429,
      );
      const unreachable =
        due.length > 0 &&
        failed.length === due.length &&
        failed.every((query) => isUnreachable(query.state.error));

      if (!throttled && !unreachable) {
        failures = 0;
        return LIVE_REFRESH_MS;
      }
      failures += 1;
      const backoff = Math.min(LIVE_REFRESH_MS * 2 ** failures, MAX_BACKOFF_MS);
      return Math.max(
        backoff,
        throttled ? retryAfterMs(throttled.state.error) : 0,
      );
    }

    const unsubscribeFocus = focusManager.subscribe((focused) => {
      if (focused) resume();
    });
    const unsubscribeOnline = onlineManager.subscribe((online) => {
      if (online) resume();
    });
    const unsubscribeHolds = useLiveRefreshStore.subscribe(
      (state, previous) => {
        if (previous.holds > 0 && state.holds === 0) resume();
      },
    );

    document.addEventListener('focusin', onFocusIn);
    document.addEventListener('focusout', onFocusOut);
    /* Sahifa ochilgan paytda fokus maydonda bo'lishi mumkin (`autoFocus`). */
    if (isTextEntry(document.activeElement)) releaseTyping = holdLiveRefresh();

    schedule(LIVE_REFRESH_MS);

    return () => {
      disposed = true;
      if (timer) clearTimeout(timer);
      unsubscribeFocus();
      unsubscribeOnline();
      unsubscribeHolds();
      document.removeEventListener('focusin', onFocusIn);
      document.removeEventListener('focusout', onFocusOut);
      stopTyping();
    };
  }, [queryClient]);
}

/**
 * FORMA TO'LDIRILAYOTGANDA fon yangilanishini to'xtatadi.
 *
 * ⚠️ Nima uchun kerak: forma ko'pincha server ma'lumotidan to'ldiriladi
 * (`useEffect(() => setForm(...), [data])`). Ma'lumot yangilansa forma
 * QAYTA to'ldirilib, foydalanuvchi yozgani jimgina o'chib ketardi.
 *
 * `Modal` buni o'zi chaqiradi; sahifa ichidagi forma esa «saqlanmagan
 * o'zgarish bor» paytida chaqiradi: `useLiveRefreshHold(dirty)`.
 */
export function useLiveRefreshHold(active: boolean): void {
  useEffect(() => (active ? holdLiveRefresh() : undefined), [active]);
}

/**
 * Hodisa (WebSocket) bo'yicha keshni bekor qilish.
 *
 * ⚠️ Forma to'ldirilayotganda so'rov DARHOL yuborilmaydi — kesh faqat
 * «eskirgan» deb belgilanadi va tahrir tugashi bilan fon yangilanishi uni
 * olib keladi. Aks holda forma ochiq turganda soket hodisasi baribir
 * ma'lumotni almashtirib qo'yardi.
 */
export function invalidateLive(
  queryClient: QueryClient,
  queryKey: QueryKey,
): Promise<void> {
  return queryClient.invalidateQueries({
    queryKey,
    refetchType: isLiveRefreshHeld() ? 'none' : 'active',
  });
}

/* ─────────────────────────── yordamchilar ─────────────────────────── */

function isDue(query: Query, now: number): boolean {
  if (query.state.fetchStatus !== 'idle') return false;
  /* Tahrir paytida soket «eskirgan» deb belgilagan — navbat kutmaydi. */
  if (query.state.isInvalidated) return true;

  const cadence = liveCadence(query);
  if (cadence === null) return false;

  /*
   * ⚠️ «Topilmadi» / «ruxsat yo'q» 5 soniyada o'zgarmaydi — har gal qayta
   * so'ralmaydi (`providers.tsx` dagi `retry` qoidasi bilan bir xil).
   * 408 va 429 — vaqtinchalik, ular uchun oraliq ortadi (`nextInterval`).
   */
  const status = statusOf(query.state.error);
  if (
    query.state.status === 'error' &&
    status >= 400 &&
    status < 500 &&
    status !== 408 &&
    status !== 429
  ) {
    return false;
  }

  const updatedAt = Math.max(
    query.state.dataUpdatedAt,
    query.state.errorUpdatedAt,
  );
  return now - updatedAt >= cadence - AGE_TOLERANCE_MS;
}

/**
 * So'rov qanchalik tez yangilanishi kerak (ms) yoki `null` — umuman emas.
 * Bir so'rovni bir necha komponent kuzatsa, eng tezkori olinadi.
 */
function liveCadence(query: Query): number | null {
  let cadence: number | null = null;

  for (const observer of query.observers) {
    const { options } = observer;
    if (resolveOption(options.enabled, query) === false) continue;

    const setting = options.meta?.liveRefresh;
    if (setting === false) continue;

    let own: number | null;
    if (typeof setting === 'number') {
      own = Math.max(setting, LIVE_REFRESH_MS);
    } else {
      const staleTime = resolveOption(options.staleTime, query) ?? 0;
      own =
        staleTime === 'static' || staleTime >= REFERENCE_STALE_MS
          ? null
          : LIVE_REFRESH_MS;
    }

    if (own !== null && (cadence === null || own < cadence)) cadence = own;
  }

  return cadence;
}

function resolveOption<T>(
  value: T | ((query: Query) => T) | undefined,
  query: Query,
): T | undefined {
  return typeof value === 'function'
    ? (value as (query: Query) => T)(query)
    : value;
}

const TEXT_ENTRY_TYPES = new Set([
  'text',
  'email',
  'tel',
  'url',
  'password',
  'number',
]);

/**
 * Foydalanuvchi MATN yozayotgan maydonmi.
 *
 * ⚠️ Qidiruv (`type="search"`), ro'yxatlar (`select`), sana, belgi
 * katakchalari HISOBGA OLINMAYDI: ular filtr — qiymat tanlangan zahoti
 * kuchga kiradi, fokus esa unda qolib ketadi. Hisobga olinsa, qidiruv
 * maydoniga bir marta bosgan operatorning ro'yxati boshqa bosguncha
 * yangilanmay turardi.
 *
 * Sahifadagi boshqa matnli filtr uchun: `data-live-refresh="keep"`.
 */
function isTextEntry(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.closest('[data-live-refresh="keep"]')) return false;

  if (target instanceof HTMLInputElement) {
    return (
      TEXT_ENTRY_TYPES.has(target.type) && !target.readOnly && !target.disabled
    );
  }
  if (target instanceof HTMLTextAreaElement) {
    return !target.readOnly && !target.disabled;
  }
  return target.isContentEditable;
}

function statusOf(error: unknown): number {
  return axios.isAxiosError(error) ? (error.response?.status ?? 0) : 0;
}

/** Javob umuman kelmadi yoki server ichki xato qaytardi. */
function isUnreachable(error: unknown): boolean {
  if (!axios.isAxiosError(error)) return false;
  const status = error.response?.status;
  return status === undefined || status >= 500;
}

/**
 * 429 javobidagi `Retry-After` (soniya) — ms da, bo'lmasa 0.
 *
 * ⚠️ Panel API boshqa domenda: brauzer bu sarlavhani faqat server CORS
 * `exposedHeaders` ida bo'lsa ko'rsatadi (backend `app.setup.ts` da
 * qo'shilgan). Ko'rinmasa (eski server, proksi kesib tashlasa) — ikki
 * baravarlik oraliq ishlaydi (10 → 20 → 40 → 60 s), u ham cheklov
 * oynasidan (60 s) oshmaydi.
 */
function retryAfterMs(error: unknown): number {
  if (!axios.isAxiosError(error)) return 0;
  const raw = Number(error.response?.headers?.['retry-after']);
  return Number.isFinite(raw) && raw > 0
    ? Math.min(raw * 1000, MAX_BACKOFF_MS)
    : 0;
}
