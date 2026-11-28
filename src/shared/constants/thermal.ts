/**
 * TERMAL SHKALA — harorat (°C) → rang. YAGONA manba: xarita (termal rejim,
 * 3D ustunlar), ko'rsatma kartalari va dashboard (termometr, grafik).
 *
 * ⚠️ Tizim imzosi (`--thermal`) bilan AYNI ranglar: sovuq ko'k → iliq sariq
 * → issiq qizil. Ikki joyda alohida yozilsa, xaritadagi «60°» bir rangda,
 * dashboard'dagi «60°» boshqa rangda chiqardi.
 *
 * ⚠️ HOLAT ranglaridan farqli va bu ataylab: holat — TOIFA (qizil =
 * «ishlamayapti»), harorat — O'LCHOV (qizil = «issiq»). Shuning uchun ular
 * bitta ko'rinishda aralashtirilmaydi.
 */
export const THERMAL_STOPS: Array<[number, string]> = [
  [15, '#1d5fbf'],
  [30, '#2fa8f0'],
  [42, '#ffd27a'],
  [52, '#ff9a3c'],
  [62, '#ff5a1f'],
  [75, '#c8221b'],
];

/** O'lchovi yo'q — betaraf kulrang. */
export const THERMAL_NONE = '#8494a9';

/** Harorat → shkaladagi rang (oraliqda chiziqli aralashma). */
export function thermalHex(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return THERMAL_NONE;
  }
  const stops = THERMAL_STOPS;
  if (value <= stops[0][0]) return stops[0][1];
  for (let i = 1; i < stops.length; i += 1) {
    if (value <= stops[i][0]) {
      const [t0, c0] = stops[i - 1];
      const [t1, c1] = stops[i];
      const k = (value - t0) / (t1 - t0);
      const mix = (shift: number): number =>
        Math.round(
          Number.parseInt(c0.slice(shift, shift + 2), 16) * (1 - k) +
            Number.parseInt(c1.slice(shift, shift + 2), 16) * k,
        );
      return `rgb(${mix(1)},${mix(3)},${mix(5)})`;
    }
  }
  return stops[stops.length - 1][1];
}

/** CSS `linear-gradient` — afsona va termometr uchun. */
export function thermalGradientCss(angle = 90): string {
  const lo = THERMAL_STOPS[0][0];
  const span = THERMAL_STOPS[THERMAL_STOPS.length - 1][0] - lo;
  return `linear-gradient(${angle}deg, ${THERMAL_STOPS.map(
    ([t, c]) => `${c} ${(((t - lo) / span) * 100).toFixed(1)}%`,
  ).join(', ')})`;
}
