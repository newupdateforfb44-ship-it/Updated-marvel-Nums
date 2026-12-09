import { usdRate } from './addons.js';
import { groupOf, byPopularity, PINNED, uuidFrom, accountText } from './accszone.js';
import { applyAdjust } from './priceAdjust.js';
import { featureOn, hideOutOfStock } from './pricingCore.js';
import type { Express, Request, Response, NextFunction } from 'express';
import { db, MarketOrder, MarketSourceConfig, MarketProduct, User } from './db.js';
import { registerLogoRoutes } from './logos.js';

/**
 * Marketplace: accounts and logs sold from several sources on one page.
 *  - mk1 and mk3 are reseller APIs with the "/categories, /products, /buy, /balance" layout.
 *  - mk2 is a reseller API with the "/reseller/v1/products, /reseller/v1/orders" layout.
 *  - manual is your own stock, filled from the admin panel.
 * Every order remembers its source, so a problem with an account can be traced to where it was bought.
 */
type Style = 'v1' | 'reseller' | 'accszone' | 'manual';
export const MARKET_SOURCES: { id: string; style: Style; defaultLabel: string; defaultUrl: string; envKey: string }[] = [
  { id: 'mk1', style: 'v1', defaultLabel: 'Marketplace 1', defaultUrl: 'https://rakibsocials.com/api/v1', envKey: 'MARKET1_API_KEY' },
  { id: 'mk2', style: 'reseller', defaultLabel: 'Marketplace 2', defaultUrl: 'https://api.sujandepartment.com', envKey: 'MARKET2_API_KEY' },
  { id: 'mk3', style: 'v1', defaultLabel: 'Marketplace 3', defaultUrl: 'https://lucylynxsocials.com/api/v1', envKey: 'MARKET3_API_KEY' },
  { id: 'mk4', style: 'accszone', defaultLabel: 'Marketplace 4', defaultUrl: 'https://accszone.com/api/v1', envKey: 'MARKET4_API_KEY' },
  { id: 'manual', style: 'manual', defaultLabel: 'Our Stock', defaultUrl: '', envKey: '' }
];
const meta = (id: string) => MARKET_SOURCES.find(s => s.id === id);
const round2 = (n: number) => Math.round(n * 100) / 100;
const MAX_QTY = 20;

export function sourceConfig(id: string): MarketSourceConfig {
  const m = meta(id);
  const saved = db.getSettings().market?.[id];
  return {
    id,
    label: (saved?.label || m?.defaultLabel || id).slice(0, 40),
    apiUrl: saved?.apiUrl || m?.defaultUrl || '',
    apiKey: saved?.apiKey || (m?.envKey ? process.env[m.envKey] || '' : ''),
    enabled: saved?.enabled ?? true,
    markupPercent: saved?.markupPercent !== undefined && saved.markupPercent >= 0 ? saved.markupPercent : 20,
    markupFixed: saved?.markupFixed !== undefined && saved.markupFixed >= 0 ? saved.markupFixed : 0,
    hidden: saved?.hidden || [],
    overrides: saved?.overrides || {},
    categoryMarkup: saved?.categoryMarkup || {}
  };
}
const isManual = (id: string) => meta(id)?.style === 'manual';
const isConfigured = (id: string) => isManual(id) || (() => { const c = sourceConfig(id); return !!(c.apiKey && c.apiUrl); })();

export class MarketError extends Error {
  constructor(message: string, public status = 400, /** true when we cannot tell whether the provider accepted the request */ public ambiguous = false, public code = '', public retryAfter = 0) { super(message); }
}

// ------------------------------------------------------------------ provider HTTP
function baseUrl(id: string): string {
  const m = meta(id)!;
  const url = sourceConfig(id).apiUrl.replace(/\/+$/, '');
  return m.style === 'reseller' && !/\/reseller\/v1$/i.test(url) ? `${url}/reseller/v1` : url;
}

