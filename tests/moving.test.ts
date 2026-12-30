import { beforeEach, describe, expect, it } from 'vitest';
import { pack, unpack } from '../src/ui/moveCode';
import { collect, resetSave, save } from '../src/ui/save';

const store = (o: Record<string, string>) => ({ getItem: (k: string) => o[k] ?? null });
describe('moving progress to another app or phone', () => {
  beforeEach(() => resetSave());
  it('carries everything over, even with line breaks added on the way', () => {
    save.coins = 1234; save.trophies = 1777; save.levels.bristle = 4; collect('royalGriffin', 3); const want = JSON.stringify(save), code = pack(store({ 'paint-battler-save-v1-phone': '{"name":"Ünal"}' }));
    resetSave(); const got = unpack('here:\n' + code.replace(/(.{60})/g, '$1\n') + '\n')!; expect(JSON.parse(JSON.stringify(got.save))).toEqual(JSON.parse(want)); expect(got.also).toEqual({ 'paint-battler-save-v1-phone': '{"name":"Ünal"}' });
  });
  it('refuses anything damaged and never touches the save', () => { const before = JSON.stringify(save), code = pack(store({})); for (const x of ['', 'hello', code.slice(0, 300), 'PC1.e30=', code.slice(4)]) expect(unpack(x)).toBeNull(); expect(JSON.stringify(save)).toBe(before); });
});
