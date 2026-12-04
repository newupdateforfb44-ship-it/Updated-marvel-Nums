import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { RefreshCw, Search, Eye, EyeOff, Loader2, Undo2, Save, Plug, Plus, Trash2, Package, PackageCheck } from 'lucide-react';
import { Tabs, Chips } from './ui/PageKit';
import { confirmDialog, promptDialog } from './ui/Dialogs';
import { Select } from './ui/Select';
import { api } from '../api/client';
import { AdminManualProduct, AdminManualStockItem, AdminMarketOrder, AdminMarketProviderItem, AdminMarketSource } from '../types';

type Feedback = (f: { type: 'success' | 'error'; message: string }) => void;

const card = 'p-5 rounded-2xl bg-slate-900 border border-slate-800';
const input = 'w-full rounded-xl bg-slate-950 border border-slate-700 focus:border-emerald-500 outline-none px-3 py-2.5 text-sm text-slate-50 placeholder:text-slate-500';
const label = 'block text-[10px] uppercase tracking-wider font-bold text-slate-500 mb-1';
const primary = 'px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-bold disabled:opacity-50 inline-flex items-center gap-1.5';
const ghost = 'px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-slate-300 hover:bg-slate-800 text-xs font-bold disabled:opacity-50 inline-flex items-center gap-1.5';
const money = (n: number) => `₦${n.toLocaleString('en-NG', { maximumFractionDigits: 2 })}`;

