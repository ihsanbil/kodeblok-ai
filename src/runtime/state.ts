/* Runtime state shared by the engine and the stage drawing. */
import type { Project, Target } from './model';

export type Face = 'smile' | 'sad' | 'wow' | 'heart' | 'wink' | 'off';
export const rt = {
  proj: null as Project | null,
  /** the target selected in the editor (drawn with a dashed ring on the stage) */
  selected: null as Target | null,
  /** the program was started and is waiting for events (keys, clicks, messages) */
  armed: false,
  score: 0,
  lives: 3,
  hud: false,
  face: 'off' as Face,
  /** live clones (removed on Stop/Run) */
  clones: [] as Target[],
  /** variables & lists shown on the stage, in the order they were shown */
  monitors: [] as { kind: 'var' | 'list'; name: string }[],
  vars: {} as Record<string, unknown>,
  lists: {} as Record<string, unknown[]>
};
/** every sprite on the stage (originals + clones), in layer order from back to front */
export const actors = (): Target[] => [...project().sprites, ...rt.clones].sort((a, b) => a.live.z - b.live.z);
export function project(): Project {
  if (!rt.proj) throw new Error('No project yet');
  return rt.proj;
}
