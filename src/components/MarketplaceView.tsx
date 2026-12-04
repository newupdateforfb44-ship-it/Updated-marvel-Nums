import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Store, Search, ChevronLeft, Loader2, History, ShoppingBag, Copy, Check, Wallet, Minus, Plus } from 'lucide-react';
import { Page, PageHeader, WalletChip, Tabs, Chips, BackButton, EmptyState, FocusCard, SearchBox } from './ui/PageKit';
import { Select } from './ui/Select';
import { api } from '../api/client';
import { MarketCategoryView, MarketItemView, MarketOrderView } from '../types';

interface HomeSource { id: string; label: string; categories: MarketCategoryView[]; error: string }

const money = (n: number) => `₦${n.toLocaleString('en-NG', { maximumFractionDigits: 2 })}`;
const MAX_QTY = 20;

interface Props { walletBalance: number; onOpenFundWallet: () => void; onBalanceUpdated: (n: number) => void }

/** Marketplace: every provider is one section on this page. Customers never see where an item is sourced from beyond the section name. */
export const MarketplaceView: React.FC<Props> = ({ walletBalance, onOpenFundWallet, onBalanceUpdated }) => {
  const [sources, setSources] = useState<HomeSource[] | null>(null);
  const [active, setActive] = useState<string>('');
  const [tab, setTab] = useState<'shop' | 'orders'>('shop');
  const [error, setError] = useState('');

  const load = useCallback(() => {
    api.getMarketHome().then(r => { setSources(r.sources); setActive(a => (r.sources.some(s => s.id === a) ? a : r.sources[0]?.id || '')); }).catch(e => { setError(e.message || 'Could not load.'); setSources(s => s || []); });
  }, []);
  useEffect(() => { load(); }, [load]);

  return (
    <Page>
      <PageHeader icon={Store} title="Marketplace" subtitle="Accounts and more from all our providers, in one place." actions={<WalletChip balance={walletBalance} onClick={onOpenFundWallet} />} />
      <Tabs value={tab} onChange={setTab} items={[{ id: 'shop', label: 'Shop', icon: ShoppingBag }, { id: 'orders', label: 'My orders', icon: History }]} />

      {tab === 'orders' ? <Orders /> : sources === null ? <div className="skeleton h-40 rounded-2xl" /> : sources.length === 0 ? (
        <EmptyState icon={Store} title="Nothing here yet" text={error || 'Items will appear here very soon. Please check back later.'} />
      ) : (
        <>
          <Chips value={active} onChange={setActive} items={sources.map(x => ({ id: x.id, label: x.label }))} />
          {active && <Section key={active} sourceId={active} cats={sources.find(s => s.id === active)?.categories || []} loadError={sources.find(s => s.id === active)?.error || ''} reload={load} walletBalance={walletBalance} onOpenFundWallet={onOpenFundWallet} onBalanceUpdated={onBalanceUpdated} />}
        </>
      )}
    </Page>
  );
};

