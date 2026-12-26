import en from './en.json';
/** To translate the game: copy en.json, translate the values, and import the new file here. */
const dict: any = en;
export function t(key: string, vars?: Record<string, string | number>): string {
  let v: any = dict; for (const k of key.split('.')) v = v?.[k];
  if (typeof v !== 'string') return key;
  return vars ? v.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? '')) : v;
}
