import { t } from '../../shared/language';
import { defineFeature, definePage } from 'lit-canon-composition';
import { shell } from '../../app/routing';

export const catalogFeature = defineFeature({
  name: 'catalog',
  pages: [
    definePage({
      path: '/profile/exercises',
      title: t('Übungen', 'Exercises'),
      load: () => import('./catalog-view'),
      render: () => shell('catalog'),
    }),
  ],
});
