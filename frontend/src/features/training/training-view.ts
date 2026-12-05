import './elapsed-time';
import { exerciseLabel } from '../../shared/exercise-label';
import { t } from '../../shared/language';
import { trainingSessions } from '../../api/generated';
import { LitElement, html, nothing } from 'lit';
import { repeat } from 'lit/directives/repeat.js';
import { live } from 'lit/directives/live.js';
import type {
  Guidance,
  SetFeedback,
  TrainingSession,
  TrainingSlot,
  Transport,
  WorkSet,
} from '../../shared/types';
import { categories, dateLabel, formatNumber, formValues, icon } from '../../shared/ui';

interface SetDraft {
  weight: string;
  reps: string;
  effort: string;
  editing: WorkSet | null;
}

export class TrainingView extends LitElement {
  static properties = {
    api: { attribute: false },
    session: { attribute: false },
    additionalSets: { state: true },
    focusIndex: { state: true },
    busy: { state: true },
    error: { state: true },
    confirmFinish: { state: true },
    feedback: { state: true },
    guidance: { state: true },
    drafts: { state: true },
    deleteSet: { state: true },
  };
  api!: Transport;
  session!: TrainingSession;
  private focusIndex = 0;
  private additionalSets: Record<string, number> = {};
  private busy = false;
  private error = '';
  private confirmFinish = false;
  private feedback: Record<string, string> = {};
  private guidance: Record<string, Guidance> = {};
  private drafts: Record<string, SetDraft> = {};
  private generation = 0;
  private deleteSet: { slot: TrainingSlot; set: WorkSet } | null = null;
  createRenderRoot() {
    return this;
  }
  disconnectedCallback() {
    super.disconnectedCallback();
    this.generation++;
  }
  protected willUpdate(changes: Map<string, unknown>) {
    if (
      changes.has('session') &&
      this.session &&
      (changes.get('session') as TrainingSession | undefined)?.id !== this.session.id
    ) {
      this.focusIndex = Math.max(
        0,
        this.session.slots.findIndex(
          (slot) => !slot.skipped && slot.sets.length < slot.prescription.sets,
        ),
      );
      this.drafts = {};
      this.additionalSets = {};
      this.feedback = {};
      this.guidance = {};
      const version = ++this.generation;
      for (const slot of this.session.slots) {
        this.drafts[slot.id] = {
          weight: '',
          reps: String(slot.prescription.reps),
          effort: slot.prescription.target_effort,
          editing: null,
        };
        void this.loadGuidance(slot, version);
      }
    }
  }
  protected updated() {
    const dialog = this.querySelector<HTMLDialogElement>('dialog');
    if ((this.confirmFinish || this.deleteSet) && dialog && !dialog.open) dialog.showModal();
  }
  private async loadGuidance(slot: TrainingSlot, version: number) {
    try {
      const result = await trainingSessions.getSlotGuidance(this.session.id, slot.id, {
        transport: this.api,
      });
      if (version !== this.generation) return;
      this.guidance = { ...this.guidance, [slot.id]: result };
      const draft = this.drafts[slot.id];
      if (draft && !draft.weight)
        this.drafts = {
          ...this.drafts,
          [slot.id]: { ...draft, weight: result.backoff_weight ?? result.recommended_weight ?? '' },
        };
    } catch (e) {
      if (version === this.generation) this.error = (e as Error).message;
    }
  }
  private accept(session: TrainingSession) {
    this.session = session;
    this.dispatchEvent(new CustomEvent('session-changed', { detail: session, bubbles: true }));
  }
  private async act(action: () => Promise<void>) {
    if (this.busy) return;
    this.busy = true;
    this.error = '';
    try {
      await action();
    } catch (e) {
      this.error = (e as Error).message;
    } finally {
      this.busy = false;
    }
  }
  private async refresh() {
    if (!this.session || this.busy) return;
    await this.act(async () =>
      this.accept(
        await trainingSessions.getTrainingSession(this.session.id, { transport: this.api }),
      ),
    );
  }
  private draftInput(slot: TrainingSlot, field: 'weight' | 'reps' | 'effort', event: Event) {
    this.drafts = {
      ...this.drafts,
      [slot.id]: { ...this.drafts[slot.id], [field]: (event.target as HTMLInputElement).value },
    };
  }
  private save(event: Event, slot: TrainingSlot) {
    const values = formValues(event);
    this.dispatchEvent(new CustomEvent('training-interaction', { bubbles: true }));
    void this.act(async () => {
      const draft = this.drafts[slot.id];
      const request = {
        weight: String(values.weight),
        reps: Number(values.reps),
        effort: String(values.effort),
      };
      const feedback = draft.editing
        ? await trainingSessions.correctWorkSet(
            this.session.id,
            slot.id,
            draft.editing.id,
            request,
            { transport: this.api },
          )
        : await trainingSessions.recordWorkSet(this.session.id, slot.id, request, {
            transport: this.api,
          });
      this.accept(feedback.training_session);
      this.drafts = {
        ...this.drafts,
        [slot.id]: { ...draft, editing: null, weight: feedback.backoff_weight },
      };
      this.feedback = {
        ...this.feedback,
        [slot.id]: `${feedback.new_personal_record ? t('Neue Bestleistung! ', 'New personal record! ') : t('Satz gespeichert. ', 'Set saved. ')}e1RM ${formatNumber(feedback.work_set.e1rm)} ${this.session.unit} · Backoff ${formatNumber(feedback.backoff_weight)} ${this.session.unit}`,
      };
    });
  }
  private edit(slot: TrainingSlot, set: WorkSet) {
    this.drafts = {
      ...this.drafts,
      [slot.id]: { weight: set.weight, reps: String(set.reps), effort: set.effort, editing: set },
    };
    this.updateComplete.then(() =>
      this.querySelector<HTMLInputElement>(`[id="weight-${slot.id}"]`)?.focus(),
    );
  }
  private cancelEdit(slot: TrainingSlot) {
    this.drafts = {
      ...this.drafts,
      [slot.id]: {
        weight: this.guidance[slot.id]?.backoff_weight ?? '',
        reps: String(slot.prescription.reps),
        effort: slot.prescription.target_effort,
        editing: null,
      },
    };
  }
  private exercise(slot: TrainingSlot, index: number) {
    const session = this.session;
    const draft = this.drafts[slot.id];
    if (!draft) return nothing;
    const editable = (!session.ended_at && !slot.skipped) || draft.editing;
    const best = slot.sets.length ? Math.max(...slot.sets.map((s) => Number(s.e1rm))) : null;
    const last = this.guidance[slot.id]?.last_sets;
    return html`<section
      class="training-sheet-exercise ${slot.skipped ? 'is-skipped' : ''}"
      aria-label=${exerciseLabel(slot)}
    >
      <div class="sheet-exercise-heading">
        <span class="row-number">${String(index + 1).padStart(2, '0')}</span>
        <h2>${exerciseLabel(slot)}</h2>
        <span>${categories[slot.category]}</span>
      </div>
      <form
        class="training-sheet-form"
        aria-label=${` ${t('Satz für', 'Set for')} ${exerciseLabel(slot)}`}
        @submit=${(e: Event) => this.save(e, slot)}
      >
        <div class="sheet-field sheet-category">
          <span class="field-label">${t('Kategorie', 'Category')}</span
          ><span>${categories[slot.category]}</span>
        </div>
        <div class="sheet-field sheet-name">
          <span class="field-label">${t('Übung', 'Exercise')}</span
          ><strong
            ><span class="row-number">${String(index + 1).padStart(2, '0')}</span
            >${exerciseLabel(slot)}</strong
          >
        </div>
        <div class="sheet-field">
          <span class="field-label">${t('Sätze', 'Sets')}</span
          ><span class="sets-value"
            >${slot.sets.length}
            <span>/ ${slot.prescription.sets}</span
            >${slot.sets.length >= slot.prescription.sets ? icon('check') : nothing}</span
          >
        </div>
        <label class="sheet-field"
          ><span class="field-label">${t('Wdh.', 'Reps')}</span
          >${editable ? html`<input name="reps" type="number" inputmode="numeric" min="1" max="100" required .value=${live(draft.reps)} @input=${(e: Event) => this.draftInput(slot, 'reps', e)} />` : html`<span>${slot.prescription.reps}</span>`}</label
        >
        <label class="sheet-field"
          ><span class="field-label">${t('Gewicht', 'Weight')} (${session.unit})</span
          >${editable ? html`<input id=${`weight-${slot.id}`} name="weight" type="number" inputmode="decimal" min="0" max="10000" step="0.0001" placeholder="–" required .value=${live(draft.weight)} @input=${(e: Event) => this.draftInput(slot, 'weight', e)} />` : html`<span>${slot.sets.length ? formatNumber(slot.sets.at(-1)!.weight) : '–'}</span>`}</label
        >
        <div class="sheet-field">
          <span class="field-label">${session.effort_scale.toUpperCase()}</span
          ><span>${formatNumber(slot.prescription.target_effort)}</span>
        </div>
        <label class="sheet-field"
          ><span class="field-label">@${session.effort_scale.toUpperCase()}</span
          >${editable ? html`<input name="effort" type="number" inputmode="decimal" min=${session.effort_scale === 'rpe' ? 1 : 0} max=${session.effort_scale === 'rpe' ? 10 : 9} step="0.5" required .value=${live(draft.effort)} @input=${(e: Event) => this.draftInput(slot, 'effort', e)} />` : html`<span>${slot.sets.length ? formatNumber(slot.sets.at(-1)!.effort) : '–'}</span>`}</label
        >
        <div class="sheet-field">
          <span class="field-label">e1RM (${session.unit})</span
          ><span>${best === null ? '–' : formatNumber(best)}</span>
        </div>
        <div class="sheet-field sheet-note">
          <span class="field-label">${t('Notiz', 'Note')}</span
          ><span>${slot.prescription.note || '–'}</span>
          ${editable ? html`<button class="bare-icon desktop-set-save" ?disabled=${this.busy} aria-label=${` ${t('Satz speichern', 'Save set')} · ${exerciseLabel(slot)}`}>${icon('save')}</button>` : nothing}
        </div>
        <div class="sheet-exercise-footer">
          <div class="previous-performance">
            ${icon('history')}<span
              >${last?.length ? `${t('Zuletzt', 'Last time')}: ${last.map((s) => `${formatNumber(s.weight)} × ${s.reps} @ ${formatNumber(s.effort)}`).join(' · ')}` : t('Noch keine passende Vorleistung', 'No previous performance')}<span
                class="rest-label"
              >
                ${t('· Pause', '· Rest')} ${formatNumber(slot.rest_seconds / 60)} min</span
              ></span
            >
          </div>
          <div class="sheet-actions">
            ${draft.editing ? html`<button type="button" class="text-button" @click=${() => this.cancelEdit(slot)}>${t('Abbrechen', 'Cancel')}</button>` : !session.ended_at ? html`<button type="button" class="text-button" ?disabled=${this.busy || slot.sets.length > 0} @click=${() => this.act(async () => this.accept(await trainingSessions.skipTrainingSessionSlot(session.id, slot.id, { skipped: !slot.skipped }, { transport: this.api })))}>${slot.skipped ? t('Wieder aufnehmen', 'Resume') : t('Überspringen', 'Skip')}</button>` : nothing}
            ${editable ? html`<button class="primary" ?disabled=${this.busy}>${icon('check')}${this.busy ? t('Wird gespeichert …', 'Saving…') : draft.editing ? t('Korrektur speichern', 'Save correction') : t('Satz speichern', 'Save set')}</button>` : html`<span class="badge">${slot.skipped ? t('Übersprungen', 'Skipped') : `${slot.sets.length} ${t('Sätze erfasst', 'sets recorded')}`}</span>`}
          </div>
        </div>
      </form>
      ${
        slot.sets.length
          ? html`<details class="recorded-sets">
              <summary>
                ${`${slot.sets.length} ${slot.sets.length === 1 ? t('gespeicherter Satz', 'recorded set') : t('gespeicherte Sätze', 'recorded sets')}`}<span
                  >${slot.sets.map((s) => `${formatNumber(s.weight)} × ${s.reps}`).join(' / ')}</span
                >
              </summary>
              <div>
                ${repeat(
                  slot.sets,
                  (s) => s.id,
                  (s, i) =>
                    html`<div class="recorded-set">
                      <span>${t('Satz', 'Set')} ${i + 1}</span
                      ><strong>${formatNumber(s.weight)} ${session.unit} × ${s.reps}</strong
                      ><span>@ ${formatNumber(s.effort)}</span
                      ><span>e1RM ${formatNumber(s.e1rm)}</span
                      ><button
                        class="text-button"
                        aria-label=${` ${t('Satz korrigieren', 'Edit set')} ${i + 1}`}
                        ?disabled=${this.busy}
                        @click=${() => this.edit(slot, s)}
                      >
                        ${t('Ändern', 'Edit')}
                      </button>
                      <button
                        class="bare-icon"
                        aria-label=${` ${t('Satz löschen', 'Delete set')} ${i + 1}`}
                        ?disabled=${this.busy}
                        @click=${() => {
                          this.deleteSet = { slot, set: s };
                        }}
                      >
                        ${icon('trash')}
                      </button>
                    </div>`,
                )}
              </div>
            </details>`
          : nothing
      }
      ${this.feedback[slot.id] ? html`<p class="notice success sheet-feedback" role="status">${this.feedback[slot.id]}</p>` : nothing}
    </section>`;
  }
  private liveSession() {
    const session = this.session,
      slot = session.slots[this.focusIndex];
    if (!slot) return nothing;
    const draft = this.drafts[slot.id],
      rx = slot.prescription,
      scale = session.effort_scale.toUpperCase(),
      last = this.guidance[slot.id]?.last_sets?.at(-1);
    const input = (
      key: 'weight' | 'reps' | 'effort',
      label: string,
      min: number,
      max: number,
      step: number,
    ) =>
      html`<input
        type="number"
        aria-label=${label}
        name=${key}
        min=${min}
        max=${max}
        step=${step}
        required
        inputmode=${key === 'reps' ? 'numeric' : 'decimal'}
        .value=${live(draft[key] ?? '')}
        @input=${(e: Event) => this.draftInput(slot, key, e)}
      />`;
    return html`<section class="live">
      <div class="live-heading">
        <a
          href=${location.search.includes('demo=1') ? '/?demo=1' : '/'}
          aria-label=${t('Heute', 'Today')}
          >${icon('chevron-down')}</a
        >
        <div>
          <strong>${session.day_name}</strong
          ><small
            ><elapsed-time .session=${session}></elapsed-time> · ${t('Übung', 'Exercise')}
            ${this.focusIndex + 1} ${t('von', 'of')} ${session.slots.length}</small
          >
        </div>
        <button class="pill" @click=${() => (this.confirmFinish = true)}>
          ${t('Beenden', 'Finish')}
        </button>
      </div>
      <div class="step-track">
        ${session.slots.map((_, i) => html`<i class=${i === this.focusIndex ? 'current' : ''}></i>`)}
      </div>
      <h2>${exerciseLabel(slot)}</h2>
      <p>
        ${t('Ziel', 'Target')} ${rx.sets} × ${rx.reps} · ${scale} ${formatNumber(rx.target_effort)}
        · ${t('Pause', 'Rest')}
        ${Math.floor(slot.rest_seconds / 60)}:${String(slot.rest_seconds % 60).padStart(2, '0')}
      </p>
      ${last ? html`<p>${t('Letztes Mal', 'Last time')} ${formatNumber(last.weight)} ${session.unit} × ${last.reps} @ ${formatNumber(last.effort)}</p>` : nothing}
      <div class="set-table">
        <div class="set-line headings">
          <span>${t('Satz', 'Set')}</span><span>${session.unit}</span
          ><span>${t('Wdh', 'Reps')}</span><span>${scale}</span>
        </div>
        ${slot.sets.map((set, i) => html`<div class="set-line"><span>${i + 1}</span><b>${formatNumber(set.weight)}</b><b>${set.reps}</b><b>${formatNumber(set.effort)}</b><button class="set-check done" aria-label=${t('Satz korrigieren', 'Edit set')} @click=${() => this.edit(slot, set)}>${icon('check')}</button></div>`)}
        ${!slot.skipped ? html`<form class="set-line" @submit=${(e: Event) => this.save(e, slot)}><span>${draft.editing ? slot.sets.findIndex((s) => s.id === draft.editing?.id) + 1 : slot.sets.length + 1}</span>${input('weight', session.unit, 0, 10000, 0.0001)}${input('reps', t('Wiederholungen', 'Repetitions'), 1, 100, 1)}${input('effort', scale, scale === 'RPE' ? 1 : 0, scale === 'RPE' ? 10 : 9, 0.5)}<button class="set-check" ?disabled=${this.busy} aria-label=${t('Satz speichern', 'Save set')}>${icon('check')}</button></form>` : nothing}
        ${Array.from({ length: Math.max(0, rx.sets + (this.additionalSets[slot.id] ?? 0) - slot.sets.length - 1) }, (_, i) => html`<div class="set-line muted"><span>${slot.sets.length + 2 + i}</span><span>${draft.weight || '–'}</span><span>${rx.reps}</span><span>${formatNumber(rx.target_effort)}</span><i></i></div>`)}
      </div>
      ${this.feedback[slot.id] ? html`<p class="orange" role="status">${this.feedback[slot.id]}</p>` : nothing}
      ${draft.editing ? html`<button class="pill" @click=${() => this.cancelEdit(slot)}>${t('Abbrechen', 'Cancel')}</button><button class="pill" @click=${() => (this.deleteSet = { slot, set: draft.editing! })}>${t('Löschen', 'Delete')}</button>` : !slot.sets.length ? html`<button class="pill" ?disabled=${this.busy} @click=${() => this.act(async () => this.accept(await trainingSessions.skipTrainingSessionSlot(session.id, slot.id, { skipped: !slot.skipped }, { transport: this.api })))}>${slot.skipped ? t('Wieder aufnehmen', 'Resume') : t('Überspringen', 'Skip')}</button>` : nothing}
      ${!slot.skipped && !draft.editing ? html`<button class="pill extra-set" @click=${() => (this.additionalSets = { ...this.additionalSets, [slot.id]: Math.max(this.additionalSets[slot.id] ?? 0, slot.sets.length + 1 - rx.sets) + 1 })}>+ ${t('Satz', 'Set')}</button>` : nothing}
      ${
        session.slots.length > 1
          ? html` <section class="block">
              <small>${t('Weitere Übungen', 'Other exercises')}</small>${session.slots.map(
                (s, i) =>
                  i === this.focusIndex
                    ? nothing
                    : html`<button
                        class="line"
                        @click=${() => {
                          this.focusIndex = i;
                          window.scrollTo(0, 0);
                        }}
                      >
                        <strong>${exerciseLabel(s)}</strong
                        ><span>${s.prescription.sets} × ${s.prescription.reps}　›</span>
                      </button>`,
              )}
            </section>`
          : nothing
      }
    </section>`;
  }
  render() {
    if (!this.session) return nothing;
    const session = this.session;
    const done = session.slots.reduce((n, s) => n + s.sets.length, 0);
    const target = session.slots.reduce((n, s) => n + s.prescription.sets, 0);
    return html`${this.error ? html`<div class="notice error" role="alert">${this.error}<button @click=${this.refresh}>${t('Erneut laden', 'Reload')}</button></div>` : nothing}${
      session.ended_at
        ? html`<div class="page-heading training-page-heading">
              <div>
                <div class="eyebrow">
                  ${session.plan_title} ${t('· WOCHE', '· WEEK')} ${session.week}
                </div>
                <h1>${session.day_name}</h1>
                <p>
                  ${dateLabel(session.started_at)} · ${done} / ${target}
                  ${t('Sätze erfasst', 'sets recorded')}${session.ended_at ? ` · ${Math.round((session.duration_seconds || 0) / 60)} min` : ''}
                </p>
              </div>
              ${!session.ended_at ? html`<button class="secondary" ?disabled=${this.busy} @click=${() => (this.confirmFinish = true)}>${icon('check')} ${t('Training beenden', 'Finish training')}</button>` : html`<span class="badge accent">${t('Abgeschlossen', 'Completed')}</span>`}
            </div>
            <div class="training-sheet">
              <div class="sheet-column-headings" aria-hidden="true">
                <span>${t('Kategorie', 'Category')}</span><span>${t('Übung', 'Exercise')}</span
                ><span>${t('Sätze', 'Sets')}</span><span>${t('Wdh.', 'Reps')}</span
                ><span>${t('Gewicht', 'Weight')} (${session.unit})</span
                ><span>${session.effort_scale.toUpperCase()}</span
                ><span>@${session.effort_scale.toUpperCase()}</span><span>e1RM</span
                ><span>${t('Notiz', 'Note')}</span>
              </div>
              ${repeat(
                session.slots,
                (s) => s.id,
                (slot, i) => this.exercise(slot, i),
              )}
            </div>
            <p class="training-save-note">
              ${icon('check')}
              ${t('Ein Satz wird erst mit „Satz speichern“ als Leistung erfasst.', 'Select Save set to record your performance.')}
            </p>`
        : this.liveSession()
    }
    ${
      session.ended_at
        ? html`<details class="session-times">
            <summary>${t('Trainingszeiten korrigieren', 'Correct session times')}</summary>
            <form
              class="stack"
              @submit=${(e: Event) => {
                const values = formValues(e);
                void this.act(async () => {
                  const started_at = new Date(String(values.started_at)).toISOString();
                  const ended_at = new Date(String(values.ended_at)).toISOString();
                  this.accept(
                    await trainingSessions.correctTrainingSessionTimes(
                      session.id,
                      { started_at, ended_at },
                      { transport: this.api },
                    ),
                  );
                });
              }}
            >
              <div class="input-grid">
                <label
                  >${t('Beginn', 'Start')}<input
                    type="datetime-local"
                    name="started_at"
                    required
                    .value=${this.localTime(session.started_at)} /></label
                ><label
                  >${t('Ende', 'End')}<input
                    type="datetime-local"
                    name="ended_at"
                    required
                    .value=${this.localTime(session.ended_at)}
                /></label>
              </div>
              <button class="secondary" ?disabled=${this.busy}>
                ${t('Zeiten speichern', 'Save times')}
              </button>
            </form>
          </details>`
        : nothing
    }
    ${
      this.deleteSet
        ? html`<dialog
            class="modal"
            aria-labelledby="delete-set-title"
            @cancel=${() => {
              this.deleteSet = null;
            }}
          >
            <h2 id="delete-set-title">${t('Satz löschen?', 'Delete set?')}</h2>
            <p>
              ${exerciseLabel(this.deleteSet.slot)}: ${formatNumber(this.deleteSet.set.weight)}
              ${session.unit} ×
              ${this.deleteSet.set.reps}${t('. Die Bestleistungen werden neu ausgewertet.', '. Your personal records will be recalculated.')}
            </p>
            <div class="actions">
              <button
                class="secondary"
                autofocus
                @click=${() => {
                  this.deleteSet = null;
                }}
              >
                ${t('Abbrechen', 'Cancel')}</button
              ><button
                class="primary"
                ?disabled=${this.busy}
                @click=${() =>
                  this.act(async () => {
                    const entry = this.deleteSet!;
                    this.accept(
                      await trainingSessions.deleteWorkSet(
                        session.id,
                        entry.slot.id,
                        entry.set.id,
                        { transport: this.api },
                      ),
                    );
                    if (this.drafts[entry.slot.id]?.editing?.id === entry.set.id)
                      this.cancelEdit(entry.slot);
                    this.deleteSet = null;
                  })}
              >
                ${t('Satz löschen', 'Delete set')}
              </button>
            </div>
          </dialog>`
        : nothing
    }
    ${
      this.confirmFinish
        ? html`<dialog
            class="modal"
            aria-labelledby="finish-title"
            @cancel=${() => (this.confirmFinish = false)}
          >
            <h2 id="finish-title">${t('Training abschließen?', 'Finish this session?')}</h2>
            <p>
              ${done}
              ${t('Sätze erfasst. Du kannst die Werte später im Verlauf korrigieren.', 'sets recorded. You can correct these values later in History.')}
            </p>
            <div class="actions">
              <button class="secondary" autofocus @click=${() => (this.confirmFinish = false)}>
                ${t('Weitertrainieren', 'Keep training')}</button
              ><button
                class="primary"
                ?disabled=${this.busy}
                @click=${() =>
                  this.act(async () => {
                    this.accept(
                      await trainingSessions.finishTrainingSession(session.id, {
                        transport: this.api,
                      }),
                    );
                    this.confirmFinish = false;
                  })}
              >
                ${t('Training abschließen', 'Finish session')}
              </button>
            </div>
          </dialog>`
        : nothing
    }`;
  }
  private localTime(value: string) {
    const date = new Date(value);
    return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
  }
}
customElements.define('training-view', TrainingView);
