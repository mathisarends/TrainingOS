import { t } from '../../shared/language';
import { defineFeature, definePage } from 'lit-canon-composition';
import { shell } from '../../app/routing';

export const accountFeature = defineFeature({
  name: 'account',
  pages: [
    definePage({
      path: '/profile',
      title: t('Konto', 'Account'),
      load: () => import('./profile-view'),
      render: () => shell('account'),
    }),
    definePage({
      path: '/profile/best-performance',
      title: t('Bestleistungen', 'Personal records'),
      load: () => import('./records-view'),
      render: () => shell('records'),
    }),
    definePage({
      path: '/profile/settings',
      title: t('Einstellungen', 'Settings'),
      load: () => import('./account-view'),
      render: () => shell('settings'),
    }),
    definePage({
      path: '/profile/data',
      title: t('Konto', 'Account'),
      load: () => import('./profile-view'),
      render: () => shell('account'),
    }),
  ],
});
