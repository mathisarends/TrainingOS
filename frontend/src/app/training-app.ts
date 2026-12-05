import { languageControl } from '../shared/language-control';
import { exerciseLabel } from '../shared/exercise-label';
import { language, t } from '../shared/language';
import { todayOverview, plansOverview } from '../features/plans/overview';
import { LitElement, html, nothing, type PropertyValues } from 'lit';
import { ContextConsumer } from '@lit/context';
import { auth, plans as planApi, trainingSessions } from '../api/generated';
import { ApiError } from '../shared/api';
import type { Exercise, NextTraining, Plan, TrainingSession, User } from '../shared/types';
import {
  categories,
  dateLabel,
  empty,
  formatNumber,
  icon,
  statuses,
  today,
  weekdays,
} from '../shared/ui';
import { transportContext, storeContext, navigationContext } from './context';
import { paths, titles, trainingOverviewHref, type Page, type TrainingSelection } from './routing';
import '../features/training/rest-timer';
import '../features/auth/auth-view';
import type { RestTimer } from '../features/training/rest-timer';

export class TrainingApp extends LitElement {
  static properties = {
    page: { attribute: false },
    routeId: { attribute: false },
    trainingSelection: { attribute: false },
    user: { state: true },
    plans: { state: true },
    exercises: { state: true },
    sessions: { state: true },
    next: { state: true },
    session: { state: true },
    loading: { state: true },
    busy: { state: true },
    error: { state: true },
    online: { state: true },
    historyMore: { state: true },
    homeDay: { state: true },
    homeWeek: { state: true },
    selectedPlan: { state: true },
    deleting: { state: true },
    signingOut: { state: true },
  };
  page: Page = 'home';
  routeId = '';
  trainingSelection: TrainingSelection | null = null;
  private user: User | null = null;
  private plans: Plan[] = [];
  private exercises: Exercise[] = [];
  private sessions: TrainingSession[] = [];
  private next: NextTraining | null = null;
  private session: TrainingSession | null = null;
  private loading = true;
  private busy = false;
  private error = '';
  private online = navigator.onLine;
  private historyMore = false;
  private homeDay = '';
  private homeWeek = 0;
  private selectedPlan = '';
  private deleting: Plan | null = null;
  private signingOut = false;
  private sessionRequest = 0;
  private userRevision = 0;
  private refreshPending = false;
  private refreshing?: Promise<void>;
  private readonly demo = new URLSearchParams(location.search).get('demo') === '1';
  private readonly transport = new ContextConsumer(this, { context: transportContext });
  private readonly store = new ContextConsumer(this, { context: storeContext });
  private readonly navigation = new ContextConsumer(this, { context: navigationContext });
  private get api() {
    return this.transport.value!;
  }
  private readonly onNetwork = () => {
    this.online = navigator.onLine;
  };
  private get runningSession() {
    return this.session && !this.session.ended_at
      ? this.session
      : this.sessions.find((s) => !s.ended_at);
  }
  private get plan() {
    if (this.trainingSelection) return this.plans.find((p) => p.id === this.selectedPlan);
    return (
      this.plans.find((p) => p.id === this.selectedPlan) ??
      this.plans.find((p) => p.id === this.next?.plan_id) ??
      this.plans.find((p) => p.status === 'active') ??
      this.plans[0]
    );
  }

