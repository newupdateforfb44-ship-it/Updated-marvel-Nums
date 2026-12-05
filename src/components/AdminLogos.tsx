import React, { useEffect, useRef, useState } from 'react';
import { ImagePlus, Loader2, Trash2, Save, Search } from 'lucide-react';
import { confirmDialog } from './ui/Dialogs';
import { api } from '../api/client';
import { Logo, setBrandLogos, findLogo } from '../brandLogos';

type Feedback = (f: { type: 'success' | 'error'; message: string }) => void;

const card = 'p-5 rounded-2xl bg-slate-900 border border-slate-800';
const input = 'w-full rounded-xl bg-slate-950 border border-slate-700 focus:border-emerald-500 outline-none px-3 py-2.5 text-sm text-slate-50 placeholder:text-slate-500';
const label = 'block text-[10px] uppercase tracking-wider font-bold text-slate-500 mb-1';

/** Shrinks any picture to a small square (128px, transparent background kept) so it loads fast and stores cheaply. */
const shrink = (file: File): Promise<string> => new Promise((resolve, reject) => {
  if (!/^image\/(png|jpe?g|webp)$/.test(file.type)) return reject(new Error('Please choose a PNG, JPG or WEBP picture.'));
  if (file.size > 8 * 1024 * 1024) return reject(new Error('That picture is too big. Please choose one under 8 MB.'));
  const reader = new FileReader();
  reader.onerror = () => reject(new Error('Could not read that picture.'));
  reader.onload = () => {
    const img = new Image();
    img.onerror = () => reject(new Error('Could not open that picture.'));
    img.onload = () => {
      const S = 128;
      const canvas = document.createElement('canvas'); canvas.width = S; canvas.height = S;
      const ctx = canvas.getContext('2d');
      if (!ctx) return reject(new Error('Your browser could not prepare the picture.'));
      const scale = Math.min(S / img.width, S / img.height);
      const w = img.width * scale, h = img.height * scale;
      ctx.drawImage(img, (S - w) / 2, (S - h) / 2, w, h);
      let out = canvas.toDataURL('image/webp', 0.9);
      if (!out.startsWith('data:image/webp')) out = canvas.toDataURL('image/png');
      resolve(out);
    };
    img.src = String(reader.result);
  };
  reader.readAsDataURL(file);
});

