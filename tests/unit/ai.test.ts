import { describe, expect, it } from 'vitest';
import { category, reply, sentiment, translate, words } from '../../src/ai/text';

describe('AI teks offline', () => {
  it('membaca perasaan, termasuk kalimat negasi', () => {
    expect(sentiment('aku senang sekali')).toBe('positif');
    expect(sentiment('aku sedih')).toBe('negatif');
    expect(sentiment('aku tidak terlalu senang')).toBe('negatif');
    expect(sentiment('meja')).toBe('netral');
  });
  it('mengenali kategori, terjemahan kamus, balasan', () => {
    expect(category('aku punya kucing')).toBe('hewan');
    expect(category('xyz')).toBe('lainnya');
    expect(translate('selamat pagi teman', 'en')).toBe('good morning friend');
    expect(translate('good morning', 'id')).toBe('selamat pagi');
    expect(reply('halo')).toMatch(/Halo/);
    expect(words('Satu, dua tiga!')).toEqual(['satu', 'dua', 'tiga']);
  });
});
