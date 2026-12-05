import { t } from '../../shared/language';
import { LitElement, html, nothing } from 'lit';
import { users } from '../../api/generated';
import type { Transport, User } from '../../shared/types';
import { formValues } from '../../shared/ui';
import { accountNavigation } from './account-navigation';

export class AccountView extends LitElement {
  static properties = {
    api: { attribute: false },
    user: { attribute: false },
    demo: { type: Boolean },
    busy: { state: true },
    error: { state: true },
    message: { state: true },
  };
  api!: Transport;
  user!: User;
  demo = false;
  private busy = false;
  private error = '';
  private message = '';
  createRenderRoot() {
    return this;
  }
  private async save(e: Event) {
    const v = formValues(e);
    if (this.busy) return;
    this.busy = true;
    this.error = '';
    this.message = '';
    try {
      this.user = await users.configureUser(
        {
          unit: v.unit as 'kg' | 'lb',
          effort_scale: v.effort_scale as 'rpe' | 'rir',
          rounding_step: String(v.rounding_step),
          timezone: String(v.timezone),
        },
        { transport: this.api },
      );
      this.dispatchEvent(new CustomEvent('user-changed', { detail: this.user, bubbles: true }));
      this.message = t('Einstellungen gespeichert.', 'Settings saved.');
    } catch (e) {
      this.error = (e as Error).message;
    } finally {
      this.busy = false;
    }
  }
  render() {
    return html`<div class="settings-wrapper">
      ${accountNavigation('settings', this.demo)}
      ${this.error ? html`<div class="notice error" role="alert">${this.error}</div>` : nothing}
      ${this.message ? html`<div class="notice success" role="status">${this.message}</div>` : nothing}
      <form class="stack" @submit=${this.save}>
        <section class="settings-section" aria-labelledby="training-preferences-title">
          <div class="settings-section-heading">
            <h2 id="training-preferences-title">Training</h2>
          </div>
          <label class="settings-row"
            ><span class="settings-row-copy"
              ><strong>${t('Gewichtseinheit', 'Weight unit')}</strong
              ><small
                >${t('Gewichte für dein Training und deine Empfehlungen.', 'Weight unit for training and recommendations.')}</small
              ></span
            >
            <training-select
              ><select
                aria-label=${t('Gewichtseinheit', 'Weight unit')}
                name="unit"
                ?disabled=${this.busy}
              >
                <option value="kg" ?selected=${this.user.unit === 'kg'}>
                  ${t('Kilogramm (kg)', 'Kilograms (kg)')}
                </option>
                <option value="lb" ?selected=${this.user.unit === 'lb'}>
                  ${t('Pfund (lb)', 'Pounds (lb)')}
                </option>
              </select></training-select
            >
          </label>
          <label class="settings-row"
            ><span class="settings-row-copy"
              ><strong>${t('Anstrengungsskala', 'Effort scale')}</strong
              ><small
                >${t('RPE 8 entspricht zwei Wiederholungen in Reserve (RIR 2).', 'RPE 8 corresponds to two repetitions in reserve (RIR 2).')}</small
              ></span
            >
            <training-select
              ><select
                aria-label=${t('Anstrengungsskala', 'Effort scale')}
                name="effort_scale"
                ?disabled=${this.busy}
              >
                <option value="rpe" ?selected=${this.user.effort_scale === 'rpe'}>
                  ${t('RPE · Anstrengung', 'RPE · Perceived exertion')}
                </option>
                <option value="rir" ?selected=${this.user.effort_scale === 'rir'}>
                  ${t('RIR · Wiederholungen in Reserve', 'RIR · Repetitions in reserve')}
                </option>
              </select></training-select
            >
          </label>
          <label class="settings-row"
            ><span class="settings-row-copy"
              ><strong>${t('Rundungsschritt', 'Rounding increment')}</strong
              ><small
                >${t('Schrittweite für Gewichtsempfehlungen in der gewählten Einheit.', 'Round suggested weights to this increment.')}</small
              ></span
            >
            <input
              aria-label=${t('Rundungsschritt', 'Rounding increment')}
              type="number"
              name="rounding_step"
              min="0.01"
              max="100"
              step="0.01"
              required
              ?disabled=${this.busy}
              .value=${this.user.rounding_step}
            />
          </label>
        </section>
        <section class="settings-section" aria-labelledby="regional-preferences-title">
          <div class="settings-section-heading">
            <h2 id="regional-preferences-title">Region</h2>
          </div>
          <label class="settings-row"
            ><span class="settings-row-copy"
              ><strong>${t('Zeitzone', 'Time zone')}</strong
              ><small
                >${t('Ordnet deine Trainings dem richtigen Kalendertag zu.', 'Assigns each session to its local calendar day.')}</small
              ></span
            >
            <input
              aria-label=${t('Zeitzone', 'Time zone')}
              name="timezone"
              required
              maxlength="100"
              ?disabled=${this.busy}
              .value=${this.user.timezone}
            />
          </label>
        </section>
        <div class="settings-actions">
          <p>
            ${t('Gespeicherte Trainingswerte bleiben erhalten.', 'Your recorded sessions are preserved.')}
          </p>
          <button class="primary" ?disabled=${this.busy}>
            ${this.busy ? t('Wird gespeichert …', 'Saving…') : t('Einstellungen speichern', 'Save settings')}
          </button>
        </div>
      </form>
    </div>`;
  }
}
customElements.define('account-view', AccountView);
