/* App state: the open project and the target (sprite/stage) being edited. */
import type { Target } from '../runtime/model';
import { project, rt } from '../runtime/state';

export type Tab = 'code' | 'cost' | 'sound';
export const app = { tab: 'code' as Tab };
export { project };
/** the target being edited; the same one that is highlighted on the stage */
export function cur(): Target {
  if (!rt.selected) throw new Error('No target selected');
  return rt.selected;
}
export const hasCur = (): boolean => !!rt.selected;