/** AccsZone told us to stop until this time. Nothing (sync, test, poller) may call the catalogue before it: every call made while blocked extends the block. */
const blockedMem = new Map<string, number>();
const blockedUntil = {
  get: (id: string) => Math.max(blockedMem.get(id) || 0, db.getMarketCatalog(id + '-block')?.at || 0),
  set: (id: string, until: number) => { if (until > blockedUntil.get(id) - 1000) { blockedMem.set(id, until); try { db.saveMarketCatalog({ id: id + '-block', at: until, items: [] }); } catch { /* best effort */ } } },
  delete: (id: string) => { blockedMem.delete(id); try { if (db.getMarketCatalog(id + '-block')) db.saveMarketCatalog({ id: id + '-block', at: 0, items: [] }); } catch { /* best effort */ } }
};
const isCatalogue = (id: string, path: string) => meta(id)?.style === 'accszone' && !path.startsWith('/user') && !path.startsWith('/purchase');

async function http(id: string, method: 'GET' | 'POST', path: string, opts: { query?: Record<string, string>; body?: unknown; wait?: number } = {}): Promise<any> {
  const cfg = sourceConfig(id);
  if (!cfg.apiKey || !cfg.apiUrl) throw new MarketError('This source is not set up yet.', 503);
  if (method === 'GET' && isCatalogue(id, path)) {
    const left = (blockedUntil.get(id) || 0) - Date.now();
    if (left > 0) { setSync(id, { note: `Paused ${Math.ceil(left / 1000)}s: AccsZone is blocking this account (limit shared with other sites). Not sending anything until then.` }); await new Promise(r => setTimeout(r, Math.min(left, 335_000))); }
  }
  const qs = opts.query ? '?' + new URLSearchParams(opts.query).toString() : '';
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 25_000);
  let status = 0; let text = ''; let retryAfter = 0;
  try {
    const r = await fetch(baseUrl(id) + path + qs, {
      method,
      headers: { ...(meta(id)!.style === 'accszone' ? { 'X-API-Key': cfg.apiKey } : { Authorization: `Bearer ${cfg.apiKey}` }), Accept: 'application/json', ...(opts.body ? { 'Content-Type': 'application/json' } : {}) },
      body: opts.body ? JSON.stringify(opts.body) : undefined,
      signal: ctrl.signal
    });
    status = r.status; text = await r.text(); retryAfter = Number(r.headers.get('retry-after')) || 0;
    const rem = r.headers.get('x-ratelimit-remaining');
    if (status !== 429 && rem !== null && isCatalogue(id, path) && Number(rem) <= 1) blockedUntil.set(id, Date.now() + 62_000);
  } catch (e: any) {
    throw new MarketError(e?.name === 'AbortError' ? 'The provider took too long to answer.' : 'Could not reach the provider.', 502, true);
  } finally { clearTimeout(timer); }
  let data: any = null;
  try { data = text ? JSON.parse(text) : null; } catch { /* handled below */ }
  if (status >= 200 && status < 300) {
    if (data === null) throw new MarketError('The provider sent an answer we could not read.', 502, true);
    return data;
  }
  const code = data && typeof data.error_code === 'string' ? data.error_code : data && typeof data.error === 'string' ? data.error : '';
  const detail = data && (typeof data.detail === 'string' ? data.detail : typeof data.message === 'string' ? data.message : '') || code || `HTTP ${status}`;
  if (status === 429 && isCatalogue(id, path)) blockedUntil.set(id, Date.now() + Math.min(330, Math.max(5, retryAfter || 30)) * 1000 + 1000);
  if (status === 429 && method === 'GET' && meta(id)!.style === 'accszone' && (opts as any).wait) {
    // AccsZone says how long to wait (Retry-After). Waiting exactly that long is never penalised.
    setSync(id, { note: `AccsZone rate limit: waiting ${Math.min(330, Math.max(5, retryAfter || 30))}s. This limit is shared with every other site using the same AccsZone account.` });
    await new Promise(r => setTimeout(r, Math.min(330, Math.max(5, retryAfter || 30)) * 1000 + 1000));
    blockedUntil.delete(id);
    return http(id, method, path, { ...opts, wait: (opts as any).wait - 1 } as any);
  }
  // A 4xx means the provider refused. A 5xx may or may not have gone through.
  throw new MarketError(detail, status, status >= 500, code, retryAfter);
}

// ------------------------------------------------------------------ catalog
export interface MarketItem { id: string; name: string; category: string; price: number; stock: number | null; inStock: boolean }