  createRenderRoot() {
    return this;
  }
  connectedCallback() {
    super.connectedCallback();
    window.addEventListener('online', this.onNetwork);
    window.addEventListener('offline', this.onNetwork);
    void this.load();
  }
  disconnectedCallback() {
    super.disconnectedCallback();
    window.removeEventListener('online', this.onNetwork);
    window.removeEventListener('offline', this.onNetwork);
  }
  protected willUpdate(changes: PropertyValues) {
    if (!changes.has('trainingSelection')) return;
    if (this.trainingSelection) {
      this.selectedPlan = this.trainingSelection.planId;
      this.homeDay = this.trainingSelection.dayId;
      this.homeWeek = this.trainingSelection.week;
    } else if (changes.get('trainingSelection')) {
      this.selectedPlan = '';
      this.homeDay = '';
      this.homeWeek = 0;
    }
  }
  protected updated(changes: PropertyValues) {
    if (changes.has('page')) this.error = '';
    if ((changes.has('routeId') || changes.has('page')) && this.user && !this.loading)
      void this.restoreSessionRoute();
    const dialog = this.querySelector<HTMLDialogElement>('#delete-plan');
    if (this.deleting && dialog && !dialog.open) dialog.showModal();
  }
  private href(page: Page, id = '') {
    return paths[page] + (id ? `/${encodeURIComponent(id)}` : '') + (this.demo ? '?demo=1' : '');
  }
  private navigate(page: Page, id = '') {
    void this.navigation.value!.navigate(paths[page] + (id ? `/${encodeURIComponent(id)}` : ''));
  }
  private async load() {
    this.loading = true;
    this.error = '';
    try {
      this.user = await this.store.value!.user();
      await this.refresh();
      await this.restoreSessionRoute();
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) {
        this.user = null;
        this.store.value!.clear();
        if (this.page !== 'login' && this.page !== 'register') this.navigate('login');
      } else this.error = (e as Error).message;
    } finally {
      this.loading = false;
    }
  }
  private async refresh() {
    if (this.refreshing) {
      this.refreshPending = true;
      return this.refreshing;
    }
    this.refreshing = (async () => {
      do {
        this.refreshPending = false;
        await this.loadDashboard();
      } while (this.refreshPending);
    })();
    try {
      await this.refreshing;
    } finally {
      this.refreshing = undefined;
    }
  }
  private async loadDashboard() {
    const revision = this.userRevision;
    const userId = this.user?.id;
    const state = await this.store.value!.dashboard();
    if (!this.user || this.user.id !== userId || revision !== this.userRevision) return;
    this.plans = state.plans;
    this.exercises = state.exercises;
    this.sessions = state.sessions;
    this.next = state.next;
    this.historyMore = false;
    if (
      state.next.running_training_session_id &&
      (!this.routeId || this.routeId === state.next.running_training_session_id)
    ) {
      const session = await trainingSessions.getTrainingSession(
        state.next.running_training_session_id,
        { transport: this.api },
      );
      if (this.user && revision === this.userRevision) this.session = session;
    }
  }
  private async restoreSessionRoute() {
    if (this.page === 'training' && this.routeId && this.session?.id !== this.routeId) {
      const requestedId = this.routeId,
        request = ++this.sessionRequest;
      try {
        const session = await trainingSessions.getTrainingSession(requestedId, {
          transport: this.api,
        });
        if (
          this.page === 'training' &&
          this.routeId === requestedId &&
          request === this.sessionRequest
        )
          this.session = session;
      } catch (e) {
        if (request !== this.sessionRequest || this.routeId !== requestedId) return;
        if (this.demo && e instanceof ApiError && e.status === 404) this.navigate('training');
        else this.error = (e as Error).message;
      }
    }
  }
  private async act(action: () => Promise<void>) {
    if (this.busy) return;
    this.busy = true;
    this.error = '';
    try {
      await action();
    } catch (e) {
      this.error = (e as Error).message;
      if (e instanceof ApiError && e.status === 401) {
        this.user = null;
        this.session = null;
        this.plans = [];
        this.sessions = [];
        this.exercises = [];
        this.next = null;
        this.store.value!.clear();
      }
    } finally {
      this.busy = false;
    }
  }
  private start(body?: { plan_id: string; day_id: string; week: number }) {
    void this.act(async () => {
      if (this.next?.running_training_session_id)
        this.session = await trainingSessions.getTrainingSession(
          this.next.running_training_session_id,
          { transport: this.api },
        );
      else if (body)
        this.session = await trainingSessions.startTrainingSession(body, { transport: this.api });
      else return;
      await this.refresh();
      this.navigate('training', this.session.id);
    });
  }
  private onSession(event: CustomEvent<TrainingSession>) {
    this.session = event.detail;
    this.sessions = [event.detail, ...this.sessions.filter((s) => s.id !== event.detail.id)];
    void this.act(async () => {
      this.next = await planApi.getNextTraining({ transport: this.api });
    });
  }
  private onTimerSession(event: CustomEvent<TrainingSession>) {
    this.sessions = this.sessions.map((s) => (s.id === event.detail.id ? event.detail : s));
    if (this.session?.id === event.detail.id) this.session = event.detail;
  }
  private clearUserState() {
    ++this.userRevision;
    ++this.sessionRequest;
    this.refreshPending = false;
    this.store.value!.clear();
    this.user = null;
    this.session = null;
    this.plans = [];
    this.sessions = [];
    this.exercises = [];
    this.next = null;
    this.deleting = null;
    this.selectedPlan = '';
    this.homeDay = '';
    this.homeWeek = 0;
    this.historyMore = false;
  }
  private async logout() {
    if (this.signingOut) return;
    this.signingOut = true;
    this.error = '';
    try {
      if (this.demo) {
        this.clearUserState();
        location.replace('/login');
        return;
      }
      try {
        await auth.logoutUser({ transport: this.api });
      } catch (error) {
        // An expired session is already signed out; other failures need explicit retry.
        if (!(error instanceof ApiError && error.status === 401)) throw error;
      }
      this.clearUserState();
      this.navigate('login');
    } catch {
      this.error = t(
        'Abmelden fehlgeschlagen. Bitte prüfe die Verbindung und versuche es erneut.',
        'Could not sign out. Check your connection and try again.',
      );
    } finally {
      this.signingOut = false;
    }
  }
  private currentWeek(plan: Plan) {
    const days = (Date.parse(today()) - Date.parse(plan.start_date)) / 86400000;
    return Math.max(1, Math.min(plan.weeks, Math.floor(days / 7) + 1));
  }
  private home() {
    const plan = this.plans.find((p) => p.status === 'active');
    if (!plan || !this.next)
      return html`<section class="block">
        <p>${t('Kein aktiver Trainingsplan.', 'No active training plan.')}</p>
        <a class="primary wide" href=${this.href('plans', this.plans.length ? '' : 'new')}
          >${t('Trainingsplan wählen', 'Choose training plan')}</a
        >
      </section>`;
    const week = this.next.week ?? this.currentWeek(plan);
    const id = plan.days.some((d) => d.id === this.homeDay)
      ? this.homeDay
      : (this.next.day_id ?? '');
    const recorded = this.sessions.find(
      (s) => s.plan_id === plan.id && s.day_id === id && s.week === week && s.ended_at,
    );
    if (this.runningSession && !id)
      return html`<a class="primary wide" href=${this.href('training', this.runningSession.id)}
        >${t('Training fortsetzen', 'Resume training')}</a
      >`;
    return todayOverview(
      plan,
      this.next,
      this.sessions,
      week,
      id,
      (d) => (this.homeDay = d),
      () =>
        recorded && !this.runningSession
          ? this.navigate('training', recorded.id)
          : this.start({ plan_id: plan.id, day_id: id, week }),
      !!this.runningSession,
      this.busy,
    );
  }
  private selectTrainingOverview(planId: string, dayId: string, week: number) {
    void this.navigation.value!.navigate(trainingOverviewHref({ planId, dayId, week }));
  }
  private trainingOverview() {
    const plan = this.plan;
    const explicit = this.trainingSelection !== null;
    const day = explicit
      ? plan?.days.find((d) => d.id === this.homeDay)
      : (plan?.days.find((d) => d.id === (this.homeDay || this.next?.day_id)) ?? plan?.days[0]);
    const week = explicit
      ? this.homeWeek
      : Math.min(this.homeWeek || this.next?.week || 1, plan?.weeks ?? 1);
    const running = !!this.runningSession;
    if (explicit && (!plan || !day || !Number.isInteger(week) || week < 1 || week > plan.weeks)) {
      const recorded = this.sessions.find(
        (s) =>
          s.plan_id === this.selectedPlan && s.day_id === this.homeDay && s.week === this.homeWeek,
      );
      return html`${empty(t('Trainingstag nicht verfügbar', 'Training day unavailable'), t('Der verlinkte Trainingstag ist in diesem Plan nicht mehr verfügbar.', 'The linked training day is no longer available in this plan.'))}
        <div class="actions">
          <a class="secondary" href=${this.href('history')}
            >${t('Zurück zu den Logs', 'Back to history')}</a
          >
          ${recorded ? html`<a class="secondary" href=${this.href('training', recorded.id)}>${t('Gespeichertes Training ansehen', 'View recorded session')}</a>` : nothing}
        </div>`;
    }
    if (!plan || !day)
      return html`${empty(t('Noch kein Trainingsplan', 'No plan yet'), t('Erstelle zuerst deinen Trainingsplan.', 'Create a training plan first.'))}<a
          class="secondary"
          href=${this.href('plans')}
          >${t('Plan erstellen', 'Create plan')}</a
        >`;
    const valid =
      day.slots.length > 0 && day.slots.every((s) => s.prescriptions.some((p) => p.week === week));
    const recorded = this.sessions.find(
      (s) => s.plan_id === plan.id && s.day_id === day.id && s.week === week,
    );
    return html`<div class="training-context">
        <div class="training-context-title">
          <p class="eyebrow">${plan.title}</p>
          <h1>
            ${day.name}<span>
              ${t('· Woche', '· Week')} ${week} ${t('von', 'of')} ${plan.weeks}</span
            >
          </h1>
        </div>
        <div class="actions">
          <a
            class="secondary overview-edit"
            href=${this.href('plans', plan.id)}
            aria-label=${t('Plan bearbeiten', 'Edit plan')}
            >${icon('edit')}<span>${t('Bearbeiten', 'Edit')}</span></a
          ><button
            class="primary overview-start"
            ?disabled=${this.busy || (!recorded && !valid && !running)}
            @click=${() => (recorded ? this.navigate('training', recorded.id) : this.start({ plan_id: plan.id, day_id: day.id, week }))}
          >
            ${icon('play')}${recorded ? t('Training ansehen', 'View session') : running ? t('Training fortsetzen', 'Resume training') : t('Training starten', 'Start training')}
          </button>
        </div>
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
                aria-label=${`${weekdays[d.weekday]} · ${d.name}`}
                aria-pressed=${d.id === day.id}
                @click=${() => {
                  this.selectTrainingOverview(plan.id, d.id, week);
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
            ?disabled=${week <= 1}
            @click=${() => {
              this.selectTrainingOverview(plan.id, day.id, week - 1);
            }}
          >
            ${icon('chevron-left')}
          </button>
          <span><strong>W${week}</strong> / ${plan.weeks}</span>
          <button
            class="bare-icon"
            aria-label=${t('Nächste Woche', 'Next week')}
            ?disabled=${week >= plan.weeks}
            @click=${() => {
              this.selectTrainingOverview(plan.id, day.id, week + 1);
            }}
          >
            ${icon('chevron-right')}
          </button>
        </div>
      </div>
      <div class="training-sheet preview-sheet">
        <div class="sheet-column-headings">
          <span>${t('Kategorie', 'Category')}</span><span>${t('Übung', 'Exercise')}</span
          ><span>${t('Sätze', 'Sets')}</span><span>${t('Wdh.', 'Reps')}</span
          ><span>${t('Gewicht', 'Weight')}</span
          ><span>${this.user!.effort_scale.toUpperCase()}</span
          ><span>@${this.user!.effort_scale.toUpperCase()}</span><span>e1RM</span
          ><span>${t('Notiz', 'Note')}</span>
        </div>
        ${day.slots.map((slot, index) => {
          const rx = slot.prescriptions.find((p) => p.week === week);
          return html`<section class="training-sheet-exercise">
            <div class="sheet-exercise-heading">
              <span class="row-number">${String(index + 1).padStart(2, '0')}</span>
              <h2>${exerciseLabel(slot)}</h2>
              <span>${categories[slot.category]}</span>
            </div>
            <div class="training-sheet-form">
              ${[categories[slot.category], exerciseLabel(slot), rx?.sets ?? '–', rx?.reps ?? '–', '–', rx ? formatNumber(rx.target_effort) : '–', '–', '–', rx?.note || '–'].map((value, i) => html`<div class="sheet-field ${i === 0 ? 'sheet-category' : i === 1 ? 'sheet-name' : i === 8 ? 'sheet-note' : ''} ${value === '–' ? 'empty-value' : ''}"><span class="field-label">${[t('Kategorie', 'Category'), t('Übung', 'Exercise'), t('Sätze', 'Sets'), t('Wdh.', 'Reps'), `${t('Gewicht', 'Weight')} (${this.user!.unit})`, this.user!.effort_scale.toUpperCase(), `@${this.user!.effort_scale.toUpperCase()}`, 'e1RM', t('Notiz', 'Note')][i]}</span><span>${value}</span></div>`)}
              <div class="sheet-field preview-rest">
                <span class="field-label">${t('Pause', 'Rest')}</span
                ><span
                  >${Math.floor(slot.rest_seconds / 60)}:${String(slot.rest_seconds % 60).padStart(2, '0')}</span
                >
              </div>
            </div>
          </section>`;
        })}
      </div>
      ${!valid ? html`<p class="muted training-save-note">${t('Ergänze die Wochenvorgaben im Plan, bevor du das Training startest.', 'Add weekly targets to the plan before starting.')}</p>` : nothing} `;
  }
  private login() {
    return html`<auth-view
      .api=${this.api}
      .mode=${this.page === 'register' ? 'register' : 'login'}
      .demo=${this.demo}
      .connectionError=${this.error}
      @authenticated=${(event: CustomEvent<User>) => {
        this.store.value!.clear();
        this.user = event.detail;
        this.navigate('home');
        void this.act(() => this.refresh());
      }}
    ></auth-view>`;
  }
  private planSaved(event: CustomEvent<Plan>) {
    const p = event.detail;
    this.plans = [...this.plans.filter((item) => item.id !== p.id), p];
    this.navigate('plans', p.id);
    void this.act(() => this.refresh());
  }
  private content() {
    if (this.loading)
      return html`<div class="empty loading" role="status">
        <span class="loader"></span>
        <p>${t('Wird geladen …', 'Loading…')}</p>
      </div>`;
    if (!this.user || this.page === 'login' || this.page === 'register') return this.login();
    switch (this.page) {
      case 'home':
        return this.home();
      case 'planEdit':
      case 'plans':
        if (!this.routeId)
          return html`${plansOverview(
              this.plans,
              this.sessions,
              (id) => this.href('plans', id),
              (p) => this.currentWeek(p),
            )}
            <details class="template-import">
              <summary>${t('Vorlage per Code importieren', 'Import template by code')}</summary>
              <form
                class="stack"
                @submit=${(event: Event) => {
                  event.preventDefault();
                  const v = new FormData(event.currentTarget as HTMLFormElement);
                  void this.act(async () => {
                    const p = await planApi.importPlanTemplate(
                      String(v.get('code')).trim(),
                      { title: String(v.get('title')), start_date: String(v.get('start')) },
                      { transport: this.api },
                    );
                    this.plans = [...this.plans, p];
                    this.navigate('plans', p.id);
                    await this.refresh();
                  });
                }}
              >
                <label>Code<input name="code" required /></label
                ><label>Name<input name="title" maxlength="200" required /></label
                ><label>Start<input name="start" type="date" .value=${today()} required /></label
                ><button class="primary" ?disabled=${this.busy}>
                  ${t('Importieren', 'Import')}
                </button>
              </form>
            </details>`;
        if (this.routeId === 'new')
          return html`<plan-wizard
            .api=${this.api}
            .active=${this.plans.find((p) => p.status === 'active')}
            .exercises=${this.exercises}
            @cancel-plan=${() => this.navigate('plans')}
            @plan-saved=${this.planSaved}
          ></plan-wizard>`;
        const selected = this.plans.find((p) => p.id === this.routeId);
        if (!selected)
          return empty(
            t('Plan nicht gefunden', 'Plan not found'),
            t('Öffne einen vorhandenen Trainingsplan.', 'Open an existing plan.'),
          );
        if (this.page !== 'planEdit')
          return html`<plan-detail
            .plan=${selected}
            .api=${this.api}
            .sessions=${this.sessions}
            .nextDay=${this.next?.day_id ?? ''}
            @plan-saved=${this.planSaved}
          ></plan-detail>`;
        return html`<plans-view
          .api=${this.api}
          .plans=${this.plans}
          .exercises=${this.exercises}
          .user=${this.user}
          .selected=${this.routeId}
          @plan-deleted=${() => {
            this.navigate('plans');
            void this.act(() => this.refresh());
          }}
          @plan-selected=${(e: CustomEvent<string>) => this.navigate('plans', e.detail)}
          @plans-changed=${() => {
            void this.refresh().catch((e: Error) => {
              this.error = e.message;
            });
          }}
          @start-training=${(e: CustomEvent<{ plan_id: string; day_id: string; week: number }>) => this.start(e.detail)}
        ></plans-view>`;
      case 'catalog':
        return html`<catalog-view
          .user=${this.user}
          .api=${this.api}
          .exercises=${this.exercises}
          @catalog-changed=${() => {
            void this.refresh().catch((e: Error) => {
              this.error = e.message;
            });
          }}
        ></catalog-view>`;
      case 'account':
      case 'data':
        return html`<label class="language-choice"
            >${t('Sprache', 'Language')}${languageControl()}</label
          ><profile-view
            .user=${this.user}
            .api=${this.api}
            .demo=${this.demo}
            .signingOut=${this.signingOut}
            @logout=${this.logout}
            @account-deleted=${() => {
              this.clearUserState();
              location.replace('/login');
            }}
          ></profile-view>`;
      case 'settings':
        return html`<account-view
          .api=${this.api}
          .user=${this.user}
          .demo=${this.demo}
          @user-changed=${(e: CustomEvent<User>) => {
            this.user = e.detail;
            this.store.value!.clear();
            void this.act(() => this.refresh());
          }}
        ></account-view>`;
      case 'statistics':
        return html`<statistics-view .api=${this.api}></statistics-view>`;
      case 'records':
        return html`<records-view .api=${this.api} .user=${this.user}></records-view>`;
      case 'history':
        return html`<history-view
          .plan=${this.plans.find((p) => p.status === 'active')}
          .api=${this.api}
          .sessions=${this.sessions}
          .more=${this.historyMore}
          .demo=${this.demo}
        ></history-view>`;
      case 'training':
        return this.routeId && this.session?.id === this.routeId
          ? html`<training-view
              .api=${this.api}
              .session=${this.session}
              @session-changed=${this.onSession}
              @training-interaction=${() => {
                void this.querySelector<RestTimer>('rest-timer')?.enable();
              }}
            ></training-view>`
          : this.trainingOverview();
    }
  }
  render() {
    if (this.loading && !this.user)
      return html`<div class="auth-layout">
        <main class="auth-main">
          <div class="empty loading" role="status">
            <span class="loader"></span>
            <p>${t('Wird geladen …', 'Loading…')}</p>
          </div>
        </main>
      </div>`;
    if (!this.loading && (!this.user || this.page === 'login' || this.page === 'register'))
      return this.login();
    const nav = [
      { page: 'home', label: t('Heute', 'Today'), icon: 'home' },
      { page: 'plans', label: t('Plan', 'Plan'), icon: 'dumbbell' },
      { page: 'history', label: t('Verlauf', 'History'), icon: 'plans' },
      { page: 'statistics', label: t('Statistik', 'Statistics'), icon: 'bars' },
    ] as const;
    const heading =
      this.page === 'plans'
        ? t('Pläne', 'Plans')
        : (nav.find((n) => n.page === this.page)?.label ?? titles[this.page]);
    return html`<a class="skip-link" href="#main-content"
        >${t('Zum Inhalt springen', 'Skip to content')}</a
      >
      <div class="app-shell page-${this.page} ${this.runningSession ? 'has-rest-dock' : ''}">
        <header class="topbar">
          <div>
            ${this.page === 'home' ? html`<small>${new Date().toLocaleDateString(language(), { weekday: 'long', day: 'numeric', month: 'long' })}</small>` : nothing}
            <h1>${heading}</h1>
          </div>
          ${this.page === 'plans' ? html`<a class="round-control" href=${this.href('plans', 'new')} aria-label=${t('Neuer Plan', 'New plan')}>${icon('plus')}</a>` : this.page === 'home' ? html`<a class="round-control" href=${this.href('account')} aria-label=${t('Konto', 'Account')}>${icon('user')}</a>` : nothing}
        </header>
        <main id="main-content" tabindex="-1">
          ${!this.online ? html`<div class="notice error" role="alert">${t('Du bist offline. Zum Speichern brauchst du eine Verbindung.', 'You are offline. Connect to save your changes.')}</div>` : nothing}${this.error ? html`<div class="notice error" role="alert">${this.error}<button class="text-button" @click=${this.load}>${t('Erneut laden', 'Reload')}</button></div>` : nothing}${this.content()}
        </main>
        <nav class="mobile-nav" aria-label=${t('Hauptnavigation', 'Main navigation')}>
          ${nav.map((n) => {
            const active =
              n.page === this.page ||
              (n.page === 'plans' && this.page === 'planEdit') ||
              (n.page === 'home' && this.page === 'training');
            return html`<a
              href=${this.href(n.page)}
              class=${active ? 'active' : ''}
              aria-current=${active ? 'page' : nothing}
              >${icon(n.icon)}<span>${n.label}</span></a
            >`;
          })}
        </nav>
        ${this.user && this.runningSession ? html`<rest-timer .api=${this.api} .session=${this.runningSession} @timer-session-changed=${this.onTimerSession}></rest-timer>` : nothing}
      </div>`;
  }
}
customElements.define('training-app', TrainingApp);
