import { t } from '../../shared/language';
import { defineFeature, definePage } from 'lit-canon-composition';
import { shell } from '../../app/routing';

export const authFeature = defineFeature({
  name: 'auth',
  pages: [
    definePage({ path: '/login', title: t('Anmelden', 'Sign in'), render: () => shell('login') }),
    definePage({
      path: '/register',
      title: t('Registrieren', 'Register'),
      render: () => shell('register'),
    }),
    definePage({
      path: '/getting-started',
      title: t('Anmelden', 'Sign in'),
      render: () => shell('login'),
    }),
  ],
});
