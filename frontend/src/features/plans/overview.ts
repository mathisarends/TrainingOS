import { exerciseLabel } from '../../shared/exercise-label';
import { html, nothing } from 'lit';
import type { Plan, TrainingSession, NextTraining } from '../../shared/types';
import { t, weekday } from '../../shared/language';
import { dateLabel, icon } from '../../shared/ui';

export function blockProgress(plan: Plan, sessions: TrainingSession[]) {
  const completed = new Set(
    sessions.filter((s) => s.plan_id === plan.id && s.ended_at).map((s) => s.week + '/' + s.day_id),
  );
  return html`<div class="block-progress" aria-label=${t('Planfortschritt', 'Plan progress')}>
    ${Array.from({ length: plan.weeks }, (_, w) => html`<div>${plan.days.map((d) => html`<i class=${completed.has(w + 1 + '/' + d.id) ? 'done' : ''}></i>`)}</div>`)}
  </div>`;
}
export function todayOverview(
  plan: Plan,
  next: NextTraining,
  sessions: TrainingSession[],
  week: number,
  dayId: string,
  select: (id: string) => void,
  start: () => void,
  running: boolean,
  busy: boolean,
) {
  const day = plan.days.find((d) => d.id === dayId) ?? plan.days.find((d) => d.id === next.day_id);
  const previous = sessions.filter(
    (s) => s.plan_id === plan.id && s.day_id === day?.id && s.ended_at && s.duration_seconds,
  );
  const duration = previous.length
    ? Math.round(previous.reduce((n, s) => n + s.duration_seconds!, 0) / previous.length / 60)
    : 0;
  return html`<section class="block">
      <div class="between">
        <strong>${plan.title}</strong
        ><small>${t('Woche', 'Week')} <b>${week}</b> ${t('von', 'of')} ${plan.weeks}</small>
      </div>
      ${blockProgress(plan, sessions)}
      <div class="week-strip">
        ${Array.from({ length: 7 }, (_, i) => {
          const d = plan.days.find((d) => d.weekday === i);
          const done =
            d &&
            sessions.some(
              (s) => s.plan_id === plan.id && s.week === week && s.day_id === d.id && s.ended_at,
            );
          const monday = new Date(plan.start_date + 'T12:00:00');
          monday.setDate(
            monday.getDate() + ((i - ((monday.getDay() + 6) % 7) + 7) % 7) + (week - 1) * 7,
          );
          return html`<button
            ?disabled=${!d}
            aria-label=${d?.name ?? weekday(i, 'long')}
            @click=${() => d && select(d.id)}
          >
            <small>${weekday(i, 'narrow')}</small
            ><span class="date-disc ${done ? 'done' : ''} ${d && d.id === day?.id ? 'chosen' : ''}"
              >${done ? icon('check') : monday.getDate()}</span
            ><small
              >${
                d?.name
                  .split(' ')
                  .map((s) => s.slice(0, 1))
                  .join('') || ' '
              }</small
            >
          </button>`;
        })}
      </div>
    </section>
    ${
      day
        ? html`<section class="block">
            <div class="between">
              <small
                >${t('Nächste Einheit', 'Next session')} · ${t('Tag', 'Day')}
                ${plan.days.indexOf(day) + 1} ${t('von', 'of')} ${plan.days.length}</small
              ><label class="inline-select"
                >${t('Anderer Tag', 'Change day')}<select
                  aria-label=${t('Anderer Tag', 'Change day')}
                  @change=${(e: Event) => select((e.target as HTMLSelectElement).value)}
                >
                  ${plan.days.map((d) => html`<option value=${d.id} ?selected=${d.id === day.id}>${d.name}</option>`)}
                </select></label
              >
            </div>
            <h2>${day.name}</h2>
            <p>
              ${day.slots.length} ${t('Übungen', 'exercises')} ·
              ${day.slots.reduce((n, s) => n + (s.prescriptions.find((p) => p.week === week)?.sets || 0), 0)}
              ${t('Sätze', 'sets')}${duration ? ' · ' + t('ca. ', 'about ') + duration + ' min' : ''}
            </p>
            <div class="rows">
              ${day.slots.map((s) => {
                const rx = s.prescriptions.find((p) => p.week === week);
                return html`<div class="line">
                  <strong>${exerciseLabel(s)}</strong
                  ><span>${rx ? rx.sets + ' × ' + rx.reps : '–'}</span>
                </div>`;
              })}
            </div>
            <button
              class="primary wide"
              ?disabled=${busy || (!running && (!day.slots.length || day.slots.some((s) => !s.prescriptions.some((p) => p.week === week))))}
              @click=${start}
            >
              ${running ? t('Training fortsetzen', 'Resume training') : sessions.some((s) => s.plan_id === plan.id && s.day_id === day.id && s.week === week && s.ended_at) ? t('Training ansehen', 'View session') : t('Training starten', 'Start training')}
            </button>
          </section>`
        : html`<p>${t('Alle Einheiten abgeschlossen.', 'All sessions completed.')}</p>`
    }`;
}
export function plansOverview(
  plans: Plan[],
  sessions: TrainingSession[],
  href: (id: string) => string,
  week: (p: Plan) => number,
) {
  return html`${[
    ['active', t('Aktiv', 'Active')],
    ['draft', t('Entwurf', 'Draft')],
    ['ended', t('Abgeschlossen', 'Completed')],
  ].map(([status, label]) => {
    const group = plans.filter(
      (p) => p.status === status || (status === 'ended' && p.status === 'archived'),
    );
    return group.length
      ? html`<section class="block">
          <small>${label}</small>${group.map(
            (p) =>
              html`<a href=${href(p.id)} class=${status === 'active' ? 'block-card' : 'line'}
                ><div>
                  <strong>${p.title}</strong>
                  <p>
                    ${status === 'active' ? t('Seit', 'Since') + ' ' + dateLabel(p.start_date) + ' · ' + p.days.length + ' ' + t('Tage pro Woche', 'days per week') : status === 'draft' ? p.weeks + ' ' + t('Wochen', 'weeks') + ' · ' + p.days.length + ' ' + t('Tage · noch nicht gestartet', 'days · not started') : dateLabel(p.start_date) + ' – ' + dateLabel(p.ended_on ?? new Date(Date.parse(p.start_date) + (p.weeks * 7 - 1) * 86400000).toISOString().slice(0, 10)) + ' · ' + p.weeks + ' ' + t('Wochen', 'weeks')}
                  </p>
                </div>
                ${
                  status === 'active'
                    ? html`${blockProgress(p, sessions)}
                        <div class="between">
                          <b>${t('Woche', 'Week')} ${week(p)} ${t('von', 'of')} ${p.weeks}</b
                          ><small
                            >${sessions.filter((s) => s.plan_id === p.id && s.ended_at).length} /
                            ${p.weeks * p.days.length}</small
                          >
                        </div>`
                    : status === 'draft'
                      ? html`<small>${t('Bearbeiten', 'Edit')}</small>`
                      : html`<strong
                          >${sessions.filter((s) => s.plan_id === p.id && s.ended_at).length}/${p.weeks * p.days.length}</strong
                        >`
                }</a
              >`,
          )}
        </section>`
      : nothing;
  })}${!plans.length ? html`<a class="primary wide" href=${href('new')}>${t('Ersten Plan erstellen', 'Create your first plan')}</a>` : nothing}`;
}
