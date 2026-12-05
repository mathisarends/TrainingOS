import { t } from '../../shared/language';
import './mobile-plans.css';
import { defineFeature, definePage } from 'lit-canon-composition';
import { shell } from '../../app/routing';

export const plansFeature = defineFeature({
  name: 'plans',
  pages: [
    definePage({ path: '/', title: t('Heute', 'Today'), render: () => shell('home') }),
    definePage({
      path: '/plans',
      title: t('Pläne', 'Plans'),
      render: () => shell('plans'),
    }),
    definePage({
      path: '/plans/new',
      title: t('Neuer Plan', 'New plan'),
      load: () => import('./plan-wizard'),
      render: () => shell('plans', 'new'),
    }),
    definePage({
      path: '/plans/:id',
      title: t('Plan bearbeiten', 'Edit plan'),
      load: () => import('./plan-detail'),
      render: ({ id }) => shell('plans', id),
    }),
    definePage({
      path: '/plans/:id/edit',
      title: t('Plan bearbeiten', 'Edit plan'),
      load: () => import('./plans-view'),
      render: ({ id }) => shell('planEdit', id),
    }),
  ],
});
