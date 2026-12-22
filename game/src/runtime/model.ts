/* In-memory project model: targets (sprites/stage) with a starting position (home) and running state (live). */
import type { Home } from '../project/validate';

export type { Home };
export interface Live extends Home {
  say: string;
  think: boolean;
  pen: boolean;
  pc: string;
  ps: number;
  ghost: number;
  vx: number;
  vy: number;
  floor: number;
  /** graphic effects: colour (0–200 = one full turn) and brightness (-100–100) */
  color: number;
  bright: number;
  rot: 'all' | 'lr' | 'none';
  /** the other graphic effects, as their numbers in the effect blocks */
  fish: number;
  whirl: number;
  pix: number;
  mosaic: number;
  /** pen colour as colour/saturation/brightness/transparency (0–100), once a "pen … to/by" block used it */
  phsv: [number, number, number, number] | null;
  /** sound: volume (0–100) and effects of this sprite */
  vol: number;
  pitch: number;
  pan: number;
  /** "set drag mode": the student can drag it while the program runs */
  drag: boolean;
  /** layer order (bigger = more in front) */
  z: number;
}
export interface Target {
  id: string;
  name: string;
  isStage: boolean;
  /** block code (Blockly XML) */
  xml: string;
  home: Home;
  live: Live;
  costumes: string[];
  sounds: string[];
  /** set for clones: the sprite it came from */
  cloneOf?: Target;
}
export interface Stage extends Target {
  isStage: true;
  bds: string[];
}
export interface Project {
  /** the backdrop showing now (scripts can change it) */
  backdrop: string;
  /** the backdrop the user chose; restored on every Run */
  bdHome: string;
  ext: string[];
  /** an unchanged example: missions don't count */
  pristine: boolean;
  stage: Stage;
  sprites: Target[];
  /** variables and lists ticked in the palette: shown on the stage from the start, like Scratch's checkboxes */
  monitors: Monitor[];
}
export interface Monitor {
  kind: 'var' | 'list';
  name: string;
}

export const MAX_SPRITES = 12;
let zTop = 0;
export const nextZ = (): number => ++zTop;
export const minZ = (): number => -++zTop;
const liveOf = (h: Home): Live => ({
  ...h,
  say: '',
  think: false,
  pen: false,
  pc: '#FF6B3D',
  ps: 1,
  ghost: 0,
  vx: 0,
  vy: 0,
  floor: -120,
  color: 0,
  bright: 0,
  rot: 'all',
  fish: 0,
  whirl: 0,
  pix: 0,
  mosaic: 0,
  phsv: null,
  vol: 100,
  pitch: 0,
  pan: 0,
  drag: false,
  z: ++zTop
});
export function resetLive(t: Target): void {
  t.live = liveOf(t.home);
}

let uid = 0;
export const resetIds = (): void => {
  uid = 0;
};
export function mkSprite(
  name: string,
  costume: string,
  x: number,
  y: number,
  extra: Partial<Pick<Target, 'xml' | 'costumes' | 'sounds'>> = {}
): Target {
  const home: Home = { x, y, dir: 90, size: 100, show: true, costume };
  return {
    id: 's' + ++uid,
    name,
    isStage: false,
    xml: '',
    home,
    live: liveOf(home),
    costumes: [costume],
    sounds: [],
    ...extra
  };
}
export function mkStage(bds: string[], xml = '', sounds: string[] = []): Stage {
  const home: Home = { x: 0, y: 0, dir: 90, size: 100, show: false, costume: '' };
  return {
    id: 'stage',
    isStage: true,
    name: 'Panggung',
    xml,
    bds: bds.length ? bds : ['putih'],
    sounds,
    home,
    live: liveOf(home),
    costumes: []
  };
}
export const targets = (p: Project): Target[] => [p.stage as Target].concat(p.sprites);
