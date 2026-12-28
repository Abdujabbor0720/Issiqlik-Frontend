/** Parolning eng kam uzunligi — server (`IsSafePassword`) bilan AYNI. */
export const PASSWORD_MIN_LENGTH = 8;

export const PASSWORD_HINT = 'Kamida 8 belgi, harf va raqam bilan';

/**
 * YANGI PAROL TEKSHIRUVI — server qoidasining ko'zgusi. Hal qiluvchi
 * tekshiruv serverda (u «oson parollar» ro'yxatini ham biladi).
 *
 * @returns Muammo matni yoki `null`.
 */
export function passwordProblem(password: string): string | null {
  if (password.length < PASSWORD_MIN_LENGTH) {
    return 'Parol kamida 8 belgi bo‘lishi kerak';
  }
  if (!/\p{L}/u.test(password) || !/\d/.test(password)) {
    return 'Parolda kamida bitta harf va bitta raqam bo‘lishi kerak';
  }
  return null;
}
