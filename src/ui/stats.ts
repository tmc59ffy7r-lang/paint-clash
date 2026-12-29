import { CARD_IDS, CARDS, RULES, type CardId } from '../data';
import { t } from '../text';
import { fmt, h, kit, STAT_ICON, svg } from './dom';
import { save } from './save';

export interface Stat { key: string; value: string; /** 0..1 compared with the best card in the game. */ bar?: number }
const best = (get: (c: CardId) => number) => Math.max(...CARD_IDS.map(get));
const MAX = { hp: best((c) => (CARDS[c].hp ?? 0) * (CARDS[c].count || 1)), damage: best((c) => CARDS[c].damage ?? 0), range: best((c) => CARDS[c].range ?? 0), speed: best((c) => CARDS[c].speed ?? 0), siege: best((c) => (CARDS[c].kind === 'unit' ? groundPower(c) : 0)) };
/** Ground-breaking strength as one easy number: tiles an undefended blow is worth, per 10 seconds. */
function groundPower(c: CardId): number { const d = CARDS[c]; return d.siege ? Math.max(1, Math.round((10 * d.siege.power * d.siege.radius ** 2 * 1.5 * d.count) / d.interval)) : 0; }
/** Big spreads (165 to 2500 health) stay readable on a square-root scale. */
const share = (v: number, max: number) => Math.max(0.06, Math.sqrt(v / max));

/** Everything worth knowing about a card in numbers, most important first. */
export function cardStats(card: CardId, level = save.levels[card]): Stat[] {
  const d = CARDS[card], boost = 1 + RULES.levels.bonusPerLevel * (level - 1), sec = (n: number) => t('stats.seconds', { n: fmt(n) });
  if (d.spell) {
    const s: Stat[] = [{ key: 'radius', value: fmt(d.spell.radius) }];
    if (d.spell.damage) s.push({ key: 'damage', value: (d.spell.pulses ?? 1) > 1 ? fmt(d.spell.damage * boost) : String(Math.round(d.spell.damage * boost)) }); if (d.spell.duration) s.push({ key: 'duration', value: t('stats.seconds', { n: String(Math.round(d.spell.duration * boost * 100) / 100) }) });
    if (d.spell.slow) s.push({ key: 'slow', value: Math.round(d.spell.slow * 100) + '%' }); if (d.spell.shield) s.push({ key: 'shield', value: Math.round(d.spell.shield * 100) + '%' }); if (d.spell.haste) s.push({ key: 'haste', value: '+' + Math.round(d.spell.haste * 100) + '%' }); if (d.spell.heal) s.push({ key: 'heal', value: String(Math.round(d.spell.heal * boost)) }); if ((d.spell.pulses ?? 1) > 1) s.push({ key: 'pulses', value: 'x' + d.spell.pulses }); return s;
  }
  const s: Stat[] = [
    { key: 'hp', value: String(Math.round(d.hp * boost)) + (d.count > 1 ? ` x${d.count}` : ''), bar: share(d.hp * d.count, MAX.hp) }, ];
  if (d.damage) s.push({ key: 'damage', value: String(Math.round(d.damage * boost)), bar: share(d.damage, MAX.damage) }, { key: 'range', value: d.range < 1 ? t('stats.melee') : fmt(d.range), bar: Math.max(0.06, d.range / MAX.range) });
  if (d.power?.type === 'heal') s.push({ key: 'heal', value: String(Math.round(d.power.amount! * boost)) });
  if (d.power?.type === 'repair') s.push({ key: 'heal', value: String(Math.round(d.power.amount! * boost)) });
  if (d.power?.type === 'trap') s.push({ key: 'damage', value: String(Math.round(d.power.amount! * boost)), bar: share(d.power.amount!, MAX.damage) });
  if (d.power?.type === 'bell') s.push({ key: 'haste', value: '+' + Math.round(d.power.haste! * 100) + '%' });
  if (d.power?.type === 'regrow') s.push({ key: 'heal', value: String(Math.round(d.power.amount! * boost)) });
  if (d.power?.type === 'landing') s.push({ key: 'stomp', value: String(Math.round(d.power.amount! * boost)) });
  if (d.power?.type === 'ignite') s.push({ key: 'burn', value: String(Math.round(d.power.amount! * 2 * boost)) });
  if (d.minRange) s.push({ key: 'minRange', value: fmt(d.minRange) });
  if (d.power?.type === 'spread') s.push({ key: 'paint', value: fmt(d.power.radius!), bar: 1 });
  if (d.speed) s.push({ key: 'speed', value: fmt(d.speed), bar: d.speed / MAX.speed });
  if (d.damage) s.push({ key: 'interval', value: sec(d.interval) }); if (d.siege && d.power?.type !== 'spread') s.push({ key: 'siege', value: String(groundPower(card)), bar: groundPower(card) / MAX.siege });
  s.push({ key: 'duration', value: sec(d.lifetime ?? RULES.movement.dryOutSec) }); return s;
}
/** What the next level adds: "+26" for every number that grows, by its name. Empty at the top level. */
export function gains(card: CardId): Record<string, string> {
  const lv = save.levels[card]; if (lv >= RULES.levels.max) return {};
  const next = cardStats(card, lv + 1), out: Record<string, string> = {}; for (const [i, q] of cardStats(card, lv).entries()) { const d = parseFloat(next[i].value) - parseFloat(q.value); if (d > 0.001) out[q.key] = '+' + fmt(d); } return out;
}
export const statIcon = (key: string) => key === 'hp' ? kit('heart', 'sico s-hp') : svg(STAT_ICON[key] ?? '', `sico s-${key}`);
/** Compact icon + number chips for the strip in battle. */
export const statChips = (card: CardId) => h('div', 'chips', ...cardStats(card).slice(0, 4).map((s) => h('span', '', statIcon(s.key), s.value)));

