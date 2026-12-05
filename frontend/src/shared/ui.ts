import { html, type TemplateResult } from 'lit';
import { language, t } from './language';
import { icons } from './icons';
import './select-control';
export const categories: Record<string, string> = {
  squat: t('Kniebeuge', 'Squat'),
  bench_press: t('Bankdrücken', 'Bench press'),
  deadlift: t('Kreuzheben', 'Deadlift'),
  overhead_press: t('Überkopfdrücken', 'Overhead press'),
  back: t('Rücken', 'Back'),
  chest: t('Brust', 'Chest'),
  shoulders: t('Schultern', 'Shoulders'),
  legs: t('Beine', 'Legs'),
  biceps: t('Bizeps', 'Biceps'),
  triceps: t('Trizeps', 'Triceps'),
};
export const weekdays = [
  t('Montag', 'Monday'),
  t('Dienstag', 'Tuesday'),
  t('Mittwoch', 'Wednesday'),
  t('Donnerstag', 'Thursday'),
  t('Freitag', 'Friday'),
  t('Samstag', 'Saturday'),
  t('Sonntag', 'Sunday'),
];
export const statuses = {
  draft: t('Entwurf', 'Draft'),
  active: t('Aktiv', 'Active'),
  ended: t('Beendet', 'Ended'),
  archived: t('Archiviert', 'Archived'),
};
export const formatNumber = (n: string | number) =>
  Number(n).toLocaleString(language(), { maximumFractionDigits: 2 });
export const dateLabel = (date: string) =>
  new Date(date.length === 10 ? `${date}T12:00:00` : date).toLocaleDateString(language(), {
    day: 'numeric',
    month: 'short',
  });
export function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
export function formValues(event: Event) {
  event.preventDefault();
  return Object.fromEntries(new FormData(event.currentTarget as HTMLFormElement));
}
export function icon(name: string): TemplateResult {
  return html`<svg
    class="icon"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="2"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    ${icons[name] || icons.activity}
  </svg>`;
}
export function empty(title: string, detail: string) {
  return html`<div class="empty">
    <span class="empty-icon">${icon('dumbbell')}</span>
    <h3>${title}</h3>
    <p>${detail}</p>
  </div>`;
}
