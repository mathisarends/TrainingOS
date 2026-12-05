import './mobile-plans.css';
import { defineFeature, definePage } from 'lit-canon-composition';
import { shell } from '../../app/routing';

export const plansFeature = defineFeature({
  name: 'plans',
  pages: [
    definePage({ path: '/', title: 'Training', render: () => shell('home') }),
    definePage({
      path: '/plans',
      title: 'Plan bearbeiten',
      render: () => shell('plans'),
    }),
    definePage({
      path: '/plans/new',
      title: 'Neuer Plan',
      load: () => import('./plan-wizard'),
      render: () => shell('plans', 'new'),
    }),
    definePage({
      path: '/plans/:id',
      title: 'Plan bearbeiten',
      load: () => import('./plan-detail'),
      render: ({ id }) => shell('plans', id),
    }),
    definePage({
      path: '/plans/:id/edit',
      title: 'Plan bearbeiten',
      load: () => import('./plans-view'),
      render: ({ id }) => shell('planEdit', id),
    }),
  ],
});
