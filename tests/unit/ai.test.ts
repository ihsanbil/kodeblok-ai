import { afterEach, describe, expect, it } from 'vitest';
import { category, feeling, reply, sentiment, translate, words } from '../../src/ai/text';
import { useLang } from '../../src/i18n';

describe('offline text AI', () => {
  afterEach(() => useLang('en'));

  it('reads feelings in English and Indonesian, including negation', () => {
    expect(feeling('I am very happy')).toBe('positive');
    expect(feeling('aku senang sekali')).toBe('positive');
    expect(feeling('aku sedih')).toBe('negative');
    expect(feeling('I am not happy')).toBe('negative');
    expect(feeling('aku tidak terlalu senang')).toBe('negative');
    expect(feeling('meja')).toBe('neutral');
  });
  it('the feeling block answers in the app language', () => {
    expect(sentiment('I am happy')).toBe('positive');
    useLang('id');
    expect(sentiment('aku senang')).toBe('positif');
  });
  it('knows word groups, dictionary translation and chat replies', () => {
    expect(category('I have a cat')).toBe('animal');
    expect(category('xyz')).toBe('other');
    expect(translate('selamat pagi teman', 'en')).toBe('good morning friend');
    expect(translate('good morning', 'id')).toBe('selamat pagi');
    expect(reply('hello')).toMatch(/Hello/);
    expect(words('One, two three!')).toEqual(['one', 'two', 'three']);
    useLang('id');
    expect(category('aku punya kucing')).toBe('hewan');
    expect(reply('halo')).toMatch(/Halo/);
  });
});
