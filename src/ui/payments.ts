import shop from '../data/shop.json';
import { persist, save } from './save';
import type { Money } from './rewards';

/**
 * Real-money packs. Prices and amounts are in shop.json. The game itself never decides that something was paid:
 * that is the job of a payment provider (a store's billing, or a web checkout with a server that verifies it).
 * Until one is connected with "connectPayments", packs can be looked at but nothing can be bought and nothing is given.
 */
export interface Pack { id: string; amount: number; price: number }
export interface PaymentProvider { /** Runs the whole checkout. Returns the receipt only after the payment was verified, null if it was cancelled. */ pay(pack: Pack, currency: string): Promise<string | null> }
export type Outcome = 'closed' | 'cancelled' | 'failed' | 'done';

export const PACKS = { gems: shop.packs.gems as Pack[], coins: shop.packs.coins as Pack[] };
let provider: PaymentProvider | null = null, busy = false;
export const connectPayments = (p: PaymentProvider | null): void => { provider = p; };
export const priceText = (p: Pack): string => `${shop.packs.symbol}${p.price.toFixed(2)}`;
/** Puts a paid pack into the purse. The same receipt never counts twice. */
export function deliver(kind: Money, pack: Pack, receipt: string): boolean { if (!receipt || save.receipts.includes(receipt)) return false; save.receipts.push(receipt); save[kind] += pack.amount; persist(); return true; }
export async function buyPack(kind: Money, pack: Pack): Promise<Outcome> {
  if (!provider) return 'closed'; if (busy) return 'cancelled'; busy = true;
  try { const receipt = await provider.pay(pack, shop.packs.currency); return receipt === null ? 'cancelled' : deliver(kind, pack, receipt) ? 'done' : 'failed'; } catch { return 'failed'; } finally { busy = false; }
}
