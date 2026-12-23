import { create } from 'zustand';

/**
 * FON YANGILANISHINI TO'XTATISH (tahrirlash vaqtida).
 *
 * - `holds` — hozir nechta joy «yangilamay tur» deb turibdi: ochiq forma
 *   oynasi, yozilayotgan maydon, saqlanmagan sahifa formasi;
 * - `paused` — rejadagi yangilanish HAQIQATAN o'tkazib yuborildi. Ekrandagi
 *   belgi shu bo'yicha ko'rsatiladi, `holds` bo'yicha EMAS: maydonlar
 *   orasida Tab bosilganda `holds` bir lahza 0 ga tushadi va belgi
 *   miltillab turardi.
 *
 * ⚠️⚠️ Hisoblagich, bayroq emas: ikki joy (oyna + uning ichidagi
 * tasdiq oynasi) bir vaqtda to'xtatishi mumkin. Bayroq bo'lsa, ichkisi
 * yopilganda tashqi forma hali ochiq turib yangilanish qayta boshlanardi.
 *
 * ⚠️ To'g'ridan-to'g'ri `setState` chaqirilmaydi — faqat `holdLiveRefresh`
 * orqali: u qaytargan bo'shatish funksiyasi BIR MARTA ishlaydi. StrictMode
 * effektni ikki marta tozalaganda hisoblagich manfiyga tushib, keyingi
 * forma yangilanishni umuman to'xtata olmay qolardi.
 */
interface LiveRefreshState {
  holds: number;
  paused: boolean;
}

export const useLiveRefreshStore = create<LiveRefreshState>()(() => ({
  holds: 0,
  paused: false,
}));

/** Fon yangilanishini to'xtatadi. Qaytgan funksiya — bo'shatish. */
export function holdLiveRefresh(): () => void {
  let released = false;
  useLiveRefreshStore.setState((state) => ({ holds: state.holds + 1 }));

  return () => {
    if (released) return;
    released = true;
    useLiveRefreshStore.setState((state) => {
      const holds = Math.max(0, state.holds - 1);
      return holds === 0 ? { holds, paused: false } : { holds };
    });
  };
}

export function isLiveRefreshHeld(): boolean {
  return useLiveRefreshStore.getState().holds > 0;
}

export function markLiveRefreshPaused(): void {
  if (!useLiveRefreshStore.getState().paused) {
    useLiveRefreshStore.setState({ paused: true });
  }
}
