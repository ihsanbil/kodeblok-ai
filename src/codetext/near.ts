/* "Did you mean …?" for a call that has no block: the known name closest to a typo (display.scrol -> display.scroll). */

/** edits between two words (insert, delete, change one letter) */
export function distance(a: string, b: string): number {
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = row[0] as number;
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const was = row[j] as number;
      row[j] = Math.min(was + 1, (row[j - 1] as number) + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = was;
    }
  }
  return row[b.length] as number;
}
/** the known name nearest to `name`, when it is a small slip (at most 2 edits, and less than a third of the name) */
export function nearest(name: string, known: Iterable<string>): string | null {
  let best: string | null = null;
  let bestD = Infinity;
  for (const k of known) {
    if (k === name) continue;
    const d = distance(name.toLowerCase(), k.toLowerCase());
    if (d < bestD) {
      bestD = d;
      best = k;
    }
  }
  return best && bestD <= Math.min(2, Math.floor(name.length / 3)) ? best : null;
}
