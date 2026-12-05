import { exerciseLabel } from '../../shared/exercise-label';
import { LitElement, html, nothing } from 'lit';
import { getTrainingStatistics } from '../../api/generated/statistics/api';
import type { StatisticsResponse } from '../../api/generated/statistics/models';
import type { Transport } from '../../shared/types';
import { t } from '../../shared/language';
import { dateLabel, formatNumber } from '../../shared/ui';

export class StatisticsView extends LitElement {
  static properties = {
    api: { attribute: false },
    weeks: { state: true },
    data: { state: true },
    tab: { state: true },
    index: { state: true },
    error: { state: true },
  };
  api!: Transport;
  private weeks = 9;
  private tab = 0;
  private index = 0;
  private data?: StatisticsResponse;
  private error = '';
  private generation = 0;
  createRenderRoot() {
    return this;
  }
  protected firstUpdated() {
    void this.load();
  }
  private async load() {
    const id = ++this.generation;
    this.error = '';
    this.data = undefined;
    try {
      const data = await getTrainingStatistics({ weeks: this.weeks }, { transport: this.api });
      if (id === this.generation) {
        this.data = data;
        this.index = Math.max(0, data.weekly_volume.length - 1);
      }
    } catch (e) {
      if (id === this.generation) this.error = (e as Error).message;
    }
  }
  render() {
    const data = this.data,
      week = data?.weekly_volume[this.index],
      tabs = [t('Volumen', 'Volume'), t('Adhärenz', 'Adherence'), t('Rekorde', 'Records')];
    return html`<select
        class="period"
        aria-label=${t('Zeitraum', 'Period')}
        @change=${(e: Event) => {
          this.weeks = Number((e.target as HTMLSelectElement).value);
          void this.load();
        }}
      >
        ${[4, 9, 12].map((n) => html`<option value=${n} ?selected=${n === this.weeks}>${t('Letzte', 'Last')} ${n} ${t('Wochen', 'weeks')}</option>`)}
      </select>
      <div class="segments">
        ${tabs.map((s, i) => html`<button aria-pressed=${i === this.tab} @click=${() => (this.tab = i)}>${s}</button>`)}
      </div>
      ${
        !data
          ? html`<p role="status">${this.error || t('Wird geladen …', 'Loading…')}</p>
              ${this.error ? html`<button @click=${this.load}>${t('Erneut versuchen', 'Retry')}</button>` : nothing}`
          : this.tab === 0 && week
            ? html`<section class="block">
                <small>Tonnage · ${dateLabel(week.week_start)}</small>
                <div class="metric">
                  ${formatNumber(Number(week.tonnage_kg) / 1000)}<small> t</small>
                </div>
                ${week.change_percent !== null ? html`<b class="orange">${Number(week.change_percent) > 0 ? '+' : ''}${formatNumber(week.change_percent)} % ${t('gegenüber der Vorwoche', 'vs. previous week')}</b>` : nothing}
                <div class="chart">
                  ${data.weekly_volume.map((w, i) => html`<button aria-label=${dateLabel(w.week_start) + ' · ' + w.tonnage_kg + ' kg'} aria-pressed=${i === this.index} @click=${() => (this.index = i)}><i style=${'height:' + Math.max(2, (100 * Number(w.tonnage_kg)) / Math.max(1, ...data.weekly_volume.map((v) => Number(v.tonnage_kg)))) + 'px'}></i><small>W${i + 1}</small></button>`)}
                </div>
                <small
                  >${t('Nach Muskelgruppe', 'By muscle group')} ·
                  ${dateLabel(week.week_start)}</small
                >${week.muscle_groups.map(
                  (g) =>
                    html`<div class="muscle">
                      <div class="between">
                        <strong
                          >${{ legs: t('Beine', 'Legs'), back: t('Rücken', 'Back'), chest: t('Brust', 'Chest'), shoulders: t('Schultern', 'Shoulders'), arms: t('Arme', 'Arms') }[g.muscle_group]}</strong
                        ><span>${formatNumber(Number(g.tonnage_kg) / 1000)} t</span>
                      </div>
                      <progress
                        value=${g.tonnage_kg}
                        max=${Math.max(1, ...week.muscle_groups.map((x) => Number(x.tonnage_kg)))}
                      ></progress>
                    </div>`,
                )}
              </section>`
            : this.tab === 1
              ? html`<section class="block">
                  <small>${t('Abgeschlossene Einheiten', 'Session completion')}</small>
                  <div class="metric">
                    ${data.adherence.session_completion_percent === null ? '–' : formatNumber(data.adherence.session_completion_percent)}
                    %
                  </div>
                  ${[
                    [t('Abgeschlossen', 'Completed'), data.adherence.completed_sessions],
                    [t('Verpasst', 'Missed'), data.adherence.missed_sessions],
                    [
                      t('Erfasste Plansätze', 'Completed planned sets'),
                      data.adherence.completed_planned_sets + ' / ' + data.adherence.planned_sets,
                    ],
                  ].map(([k, v]) => html`<div class="line"><strong>${k}</strong>${v}</div>`)}
                </section>`
              : this.tab === 2
                ? html`<section class="block">
                    ${
                      data.records.length
                        ? data.records.map(
                            (r) =>
                              html`<div class="line">
                                <div>
                                  <strong>${exerciseLabel(r)}</strong>
                                  <p>
                                    ${dateLabel(r.performed_at)} · ${formatNumber(r.weight_kg)} kg ×
                                    ${r.reps}
                                  </p>
                                </div>
                                <b>${formatNumber(r.e1rm_kg)} kg</b>
                              </div>`,
                          )
                        : t('Keine neuen Rekorde im Zeitraum.', 'No new records in this period.')
                    }
                  </section>`
                : nothing
      }`;
  }
}
customElements.define('statistics-view', StatisticsView);
