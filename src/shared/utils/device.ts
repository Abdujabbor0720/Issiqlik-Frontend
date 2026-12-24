/**
 * MODUL NOMERI — `1` → `00001`. Har tumanda alohida, qo'shilgan navbati
 * bo'yicha (serverdagi `seqNo`).
 *
 * ⚠️ Nomerni bazaning o'zi beradi, bu yerda faqat ko'rinishi: besh xona,
 * oldidan nol. 99 999 dan oshsa kesilmaydi. Tumani hali noma'lum modulda
 * (yoki server yangilanmagan bo'lsa) — «—».
 */
export function deviceNumber(seqNo: number | null | undefined): string {
  if (seqNo === null || seqNo === undefined) return '—';
  return String(seqNo).padStart(5, '0');
}