const Section: React.FC<{ sourceId: string; cats: MarketCategoryView[]; loadError: string; reload: () => void } & Props> = ({ sourceId, cats, loadError: error, reload, walletBalance, onOpenFundWallet, onBalanceUpdated }) => {
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('');
  const [pick, setPick] = useState<MarketItemView | null>(null);
  const [bought, setBought] = useState<MarketOrderView | null>(null);

  const shown = useMemo(() => {
    const term = q.trim().toLowerCase();
    return cats.filter(c => !cat || c.category === cat).map(c => ({ ...c, products: c.products.filter(p => !term || p.name.toLowerCase().includes(term)) })).filter(c => c.products.length);
  }, [cats, q, cat]);

  if (bought) return <Receipt order={bought} onDone={() => { setBought(null); setPick(null); reload(); }} />;
  if (pick) return <Buy item={pick} sourceId={sourceId} walletBalance={walletBalance} onOpenFundWallet={onOpenFundWallet} onBalanceUpdated={onBalanceUpdated} onBack={() => setPick(null)} onBought={setBought} />;

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row gap-2">
        <SearchBox icon={Search} value={q} onChange={setQ} placeholder="Search items" />
        <div className="sm:w-56"><Select value={cat} onChange={setCat} title="Category" options={[{ value: '', label: 'All categories' }, ...cats.map(c => ({ value: c.category, label: c.category }))]} /></div>
      </div>
      {error ? <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 text-sm text-slate-400">{error}</div> : shown.length === 0 ? <EmptyState icon={Search} title="No items found" text="Try a different search or category." /> : shown.map(c => (
        <div key={c.category} className="space-y-2">
          <h3 className="text-[11px] uppercase tracking-wider font-bold text-slate-500">{c.category}</h3>
          <div className="grid sm:grid-cols-2 gap-2.5">
            {c.products.map(p => (
              <button key={p.id} disabled={!p.inStock} onClick={() => setPick(p)} className="text-left p-4 rounded-2xl bg-slate-900 border border-slate-800 hover:border-emerald-500/50 disabled:opacity-50 disabled:hover:border-slate-800 transition-colors">
                <div className="text-sm font-bold text-slate-50 leading-snug">{p.name}</div>
                {p.description && <div className="text-[11px] text-slate-400 mt-1 line-clamp-2">{p.description}</div>}
                <div className="flex items-center justify-between mt-3">
                  <span className="text-sm font-black font-mono text-emerald-700">{money(p.price)}</span>
                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${p.inStock ? 'bg-emerald-500/15 text-emerald-700' : 'bg-slate-800 text-slate-400'}`}>{p.inStock ? (p.stock !== null ? `${p.stock.toLocaleString()} in stock` : 'In stock') : 'Sold out'}</span>
                </div>
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
};

const Buy: React.FC<{ item: MarketItemView; sourceId: string; onBack: () => void; onBought: (o: MarketOrderView) => void } & Props> = ({ item, sourceId, walletBalance, onOpenFundWallet, onBalanceUpdated, onBack, onBought }) => {
  const [qty, setQty] = useState(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const max = Math.min(MAX_QTY, item.stock ?? MAX_QTY);
  const total = Math.round(item.price * qty * 100) / 100;
  const short = walletBalance < total;

  const submit = async () => {
    setBusy(true); setError('');
    try { const r = await api.buyMarketProduct({ sourceId, productId: item.id, quantity: qty }); onBalanceUpdated(r.newBalance); onBought(r.order); }
    catch (e: any) { setError(e.message || 'Could not complete the purchase.'); setBusy(false); }
  };

  return (
    <div className="max-w-lg mx-auto space-y-4 page-enter">
      <BackButton onClick={onBack} />
      <div className="p-5 sm:p-6 rounded-3xl bg-slate-900 border border-slate-800 shadow-xl space-y-4">
        <div>
          <div className="text-[10px] uppercase tracking-wider font-bold text-slate-500">{item.category}</div>
          <h2 className="text-base font-extrabold text-slate-50 leading-snug">{item.name}</h2>
          {item.description && <p className="text-xs text-slate-400 mt-1 whitespace-pre-wrap">{item.description}</p>}
        </div>
        <div className="flex items-center justify-between">
          <span className="text-xs text-slate-400">Price each</span><span className="text-sm font-black font-mono text-slate-50">{money(item.price)}</span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-xs text-slate-400">Quantity</span>
          <div className="flex items-center gap-2">
            <button onClick={() => setQty(q => Math.max(1, q - 1))} className="w-8 h-8 rounded-lg bg-slate-800 flex items-center justify-center" aria-label="Less"><Minus className="w-4 h-4" /></button>
            <span className="w-8 text-center text-sm font-bold font-mono text-slate-50">{qty}</span>
            <button onClick={() => setQty(q => Math.min(max, q + 1))} className="w-8 h-8 rounded-lg bg-slate-800 flex items-center justify-center" aria-label="More"><Plus className="w-4 h-4" /></button>
          </div>
        </div>
        <div className="flex items-center justify-between pt-3 border-t border-slate-800">
          <span className="text-xs font-bold text-slate-300">Total</span><span className="text-lg font-black font-mono text-emerald-700">{money(total)}</span>
        </div>
        {error && <div className="text-xs text-rose-600 bg-rose-500/10 border border-rose-500/20 rounded-xl p-3">{error}</div>}
        {short ? (
          <button onClick={onOpenFundWallet} className="w-full py-3 rounded-xl bg-amber-400 text-slate-900 text-sm font-bold inline-flex items-center justify-center gap-2"><Wallet className="w-4 h-4" /> Fund wallet to buy</button>
        ) : (
          <button onClick={submit} disabled={busy} className="w-full py-3 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-sm font-bold disabled:opacity-60 inline-flex items-center justify-center gap-2">{busy ? <><Loader2 className="w-4 h-4 animate-spin" /> Processing...</> : `Buy now for ${money(total)}`}</button>
        )}
      </div>
    </div>
  );
};

const Keys: React.FC<{ keys: string[] }> = ({ keys }) => {
  const [done, setDone] = useState(false);
  const text = keys.join('\n');
  return (
    <div className="space-y-2">
      <pre className="text-[11px] font-mono bg-slate-950 border border-slate-800 rounded-xl p-3 whitespace-pre-wrap break-all max-h-64 overflow-auto text-slate-200 select-all">{text}</pre>
      <button onClick={() => { navigator.clipboard?.writeText(text).then(() => { setDone(true); setTimeout(() => setDone(false), 1800); }).catch(() => {}); }} className="px-3 py-1.5 rounded-lg bg-slate-800 text-xs font-bold text-slate-200 inline-flex items-center gap-1.5">{done ? <><Check className="w-3.5 h-3.5" /> Copied</> : <><Copy className="w-3.5 h-3.5" /> Copy all</>}</button>
    </div>
  );
};

const Receipt: React.FC<{ order: MarketOrderView; onDone: () => void }> = ({ order, onDone }) => (
  <FocusCard>
    <div className="flex items-center gap-2"><span className="w-8 h-8 rounded-full bg-emerald-500/15 flex items-center justify-center"><Check className="w-4 h-4 text-emerald-700" /></span><h2 className="text-base font-extrabold text-slate-50">{order.status === 'REVIEW' ? 'Order received' : 'Purchase complete'}</h2></div>
    <div className="text-xs text-slate-400">Order <b className="font-mono text-slate-50">{order.orderNo}</b> • {order.quantity} × {order.productName} • {money(order.charge)}</div>
    {order.status === 'REVIEW'
      ? <p className="text-xs text-amber-700 bg-amber-500/10 border border-amber-500/20 rounded-xl p-3">We are confirming this order with the provider. It will show in My orders as soon as it is ready. If it cannot be delivered, your money is returned automatically.</p>
      : <Keys keys={order.keys} />}
    <p className="text-[11px] text-slate-500">Keep your order number if you ever need help.</p>
    <button onClick={onDone} className="w-full py-3 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-sm font-bold">Done</button>
  </FocusCard>
);

const Orders: React.FC = () => {
  const [orders, setOrders] = useState<MarketOrderView[] | null>(null);
  const [q, setQ] = useState('');
  const [open, setOpen] = useState('');
  useEffect(() => { api.getMarketOrders().then(r => setOrders(r.orders)).catch(() => setOrders([])); }, []);
  const list = (orders || []).filter(o => !q.trim() || (o.orderNo + o.productName).toLowerCase().includes(q.trim().toLowerCase().replace(/^#/, '')));
  if (orders === null) return <div className="skeleton h-40 rounded-2xl" />;
  return (
    <div className="space-y-3">
      <div className="flex"><SearchBox icon={Search} value={q} onChange={setQ} placeholder="Search by order number or item" /></div>
      {list.length === 0 ? <EmptyState icon={History} title="No orders yet" text="Your marketplace purchases will show here." /> : list.map(o => (
        <div key={o.id} className="rounded-2xl bg-slate-900 border border-slate-800 overflow-hidden">
          <button onClick={() => setOpen(open === o.id ? '' : o.id)} className="w-full text-left p-4 flex items-center gap-3">
            <div className="flex-1 min-w-0">
              <div className="text-sm font-bold text-slate-50 truncate">{o.quantity} × {o.productName}</div>
              <div className="text-[11px] text-slate-500 font-mono">{o.orderNo} • {new Date(o.createdAt).toLocaleString()}</div>
            </div>
            <div className="text-right shrink-0">
              <div className="text-sm font-black font-mono text-slate-50">{money(o.charge)}</div>
              <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${o.status === 'DELIVERED' ? 'bg-emerald-500/15 text-emerald-700' : o.status === 'REFUNDED' ? 'bg-sky-500/15 text-sky-700' : 'bg-amber-500/15 text-amber-700'}`}>{o.status === 'DELIVERED' ? 'Delivered' : o.status === 'REFUNDED' ? 'Refunded' : 'Being confirmed'}</span>
            </div>
          </button>
          {open === o.id && o.status === 'DELIVERED' && <div className="px-4 pb-4"><Keys keys={o.keys} /></div>}
        </div>
      ))}
    </div>
  );
};
