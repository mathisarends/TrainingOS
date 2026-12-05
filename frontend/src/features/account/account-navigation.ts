import { t } from '../../shared/language';
import { html, nothing } from 'lit';

export function accountNavigation(current: 'account' | 'settings', demo = false) {
  return html`<nav class="account-tabs" aria-label=${t('Kontobereiche', 'Account sections')}>
    ${[
      { page: 'account', label: t('Konto', 'Account'), path: '/profile' },
      { page: 'settings', label: t('Einstellungen', 'Settings'), path: '/profile/settings' },
    ].map(
      (item) =>
        html`<a
          href=${item.path + (demo ? '?demo=1' : '')}
          aria-current=${item.page === current ? 'page' : nothing}
          >${item.label}</a
        >`,
    )}
  </nav>`;
}
