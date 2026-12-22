import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { ID, pickLang, tr } from './i18n';
import { gameProject, hardwareProject } from './saved';

describe('landing page words', () => {
  it('every text on the page has an Indonesian translation', () => {
    const html = readFileSync('index.html', 'utf8');
    const keys = [...html.matchAll(/data-t(?:-label)?="([^"]+)"/g)].map((m) => m[1] ?? '');
    expect(keys.length).toBeGreaterThan(10);
    expect(keys.filter((k) => !Object.hasOwn(ID, k))).toEqual([]);
  });
  it('starts in Indonesian on an Indonesian device or time zone, and keeps a choice', () => {
    expect(pickLang(null, ['id-ID'], 'UTC')).toBe('id');
    expect(pickLang(null, ['en-US'], 'Asia/Jakarta')).toBe('id');
    expect(pickLang(null, ['en-US'], 'Europe/Berlin')).toBe('en');
    expect(pickLang('en', ['id-ID'], 'Asia/Jakarta')).toBe('en');
    expect(tr('Open', 'id')).toBe('Buka');
    expect(tr('Open', 'en')).toBe('Open');
  });
});

describe('saved projects', () => {
  const store = (o: Record<string, unknown>) => (k: string) => (k in o ? JSON.stringify(o[k]) : null);
  it('finds the board program and the stage project, each in its own place', () => {
    const get = store({
      'kb3-project': { schemaVersion: 3, name: 'Lampu lalu lintas' },
      'kbg-project': { schemaVersion: 2, name: 'Tangkap bintang', sprites: [] }
    });
    expect(hardwareProject(get)).toBe('Lampu lalu lintas');
    expect(gameProject(get)).toBe('Tangkap bintang');
  });
  it('offers the stage project kept from before EduBlock Game had its own page', () => {
    expect(gameProject(store({ 'kb3-project-scratch-backup': { name: 'Proyek lama', sprites: [] } }))).toBe(
      'Proyek lama'
    );
    expect(gameProject(store({ 'kb3-project': { schemaVersion: 2, name: 'Belum pindah' } }))).toBe('Belum pindah');
    expect(hardwareProject(store({ 'kb3-project': { schemaVersion: 2, name: 'Belum pindah' } }))).toBeNull();
  });
  it('ignores broken data and shortens long names', () => {
    expect(hardwareProject(() => '{not json')).toBeNull();
    expect(hardwareProject(store({ 'kb3-project': { schemaVersion: 3, name: '   ' } }))).toBeNull();
    const long = hardwareProject(store({ 'kb3-project': { schemaVersion: 3, name: 'x'.repeat(80) } }));
    expect(long?.length).toBe(40);
  });
});
