// @vitest-environment happy-dom
import { afterEach, expect, it } from 'vitest';
import { exerciseLabel } from '../../src/shared/exercise-label';
afterEach(() => localStorage.removeItem('trainingos.language'));
it('translates standard catalog keys and preserves custom names and snapshots', () => {
  localStorage.setItem('trainingos.language', 'en');
  expect(exerciseLabel({ catalog_key: 'squat', name: 'Kniebeuge' })).toBe('Squat');
  expect(exerciseLabel({ catalog_key: null, exercise_name: 'Kniebeuge' })).toBe('Kniebeuge');
  localStorage.setItem('trainingos.language', 'de');
  expect(exerciseLabel({ catalog_key: 'squat', exercise_name: 'Kniebeuge' })).toBe('Kniebeuge');
});
