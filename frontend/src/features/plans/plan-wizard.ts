import { exerciseLabel } from '../../shared/exercise-label';
import { LitElement, html, nothing } from 'lit';
import { plans, exercises as catalog } from '../../api/generated';
import type { Exercise, Plan, Transport, CategoryDefaults } from '../../shared/types';
import { t, weekday } from '../../shared/language';
import { dateLabel, formatNumber, icon } from '../../shared/ui';
import { progressChart } from './progress-chart';

function plusDays(date: Date, days: number) {
  const result = new Date(date);
  result.setDate(result.getDate() + days);
  return result;
}
const iso = (date: Date) => date.toLocaleDateString('sv-SE');
const splits = () => [
  t('Ober / Unter', 'Upper / Lower'),
  t('Push / Pull / Beine', 'Push / Pull / Legs'),
  t('Ganzkörper', 'Full body'),
  t('Eigene Namen', 'Custom names'),
];
function dayName(split: number, index: number, day: number) {
  if (split === 3) return weekday(day, 'long');
  if (split === 2) return t('Ganzkörper', 'Full body') + ' ' + String.fromCharCode(65 + index);
  if (split === 0)
    return (
      (index % 2 ? t('Unterkörper', 'Lower body') : t('Oberkörper', 'Upper body')) +
      ' ' +
      String.fromCharCode(65 + Math.floor(index / 2))
    );
  return (
    ['Push', 'Pull', t('Beine', 'Legs')][index % 3] +
    (index >= 3 ? ' ' + (Math.floor(index / 3) + 1) : '')
  );
}
export class PlanWizard extends LitElement {
  static properties = {
    api: { attribute: false },
    active: { attribute: false },
    exercises: { attribute: false },
    step: { state: true },
    titleValue: { state: true },
    start: { state: true },
    weeks: { state: true },
    days: { state: true },
    split: { state: true },
    names: { state: true },
    slots: { state: true },
    day: { state: true },
    search: { state: true },
    increment: { state: true },
    deload: { state: true },
    defaults: { state: true },
    busy: { state: true },
    error: { state: true },
  };
  api!: Transport;
  active?: Plan;
  exercises: Exercise[] = [];
  private step = 0;
  private titleValue = '';
  private weeks = 6;
  private days = [0, 1, 3, 5];
  private split = 0;
  private names: Record<number, string> = {};
  private monday = plusDays(new Date(), 7 - ((new Date().getDay() + 6) % 7));
  private start = iso(this.monday);
  private slots: Record<number, string[]> = {};
  private day = 0;
  private search: string | null = null;
  private increment = 0.5;
  private deload = true;
  private defaults: CategoryDefaults[] = [];
  private busy = false;
  private error = '';
  createRenderRoot() {
    return this;
  }
  protected firstUpdated() {
    void this.loadDefaults();
  }
  private async loadDefaults() {
    try {
      this.defaults = (await catalog.listCategoryDefaults({ transport: this.api })).items;
      this.error = '';
    } catch (e) {
      this.error = (e as Error).message;
    }
  }
  private name(day: number) {
    return this.names[day] ?? dayName(this.split, this.days.indexOf(day), day);
  }
  private get end() {
    return iso(plusDays(new Date(this.start + 'T12:00:00'), this.weeks * 7 - 1));
  }
  private move(step: number) {
    this.step = step;
    this.search = null;
    window.scrollTo(0, 0);
  }
  private setup() {
    return html`<label class="field"
        >${t('Name', 'Name')}<input
          maxlength="200"
          .value=${this.titleValue}
          placeholder=${t('Trainingsplan', 'Training plan')}
          @input=${(e: Event) => (this.titleValue = (e.target as HTMLInputElement).value)}
      /></label>
      <div class="field">
        Start
        <div class="choices">
          ${[0, 7, 14].map((n, i) => {
            const d = iso(plusDays(this.monday, n));
            return html`<button aria-pressed=${d === this.start} @click=${() => (this.start = d)}>
              ${dateLabel(d)}<small
                >${i === 0 ? t('Nächster Mo', 'Next Monday') : weekday(0, 'long')}</small
              >
            </button>`;
          })}
        </div>
      </div>
      <div class="field">
        ${t('Dauer', 'Duration')}
        <div class="choices">
          ${[3, 4, 5, 6].map((n) => html`<button aria-pressed=${this.weeks === n} @click=${() => (this.weeks = n)}>${n} ${t('Wochen', 'weeks')}</button>`)}
        </div>
      </div>
      <div class="field">
        ${t('Trainingstage', 'Training days')}
        <div class="weekday-choices">
          ${Array.from(
            { length: 7 },
            (_, i) =>
              html`<button
                aria-pressed=${this.days.includes(i)}
                @click=${() => {
                  this.days = this.days.includes(i)
                    ? this.days.filter((d) => d !== i)
                    : [...this.days, i].sort();
                  if (!this.days.includes(this.day)) this.day = this.days[0] ?? 0;
                }}
              >
                ${weekday(i)}
              </button>`,
          )}
        </div>
      </div>
      <p class="wizard-summary">
        <strong>${this.days.length * this.weeks} ${t('Einheiten', 'sessions')}</strong> ·
        ${dateLabel(this.start)} – ${dateLabel(this.end)}
      </p>`;
  }
  private trainingDays() {
    return html`<div class="radio-list">
        ${splits().map(
          (name, i) =>
            html`<button
              aria-pressed=${i === this.split}
              @click=${() => {
                this.split = i;
                this.names = {};
              }}
            >
              <div>
                <strong>${name}</strong
                ><small
                  >${i === 3 ? t('Selbst benennen', 'Name each day') : this.days.map((d, k) => dayName(i, k, d)).join(' · ')}</small
                >
              </div>
              <i></i>
            </button>`,
        )}
      </div>
      <div class="field">
        ${t('Namen', 'Names')}${this.days.map((d) => html`<label class="day-name">${weekday(d)}<input maxlength="200" .value=${this.name(d)} @input=${(e: Event) => (this.names = { ...this.names, [d]: (e.target as HTMLInputElement).value })} /></label>`)}
      </div>`;
  }
  private exerciseStep() {
    const selected = this.slots[this.day] ?? [];
    const available = this.exercises.filter((e) => !e.archived && !selected.includes(e.id));
    const add = (id: string) => {
      this.slots = { ...this.slots, [this.day]: [...selected, id] };
      this.search = null;
    };
    return html`<div class="choices day-tabs">
        ${this.days.map(
          (d) =>
            html`<button
              aria-pressed=${d === this.day}
              @click=${() => {
                this.day = d;
                this.search = null;
              }}
            >
              ${weekday(d)} <b class="orange">${this.slots[d]?.length ? '•' : ''}</b>
            </button>`,
        )}
      </div>
      <div class="block">
        <strong>${this.name(this.day)}</strong> ·
        <small>${weekday(this.day, 'long')}</small> ${selected.map((id, i) => {
          const ex = this.exercises.find((e) => e.id === id)!;
          const defaults = this.defaults.find((d) => d.category === ex.category);
          return html`<div class="line">
            <small>${i + 1}</small>
            <div class="grow">
              <strong>${exerciseLabel(ex)}</strong
              >${defaults ? html`<small>${defaults.sets} × ${defaults.reps} · RPE ${formatNumber(defaults.target_rpe)}</small>` : nothing}
            </div>
            <button
              class="plain"
              aria-label=${t('Entfernen', 'Remove') + ' ' + exerciseLabel(ex)}
              @click=${() => (this.slots = { ...this.slots, [this.day]: selected.filter((s) => s !== id) })}
            >
              ×
            </button>
          </div>`;
        })}
      </div>
      <small>${t('Vorschläge', 'Suggestions')}</small>
      <div class="chips">
        ${available.slice(0, 4).map((e) => html`<button class="pill" @click=${() => add(e.id)}>+　${exerciseLabel(e)}</button>`)}
      </div>
      ${
        this.search === null
          ? html`<button
              class="pill wide"
              @click=${async () => {
                this.search = '';
                await this.updateComplete;
                this.querySelector<HTMLInputElement>('[type=search]')?.focus();
              }}
            >
              ${icon('search')}　${t('Im Katalog suchen', 'Search catalog')}
            </button>`
          : html`<input
                type="search"
                aria-label=${t('Übungen suchen', 'Search exercises')}
                .value=${this.search}
                @input=${(e: Event) => (this.search = (e.target as HTMLInputElement).value)}
              />${available.filter((e) => exerciseLabel(e).toLowerCase().includes(this.search!.toLowerCase())).map((e) => html`<button class="line plain wide" @click=${() => add(e.id)}>${exerciseLabel(e)}　+</button>`)}`
      }
      ${!this.exercises.some((e) => !e.archived) ? html`<p>${t('Im Übungskatalog kannst du Übungen anlegen.', 'Create exercises in the catalog first.')}</p>` : nothing}`;
  }
  private progression() {
    const ex = this.exercises.find((e) => e.id === this.slots[this.days[0]]?.[0]);
    const base = this.defaults.find((d) => d.category === ex?.category);
    return html`<div class="field">
        ${t('Steigerung pro Woche', 'Weekly increase')}
        <div class="radio-list">
          ${[0.5, 1, 0].map((n, i) => html`<button aria-pressed=${this.increment === n} @click=${() => (this.increment = n)}><strong>${n ? '+' + formatNumber(n) + ' RPE' : t('Gleichbleibend', 'Constant')}</strong><small>${[t('Empfohlen', 'Recommended'), t('Für kurze Blöcke', 'For short blocks'), ''][i]}</small><i></i></button>`)}
        </div>
      </div>
      <label class="between switch-label"
        ><div>
          <strong>${t('Deload am Ende', 'Final deload')}</strong
          ><small
            >${t('Leichtere letzte Woche zur Erholung', 'Lighter final week for recovery')}</small
          >
        </div>
        <input
          type="checkbox"
          ?disabled=${!this.increment}
          .checked=${!!this.increment && this.deload}
          @change=${(e: Event) => (this.deload = (e.target as HTMLInputElement).checked)}
      /></label>
      ${ex && base ? html`<div class="field">${t('Vorschau', 'Preview')} · ${exerciseLabel(ex)}${progressChart(Array.from({ length: this.weeks }, (_, i) => (!this.increment ? Number(base.target_rpe) : i === this.weeks - 1 && this.deload ? (ex.main ? 6 : 7) : Math.min(ex.main ? 9 : 10, Number(base.target_rpe) + this.increment * i))))}</div>` : nothing}`;
  }
  private review() {
    return html`<div class="block-card">
        <strong>${this.titleValue}</strong>
        <p>
          ${dateLabel(this.start)} – ${dateLabel(this.end)} · ${this.weeks} ${t('Wochen', 'weeks')}
          · ${this.weeks * this.days.length} ${t('Einheiten', 'sessions')}
        </p>
        <small
          >+${formatNumber(this.increment)} RPE /
          ${t('Woche', 'week')}${this.deload && this.increment ? ' · Deload W' + this.weeks : ''}</small
        >
      </div>
      <div class="block">
        ${this.days.map(
          (d) =>
            html`<div class="line">
              <small>${weekday(d)}</small>
              <div class="grow">
                <strong>${this.name(d)}</strong
                ><small
                  >${(this.slots[d] ?? []).map((id) => exerciseLabel(this.exercises.find((e) => e.id === id)!)).join(', ') || '–'}</small
                >
              </div>
            </div>`,
        )}
      </div>
      ${this.active ? html`<p class="muted">„${this.active.title}“ ${t('läuft noch. Beim Starten endet dieser Plan. Seine Historie bleibt erhalten.', 'is still active. Starting this plan ends it and keeps its history.')}</p>` : nothing}`;
  }
  private async save(activate: boolean) {
    if (this.busy) return;
    this.busy = true;
    this.error = '';
    try {
      const plan = await plans.createPlan(
        {
          title: this.titleValue.trim(),
          start_date: this.start,
          weeks: this.weeks,
          days: this.days.map((d) => ({
            weekday: d,
            name: this.name(d).trim(),
            exercise_ids: this.slots[d] ?? [],
          })),
          progression: this.increment ? { increment: this.increment, deload: this.deload } : null,
          activate,
        },
        { transport: this.api },
      );
      this.dispatchEvent(new CustomEvent('plan-saved', { detail: plan, bubbles: true }));
    } catch (e) {
      this.error = (e as Error).message;
    } finally {
      this.busy = false;
    }
  }
  render() {
    const headings = [
        t('Rahmen', 'Setup'),
        t('Trainingstage', 'Training days'),
        t('Übungen', 'Exercises'),
        t('Steigerung', 'Progression'),
        t('Überblick', 'Review'),
      ],
      intro = [
        t('Wann, wie lange und an welchen Tagen.', 'When, for how long and on which days.'),
        t(
          'Wähle eine Aufteilung. Namen sind frei änderbar.',
          'Choose a split. You can rename each day.',
        ),
        t(
          'Übungen pro Tag, in der Reihenfolge im Gym.',
          'Choose exercises in the order you train them.',
        ),
        t(
          'Woche 1 ist die Basis, der Rest wird berechnet.',
          'Week one sets the baseline for the block.',
        ),
        t('Kurz prüfen, dann starten.', 'Review your plan before starting.'),
      ];
    return html`<div class="wizard">
      <header class="subhead">
        <button
          class="plain"
          ?disabled=${this.busy}
          @click=${() => (this.step ? this.move(this.step - 1) : this.dispatchEvent(new CustomEvent('cancel-plan')))}
        >
          ${this.step ? '‹　' + t('Zurück', 'Back') : t('Abbrechen', 'Cancel')}</button
        ><strong>${t('Neuer Plan', 'New plan')}</strong>
      </header>
      <div class="step-track">
        ${headings.map((_, i) => html`<i class=${i < this.step ? 'done' : i === this.step ? 'current' : ''}></i>`)}
      </div>
      <h2>${headings[this.step]}</h2>
      <p class="intro">${intro[this.step]}</p>
      ${[() => this.setup(), () => this.trainingDays(), () => this.exerciseStep(), () => this.progression(), () => this.review()][this.step]()}
      ${this.error ? html`<p role="alert">${this.error}</p>` : nothing}
      <footer class="wizard-footer">
        ${this.step === 4 ? html`<button class="pill" ?disabled=${this.busy} @click=${() => this.save(false)}>${t('Als Entwurf', 'Save draft')}</button><button class="primary" ?disabled=${this.busy || this.days.some((d) => !this.slots[d]?.length)} @click=${() => this.save(true)}>${t('Plan starten', 'Start plan')}</button>` : html`<button class="primary" ?disabled=${this.step === 0 ? !this.days.length || !this.titleValue.trim() : this.step === 1 && this.days.some((d) => !this.name(d).trim())} @click=${() => this.move(this.step + 1)}>${t('Weiter', 'Continue')}</button>`}
      </footer>
    </div>`;
  }
}
customElements.define('plan-wizard', PlanWizard);