const arrayIn = (d: any): any[] => {
  if (Array.isArray(d)) return d;
  if (d && typeof d === 'object') for (const k of ['results', 'data', 'products', 'items']) { if (Array.isArray(d[k])) return d[k]; if (d[k] && Array.isArray(d[k].results)) return d[k].results; }
  return [];
};
const num = (v: any): number | null => { if (v === null || v === undefined || v === '' || typeof v === 'boolean') return null; const n = Number(v); return Number.isFinite(n) ? n : null; };

function normalize(raw: any, catNames: Map<string, string>): MarketItem | null {
  const id = raw?.id ?? raw?.product_id;
  const name = raw?.name ?? raw?.title;
  const price = num(raw?.price ?? raw?.rate ?? raw?.amount);
  if (id === undefined || !name || price === null || price < 0) return null;
  let stock: number | null = null;
  for (const k of ['stock', 'stock_count', 'available', 'quantity', 'in_stock']) { const n = typeof raw[k] === 'boolean' ? null : num(raw[k]); if (n !== null) { stock = n; break; } }
  let category = 'Other';
  if (raw.category_id !== undefined && catNames.has(String(raw.category_id))) category = catNames.get(String(raw.category_id))!;
  else if (typeof raw.category === 'string' && raw.category.trim()) category = raw.category.trim();
  else if (raw.category && typeof raw.category.name === 'string') category = raw.category.name;
  else if (typeof raw.category_name === 'string' && raw.category_name.trim()) category = raw.category_name.trim();
  const flag = typeof raw.in_stock === 'boolean' ? raw.in_stock : undefined;
  return { id: String(id), name: String(name).trim().slice(0, 200), category: category.slice(0, 80), price, stock, inStock: stock !== null ? stock > 0 && flag !== false : flag !== false };
}

const cache = new Map<string, { at: number; list: MarketItem[] }>();
/** What the last provider download did, shown by the admin Test button. */
export const syncInfo = new Map<string, { running: boolean; found: number; error: string; at: number; note: string; lastError?: string; failedAt?: number; finishedAt?: number }>();
const setSync = (id: string, patch: Partial<{ running: boolean; found: number; error: string; at: number; note: string; lastError: string; failedAt: number; finishedAt: number }>) => syncInfo.set(id, { running: false, found: 0, error: '', at: Date.now(), note: '', ...(syncInfo.get(id) || {}), ...patch });
const CACHE_MS = 60_000;

