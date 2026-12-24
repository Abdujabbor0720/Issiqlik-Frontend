/**
 * MODUL ID RAQAMI — `1` → `ID001`. Har tumanda alohida, qo'shilgan navbati
 * bo'yicha (serverdagi `seqNo`).
 *
 * ⚠️ Raqamni bazaning o'zi beradi, bu yerda faqat ko'rinishi: «ID» va uch
 * xona, oldidan nol. 999 dan oshsa kesilmaydi (`ID1000`). Tumani hali
 * noma'lum modulda (yoki server yangilanmagan bo'lsa) — «—».
 *
 * ⚠️ Oldiga «№» qo'yilmaydi: «ID» ning o'zi raqam ekanini aytadi va
 * qozonxonaning «№» idan ajratib turadi.
 */
export function deviceNumber(seqNo: number | null | undefined): string {
  if (seqNo === null || seqNo === undefined) return '—';
  return `ID${String(seqNo).padStart(3, '0')}`;
}
