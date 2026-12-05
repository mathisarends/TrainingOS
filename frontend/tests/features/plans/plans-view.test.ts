// @vitest-environment happy-dom
import { afterEach, expect, it, vi } from 'vitest';
import { PlansView } from '../../../src/features/plans/plans-view';
import { DemoTransport } from '../../../src/app/demo';
import type { Plan, Transport, User } from '../../../src/shared/types';
import { ApiError } from '../../../src/shared/api';

afterEach(() => document.body.replaceChildren());
it('submits the preview revision and retains it for review when the backend rejects stale progression', async () => {
  const demo = new DemoTransport();
  const view = new PlansView();
  view.api = demo;
  view.user = await demo.request<User>('/auth/me');
  view.plans = (await demo.request<{ items: Plan[] }>('/plans')).items;
  document.body.append(view);
  await view.updateComplete;
  Array.from(view.querySelectorAll('button'))
    .find((b) => b.textContent?.includes('Auto-Progression'))!
    .click();
  await view.updateComplete;
  view
    .querySelector('.progression-form')!
    .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  await vi.waitFor(() => expect(view.querySelector('.progression-preview')).not.toBeNull());
  const request = vi
    .spyOn(demo, 'request')
    .mockRejectedValue(new ApiError(409, 'Revision changed'));
  Array.from(view.querySelectorAll('button'))
    .find((b) => b.textContent?.includes('Folgewochen ersetzen'))!
    .click();
  await vi.waitFor(() =>
    expect(view.querySelector('[role=alert]')?.textContent).toContain('Revision changed'),
  );
  expect(request).toHaveBeenCalledOnce();
  expect(request).toHaveBeenCalledWith('/plans/preview-plan/progression/apply', 'POST', {
    increment: '0.5',
    deload: true,
    expected_revision: 1,
  });
  expect(view.querySelector('.progression-preview')).not.toBeNull();
  expect(view.querySelector('[role=status]')).toBeNull();
});