export async function fetchCatalog(id: string, force = false): Promise<MarketItem[]> {
  const hit = cache.get(id);
  if (hit && !force && Date.now() - hit.at < CACHE_MS) return hit.list;
  try {
    const style = meta(id)!.style;
    const catNames = new Map<string, string>();
    const items: MarketItem[] = [];
    if (style === 'v1') {
      try { for (const c of arrayIn(await http(id, 'GET', '/categories'))) if (c?.id !== undefined && c?.name) catNames.set(String(c.id), String(c.name)); } catch { /* categories are optional */ }
      let total = Infinity; let firstId = '';
      for (let page = 1; page <= 60 && items.length < total; page++) {
        const d = await http(id, 'GET', '/products', { query: { page: String(page) } });
        const rows = arrayIn(d);
        if (rows.length === 0) break;
        const key = String(rows[0]?.id ?? '');
        if (page > 1 && key === firstId) break; // provider ignores paging: do not loop
        if (page === 1) { firstId = key; total = num(d?.count) ?? Infinity; }
        for (const r of rows) { const n = normalize(r, catNames); if (n) items.push(n); }
        if (!d?.count && rows.length < 2) break;
      }
    } else if (style === 'accszone') {
      // Only the wanted platforms are asked for (by search word and by category), never the provider's whole catalog.
      // Results are saved after every step, so products show on the site within a minute instead of after everything.
      const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
      const wanted = new Map<string, MarketItem>();
      const started = Date.now();
      let lastError: any = null;
      let complete = true; // false when anything stopped the download early: then nothing already saved is thrown away
      const prevItems = ((db.getMarketCatalog(id)?.items || []) as MarketItem[]);
      const merged = () => { const m = new Map(prevItems.map(i => [i.id, i])); for (const [k, v] of wanted) m.set(k, v); return [...m.values()]; };
      const savePartial = () => { setSync(id, { found: wanted.size }); if (wanted.size) db.saveMarketCatalog({ id, at: Date.now(), items: merged() }); };
      let baseTotal: number | null = null;
      const pull = async (query: Record<string, string>, maxPages: number) => {
        for (let page = 1; page <= maxPages; page++) {
          if (Date.now() - started > 25 * 60_000) { complete = false; return; }
          setSync(id, { note: `Loading products${query.category_id ? ' of category ' + query.category_id : query.search ? ' for "' + query.search + '"' : ''}, page ${page}` });
          const d = await http(id, 'GET', '/listings', { query: { ...query, per_page: '100', page: String(page) }, wait: 6 });
          setSync(id, { error: '' });
          const rows = arrayIn(d);
          if (page === 1 && baseTotal !== null && num(d?.meta?.total) === baseTotal) return; // the provider ignored the filter: skip it
          for (const r of rows) {
            const group = groupOf(String(r?.title || ''), String(r?.category?.title || ''));
            const price = num(r?.price);
            if (!group || r?.id === undefined || price === null || price <= 0) continue;
            const stock = Math.max(0, num(r.available_stock) ?? 0);
            wanted.set(String(r.id), { id: String(r.id), name: String(r.title || 'Account').slice(0, 200), category: group, price, stock, inStock: stock > 0 }); // price is in USD
          }
          savePartial();
          if (!rows.length || !(Number(d?.meta?.current_page) < Number(d?.meta?.last_page))) return;
          await sleep(4600);
        }
      };
      const attempt = async (query: Record<string, string>, maxPages: number) => {
        try { await pull(query, maxPages); } catch (e: any) { if (e?.status === 401) throw e; lastError = e; complete = false; setSync(id, { error: String(e?.message || e).slice(0, 200) }); }
        savePartial(); await sleep(4600);
      };
      // 1) the provider's main categories (paged, 100 at a time), keeping only the ones named like a wanted platform
      const catIds: string[] = [];
      try {
        for (let pg = 1; pg <= 20; pg++) {
          setSync(id, { note: `Reading categories, page ${pg}` });
          if (pg > 1) await sleep(4600); // AccsZone allows about 15 catalogue requests a minute
          const d = await http(id, 'GET', '/categories', { query: { per_page: '100', page: String(pg) }, wait: 6 });
          const rows = arrayIn(d);
          for (const c of rows) if (c?.id !== undefined && groupOf('', String(c.title || c.name || ''))) catIds.push(String(c.id));
          if (!rows.length || !(Number(d?.meta?.current_page) < Number(d?.meta?.last_page))) break;
        }
      } catch (e: any) { if (e?.status === 401) throw e; lastError = e; complete = false; setSync(id, { error: `Categories: HTTP ${e?.status || '?'} ${String(e?.message || e)}`.slice(0, 240) }); }
      setSync(id, { note: `${new Set(catIds).size} matching categories found` });
      for (const cid of [...new Set(catIds)]) await attempt({ category_id: cid }, 30);
      // 2) no category matched by name: search for each wanted platform instead
      if (!wanted.size) {
        const WORDS = ['facebook', 'tiktok', 'instagram', 'twitter', 'gmail', 'google voice', 'whatsapp', 'telegram', 'threads', 'hotmail', 'outlook', 'yahoo', 'pinterest', 'esim', 'grindr', 'snapchat', 'discord', 'twitch', 'reddit'];
        for (const w of WORDS) await attempt({ search: w }, 10);
      }
      // 3) last resort, like the other site: walk the whole list (the name filter still applies)
      if (!wanted.size) await attempt({}, 100);
      if (!wanted.size && lastError) throw lastError;
      items.push(...(complete && wanted.size ? wanted.values() : merged()));
      if (complete && wanted.size) db.saveMarketCatalog({ id: id + '-done', at: Date.now(), items: [] }); // a full download finished: no new one is needed for 30 minutes
    } else {
      for (const r of arrayIn(await http(id, 'GET', '/products'))) { const n = normalize(r, catNames); if (n) items.push(n); }
    }
    const uniq = [...new Map(items.map(i => [i.id, i])).values()].slice(0, style === 'accszone' ? 20000 : 4000);
    cache.set(id, { at: Date.now(), list: uniq });
    return uniq;
  } catch (e) {
    if (hit) return hit.list;
    throw e;
  }
}

