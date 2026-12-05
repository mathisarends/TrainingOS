import { language, t, weekday } from '../../shared/language';
import { LitElement, html, nothing } from 'lit';
import { trainingSessions } from '../../api/generated';
import type { Plan, TrainingSession, Transport } from '../../shared/types';
import { dateLabel, empty, icon, today } from '../../shared/ui';
import { trainingOverviewHref } from '../../app/routing';

export class HistoryView extends LitElement {
  static properties = {
    api: { attribute: false },
    plan: { attribute: false },
    sessions: { attribute: false },
    more: { attribute: false },
    demo: { type: Boolean },
    month: { state: true },
    year: { state: true },
    busy: { state: true },
    error: { state: true },
    list: { state: true },
  };
  api!: Transport;
  sessions: TrainingSession[] = [];
  plan?: Plan;
  more = false;
  demo = false;
  private month = new Date().getMonth();
  private year = new Date().getFullYear();
  private busy = false;
  private error = '';
  private list = false;
  createRenderRoot() {
    return this;
  }
  connectedCallback() {
    super.connectedCallback();
    void this.loadRemaining();
  }
  private async loadRemaining() {
    if (!this.more || this.busy) return;
    this.busy = true;
    try {
      while (this.more && this.isConnected) {
        const page = await trainingSessions.listTrainingSessions(
          { offset: this.sessions.length, limit: 100 },
          { transport: this.api },
        );
        this.sessions = [...this.sessions, ...page.items];
        this.more = page.items.length === 100;
      }
    } catch (e) {
      this.error = (e as Error).message;
    } finally {
      this.busy = false;
    }
  }
  private move(delta: number) {
    const date = new Date(this.year, this.month + delta, 1);
    this.month = date.getMonth();
    this.year = date.getFullYear();
  }
  private trainingHref(session: TrainingSession) {
    return trainingOverviewHref(
      { planId: session.plan_id, dayId: session.day_id, week: session.week },
      this.demo,
    );
  }
  private monthList(sessions: TrainingSession[]) {
    return html`<div class="history-list month-history-list">
      ${sessions.map((s) => {
        const date = new Date(s.started_at);
        return html`<a
          class="history-row"
          href=${this.trainingHref(s)}
          aria-label=${`${s.day_name}, ${dateLabel(s.started_at)}`}
        >
          <strong>${s.day_name}</strong>
          <p>
            ${dateLabel(s.started_at)} ·
            ${s.duration_seconds ? Math.round(s.duration_seconds / 60) + ' min · ' : ''}${s.slots.reduce((n, x) => n + x.sets.length, 0)}
            ${t('Sätze', 'sets')}
          </p>
        </a>`;
      })}
    </div>`;
  }
  render() {
    const first = new Date(this.year, this.month, 1);
    const offset = (first.getDay() + 6) % 7;
    const length = new Date(this.year, this.month + 1, 0).getDate();
    const cells = Math.ceil((length + offset) / 7) * 7;
    const monthSessions = this.sessions
      .filter((s) => {
        const date = new Date(s.started_at);
        return date.getFullYear() === this.year && date.getMonth() === this.month;
      })
      .sort((a, b) => Date.parse(b.started_at) - Date.parse(a.started_at));
    const now = new Date(),
      start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7));
    const end = new Date(start);
    end.setDate(end.getDate() + 7);
    const current = now.getFullYear() === this.year && now.getMonth() === this.month;
    const listed = current
      ? this.sessions
          .filter((s) => new Date(s.started_at) >= start && new Date(s.started_at) < end)
          .sort((a, b) => b.started_at.localeCompare(a.started_at))
      : monthSessions;
    return html`<div class="history-toolbar">
        <h2
          class="history-month"
          aria-live="polite"
          aria-atomic="true"
          aria-label=${first.toLocaleDateString(language(), { month: 'long', year: 'numeric' })}
        >
          <span>${first.toLocaleDateString(language(), { month: 'long' })}</span
          ><span class="history-year">${this.year}</span>
        </h2>
        <div class="history-controls">
          <button
            class="secondary today-button"
            ?hidden=${current}
            @click=${() => {
              this.month = new Date().getMonth();
              this.year = new Date().getFullYear();
            }}
          >
            ${t('Heute', 'Today')}
          </button>
          <button
            class="bare-icon"
            aria-label=${t('Vorheriger Monat', 'Previous month')}
            @click=${() => this.move(-1)}
          >
            ${icon('chevron-left')}
          </button>
          <button
            class="bare-icon"
            aria-label=${t('Nächster Monat', 'Next month')}
            @click=${() => this.move(1)}
          >
            ${icon('chevron-right')}
          </button>
          <button
            class="bare-icon"
            aria-label=${this.list ? t('Kalender anzeigen', 'Show calendar') : t('Liste anzeigen', 'Show list')}
            aria-pressed=${this.list}
            @click=${() => {
              this.list = !this.list;
            }}
          >
            ${icon(this.list ? 'plans' : 'list')}
          </button>
        </div>
      </div>
      ${this.error ? html`<div class="notice error" role="alert">${this.error}<button class="text-button" @click=${this.loadRemaining}>${t('Erneut laden', 'Reload')}</button></div>` : nothing}
      ${
        this.list
          ? this.monthList(monthSessions)
          : html`<div
                class="log-calendar"
                aria-label=${t('Trainingskalender', 'Training calendar')}
              >
                ${Array.from({ length: 7 }, (_, i) => weekday(i, 'narrow')).map((label) => html`<div class="calendar-day-name">${label}</div>`)}
                ${Array.from({ length: cells }, (_, i) => {
                  const date = new Date(this.year, this.month, i - offset + 1);
                  const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
                  const sessions = this.sessions.filter(
                    (s) => new Date(s.started_at).toLocaleDateString('sv-SE') === key,
                  );
                  const daysSinceStart = this.plan
                    ? (Date.parse(key) - Date.parse(this.plan.start_date)) / 86400000
                    : -1;
                  const scheduled =
                    daysSinceStart >= 0 &&
                    daysSinceStart < this.plan!.weeks * 7 &&
                    this.plan?.days.some((d) => d.weekday === (date.getDay() + 6) % 7);
                  return html`<div
                    class="calendar-day ${scheduled && !sessions.length ? 'scheduled' : ''} ${sessions.length === 1 ? 'single-training' : ''} ${date.getMonth() !== this.month ? 'other-month' : ''}"
                  >
                    <span
                      class="calendar-day-number ${key === today() ? 'current-day' : ''}"
                      aria-current=${key === today() ? 'date' : nothing}
                      >${date.getDate()}</span
                    >
                    <div class="calendar-events">
                      ${sessions.map((s) => html`<a class="calendar-event ${s.ended_at ? 'completed' : ''}" href=${this.trainingHref(s)} aria-label=${`${s.day_name}, ${dateLabel(s.started_at)}`}>${icon(s.ended_at ? 'check' : 'activity')}<span>${s.day_name}</span></a>`)}
                    </div>
                  </div>`;
                })}
              </div>
              ${
                listed.length
                  ? html`<div class="mobile-month-history">
                      <p class="month-session-count between">
                        ${current ? t('Diese Woche', 'This week') : first.toLocaleDateString(language(), { month: 'long' })}
                        <button class="plain" @click=${() => (this.list = true)}>
                          ${t('Alle Einheiten', 'All sessions')}
                        </button>
                      </p>
                      ${this.monthList(listed)}
                    </div>`
                  : nothing
              }`
      }
      ${!monthSessions.length && !this.busy ? html`<div class="history-empty">${empty(t('Keine Trainings in diesem Monat', 'No sessions this month'), t('Wechsle den Monat oder starte dein nächstes Training.', 'Choose another month or start your next session.'))}</div>` : nothing}`;
  }
}
customElements.define('history-view', HistoryView);
