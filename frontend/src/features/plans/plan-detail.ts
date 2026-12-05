import { exerciseLabel } from '../../shared/exercise-label';
import { LitElement, html, nothing, type PropertyValues } from 'lit';
import { plans } from '../../api/generated';
import type { Plan, ProgressionPreview, TrainingSession, Transport } from '../../shared/types';
import { t, weekday } from '../../shared/language';
import { dateLabel, formatNumber, icon, today } from '../../shared/ui';
import { progressChart } from './progress-chart';

export class PlanDetail extends LitElement {
  static properties = {
    plan: { attribute: false },
    api: { attribute: false },
    sessions: { attribute: false },
    nextDay: { attribute: false },
    week: { state: true },
    expanded: { state: true },
    sheet: { state: true },
    preview: { state: true },
    increment: { state: true },
    deload: { state: true },
    sample: { state: true },
    error: { state: true },
    busy: { state: true },
  };
  plan!: Plan;
  api!: Transport;
  sessions: TrainingSession[] = [];
  nextDay = '';
  private week = 1;
  private expanded = '';
  private sheet = false;
  private preview?: ProgressionPreview;
  private increment = 0.5;
  private deload = true;
  private sample = 0;
  private error = '';
  private busy = false;
  private revision = 0;
  createRenderRoot() {
    return this;
  }
  private get currentWeek() {
    return Math.min(
      this.plan.weeks,
      Math.max(
        1,
        1 + Math.floor((Date.parse(today()) - Date.parse(this.plan.start_date)) / 604800000),
      ),
    );
  }
  protected willUpdate(changes: PropertyValues) {
    if (
      changes.has('plan') &&
      (changes.get('plan') as Plan | undefined)?.id !== this.plan?.id &&
      this.plan
    ) {
      this.week = this.plan.status === 'active' ? this.currentWeek : 1;
      this.expanded = this.nextDay || this.plan.days[0]?.id;
      this.sheet = false;
      this.revision++;
      this.error = '';
    }
  }
  protected updated() {
    const dialog = this.querySelector('dialog');
    if (dialog && !dialog.open) dialog.showModal();
  }
  private async previewChanges() {
    const id = ++this.revision;
    this.preview = undefined;
    this.error = '';
    this.sheet = true;
    try {
      const result = await plans.previewProgression(
        this.plan.id,
        { increment: this.increment, deload: this.deload },
        { transport: this.api },
      );
      if (id === this.revision) this.preview = result;
    } catch (e) {
      if (id === this.revision) this.error = (e as Error).message;
    }
  }
  private async apply() {
    if (!this.preview || this.busy) return;
    this.busy = true;
    try {
      const plan = await plans.applyProgression(
        this.plan.id,
        {
          increment: this.increment,
          deload: this.deload,
          expected_revision: this.preview.base_revision,
        },
        { transport: this.api },
      );
      this.sheet = false;
      this.dispatchEvent(new CustomEvent('plan-saved', { detail: plan, bubbles: true }));
    } catch (e) {
      this.error = (e as Error).message;
      this.preview = undefined;
    } finally {
      this.busy = false;
    }
  }
  private progression() {
    const slots = this.preview?.plan.days.flatMap((d) => d.slots) ?? [],
      s = slots[this.sample] ?? slots[0];
    return html`<dialog
      class="progress-sheet"
      @cancel=${(e: Event) => {
        if (this.busy) e.preventDefault();
        else this.sheet = false;
      }}
    >
      <div class="sheet-handle"></div>
      <header class="subhead">
        <button class="plain" ?disabled=${this.busy} @click=${() => (this.sheet = false)}>
          ${t('Abbrechen', 'Cancel')}</button
        ><strong>Progression</strong>
      </header>
      <p>
        ${t('Woche 1 bleibt die Basis. Wochen 2 bis', 'Week 1 is the baseline. Weeks 2 to')}
        ${this.plan.weeks}
        ${t('werden für alle Trainingstage neu berechnet.', 'are recalculated for every training day.')}
      </p>
      <div class="field">
        ${t('Steigerung pro Woche', 'Weekly increase')}
        <div class="segments">
          ${[0.5, 1].map(
            (n) =>
              html`<button
                ?disabled=${this.busy}
                aria-pressed=${this.increment === n}
                @click=${() => {
                  this.increment = n;
                  void this.previewChanges();
                }}
              >
                +${formatNumber(n)} RPE
              </button>`,
          )}
        </div>
      </div>
      <label class="between switch-label"
        ><div>
          <strong>${t('Woche', 'Week')} ${this.plan.weeks} ${t('als Deload', 'deload')}</strong
          ><small>${t('Ein Satz weniger, RPE 6 bzw. 7', 'One fewer set, RPE 6 or 7')}</small>
        </div>
        <input
          type="checkbox"
          ?disabled=${this.busy}
          .checked=${this.deload}
          @change=${(e: Event) => {
            this.deload = (e.target as HTMLInputElement).checked;
            void this.previewChanges();
          }}
      /></label>
      ${
        s
          ? html`<div class="between">
                <small>${t('Vorschau', 'Preview')}</small
                ><select
                  aria-label=${t('Übung', 'Exercise')}
                  @change=${(e: Event) => (this.sample = Number((e.target as HTMLSelectElement).value))}
                >
                  ${slots.map((slot, i) => html`<option value=${i} ?selected=${s === slot}>${exerciseLabel(slot)}</option>`)}
                </select>
              </div>
              ${progressChart(
                s.prescriptions.map((p) => Number(p.target_rpe)),
                s.prescriptions.map((p) => p.sets + '×' + p.reps),
              )}<small
                >${t('Hauptübungen steigen höchstens bis RPE 9.', 'Main exercises are capped at RPE 9.')}</small
              >`
          : nothing
      }
      ${
        this.error
          ? html`<p role="alert">${this.error}</p>
              <button @click=${this.previewChanges}>
                ${t('Vorschau aktualisieren', 'Refresh preview')}
              </button>`
          : nothing
      }
      <footer>
        <small
          >${this.preview ? t('Manuelle Änderungen in Folgewochen', 'Manual changes in later weeks') + ' · ' + this.preview.manual_targets_replaced : ''}</small
        ><button class="primary wide" ?disabled=${!this.preview || this.busy} @click=${this.apply}>
          ${t(`Wochen 2–${this.plan.weeks} ersetzen`, `Replace weeks 2–${this.plan.weeks}`)}
        </button>
      </footer>
    </dialog>`;
  }
  render() {
    if (!this.plan) return nothing;
    const p = this.plan,
      query = new URLSearchParams(location.search);
    const editHref = location.pathname + '/edit' + location.search;
    return html`<section class="plan-detail">
      <div class="between">
        <a href=${'/plans' + (query.has('demo') ? '?demo=1' : '')}>‹　${t('Pläne', 'Plans')}</a
        ><a href=${editHref} aria-label=${t('Plan bearbeiten', 'Edit plan')}
          >${icon('more-horizontal')}</a
        >
      </div>
      <h2>${p.title}</h2>
      <p>
        ${p.weeks} ${t('Wochen', 'weeks')} · ${dateLabel(p.start_date)} · ${p.days.length}
        ${t('Tage', 'days')}
      </p>
      <div class="field">
        ${t('Woche', 'Week')}
        ${this.week}${this.week === this.currentWeek && p.status === 'active' ? ' · ' + t('aktuell', 'current') : ''}
        <div class="detail-weeks">
          ${Array.from({ length: p.weeks }, (_, i) => html`<button aria-pressed=${this.week === i + 1} @click=${() => (this.week = i + 1)}>${p.deload && i === p.weeks - 1 ? 'D' : i + 1}</button>`)}
        </div>
      </div>
      ${p.days.map((d) => {
        const done = this.sessions.some(
            (s) => s.plan_id === p.id && s.day_id === d.id && s.week === this.week && s.ended_at,
          ),
          date = new Date(p.start_date + 'T12:00:00');
        date.setDate(
          date.getDate() + 7 * (this.week - 1) + ((d.weekday - ((date.getDay() + 6) % 7) + 7) % 7),
        );
        return html`<section class="plan-day">
          <button
            class="day-toggle"
            aria-expanded=${this.expanded === d.id}
            @click=${() => (this.expanded = this.expanded === d.id ? '' : d.id)}
          >
            <small>${weekday(d.weekday)}</small>
            <div>
              <strong>${d.name}</strong
              ><small
                >${date.toLocaleDateString('sv-SE') === today() ? t('Heute', 'Today') : dateLabel(date.toISOString())}
                ·
                ${done ? t('erledigt', 'completed') : d.slots.length + ' ' + t('Übungen', 'exercises')}</small
              >
            </div>
            ${done ? html`<b class="orange">✓</b>` : nothing}${icon(this.expanded === d.id ? 'chevron-up' : 'chevron-down')}
          </button>
          ${
            this.expanded === d.id
              ? html`<div class="slot-list">
                  ${d.slots.map((s) => {
                    const rx = s.prescriptions.find((r) => r.week === this.week);
                    return html`<div class="between">
                      <strong>${exerciseLabel(s)}</strong
                      ><span
                        >${rx ? rx.sets + ' × ' + rx.reps + ' · @ ' + formatNumber(rx.target_effort) : '–'}</span
                      >
                    </div>`;
                  })}<a class="muted" href=${editHref}
                    >${t('Übungen bearbeiten', 'Edit exercises')}</a
                  >
                </div>`
              : nothing
          }
        </section>`;
      })}
      ${p.weeks > 1 ? html`<button class="pill wide" @click=${this.previewChanges}>${t('Progression erzeugen', 'Generate progression')}</button>` : nothing}
      ${this.sheet ? this.progression() : nothing}
    </section>`;
  }
}
customElements.define('plan-detail', PlanDetail);
