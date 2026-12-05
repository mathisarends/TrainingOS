import type { CatalogKey } from '../api/generated/exercises/models';
import { language } from './language';
const english: Record<CatalogKey, string> = {
  squat: 'Squat',
  bench_press: 'Bench press',
  deadlift: 'Deadlift',
  overhead_press: 'Overhead press',
  barbell_row: 'Barbell row',
  pull_up: 'Pull-up',
  lat_pulldown: 'Lat pulldown',
  incline_bench_press: 'Incline bench press',
  chest_fly: 'Chest fly',
  lateral_raise: 'Lateral raise',
  reverse_fly: 'Reverse fly',
  leg_press: 'Leg press',
  leg_curl: 'Leg curl',
  leg_extension: 'Leg extension',
  calf_raise: 'Calf raise',
  biceps_curl: 'Biceps curl',
  hammer_curl: 'Hammer curl',
  triceps_pushdown: 'Triceps pushdown',
  french_press: 'French press',
};
export function exerciseLabel(
  exercise: { catalog_key?: CatalogKey | null } & ({ name: string } | { exercise_name: string }),
) {
  if (language() === 'en' && exercise.catalog_key) return english[exercise.catalog_key];
  return 'exercise_name' in exercise ? exercise.exercise_name : exercise.name;
}
