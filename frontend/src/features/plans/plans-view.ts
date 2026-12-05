import { exerciseLabel } from '../../shared/exercise-label';
import { t } from '../../shared/language';
import { LitElement, html, nothing, type PropertyValues } from 'lit';
import { keyed } from 'lit/directives/keyed.js';
import { plans as api } from '../../api/generated';
import type {
  Exercise,
  Plan,
  PlanSlot,
  ProgressionPreview,
  TrainingDay,
  Transport,
  User,
} from '../../shared/types';
import { categories, empty, formValues, icon, statuses, today, weekdays } from '../../shared/ui';

export class PlansView extends LitElement {
  static properties = {
    api: { attribute: false },
    plans: { attribute: false },
    exercises: { attribute: false },
    user: { attribute: false },
    selected: { attribute: false },
    week: { state: true },
    dayIndex: { state: true },
    editing: { state: true },
    adding: { state: true },
    progressing: { state: true },
    sharing: { state: true },
    busy: { state: true },
    error: { state: true },
    preview: { state: true },
    message: { state: true },
    shareToken: { state: true },
  };
  api!: Transport;
  plans: Plan[] = [];
  exercises: Exercise[] = [];
  user!: User;
  selected = '';
  private week = 1;
  private dayIndex = 0;
  private editing = false;
  private adding = false;
  private progressing = false;
  private sharing = false;
  private busy = false;
  private error = '';
  private message = '';
  private shareToken = '';
  private preview: ProgressionPreview | null = null;
  private progression = { increment: '0.5', deload: true };
  createRenderRoot() {
    return this;
  }
  private get plan() {
    return (
      this.plans.find((p) => p.id === this.selected) ??
      this.plans.find((p) => p.status === 'active') ??
      this.plans[0]
    );
  }
  protected willUpdate(changes: PropertyValues) {
    if (!this.selected && this.plans.length) this.selected = this.plan.id;
  }
  protected updated(changes: PropertyValues) {
    if (changes.has('selected')) {
      this.week = 1;
      this.dayIndex = 0;
      this.preview = null;
    }
    const dialog = this.querySelector<HTMLDialogElement>('dialog');
    if (dialog && !dialog.open) dialog.showModal();
  }
  private close() {
    if (this.busy) return;
    this.editing = false;
    this.progressing = false;
    this.sharing = false;
    this.error = '';
  }
  private accept(plan: Plan) {
    const changed = this.selected !== plan.id;
    this.plans = this.plans.some((p) => p.id === plan.id)
      ? this.plans.map((p) => (p.id === plan.id ? plan : p))
      : [...this.plans, plan];
    if (this.selected !== plan.id) this.selected = plan.id;
    this.dispatchEvent(new CustomEvent('plans-changed', { bubbles: true }));
    if (changed)
      this.dispatchEvent(new CustomEvent('plan-selected', { detail: plan.id, bubbles: true }));
  }
  private async act(action: () => Promise<void>) {
    if (this.busy) return;
    this.busy = true;
    this.error = '';
    this.message = '';
    try {
      await action();
    } catch (e) {
      this.error = (e as Error).message;
    } finally {
      this.busy = false;
    }
  }
  private mutate(action: () => Promise<Plan>) {
    return this.act(async () => {
      this.accept(await action());
      this.message = t('Gespeichert.', 'Saved.');
    });
  }
  private move(day: TrainingDay, index: number, delta: number) {
    const ids = day.slots.map((s) => s.id);
    const target = index + delta;
    if (target < 0 || target >= ids.length) return;
    [ids[index], ids[target]] = [ids[target], ids[index]];
    void this.mutate(() =>
      api.reorderExerciseSlots(this.plan.id, day.id, { slot_ids: ids }, { transport: this.api }),
    );
  }
  private prescription(e: Event, day: TrainingDay, slot: PlanSlot) {
    const v = formValues(e);
    void this.act(async () => {
      if (Number(v.rest_seconds) !== slot.rest_seconds)
        this.accept(
          await api.editExerciseSlot(
            this.plan.id,
            day.id,
            slot.id,
            { rest_seconds: Number(v.rest_seconds) },
            { transport: this.api },
          ),
        );
      this.accept(
        await api.setWeekPrescription(
          this.plan.id,
          slot.id,
          this.week,
          {
            sets: Number(v.sets),
            reps: Number(v.reps),
            target_effort: String(v.target_effort),
            note: String(v.note),
          },
          { transport: this.api },
        ),
      );
      this.message = t('Vorgabe gespeichert.', 'Target saved.');
    });
  }
  private errorNotice() {
    return this.error ? html`<div class="notice error" role="alert">${this.error}</div>` : nothing;
  }
  private metadata() {
    const plan = this.plan;
    return html`<dialog class="modal wide-modal" aria-labelledby="plan-title" @cancel=${this.close}>
      <div class="panel-heading">
        <h2 id="plan-title">${t('Planeinstellungen', 'Plan settings')}</h2>
        <button class="bare-icon" aria-label=${t('Schließen', 'Close')} @click=${this.close}>
          ${icon('close')}
        </button>
      </div>
      ${this.errorNotice()}
      <form
        class="stack"
        @submit=${(e: Event) => {
          const v = formValues(e);
          void this.act(async () => {
            this.accept(
              await api.configurePlan(
                plan.id,
                {
                  title: String(v.title),
                  start_date: String(v.start_date),
                  recommendations: v.recommendations === 'on',
                },
                { transport: this.api },
              ),
            );
            this.editing = false;
            this.message = t('Plan gespeichert.', 'Plan saved.');
          });
        }}
      >
        <label
          >${t('Titel', 'Title')}<input
            name="title"
            required
            maxlength="200"
            .value=${plan.title}
            autofocus
        /></label>
        <div class="input-grid">
          <label
            >${t('Startdatum', 'Start date')}<input
              type="date"
              name="start_date"
              required
              .value=${plan.start_date} /></label
          ><label
            >${t('Wochen', 'Weeks')}<input
              name="weeks"
              type="number"
              disabled
              .value=${String(plan.weeks)}
          /></label>
        </div>
        <label class="check-label"
          ><input
            type="checkbox"
            name="recommendations"
            .checked=${plan.recommendations}
          />${t('Gewichtsempfehlungen aktivieren', 'Enable weight recommendations')}</label
        >
        <div class="actions modal-actions">
          <button class="secondary" type="button" @click=${this.close}>
            ${t('Abbrechen', 'Cancel')}</button
          ><button class="primary" ?disabled=${this.busy}>${t('Speichern', 'Save')}</button>
        </div>
      </form>
      <details>
        <summary>${t('Trainingstage bearbeiten', 'Edit training days')}</summary>
        ${plan.days.map(
          (day) =>
            html`<form
              class="edit-day-form"
              @submit=${(e: Event) => {
                const v = formValues(e);
                void this.mutate(() =>
                  api.editTrainingDay(
                    plan.id,
                    day.id,
                    { name: String(v.name), weekday: Number(v.weekday) },
                    { transport: this.api },
                  ),
                );
              }}
            >
              <label>Name<input name="name" required maxlength="200" .value=${day.name} /></label
              ><label
                >${t('Wochentag', 'Weekday')}<training-select
                  ><select name="weekday">
                    ${weekdays.map((name, i) => html`<option value=${i} ?selected=${day.weekday === i}>${name}</option>`)}
                  </select></training-select
                ></label
              ><button
                class="bare-icon"
                ?disabled=${this.busy}
                aria-label=${`${t('Speichern', 'Save')} · ${day.name}`}
              >
                ${icon('save')}
              </button>
            </form>`,
        )}
      </details>
    </dialog>`;
  }
  private progressionDialog() {
    const plan = this.plan;
    return html`<dialog
      class="modal wide-modal"
      aria-labelledby="progression-title"
      @cancel=${this.close}
    >
      <div class="panel-heading">
        <h2 id="progression-title">${t('Auto-Progression', 'Automatic progression')}</h2>
        <button class="bare-icon" aria-label=${t('Schließen', 'Close')} @click=${this.close}>
          ${icon('close')}
        </button>
      </div>
      ${this.errorNotice()}
      <p class="muted">
        ${t('Erzeuge die Folgewochen aus Woche 1 und prüfe die Vorgaben vor der Übernahme.', 'Generate later weeks from week one and review the targets before applying.')}
      </p>
      <form
        class="progression-form"
        @submit=${(e: Event) => {
          const v = formValues(e);
          this.progression = { increment: String(v.increment), deload: v.deload === 'on' };
          void this.act(async () => {
            this.preview = await api.previewProgression(plan.id, this.progression, {
              transport: this.api,
            });
          });
        }}
      >
        <label
          >${t('RPE-Steigerung', 'RPE increase')}<training-select
            ><select name="increment">
              <option value="0.5">${t('+0,5 pro Woche', '+0.5 per week')}</option>
              <option value="1">${t('+1 pro Woche', '+1 per week')}</option>
            </select></training-select
          ></label
        ><label class="check-label"
          ><input
            type="checkbox"
            name="deload"
            checked
          />${t('Letzte Woche als Deload', 'Deload in the final week')}</label
        ><button class="secondary" ?disabled=${this.busy}>
          ${t('Vorschau erstellen', 'Generate preview')}
        </button>
      </form>
      ${
        this.preview
          ? html`<div class="progression-preview">
              ${this.preview.plan.days.map(
                (day) =>
                  html`<h3>${day.name}</h3>
                    ${day.slots.map(
                      (slot) =>
                        html`<p>${exerciseLabel(slot)}</p>
                          <div class="week-chips">
                            ${slot.prescriptions.map((rx) => html`<span>W${rx.week}<strong>${rx.sets} × ${rx.reps}</strong>${this.user.effort_scale.toUpperCase()} ${rx.target_effort}</span>`)}
                          </div>`,
                    )}`,
              )}
              <p class="muted">
                ${t('Ersetzt auch manuell gepflegte Vorgaben der Folgewochen.', 'This also replaces manually edited targets in later weeks.')}
              </p>
              <div class="actions modal-actions">
                <button
                  class="secondary"
                  @click=${() => {
                    this.preview = null;
                  }}
                >
                  ${t('Verwerfen', 'Discard')}</button
                ><button
                  class="primary"
                  ?disabled=${this.busy}
                  @click=${() =>
                    this.act(async () => {
                      this.accept(
                        await api.applyProgression(
                          plan.id,
                          { ...this.progression, expected_revision: this.preview!.base_revision },
                          { transport: this.api },
                        ),
                      );
                      this.preview = null;
                      this.progressing = false;
                      this.message = t('Progression übernommen.', 'Progression applied.');
                    })}
                >
                  ${t('Folgewochen ersetzen', 'Replace later weeks')}
                </button>
              </div>
            </div>`
          : nothing
      }
      <details>
        <summary>
          ${t('Woche', 'Week')} ${this.week}
          ${t('unverändert in Folgewochen kopieren', 'to later weeks')}
        </summary>
        <p class="muted">
          ${t('Überschreibt die vorhandenen Vorgaben der Folgewochen.', 'This replaces existing targets in later weeks.')}
        </p>
        <button
          class="secondary"
          ?disabled=${this.busy}
          @click=${() => this.mutate(() => api.copyWeekForward(plan.id, this.week, { transport: this.api }))}
        >
          ${t('Vorgaben übernehmen', 'Apply targets')}
        </button>
      </details>
    </dialog>`;
  }
  render() {
    const plan = this.plan,
      day = plan?.days[this.dayIndex] ?? plan?.days[0];
    return html`<div class="plan-editor-toolbar">
        <div class="actions">
          ${
            plan
              ? html`<training-select
                    ><select
                      aria-label=${t('Trainingsplan auswählen', 'Choose plan')}
                      .value=${plan.id}
                      @change=${(e: Event) => {
                        this.selected = (e.target as HTMLSelectElement).value;
                        this.dispatchEvent(
                          new CustomEvent('plan-selected', {
                            detail: this.selected,
                            bubbles: true,
                          }),
                        );
                      }}
                    >
                      ${this.plans.map((p) => html`<option value=${p.id} ?selected=${p.id === plan.id}>${p.title}</option>`)}
                    </select></training-select
                  ><span class="badge">${statuses[plan.status]}</span>`
              : nothing
          }
        </div>
        <a class="secondary" href=${'/plans/new' + location.search}
          >${icon('plus')} ${t('Neuer Plan', 'New plan')}</a
        >
      </div>
      ${!(this.editing || this.progressing || this.sharing) ? this.errorNotice() : nothing}${this.message ? html`<div class="notice success" role="status">${this.message}</div>` : nothing}
      ${
        plan && day
          ? html`<div class="plan-editor-actions">
                <div class="actions">
                  <button
                    class="text-button"
                    @click=${() => {
                      this.editing = true;
                    }}
                  >
                    ${icon('settings')} ${t('Einstellungen', 'Settings')}</button
                  ><button
                    class="text-button"
                    @click=${() => {
                      this.progressing = true;
                      this.preview = null;
                    }}
                  >
                    ${icon('activity')} ${t('Auto-Progression', 'Automatic progression')}</button
                  ><button
                    class="text-button"
                    ?disabled=${this.busy}
                    @click=${() => this.mutate(() => api.duplicatePlan(plan.id, { title: `${plan.title} · Kopie`, start_date: today() }, { transport: this.api }))}
                  >
                    ${icon('copy')} ${t('Duplizieren', 'Duplicate')}</button
                  ><button
                    class="text-button"
                    ?disabled=${this.busy}
                    @click=${() =>
                      this.act(async () => {
                        const share = await api.sharePlanTemplate(plan.id, { transport: this.api });
                        this.shareToken = share.token;
                        this.sharing = true;
                      })}
                  >
                    ${icon('share')} ${t('Teilen', 'Share')}
                  </button>
                </div>
                <button
                  class="secondary"
                  ?disabled=${this.busy}
                  @click=${() => this.mutate(() => api.setPlanStatus(plan.id, { status: plan.status === 'active' ? 'archived' : 'active' }, { transport: this.api }))}
                >
                  ${plan.status === 'active' ? t('Archivieren', 'Archive') : t('Aktivieren', 'Activate')}
                </button>
              </div>
              <div class="training-context">
                <span
                  >${weekdays[day.weekday]} · ${day.name} ${t('· Woche', '· Week')}
                  ${this.week}</span
                ><button
                  class="text-button"
                  ?disabled=${this.busy || !day.slots.length || day.slots.some((s) => !s.prescriptions.some((p) => p.week === this.week))}
                  @click=${() => this.dispatchEvent(new CustomEvent('start-training', { detail: { plan_id: plan.id, day_id: day.id, week: this.week }, bubbles: true }))}
                >
                  ${icon('play')} ${t('Trainieren', 'Train')}
                </button>
              </div>
              <div class="training-pagination overview-pagination">
                <div
                  class="day-pagination"
                  role="group"
                  aria-label=${t('Trainingstag auswählen', 'Choose training day')}
                >
                  ${plan.days.map(
                    (d, i) =>
                      html`<button
                        class=${d.id === day.id ? 'selected' : ''}
                        aria-label=${d.name}
                        aria-pressed=${d.id === day.id}
                        @click=${() => {
                          this.dayIndex = i;
                          this.adding = false;
                        }}
                      >
                        ${String.fromCharCode(65 + i)}
                      </button>`,
                  )}
                </div>
                <div class="week-navigation">
                  <button
                    class="bare-icon"
                    aria-label=${t('Vorherige Woche', 'Previous week')}
                    ?disabled=${this.week <= 1}
                    @click=${() => {
                      this.week--;
                    }}
                  >
                    ${icon('chevron-left')}</button
                  ><span>W${this.week} / ${plan.weeks}</span
                  ><button
                    class="bare-icon"
                    aria-label=${t('Nächste Woche', 'Next week')}
                    ?disabled=${this.week >= plan.weeks}
                    @click=${() => {
                      this.week++;
                    }}
                  >
                    ${icon('chevron-right')}
                  </button>
                </div>
              </div>
              ${keyed(
                `${plan.id}-${day.id}-${this.week}`,
                html`<div class="plan-sheet">
                  <div class="plan-column-headings">
                    <span>${t('Kategorie', 'Category')}</span><span>${t('Übung', 'Exercise')}</span
                    ><span>${t('Sätze', 'Sets')}</span><span>${t('Wdh.', 'Reps')}</span
                    ><span>${this.user.effort_scale.toUpperCase()}</span><span>Pause (s)</span
                    ><span>${t('Notiz', 'Note')}</span><span></span>
                  </div>
                  ${day.slots.map((slot, i) => {
                    const rx = slot.prescriptions.find((p) => p.week === this.week);
                    return html`<form
                      class="plan-sheet-row"
                      aria-label=${`${t('Vorgabe', 'Target')} · ${exerciseLabel(slot)}`}
                      @submit=${(e: Event) => this.prescription(e, day, slot)}
                    >
                      <div class="sheet-exercise-heading">
                        <span class="row-number">${String(i + 1).padStart(2, '0')}</span>
                        <h2>${exerciseLabel(slot)}</h2>
                        <span>${categories[slot.category]}</span>
                      </div>
                      <div class="plan-field plan-category">
                        <span class="field-label">${t('Kategorie', 'Category')}</span
                        ><span>${categories[slot.category]}</span>
                      </div>
                      <div class="plan-field plan-exercise-name">
                        <span class="field-label">${t('Übung', 'Exercise')}</span
                        ><span
                          >${exerciseLabel(slot)}${!rx ? html`<small class="missing-prescription">${t('Vorgabe fehlt', 'Missing target')}</small>` : nothing}</span
                        >
                      </div>
                      <label class="plan-field"
                        ><span class="field-label">${t('Sätze', 'Sets')}</span
                        ><input
                          name="sets"
                          type="number"
                          inputmode="numeric"
                          min="1"
                          max="100"
                          required
                          .value=${String(rx?.sets ?? 3)} /></label
                      ><label class="plan-field"
                        ><span class="field-label">${t('Wdh.', 'Reps')}</span
                        ><input
                          name="reps"
                          type="number"
                          inputmode="numeric"
                          min="1"
                          max="100"
                          required
                          .value=${String(rx?.reps ?? 8)}
                      /></label>
                      <label class="plan-field"
                        ><span class="field-label">${this.user.effort_scale.toUpperCase()}</span
                        ><input
                          name="target_effort"
                          type="number"
                          inputmode="decimal"
                          min=${this.user.effort_scale === 'rpe' ? 1 : 0}
                          max=${this.user.effort_scale === 'rpe' ? 10 : 9}
                          step="0.5"
                          required
                          .value=${rx?.target_effort ?? (this.user.effort_scale === 'rpe' ? '8' : '2')}
                      /></label>
                      <label class="plan-field"
                        ><span class="field-label">Pause (s)</span
                        ><input
                          name="rest_seconds"
                          type="number"
                          min="0"
                          max="3600"
                          required
                          .value=${String(slot.rest_seconds)} /></label
                      ><label class="plan-field plan-note"
                        ><span class="field-label">${t('Notiz', 'Note')}</span
                        ><input
                          name="note"
                          maxlength="2000"
                          placeholder="–"
                          .value=${rx?.note ?? ''}
                      /></label>
                      <div class="plan-row-actions">
                        <button
                          class="bare-icon"
                          ?disabled=${this.busy}
                          aria-label=${`${t('Vorgabe speichern', 'Save target')} · ${exerciseLabel(slot)}`}
                        >
                          ${icon('save')}</button
                        ><button
                          type="button"
                          class="bare-icon"
                          ?disabled=${this.busy || i === 0}
                          aria-label=${`${exerciseLabel(slot)} · ${t('nach oben', 'move up')}`}
                          @click=${() => this.move(day, i, -1)}
                        >
                          ${icon('chevron-left')}</button
                        ><button
                          type="button"
                          class="bare-icon"
                          ?disabled=${this.busy || i === day.slots.length - 1}
                          aria-label=${`${exerciseLabel(slot)} · ${t('nach unten', 'move down')}`}
                          @click=${() => this.move(day, i, 1)}
                        >
                          ${icon('chevron-right')}</button
                        ><button
                          type="button"
                          class="bare-icon"
                          ?disabled=${this.busy}
                          aria-label=${`${exerciseLabel(slot)} · ${t('entfernen', 'remove')}`}
                          @click=${() => this.mutate(() => api.removeExerciseSlot(plan.id, day.id, slot.id, { transport: this.api }))}
                        >
                          ${icon('close')}
                        </button>
                      </div>
                    </form>`;
                  })}
                </div>`,
              )}
              <button
                class="add-row"
                aria-label=${t('Übung hinzufügen', 'Add exercise')}
                @click=${() => {
                  this.adding = !this.adding;
                }}
              >
                ${icon(this.adding ? 'close' : 'plus')}
              </button>
              ${
                this.adding
                  ? html`<form
                      class="add-slot-form"
                      @submit=${(e: Event) => {
                        const v = formValues(e);
                        void this.act(async () => {
                          this.accept(
                            await api.addExerciseSlot(
                              plan.id,
                              day.id,
                              {
                                exercise_id: String(v.exercise_id),
                                rest_seconds: v.rest_seconds === '' ? null : Number(v.rest_seconds),
                              },
                              { transport: this.api },
                            ),
                          );
                          this.adding = false;
                        });
                      }}
                    >
                      <label
                        >${t('Übung', 'Exercise')}<training-select
                          ><select name="exercise_id" required>
                            <option value="">${t('Übung wählen …', 'Choose exercise…')}</option>
                            ${this.exercises.filter((e) => !e.archived).map((e) => html`<option value=${e.id}>${exerciseLabel(e)}</option>`)}
                          </select></training-select
                        ></label
                      ><label
                        >Pause (s)<input
                          type="number"
                          name="rest_seconds"
                          min="0"
                          max="3600"
                          placeholder=${t('Kategorie-Standard', 'Category default')} /></label
                      ><button class="secondary" ?disabled=${this.busy}>
                        ${icon('plus')} ${t('Hinzufügen', 'Add')}
                      </button>
                    </form>`
                  : nothing
              } `
          : empty(
              t('Dein erster Trainingsplan', 'Your first plan'),
              t(
                'Lege einen Plan mit Trainingstagen und Wochenvorgaben an.',
                'Create a plan with training days and weekly targets.',
              ),
            )
      }
      ${this.editing ? this.metadata() : this.progressing ? this.progressionDialog() : nothing}
      ${
        this.sharing
          ? html`<dialog class="modal" aria-labelledby="share-title" @cancel=${this.close}>
              <div class="panel-heading">
                <h2 id="share-title">${t('Plan als Vorlage teilen', 'Share plan as template')}</h2>
                <button
                  class="bare-icon"
                  aria-label=${t('Schließen', 'Close')}
                  @click=${this.close}
                >
                  ${icon('close')}
                </button>
              </div>
              ${this.errorNotice()}
              <p>
                ${t('Die Vorlage enthält deinen Plan und keine erfassten Trainings.', 'The template contains your plan. Your training history stays private.')}
              </p>
              <label
                >${t('Vorlagen-Token', 'Template code')}<input readonly .value=${this.shareToken}
              /></label>
              <p class="muted">
                ${t('Der Token kann über „Vorlage importieren“ übernommen werden.', 'Enter the code under Import template.')}
              </p>
              <div class="actions modal-actions">
                <button
                  class="secondary"
                  ?disabled=${this.busy}
                  @click=${() =>
                    this.act(async () => {
                      await api.revokePlanTemplate(this.shareToken, { transport: this.api });
                      this.sharing = false;
                      this.shareToken = '';
                      this.message = t('Freigabe widerrufen.', 'Sharing revoked.');
                    })}
                >
                  ${t('Freigabe widerrufen', 'Revoke sharing')}</button
                ><button class="primary" @click=${this.close}>${t('Fertig', 'Done')}</button>
              </div>
            </dialog>`
          : nothing
      }
      <details class="template-import">
        <summary>${t('Plan löschen', 'Delete plan')}</summary>
        <p>
          ${t('Aufgezeichnete Trainingseinheiten bleiben im Verlauf erhalten.', 'Recorded sessions stay in your history.')}
        </p>
        <button
          class="secondary"
          ?disabled=${this.busy}
          @click=${() =>
            this.act(async () => {
              await api.deletePlan(plan.id, { transport: this.api });
              this.dispatchEvent(new CustomEvent('plan-deleted', { bubbles: true }));
            })}
        >
          ${t('Plan endgültig löschen', 'Permanently delete plan')}
        </button>
      </details>
      <details class="template-import">
        <summary>${t('Vorlage importieren', 'Import template')}</summary>
        <form
          class="stack"
          @submit=${(e: Event) => {
            const v = formValues(e);
            void this.act(async () => {
              this.accept(
                await api.importPlanTemplate(
                  String(v.token),
                  { title: String(v.title), start_date: String(v.start_date) },
                  { transport: this.api },
                ),
              );
              this.message = t('Vorlage importiert.', 'Template imported.');
            });
          }}
        >
          <label>${t('Vorlagen-Token', 'Template code')}<input name="token" required /></label>
          <div class="input-grid">
            <label>${t('Titel', 'Title')}<input name="title" required maxlength="200" /></label
            ><label
              >${t('Startdatum', 'Start date')}<input
                name="start_date"
                type="date"
                required
                .value=${today()}
            /></label>
          </div>
          <button class="secondary" ?disabled=${this.busy}>
            ${t('Vorlage importieren', 'Import template')}
          </button>
        </form>
      </details>`;
  }
}
customElements.define('plans-view', PlansView);
