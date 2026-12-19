/* App state: the open project. The program itself lives in the editor while the project is open. */
import type { ProjectDef } from '../project/validate';

export const app = { proj: null as ProjectDef | null };
export function project(): ProjectDef {
  if (!app.proj) throw new Error('No project yet');
  return app.proj;
}
