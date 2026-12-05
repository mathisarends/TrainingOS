import { html } from 'lit';
import { language, setLanguage, type Language } from './language';
export function languageControl() {
  return html`<select
    aria-label="Sprache / Language"
    @change=${(e: Event) => setLanguage((e.target as HTMLSelectElement).value as Language)}
  >
    <option value="de" ?selected=${language() === 'de'}>Deutsch</option>
    <option value="en" ?selected=${language() === 'en'}>English</option>
  </select>`;
}