/** One plain request for the category list, so the admin can see exactly what AccsZone answers (or that nothing answers). */
async function diagnoseCatalogue(id: string): Promise<string> {
  const cfg = sourceConfig(id); const t0 = Date.now();
  const left = (blockedUntil.get(id) || 0) - t0;
  if (left > 0) return `Category test skipped: AccsZone is blocking this account for about ${Math.ceil(left / 1000)} more seconds. Do not press anything until then.`;
  const ctrl = new AbortController(); const timer = setTimeout(() => ctrl.abort(), 15_000);
  try {
    const r = await fetch(baseUrl(id) + '/categories?per_page=100&page=1', { headers: { 'X-API-Key': cfg.apiKey, Accept: 'application/json' }, signal: ctrl.signal });
    const text = await r.text(); const ms = Date.now() - t0;
    if (r.status === 429) blockedUntil.set(id, Date.now() + Math.min(330, Math.max(5, Number(r.headers.get('retry-after')) || 30)) * 1000 + 1000);
    let d: any = null; try { d = JSON.parse(text); } catch { /* shown below */ }
    const rows = arrayIn(d); const matched = rows.filter((c: any) => groupOf('', String(c?.title || ''))).map((c: any) => String(c.title));
    return `Category test: HTTP ${r.status} in ${ms}ms, requests left ${r.headers.get('x-ratelimit-remaining') ?? '?'}, retry-after ${r.headers.get('retry-after') ?? 'none'}, ${rows.length} categories, ${matched.length} match (${matched.slice(0, 6).join(', ')})${d ? '' : ' | not JSON: ' + text.slice(0, 120)}${d && d.success === false ? ' | message: ' + String(d.message).slice(0, 120) : ''}`;
  } catch (e: any) { return `Category test failed after ${Date.now() - t0}ms: ${e?.name === 'AbortError' ? 'no answer from AccsZone in 15 seconds' : (e?.cause?.code || e?.message || e)}`; }
  finally { clearTimeout(timer); }
}

// ---- saved catalog: customers are served from the database at once; the provider is refreshed in the background
const REFRESH_MS = 60_000;
const inflight = new Map<string, Promise<MarketItem[]>>();
function refreshInBackground(id: string): Promise<MarketItem[]> {
  const cur = inflight.get(id); if (cur) return cur;
  setSync(id, { running: true, error: '', at: Date.now() });
  const p = fetchCatalog(id, true).then(list => {
    setSync(id, { running: false, found: list.length, finishedAt: Date.now() });
    const prev = db.getMarketCatalog(id);
    if (!prev || meta(id)?.style === 'accszone' || JSON.stringify(prev.items) !== JSON.stringify(list)) db.saveMarketCatalog({ id, at: Date.now(), items: list });
    return list;
  }).finally(() => inflight.delete(id));
  p.catch(e => { const m = `${e?.status ? 'HTTP ' + e.status + ': ' : ''}${String(e?.message || e)}`.slice(0, 240); setSync(id, { running: false, error: m, lastError: m, failedAt: Date.now(), finishedAt: Date.now() }); console.error(`[market] refresh of ${id} failed: ${e?.message}`); });
  return p;
}
/** Instant: memory, then the saved copy. Only waits for the provider the very first time, when nothing is saved yet. */
/** Dollar-priced sources are saved in USD and converted on every read, so a new rate applies at once. */
const inNaira = (id: string, list: MarketItem[]) => meta(id)?.style === 'accszone' ? list.map(i => ({ ...i, price: round2(i.price * usdRate()) })) : list;
export async function getSavedCatalog(id: string): Promise<MarketItem[]> {
  if (id.endsWith('-block') || id.endsWith('-done')) return [];
  const mem = cache.get(id);
  const snap = db.getMarketCatalog(id);
  const best = mem && (!snap || mem.at >= snap.at) ? { at: mem.at, items: mem.list } : snap ? { at: snap.at, items: snap.items as MarketItem[] } : null;
  const slow = meta(id)?.style === 'accszone'; // rat
