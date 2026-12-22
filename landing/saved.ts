/* The name of the project each editor has saved on this device, to offer "Continue". Storage is read only. */
const MAX = 40;

function nameOf(text: string | null, accept: (o: Record<string, unknown>) => boolean): string | null {
  if (!text) return null;
  try {
    const raw: unknown = JSON.parse(text);
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const o = raw as Record<string, unknown>;
    if (!accept(o) || typeof o.name !== 'string') return null;
    const n = o.name.trim().replace(/\s+/g, ' ');
    return n ? (n.length > MAX ? n.slice(0, MAX - 1) + '…' : n) : null;
  } catch {
    return null;
  }
}
const isBoard = (o: Record<string, unknown>) => o.schemaVersion === 3;
const isStage = (o: Record<string, unknown>) =>
  o.schemaVersion === 2 || (o.schemaVersion === undefined && (Array.isArray(o.sprites) || !!o.stage));

type Get = (key: string) => string | null;

/** the board program the hardware editor saved */
export const hardwareProject = (get: Get): string | null => nameOf(get('kb3-project'), isBoard);
/** the stage project EduBlock Game will open: its own, else the one kept from before it moved to its own page */
export const gameProject = (get: Get): string | null =>
  nameOf(get('kbg-project'), isStage) ??
  nameOf(get('kb3-project-scratch-backup'), isStage) ??
  nameOf(get('kb3-project'), isStage);
