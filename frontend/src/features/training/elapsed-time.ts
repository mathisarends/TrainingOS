import { LitElement, html } from 'lit';
import type { TrainingSession } from '../../shared/types';
import { responseTime } from '../../shared/response-time';
import { clockLabel } from './timer';
export class ElapsedTime extends LitElement {
  static properties = { session: { attribute: false } };
  session!: TrainingSession;
  private tick?: ReturnType<typeof setInterval>;
  createRenderRoot() {
    return this;
  }
  connectedCallback() {
    super.connectedCallback();
    this.tick = setInterval(() => this.requestUpdate(), 1000);
  }
  disconnectedCallback() {
    clearInterval(this.tick);
    super.disconnectedCallback();
  }
  render() {
    if (!this.session) return;
    const receipt = responseTime(this.session);
    const now =
      receipt === undefined
        ? Date.now()
        : Date.parse(this.session.server_now) + performance.now() - receipt;
    return html`<time
      >${clockLabel(Math.max(0, Math.floor((now - Date.parse(this.session.started_at)) / 1000)))}</time
    >`;
  }
}
customElements.define('elapsed-time', ElapsedTime);
