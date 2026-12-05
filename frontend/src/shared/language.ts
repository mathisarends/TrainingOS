export type Language = 'de' | 'en';
export function language(): Language {
  const saved = globalThis.localStorage?.getItem('trainingos.language');
  return saved === 'de' || saved === 'en' ? saved : 'de';
}
export const t = (de: string, en: string) => (language() === 'de' ? de : en);
export function setLanguage(value: Language) {
  localStorage.setItem('trainingos.language', value);
  location.reload();
}
export const weekday = (day: number, style: 'narrow' | 'short' | 'long' = 'short') =>
  new Intl.DateTimeFormat(language(), { weekday: style })
    .format(new Date(2024, 0, 1 + day))
    .replace('.', '');
