import { exerciseLabel } from '../../shared/exercise-label';
import { t } from '../../shared/language';
import { trainingSessions } from '../../api/generated';
import { LitElement, html, nothing } from 'lit';
import type { TrainingSession, Transport } from '../../shared/types';
import { icon } from '../../shared/ui';
import { RestClock, clockLabel, TrainingDevice } from './timer';

export class RestTimer extends LitElement {
  static properties = {
    api: { attribute: false },
    session: { attribute: false },
    remaining: { state: true },
    expanded: { state: true },
    busy: { state: true },
    wake: { state: true },
    error: { state: true },
  };
  api!: Transport;
  session!: TrainingSession;
  private remaining = 0;
  private expanded = false;
  private busy = false;
  private wake = false;
  private error = '';
  private clock = new RestClock();
  private device = new TrainingDevice();
  private interval?: ReturnType<typeof setInterval>;
  private visible = () => {
    if (document.visibilityState === 'visible') void this.refresh();
  };
  createRenderRoot() {
    return this;
  }
  connectedCallback() {
    super.connectedCallback();
    document.addEventListener('visibilitychange', this.visible);
    this.interval = setInterval(() => {
      const next = this.clock.remaining();
      if (this.remaining > 0 && next === 0) this.device.signal();
      this.remaining = next;
    }, 500);
  }
  disconnectedCallback() {
    super.disconnectedCallback();
    clearInterval(this.interval);
    this.device.dispose();
    document.removeEventListener('visibilitychange', this.visible);
  }
  protected willUpdate(changes: Map<string, unknown>) {
    if (changes.has('session') && this.session) {
      this.clock.sync(this.session);
      this.remaining = this.clock.remaining();
    }
  }
  async enable() {
    this.wake = await this.device.enable();
  }
  private async refresh() {
    if (this.busy || !this.session) return;
    try {
      this.accept(
        await trainingSessions.getTrainingSession(this.session.id, { transport: this.api }),
      );
    } catch (e) {
      this.error = (e as Error).message;
    }
  }
  private accept(session: TrainingSession) {
    this.session = session;
    this.dispatchEvent(
      new CustomEvent('timer-session-changed', { detail: session, bubbles: true }),
    );
  }
  private async adjust(delta_seconds: number | null) {
    if (this.busy) return;
    this.busy = true;
    this.error = '';
    try {
      this.accept(
        await trainingSessions.adjustRestTimer(
          this.session.id,
          { delta_seconds },
          { transport: this.api },
        ),
      );
    } catch (e) {
      this.error = (e as Error).message;
    } finally {
      this.busy = false;
    }
  }
  render() {
    if (!this.session || this.session.ended_at) return nothing;
    const recent = this.session.slots
      .filter((s) => s.sets.length)
      .sort(
        (a, b) => Date.parse(b.sets.at(-1)!.recorded_at) - Date.parse(a.sets.at(-1)!.recorded_at),
      )[0];
    const progress = Math.min(
      100,
      (this.remaining / Math.max(1, recent?.rest_seconds || 180)) * 100,
    );
    return html`<aside
      class="rest-dock ${this.expanded ? 'expanded' : ''}"
      aria-label=${t('Pausentimer', 'Rest timer')}
    >
      ${
        this.expanded
          ? html`<div class="rest-dock-controls">
              <div class="rest-dock-title">
                <strong
                  >${recent ? exerciseLabel(recent) : this.session.day_name} ·
                  ${t('Pause', 'Rest')}</strong
                ><button
                  class="icon-button"
                  aria-label=${t('Timer zuklappen', 'Collapse timer')}
                  @click=${() => (this.expanded = false)}
                >
                  ${icon('close')}
                </button>
              </div>
              <div class="rest-large-time">${clockLabel(this.remaining)}</div>
              <div class="rest-adjustments">
                <button
                  class="secondary"
                  ?disabled=${this.busy || !this.remaining}
                  @click=${() => this.adjust(-30)}
                >
                  −30 s</button
                ><button
                  class="secondary"
                  ?disabled=${this.busy || !this.remaining}
                  @click=${() => this.adjust(30)}
                >
                  +30 s</button
                ><button
                  class="primary"
                  ?disabled=${this.busy || !this.remaining}
                  @click=${() => this.adjust(null)}
                >
                  ${t('Überspringen', 'Skip')}
                </button>
              </div>
              <button class="text-button" @click=${this.enable}>
                ${this.wake ? t('Bildschirm bleibt an', 'Keep screen on') : t('Bildschirm & Tonsignal aktivieren', 'Enable screen and audio cues')}
              </button>
              <p>
                ${t('Signale bei gesperrtem Bildschirm sind browserabhängig.', 'Alerts while the screen is locked depend on your browser.')}
              </p>
              ${this.error ? html`<p class="notice error" role="alert">${this.error}</p>` : nothing}
            </div>`
          : nothing
      }
      <div class="timer-inline">
        <button
          class="timer-toggle"
          aria-expanded=${this.expanded}
          aria-label=${t('Pausentimer öffnen oder schließen', 'Toggle rest timer')}
          @click=${() => {
            this.expanded = !this.expanded;
            void this.enable();
          }}
        >
          <strong role="timer">${clockLabel(this.remaining)}</strong>
          <small>${t('Pause', 'Rest')}</small>
        </button>
        <button ?disabled=${this.busy || !this.remaining} @click=${() => this.adjust(-30)}>
          −30</button
        ><button ?disabled=${this.busy || !this.remaining} @click=${() => this.adjust(30)}>
          +30</button
        ><button
          class="primary"
          ?disabled=${this.busy || !this.remaining}
          @click=${() => this.adjust(null)}
        >
          ${t('Weiter', 'Continue')}
        </button>
      </div>
      ${!this.expanded && this.error ? html`<p role="alert">${this.error}</p>` : nothing}
      <div class="rest-dock-track"><span style=${`width:${progress}%`}></span></div>
    </aside>`;
  }
}
customElements.define('rest-timer', RestTimer);