export const AdminLogos: React.FC<{ onFeedback: Feedback }> = ({ onFeedback }) => {
  const [list, setList] = useState<Logo[] | null>(null);
  const [keyword, setKeyword] = useState('');
  const [preview, setPreview] = useState('');
  const [busy, setBusy] = useState(false);
  const [filter, setFilter] = useState('');
  const [test, setTest] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const apply = (l: Logo[]) => { setList(l); setBrandLogos(l); };
  useEffect(() => { api.getBrandLogos().then(r => apply(r.logos)).catch(e => { onFeedback({ type: 'error', message: e.message || 'Could not load logos.' }); setList([]); }); /* eslint-disable-next-line */ }, []);

  const pick = async (f?: File | null) => {
    if (!f) return;
    try { setPreview(await shrink(f)); } catch (e: any) { onFeedback({ type: 'error', message: e.message }); }
    if (fileRef.current) fileRef.current.value = '';
  };

  const save = async () => {
    if (keyword.trim().length < 2) return onFeedback({ type: 'error', message: 'Type the name first, for example Facebook or TikTok.' });
    if (!preview) return onFeedback({ type: 'error', message: 'Choose a logo picture first.' });
    setBusy(true);
    try {
      const r = await api.admin.saveBrandLogo(keyword.trim(), preview);
      apply(r.logos); setKeyword(''); setPreview('');
      onFeedback({ type: 'success', message: 'Logo saved. It now shows everywhere that name appears.' });
    } catch (e: any) { onFeedback({ type: 'error', message: e.message || 'Could not save the logo.' }); }
    setBusy(false);
  };

  const remove = async (l: Logo) => {
    if (!(await confirmDialog({ title: `Delete the ${l.keyword} logo?`, message: 'Items with this name will go back to the plain icon.', confirmText: 'Delete', tone: 'danger' }))) return;
    try { apply((await api.admin.deleteBrandLogo(l.id)).logos); onFeedback({ type: 'success', message: 'Logo deleted.' }); }
    catch (e: any) { onFeedback({ type: 'error', message: e.message || 'Could not delete.' }); }
  };

  const shown = (list || []).filter(l => !filter.trim() || l.keyword.toLowerCase().includes(filter.trim().toLowerCase()));
  const tested = test.trim() && list ? findLogo(list, test) : null;

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-extrabold text-slate-50">Brand Logos</h2>
        <p className="text-xs text-slate-400">Type a name like Facebook or TikTok and add its logo. Any item on the site with that name in it will show the logo, such as in the Marketplace and Boosting.</p>
      </div>

      <div className={card + ' space-y-4'}>
        <div className="grid sm:grid-cols-[1fr_auto] gap-4 items-end">
          <div>
            <label className={label}>Name to look for</label>
            <input className={input} value={keyword} onChange={e => setKeyword(e.target.value)} placeholder="e.g. Facebook" maxLength={40} />
          </div>
          <div>
            <label className={label}>Logo</label>
            <div className="flex items-center gap-3">
              <div className="w-14 h-14 rounded-2xl bg-slate-950 border border-dashed border-slate-700 flex items-center justify-center overflow-hidden">
                {preview ? <img src={preview} alt="" className="w-full h-full object-cover" /> : <ImagePlus className="w-5 h-5 text-slate-500" />}
              </div>
              <button type="button" onClick={() => fileRef.current?.click()} className="px-3 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-slate-300 hover:bg-slate-800 text-xs font-bold">{preview ? 'Change' : 'Choose picture'}</button>
              <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={e => pick(e.target.files?.[0])} />
            </div>
          </div>
        </div>
        <p className="text-[11px] text-slate-500">If you add a name that already exists, its logo is replaced. A longer name wins, so “Facebook Pro” can have its own logo different from “Facebook”.</p>
        <button onClick={save} disabled={busy} className="px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-bold disabled:opacity-50 inline-flex items-center gap-1.5">
          {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />} Save logo
        </button>
      </div>

      <div className={card + ' space-y-3'}>
        <label className={label}>Try it: type a product name to see which logo it will get</label>
        <div className="flex items-center gap-3">
          <input className={input} value={test} onChange={e => setTest(e.target.value)} placeholder="e.g. Facebook aged account 2019" />
          <div className="w-12 h-12 shrink-0 rounded-xl bg-slate-950 border border-slate-700 flex items-center justify-center overflow-hidden">
            {tested ? <img src={tested.url} alt="" className="w-full h-full object-cover" /> : <span className="text-[10px] text-slate-500">none</span>}
          </div>
        </div>
      </div>

      <div className="space-y-3">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input className={input + ' pl-9'} value={filter} onChange={e => setFilter(e.target.value)} placeholder={`Search your ${list?.length ?? 0} logos`} />
        </div>
        {list === null ? <div className="skeleton h-24 rounded-2xl" /> : shown.length === 0 ? (
          <div className={card + ' text-center text-xs text-slate-400'}>{list.length === 0 ? 'No logos yet. Add your first one above.' : 'No logo matches your search.'}</div>
        ) : (
          <div className="grid sm:grid-cols-2 gap-2.5">
            {shown.map(l => (
              <div key={l.id} className="flex items-center gap-3 p-3 rounded-2xl bg-slate-900 border border-slate-800">
                <img src={l.url} alt="" className="w-12 h-12 rounded-xl object-cover bg-slate-950 border border-slate-700" />
                <div className="flex-1 min-w-0"><div className="text-sm font-bold text-slate-50 truncate">{l.keyword}</div></div>
                <button onClick={() => remove(l)} aria-label={`Delete ${l.keyword}`} className="w-9 h-9 rounded-xl text-rose-600 hover:bg-rose-500/10 flex items-center justify-center"><Trash2 className="w-4 h-4" /></button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
