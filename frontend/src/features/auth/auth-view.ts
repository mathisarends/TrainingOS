import { languageControl } from '../../shared/language-control';
import { t } from '../../shared/language';
import { LitElement, html, nothing } from 'lit';
import { auth } from '../../api/generated';
import { ApiError } from '../../shared/api';
import type { Transport } from '../../shared/types';
import { icon } from '../../shared/ui';
import './auth-training-illustration';

export class AuthView extends LitElement {
  static properties = {
    api: { attribute: false },
    mode: { attribute: false },
    demo: { attribute: false },
    connectionError: { attribute: false },
    busy: { state: true },
    error: { state: true },
    showPassword: { state: true },
  };
  api!: Transport;
  mode: 'login' | 'register' = 'login';
  demo = false;
  connectionError = '';
  private busy = false;
  private error = '';
  private showPassword = false;

  createRenderRoot() {
    return this;
  }

  private async submit(event: Event) {
    event.preventDefault();
    if (this.busy || this.demo) return;
    const form = event.currentTarget as HTMLFormElement;
    const values = new FormData(form);
    const password = String(values.get('password') ?? '');
    this.error = '';
    if (this.mode === 'register' && password !== values.get('confirmation')) {
      this.error = t('Die Passwörter stimmen nicht überein.', 'The passwords do not match.');
      return;
    }
    this.busy = true;
    try {
      const request = { email: String(values.get('email') ?? '').trim(), password };
      const user =
        this.mode === 'register'
          ? await auth.registerUser(request, { transport: this.api })
          : await auth.loginUser(request, { transport: this.api });
      form.reset();
      this.dispatchEvent(
        new CustomEvent('authenticated', { detail: user, bubbles: true, composed: true }),
      );
    } catch (error) {
      const status = error instanceof ApiError ? error.status : 0;
      this.error =
        status === 401
          ? t('Die E-Mail oder das Passwort stimmt nicht.', 'The email or password is incorrect.')
          : status === 409
            ? t(
                'Registrierung nicht möglich. Melde dich an oder nutze eine andere E-Mail.',
                'Unable to register. Sign in or use a different email.',
              )
            : status === 429
              ? t(
                  'Zu viele Versuche. Bitte warte fünf Minuten und versuche es erneut.',
                  'Too many attempts. Wait five minutes and try again.',
                )
              : status === 422
                ? t(
                    'Bitte prüfe deine Eingaben. Verwende zur Registrierung mindestens 15 Zeichen für dein Passwort.',
                    'Check your details. Use at least 15 characters for your password.',
                  )
                : t(
                    'Die Anfrage konnte nicht abgeschlossen werden. Prüfe deine Verbindung und versuche die Anmeldung erneut.',
                    'Check your connection and try signing in again.',
                  );
    } finally {
      this.busy = false;
    }
  }

  render() {
    const register = this.mode === 'register';
    const suffix = this.demo ? '?demo=1' : '';
    return html`<div class="auth-layout">
      <header class="auth-header">
        <a
          class="auth-brand"
          href=${'/login' + suffix}
          aria-label=${t('TrainingOS Anmeldung', 'TrainingOS sign-in')}
          >${icon('dumbbell')}<span>Training<span>OS</span></span></a
        >
        <div class="auth-languages">
          ${languageControl()}<a class="text-button" href="/?demo=1"
            >${t('Vorschau', 'Preview')} ${icon('arrow')}</a
          >
        </div>
      </header>
      <main class="auth-main">
        <section class="auth-form-panel">
          <div class="auth-card" aria-labelledby="auth-title">
            <div class="auth-intro">
              <h1 id="auth-title">
                ${register ? t('Dein Training beginnt hier.', 'Your training starts here.') : t('Willkommen zurück.', 'Welcome back.')}
              </h1>
              <p>
                ${register ? t('Dein Konto für Plan, Training und Fortschritt.', 'Your account for training plans, sessions and progress.') : t('Melde dich an und setze dein Training fort.', 'Sign in to continue your training.')}
              </p>
            </div>
            ${this.demo ? html`<div class="notice auth-preview">${t('Du siehst die Vorschau.', 'You are viewing the preview.')} <a href=${register ? '/register' : '/login'}>${register ? t('Echte Registrierung öffnen', 'Open registration') : t('Echte Anmeldung öffnen', 'Open sign-in')}</a></div>` : nothing}
            ${this.error || this.connectionError ? html`<p class="notice error" role="alert">${this.error || this.connectionError}</p>` : nothing}
            <form
              class="auth-form"
              aria-label=${register ? t('Registrierung', 'Registration') : t('Anmeldung', 'Sign-in')}
              @submit=${this.submit}
            >
              <label
                >${t('E-Mail', 'Email')}<input
                  name="email"
                  type="email"
                  autocomplete="email"
                  autocapitalize="none"
                  spellcheck="false"
                  placeholder=${t('du@beispiel.de', 'you@example.com')}
                  maxlength="254"
                  required
                  ?disabled=${this.busy}
              /></label>
              <label
                >${t('Passwort', 'Password')}<span class="password-input"
                  ><input
                    aria-label=${t('Passwort', 'Password')}
                    name="password"
                    type=${this.showPassword ? 'text' : 'password'}
                    autocomplete=${register ? 'new-password' : 'current-password'}
                    placeholder=${register ? t('Mindestens 15 Zeichen', 'At least 15 characters') : t('Dein Passwort', 'Your password')}
                    minlength=${register ? 15 : 1}
                    maxlength="128"
                    aria-describedby=${register ? 'password-hint' : nothing}
                    required
                    ?disabled=${this.busy}
                  /><button
                    type="button"
                    class="bare-icon"
                    aria-label=${this.showPassword ? t('Passwort verbergen', 'Hide password') : t('Passwort anzeigen', 'Show password')}
                    aria-pressed=${this.showPassword}
                    @click=${() => {
                      this.showPassword = !this.showPassword;
                    }}
                  >
                    ${icon('eye')}
                  </button></span
                ></label
              >
              ${
                register
                  ? html`<p class="auth-hint" id="password-hint">
                        ${t('Mindestens 15 Zeichen. Eine längere Wortfolge funktioniert gut.', 'Use at least 15 characters. A long passphrase works well.')}
                      </p>
                      <label
                        >${t('Passwort wiederholen', 'Confirm password')}<input
                          name="confirmation"
                          type=${this.showPassword ? 'text' : 'password'}
                          autocomplete="new-password"
                          minlength="15"
                          maxlength="128"
                          required
                          ?disabled=${this.busy}
                      /></label>`
                  : nothing
              }
              <button
                class="primary auth-submit"
                ?disabled=${this.busy || this.demo}
                aria-busy=${this.busy}
              >
                <span
                  >${this.busy ? t('Einen Moment …', 'Please wait…') : register ? t('Konto erstellen', 'Create account') : t('Anmelden', 'Sign in')}</span
                >${!this.busy ? icon('arrow') : nothing}
              </button>
            </form>
            <p class="auth-switch">
              ${register ? t('Du hast bereits ein Konto?', 'Already have an account?') : t('Noch kein Konto?', 'New here?')}
              <a href=${(register ? '/login' : '/register') + suffix}
                >${register ? t('Jetzt anmelden', 'Sign in') : t('Jetzt registrieren', 'Register')}</a
              >
            </p>
          </div>
        </section>
        <aside class="auth-story" aria-hidden="true">
          <auth-training-illustration></auth-training-illustration>
        </aside>
      </main>
    </div>`;
  }
}
customElements.define('auth-view', AuthView);