// One colour per source so an order can be traced to where it was bought at a glance.
const SRC_CLS: Record<string, string> = {
  mk1: 'bg-sky-500/15 text-sky-700', mk2: 'bg-violet-500/15 text-violet-700', mk3: 'bg-orange-500/15 text-orange-700', manual: 'bg-emerald-500/15 text-emerald-700'
};
export const SourceBadge: React.FC<{ id: string; text: string }> = ({ id, text }) => <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${SRC_CLS[id] || 'bg-slate-800 text-slate-400'}`}>{text}</span>;

export const AdminMarket: React.FC<{ onFeedback: Feedback }> = ({ onFeedback }) => {
  const [sources, setSources] = useState<AdminMarketSource[] | null>(null);
  const [active, setActive] = useState('orders');
  const [section, setSection] = useState<'products' | 'settings'>('products');

  const load = useCallback(async () => {
    try { setSources((await api.admin.getMarketSourcesAdmin()).sources); }
    catch (e: any) { onFeedback({ type: 'error', message: e.message || 'Could not load.' }); setSources([]); }
  }, [onFeedback]);
  useEffect(() => { load(); }, [load]);

  const src = sources?.find(s => s.id === active);
  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-extrabold text-slate-50">Marketplace</h2>
        <p className="text-xs text-slate-400">Three provider sources plus your own stock. Every order is marked with where it was bought, so you can trace any problem back to its source.</p>
      </div>
      <Chips value={active} onChange={setActive} items={[{ id: 'orders', label: 'All orders' }, ...(sources || []).map(s => ({ id: s.id, label: s.label + (s.available ? '' : ' (off)') }))]} />

      {sources === null ? <div className="skeleton h-40 rounded-2xl" /> : active === 'orders' ? <Orders sources={sources} onFeedback={onFeedback} /> : !src ? null : (
        <>
          <Tabs value={section} onChange={setSection} items={[{ id: 'products', label: src.manual ? 'Our stock' : 'Items & prices' }, { id: 'settings', label: 'Settings' }]} />
          {section === 'settings' ? <Settings key={src.id} src={src} reload={load} onFeedback={onFeedback} />
            : src.manual ? <Manual onFeedback={onFeedback} /> : <Provider key={src.id} src={src} onFeedback={onFeedback} />}
        </>
      )}
    </div>
  );
};

const Settings: React.FC<{ src: AdminMarketSource; reload: () => void; onFeedback: Feedback }> = ({ src, reload, onFeedback }) => {
  const [f, setF] = useState({ label: src.label, apiUrl: src.apiUrl, apiKey: '', markupPercent: String(src.markupPercent), markupFixed: String(src.markupFixed), enabled: src.enabled });
  const [busy, setBusy] = useState(false);
  const [test, setTest] = useState<Awaited<ReturnType<typeof api.admin.testMarketSource>> | null>(null);
  const save = async () => {
    setBusy(true);
    try {
      const body: Record<string, unknown> = { label: f.label, enabled: f.enabled, markupPercent: Number(f.markupPercent), markupFixed: Number(f.markupFixed) };
      if (!src.manual) { body.apiUrl = f.apiUrl; if (f.apiKey.trim()) body.apiKey = f.apiKey.trim(); }
      await api.admin.saveMarketSettings(src.id, body);
      onFeedback({ type: 'success', message: 'Saved.' }); setF(x => ({ ...x, apiKey: '' })); reload();
    } catch (e: any) { onFeedback({ type: 'error', message: e.message || 'Could not save.' }); } finally { setBusy(false); }
  };
  const runTest = async () => { setBusy(true); setTest(null); try { setTest(await api.admin.testMarketSource(src.id)); } catch (e: any) { setTest({ ok: false, error: e.message }); } finally { setBusy(false); } };
  return (
    <div className={card + ' space-y-4 max-w-2xl'}>
      <div className="grid sm:grid-cols-2 gap-4">
        <div><span className={label}>Name customers see</span><input className={input} value={f.label} onChange={e => setF({ ...f, label: e.target.value })} /></div>
        <div><span className={label}>Show to customers</span>
          <Select value={f.enabled ? '1' : '0'} onChange={v => setF({ ...f, enabled: v === '1' })} options={[{ value: '1', label: 'Yes' }, { value: '0', label: 'No (hidden)' }]} className="!bg-slate-950" /></div>
        {!src.manual && <>
          <div className="sm:col-span-2"><span className={label}>API address</span><input className={input + ' font-mono'} value={f.apiUrl} onChange={e => setF({ ...f, apiUrl: e.target.value })} /></div>
          <div className="sm:col-span-2"><span className={label}>API key ({src.keyConfigured ? `saved: ${src.keyMasked}` : 'not set'})</span><input className={input + ' font-mono'} type="password" autoComplete="off" placeholder={src.keyConfigured ? 'Leave empty to keep the saved key' : 'Paste the key from the provider'} value={f.apiKey} onChange={e => setF({ ...f, apiKey: e.target.value })} /></div>
          <div><span className={label}>Profit on top (%)</span><input className={input} inputMode="decimal" value={f.markupPercent} onChange={e => setF({ ...f, markupPercent: e.target.value })} /></div>
          <div><span className={label}>Plus fixed profit per item (₦)</span><input className={input} inputMode="decimal" value={f.markupFixed} onChange={e => setF({ ...f, markupFixed: e.target.value })} /></div>
        </>}
      </div>
      <div className="flex flex-wrap gap-2">
        <button onClick={save} disabled={busy} className={primary}><Save className="w-3.5 h-3.5" /> Save</button>
        {!src.manual && <button onClick={runTest} disabled={busy || !src.keyConfigured} className={ghost}>{busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plug className="w-3.5 h-3.5" />} Test connection</button>}
      </div>
      {test && (test.ok
        ? <div className="text-xs bg-emerald-500/10 border border-emerald-500/20 rounded-xl p-3 space-y-1 text-slate-300"><div>Connected. Provider balance: <b>{String(test.balance ?? 'unknown')} {test.currency}</b></div><div>{test.products} items found.</div><div className="font-mono text-[11px] break-all">First item: {test.sample}</div></div>
        : <div className="text-xs bg-rose-500/10 border border-rose-500/20 rounded-xl p-3 text-rose-700">Failed: {test.error}</div>)}
    </div>
  );
};

const Provider: React.FC<{ src: AdminMarketSource; onFeedback: Feedback }> = ({ src, onFeedback }) => {
  const [rows, setRows] = useState<AdminMarketProviderItem[] | null>(null);
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState('');
  const [edit, setEdit] = useState<{ id: string; v: string } | null>(null);
  const load = useCallback(async (refresh = false) => {
    setBusy('load');
    try { setRows((await api.admin.getMarketProviderProducts(src.id, refresh)).products); }
    catch (e: any) { onFeedback({ type: 'error', message: e.message || 'Could not load items.' }); setRows([]); } finally { setBusy(''); }
  }, [src.id, onFeedback]);
  useEffect(() => { load(); }, [load]);
  const list = useMemo(() => (rows || []).filter(r => !q.trim() || (r.name + r.category).toLowerCase().includes(q.trim().toLowerCase())).slice(0, 300), [rows, q]);
  const toggle = async (r: AdminMarketProviderItem) => {
    try { await api.admin.setMarketHidden(src.id, [r.id], !r.hidden); setRows(rs => rs!.map(x => x.id === r.id ? { ...x, hidden: !r.hidden } : x)); }
    catch (e: any) { onFeedback({ type: 'error', message: e.message }); }
  };
  const saveOverride = async (id: string, v: string) => {
    try { await api.admin.setMarketOverride(src.id, id, v.trim() ? Number(v) : null); setEdit(null); load(); onFeedback({ type: 'success', message: v.trim() ? 'Price saved.' : 'Back to automatic price.' }); }
    catch (e: any) { onFeedback({ type: 'error', message: e.message }); }
  };
  return (
    <div className="space-y-3">
      <div className="flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1"><Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" /><input className={input + ' pl-10'} placeholder="Search items" value={q} onChange={e => setQ(e.target.value)} /></div>
        <button onClick={() => load(true)} disabled={!!busy} className={ghost}><RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} /> Refresh from provider</button>
      </div>
      {rows === null ? <div className="skeleton h-40 rounded-2xl" /> : rows.length === 0 ? <div className={card + ' text-xs text-slate-400'}>No items loaded. Check the key in Settings and use Test connection.</div> : (
        <div className="rounded-2xl border border-slate-800 overflow-hidden divide-y divide-slate-800 bg-slate-900">
          {list.map(r => (
            <div key={r.id} className={`p-3 flex flex-wrap items-center gap-3 ${r.hidden ? 'opacity-50' : ''}`}>
              <div className="flex-1 min-w-[180px]"><div className="text-xs font-bold text-slate-50">{r.name}</div><div className="text-[11px] text-slate-500">{r.category} • stock {r.stock ?? 'unknown'}</div></div>
              <div className="text-[11px] text-slate-400 font-mono">cost {money(r.price)}</div>
              {edit?.id === r.id ? (
                <form onSubmit={e => { e.preventDefault(); saveOverride(r.id, edit.v); }} className="flex gap-1.5"><input autoFocus className={input + ' !w-24 !py-1.5'} inputMode="decimal" placeholder="auto" value={edit.v} onChange={e => setEdit({ id: r.id, v: e.target.value })} /><button className={primary + ' !py-1.5'}>Save</button></form>
              ) : (
                <button onClick={() => setEdit({ id: r.id, v: r.override ? String(r.override) : '' })} className="text-[11px] font-mono font-bold text-emerald-700 hover:underline">sell {money(r.sellPrice)}{r.override ? ' (set)' : ''}</button>
              )}
              <button onClick={() => toggle(r)} className={ghost + ' !px-2.5'} title={r.hidden ? 'Show to customers' : 'Hide from customers'}>{r.hidden ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}</button>
            </div>
          ))}
        </div>
      )}
      {rows && rows.length > 300 && <p className="text-[11px] text-slate-500">Showing the first 300 matches. Use search to find others.</p>}
    </div>
  );
};

const Manual: React.FC<{ onFeedback: Feedback }> = ({ onFeedback }) => {
  const [products, setProducts] = useState<AdminManualProduct[] | null>(null);
  const [form, setForm] = useState<{ id: string | null; name: string; description: string; category: string; price: string; costPrice: string } | null>(null);
  const [stockFor, setStockFor] = useState<AdminManualProduct | null>(null);
  const load = useCallback(async () => { try { setProducts((await api.admin.getManualProducts()).products); } catch (e: any) { onFeedback({ type: 'error', message: e.message }); setProducts([]); } }, [onFeedback]);
  useEffect(() => { load(); }, [load]);
  const save = async () => {
    if (!form) return;
    try { await api.admin.saveManualProduct(form.id, { name: form.name, description: form.description, category: form.category, price: Number(form.price), costPrice: Number(form.costPrice || 0) }); setForm(null); load(); onFeedback({ type: 'success', message: 'Saved.' }); }
    catch (e: any) { onFeedback({ type: 'error', message: e.message }); }
  };
  const remove = async (p: AdminManualProduct) => {
    if (!(await confirmDialog({ title: `Delete "${p.name}"?`, message: 'Products that already sold are only hidden, so old orders stay traceable.', confirmText: 'Delete', tone: 'danger' }))) return;
    try { await api.admin.deleteManualProduct(p.id); load(); } catch (e: any) { onFeedback({ type: 'error', message: e.message }); }
  };
  const toggle = async (p: AdminManualProduct) => { try { await api.admin.saveManualProduct(p.id, { isActive: !p.isActive }); load(); } catch (e: any) { onFeedback({ type: 'error', message: e.message }); } };

  if (stockFor) return <Stock product={stockFor} onBack={() => { setStockFor(null); load(); }} onFeedback={onFeedback} />;
  return (
    <div className="space-y-3">
      <div className="flex justify-between items-center"><p className="text-xs text-slate-400">Accounts you stock yourself. Customers see them under the section named "Our Stock" (you can rename it in Settings).</p><button onClick={() => setForm({ id: null, name: '', description: '', category: '', price: '', costPrice: '' })} className={primary}><Plus className="w-3.5 h-3.5" /> New product</button></div>
      {form && (
        <div className={card + ' space-y-3'}>
          <div className="grid sm:grid-cols-2 gap-3">
            <div><span className={label}>Name</span><input className={input} value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} /></div>
            <div><span className={label}>Category</span><input className={input} placeholder="e.g. Facebook accounts" value={form.category} onChange={e => setForm({ ...form, category: e.target.value })} /></div>
            <div><span className={label}>Selling price each (₦)</span><input className={input} inputMode="decimal" value={form.price} onChange={e => setForm({ ...form, price: e.target.value })} /></div>
            <div><span className={label}>What it cost you each (₦)</span><input className={input} inputMode="decimal" value={form.costPrice} onChange={e => setForm({ ...form, costPrice: e.target.value })} /></div>
            <div className="sm:col-span-2"><span className={label}>Description (optional)</span><textarea className={input} rows={2} value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} /></div>
          </div>
          <div className="flex gap-2"><button onClick={save} className={primary}><Save className="w-3.5 h-3.5" /> Save</button><button onClick={() => setForm(null)} className={ghost}>Cancel</button></div>
        </div>
      )}
      {products === null ? <div className="skeleton h-32 rounded-2xl" /> : products.length === 0 ? <div className={card + ' text-xs text-slate-400'}>No products yet. Create one, then add accounts to it.</div> : (
        <div className="rounded-2xl border border-slate-800 overflow-hidden divide-y divide-slate-800 bg-slate-900">
          {products.map(p => (
            <div key={p.id} className={`p-3 flex flex-wrap items-center gap-3 ${p.isActive ? '' : 'opacity-50'}`}>
              <div className="flex-1 min-w-[180px]"><div className="text-xs font-bold text-slate-50">{p.name}</div><div className="text-[11px] text-slate-500">{p.category} • {money(p.price)} each • cost {money(p.costPrice)}</div></div>
              <div className="text-[11px] text-slate-400"><b className="text-slate-50">{p.stock}</b> in stock • {p.sold} sold</div>
              <button onClick={() => setStockFor(p)} className={ghost}><Package className="w-3.5 h-3.5" /> Stock</button>
              <button onClick={() => setForm({ id: p.id, name: p.name, description: p.description, category: p.category, price: String(p.price), costPrice: String(p.costPrice) })} className={ghost}>Edit</button>
              <button onClick={() => toggle(p)} className={ghost + ' !px-2.5'} title={p.isActive ? 'Hide' : 'Show'}>{p.isActive ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}</button>
              <button onClick={() => remove(p)} className={ghost + ' !px-2.5 text-rose-600'} aria-label="Delete"><Trash2 className="w-3.5 h-3.5" /></button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

const Stock: React.FC<{ product: AdminManualProduct; onBack: () => void; onFeedback: Feedback }> = ({ product, onBack, onFeedback }) => {
  const [items, setItems] = useState<AdminManualStockItem[] | null>(null);
  const [text, setText] = useState('');
  const [mode, setMode] = useState<'line' | 'blank'>('line');
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => { try { setItems((await api.admin.getManualStock(product.id)).items); } catch (e: any) { onFeedback({ type: 'error', message: e.message }); setItems([]); } }, [product.id, onFeedback]);
  useEffect(() => { load(); }, [load]);
  const add = async () => {
    setBusy(true);
    try { const r = await api.admin.addManualStock(product.id, text, mode); onFeedback({ type: 'success', message: `${r.added} added.` }); setText(''); load(); }
    catch (e: any) { onFeedback({ type: 'error', message: e.message }); } finally { setBusy(false); }
  };
  const del = async (id: string) => { try { await api.admin.deleteManualStockItem(id); load(); } catch (e: any) { onFeedback({ type: 'error', message: e.message }); } };
  return (
    <div className="space-y-4">
      <button onClick={onBack} className={ghost}>← Back to products</button>
      <div className={card + ' space-y-3'}>
        <h3 className="text-sm font-extrabold text-slate-50">Add stock to {product.name}</h3>
        <textarea className={input + ' font-mono'} rows={6} placeholder="Paste the accounts here" value={text} onChange={e => setText(e.target.value)} />
        <div className="flex flex-wrap items-center gap-3">
          <div className="w-full sm:w-72"><Select value={mode} onChange={setMode} options={[{ value: 'line', label: 'One account per line' }, { value: 'blank', label: 'Accounts separated by a blank line' }]} className="!bg-slate-950" /></div>
          <button onClick={add} disabled={busy || !text.trim()} className={primary}><PackageCheck className="w-3.5 h-3.5" /> Add to stock</button>
        </div>
      </div>
      {items === null ? <div className="skeleton h-24 rounded-2xl" /> : (
        <div className="rounded-2xl border border-slate-800 overflow-hidden divide-y divide-slate-800 bg-slate-900">
          {items.length === 0 ? <div className="p-4 text-xs text-slate-500">No stock yet.</div> : items.map(i => (
            <div key={i.id} className="p-3 flex items-center gap-3">
              <div className="flex-1 min-w-0 text-[11px] font-mono text-slate-300 break-all line-clamp-2">{i.content}</div>
              {i.soldAt ? <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-800 text-slate-400 shrink-0">Sold • {i.orderId}</span> : <button onClick={() => del(i.id)} className={ghost + ' !px-2.5'} aria-label="Remove"><Trash2 className="w-3.5 h-3.5" /></button>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

const STATUS_CLS: Record<string, string> = { DELIVERED: 'bg-emerald-500/15 text-emerald-700', REVIEW: 'bg-rose-500/15 text-rose-700', REFUNDED: 'bg-sky-500/15 text-sky-700' };

const Orders: React.FC<{ sources: AdminMarketSource[]; onFeedback: Feedback }> = ({ sources, onFeedback }) => {
  const [orders, setOrders] = useState<AdminMarketOrder[] | null>(null);
  const [q, setQ] = useState(''); const [source, setSource] = useState(''); const [status, setStatus] = useState('');
  const [open, setOpen] = useState('');
  const [reason, setReason] = useState(''); const [keys, setKeys] = useState('');
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => { try { setOrders((await api.admin.getMarketOrdersAdmin(q, source, status)).orders); } catch (e: any) { onFeedback({ type: 'error', message: e.message }); setOrders([]); } }, [q, source, status, onFeedback]);
  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [load]);
  const act = async (fn: () => Promise<unknown>, ok: string) => { setBusy(true); try { await fn(); onFeedback({ type: 'success', message: ok }); setReason(''); setKeys(''); setOpen(''); load(); } catch (e: any) { onFeedback({ type: 'error', message: e.message }); } finally { setBusy(false); } };
  return (
    <div className="space-y-3">
      <div className="flex flex-col lg:flex-row gap-2">
        <div className="relative flex-1"><Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" /><input className={input + ' pl-10'} placeholder="Order number, product, customer, provider order or account text" value={q} onChange={e => setQ(e.target.value)} /></div>
        <div className="lg:w-48"><Select value={source} onChange={setSource} title="Source" options={[{ value: '', label: 'All sources' }, ...sources.map(s => ({ value: s.id, label: s.label }))]} /></div>
        <div className="lg:w-48"><Select value={status} onChange={setStatus} title="Status" options={[{ value: '', label: 'All statuses' }, { value: 'DELIVERED', label: 'Delivered' }, { value: 'REVIEW', label: 'Being confirmed' }, { value: 'REFUNDED', label: 'Refunded' }]} /></div>
      </div>
      {orders === null ? <div className="skeleton h-40 rounded-2xl" /> : orders.length === 0 ? <div className={card + ' text-xs text-slate-400'}>No orders found.</div> : (
        <div className="rounded-2xl border border-slate-800 overflow-hidden divide-y divide-slate-800 bg-slate-900">
          {orders.map(o => (
            <div key={o.id}>
              <button onClick={() => setOpen(open === o.id ? '' : o.id)} className="w-full text-left p-3 flex flex-wrap items-center gap-2.5 hover:bg-slate-800/40">
                <span className="text-xs font-black font-mono text-slate-50">{o.orderNo}</span>
                <SourceBadge id={o.sourceId} text={o.sourceLabel} />
                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${STATUS_CLS[o.status]}`}>{o.status === 'REVIEW' ? 'NEEDS ACTION' : o.status}</span>
                <span className="text-xs text-slate-300 flex-1 min-w-[140px] truncate">{o.quantity} × {o.productName}</span>
                <span className="text-[11px] text-slate-500">{o.customerEmail}</span>
                <span className="text-xs font-mono font-bold text-slate-50">{money(o.charge)}</span>
              </button>
              {open === o.id && (
                <div className="p-4 bg-slate-950/50 space-y-3 text-xs">
                  <div className="grid sm:grid-cols-2 gap-x-6 gap-y-1 text-slate-400">
                    <div>Bought from: <b className="text-slate-50">{o.sourceLabel}</b></div><div>Provider order: <b className="font-mono text-slate-50">{o.providerOrderId || 'None'}</b></div>
                    <div>Customer paid: <b className="font-mono text-slate-50">{money(o.charge)}</b></div><div>Our cost: <b className="font-mono text-slate-50">{money(o.cost)}</b></div>
                    <div>Customer: <b className="text-slate-50">{o.customerName}</b></div><div>Date: <b className="text-slate-50">{new Date(o.createdAt).toLocaleString()}</b></div>
                  </div>
                  {o.note && <div className="text-[11px] text-amber-700 bg-amber-500/10 border border-amber-500/20 rounded-xl p-3 break-words">{o.note}</div>}
                  {o.keys.length > 0 && <pre className="text-[11px] font-mono bg-slate-950 border border-slate-800 rounded-xl p-3 whitespace-pre-wrap break-all max-h-48 overflow-auto text-slate-300">{o.keys.join('\n')}</pre>}
                  {o.status === 'REVIEW' && (
                    <div className="space-y-2">
                      <span className={label}>Got the accounts from the provider? Paste them to deliver (one per line)</span>
                      <textarea className={input + ' font-mono'} rows={3} value={keys} onChange={e => setKeys(e.target.value)} />
                      <button disabled={busy || !keys.trim()} onClick={() => act(() => api.admin.deliverMarketOrder(o.id, keys), 'Delivered.')} className={primary}>Deliver to customer</button>
                    </div>
                  )}
                  {!o.refunded && (
                    <div className="flex flex-wrap gap-2 items-end">
                      <div className="flex-1 min-w-[200px]"><span className={label}>Refund reason</span><input className={input} value={reason} onChange={e => setReason(e.target.value)} placeholder="e.g. Account was not working" /></div>
                      <button disabled={busy || !reason.trim()} onClick={async () => { if (await confirmDialog({ title: 'Refund this order?', message: `${money(o.charge)} will be returned to ${o.customerEmail}'s wallet.\nOrder ${o.orderNo} • ${o.sourceLabel}`, confirmText: 'Refund', tone: 'danger' })) act(() => api.admin.refundMarketOrder(o.id, reason), 'Refunded.'); }} className={ghost}><Undo2 className="w-3.5 h-3.5" /> Refund {money(o.charge)}</button>
                    </div>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