/** Who the card attacks, in a word and in a sentence. Straight from the one "targets" value the battle uses. */
export function aimText(card: CardId): { name: string; rule: string } {
  const d = CARDS[card], helps = d.spell?.type === 'rally' || d.spell?.type === 'lock' || d.spell?.type === 'cloak' || d.spell?.type === 'clone';
  if (d.spell?.type === 'fortify') return { name: t('targets.homes'), rule: t('targets.rule.homes') };
  if (helps) return { name: t('targets.friends'), rule: t('targets.rule.friends') };
  if (!d.spell && !d.damage) return { name: t('targets.none'), rule: powerFree(card) };
  return { name: t(`targets.${d.targets}`), rule: d.spell ? t('targets.rule.spell') : `${t(`targets.rule.${d.targets}`)} ${t('targets.keep')}` };
}
const powerFree = (card: CardId) => t(`demo.special.${card}`);
export const speedWord = (v: number) => t(`stats.move.${v < 0.95 ? 'slow' : v < 1.4 ? 'medium' : v < 2 ? 'fast' : 'veryFast'}`);
/** The special power in one sentence, with the real numbers at the card's level. */
export function powerText(card: CardId, level = save.levels[card]): string {
  const { spell: s, power: p } = CARDS[card], boost = 1 + RULES.levels.bonusPerLevel * (level - 1), pct = (v?: number) => Math.round((v ?? 0) * 100);
  return t(`card.${card}.power`, { duration: fmt((s?.duration ?? 0) * boost), shield: pct(s?.shield), heal: Math.round((s?.heal ?? 0) * boost), haste: pct(s?.haste ?? p?.haste), slow: pct(s?.slow ?? CARDS.frostCan.spell!.slow), radius: fmt(s?.radius ?? p?.radius ?? 0), sec: fmt(p?.sec ?? p?.pulseSec ?? 0), every: p?.every ?? 1, pulse: fmt(p?.pulseSec ?? 0), count: s?.count ?? 0, jumps: p?.jumps ?? 0, ram: fmt(p?.ram ?? 1), share: pct(p?.share), pull: fmt(p?.pull ?? 0), pulses: s?.pulses ?? 1, stun: fmt(s?.stun ?? 0), blast: Math.round((p?.blast ?? 0) * boost), amount: p?.type === 'thorns' || p?.type === 'zeroIn' ? pct(p.amount) : p?.type === 'mint' || p?.type === 'loot' ? p.amount! : Math.round((p?.amount ?? 0) * boost) });
}
