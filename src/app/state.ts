/* Keadaan aplikasi: proyek yang terbuka dan target (sprite/panggung) yang sedang diedit. */
import type { Target } from '../runtime/model';
import { project, rt } from '../runtime/state';

export type Tab = 'code' | 'cost' | 'sound';
export const app = { tab: 'code' as Tab };
export { project };
/** target yang sedang diedit; sama dengan target yang disorot di panggung */
export function cur(): Target {
  if (!rt.selected) throw new Error('Belum ada target terpilih');
  return rt.selected;
}
export const hasCur = (): boolean => !!rt.selected;
