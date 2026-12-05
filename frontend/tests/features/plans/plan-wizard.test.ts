// @vitest-environment happy-dom
import { afterEach, expect, it, vi } from 'vitest';
import { PlanWizard } from '../../../src/features/plans/plan-wizard';
import { DemoTransport } from '../../../src/app/demo';
import type { Exercise } from '../../../src/shared/types';
afterEach(() => document.body.replaceChildren());
it('keeps edits on back and creates a draft with ordered exercises in one request', async () => {
  const api = new DemoTransport();
  const wizard = new PlanWizard();
  wizard.api = api;
  wizard.exercises = (await api.request<{ items: Exercise[] }>('/exercises')).items;
  document.body.append(wizard);
  await wizard.updateComplete;
  const request = vi.spyOn(api, 'request');
  const click = async (selector: string) => {
    wizard.querySelector<HTMLButtonElement>(selector)!.click();
    await wizard.updateComplete;
  };
  const next = () => click('.wizard-footer .primary');
  const title = wizard.querySelector<HTMLInputElement>('.field input')!;
  title.value = 'Summer block';
  title.dispatchEvent(new Event('input'));
  await wizard.updateComplete;
  await next();
  await click('.subhead .plain');
  expect(wizard.querySelector<HTMLInputElement>('.field input')?.value).toBe('Summer block');
  await next();
  await next();
  await click('.chips button');
  await click('.chips button');
  await next();
  await next();
  expect(wizard.querySelector<HTMLButtonElement>('.wizard-footer .primary')?.disabled).toBe(true);
  await click('.wizard-footer .pill');
  expect(request).toHaveBeenCalledWith(
    '/plans',
    'POST',
    expect.objectContaining({
      title: 'Summer block',
      activate: false,
      progression: { increment: 0.5, deload: true },
      days: expect.arrayContaining([
        {
          name: 'Oberkörper A',
          weekday: 0,
          exercise_ids: wizard.exercises.slice(0, 2).map((e) => e.id),
        },
      ]),
    }),
  );
  expect(request.mock.calls.filter(([, method]) => method === 'POST')).toHaveLength(1);
});
