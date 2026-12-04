import React, { useEffect, useRef, useState } from 'react';
import { LayoutGrid, X, PhoneCall, Wallet, Headphones, ChevronRight, Image as ImageIcon, Wrench, Rocket, Store } from 'lucide-react';
import { navigate, usePath } from '../router';
import { api } from '../api/client';

interface FloatingMenuProps {
  onOpenFundWallet: () => void;
  activeOrdersCount: number;
}

/**
 * Floating quick-menu for signed-in customers: one round button that opens a short list of the most-used tools.
 * To change what appears, edit the `items` list below (icon, title, short description, and what happens on tap).
 */
export const FloatingMenu: React.FC<FloatingMenuProps> = ({ onOpenFundWallet, activeOrdersCount }) => {
  const [open, setOpen] = useState(false);
  const path = usePath();
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => { setOpen(false); }, [path]);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent | TouchEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('touchstart', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('touchstart', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const openSupport = () => {
    api.getSupportSettings().then(res => {
      const num = res.whatsappNumber.replace(/[^0-9]/g, '');
      window.open(`https://wa.me/${num}?text=${encodeURIComponent(res.whatsappDefaultMessage)}`, '_blank', 'noopener');
    }).catch(() => {});
  };

  const items: { icon: React.ElementType; title: string; text: string; badge?: number; soon?: boolean; run: () => void }[] = [
    { icon: Rocket, title: 'Boosting', text: 'Grow your social media accounts', run: () => navigate('/boosting') },
    { icon: Store, title: 'Marketplace', text: 'Accounts and more from our providers', run: () => navigate('/marketplace') },
    { icon: ImageIcon, title: 'Working pictures', text: 'Ready-to-use pictures and resources', run: () => navigate('/pictures') },
    { icon: Wrench, title: 'Tools', text: 'Useful tools with tutorials', run: () => navigate('/tools') },
    { icon: PhoneCall, title: 'Buy a number', text: 'Get a number and see your codes', badge: activeOrdersCount, run: () => navigate('/buy') },
    { icon: Wallet, title: 'Fund wallet', text: 'Top up by card or bank transfer', run: onOpenFundWallet },
    { icon: Headphones, title: 'Chat with support', text: 'We reply on WhatsApp', run: openSupport }
  ];

  return (
    <div ref={ref} className="fixed right-4 sm:right-6 bottom-24 lg:bottom-6 z-40 flex flex-col items-end gap-3">
      {open && (
        <div
          role="menu"
          aria-label="Quick menu"
          className="w-[min(320px,calc(100vw-2rem))] rounded-2xl border border-slate-800 bg-slate-900 shadow-2xl shadow-slate-900/20 overflow-hidden origin-bottom-right animate-in fade-in zoom-in-95"
        >
          <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between">
            <div>
              <div className="text-sm font-extrabold text-slate-50">Quick menu</div>
              <div className="text-[11px] text-slate-500">Jump to what you need</div>
            </div>
            <button onClick={() => setOpen(false)} aria-label="Close menu" className="p-1.5 rounded-lg text-slate-400 hover:text-slate-50 hover:bg-slate-800"><X className="w-4 h-4" /></button>
          </div>
          <div className="p-2">
            {items.map(item => (
              <button
                key={item.title}
                role="menuitem"
                onClick={() => { setOpen(false); item.run(); }}
                className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left hover:bg-slate-800/70 transition-colors group"
              >
                <span className="w-9 h-9 shrink-0 rounded-xl bg-emerald-500/12 ring-1 ring-emerald-500/25 flex items-center justify-center">
                  <item.icon className="w-[18px] h-[18px] text-emerald-700" />
                </span>
                <span className="flex-1 min-w-0">
                  <span className="block text-sm font-semibold text-slate-50">{item.title}</span>
                  <span className="block text-[11px] text-slate-500 truncate">{item.text}</span>
                </span>
                {item.soon ? <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-800 text-slate-400">Soon</span> : null}
                {item.badge ? <span className="min-w-5 h-5 px-1.5 rounded-full bg-amber-400 text-slate-50 text-[11px] font-bold flex items-center justify-center">{item.badge}</span> : null}
                <ChevronRight className="w-4 h-4 text-slate-600 group-hover:text-slate-400" />
              </button>
            ))}
          </div>
        </div>
      )}
      <button
        onClick={() => setOpen(o => !o)}
        aria-expanded={open}
        aria-label={open ? 'Close quick menu' : 'Open quick menu'}
        className="relative w-14 h-14 rounded-2xl bg-emerald-500 hover:bg-emerald-600 text-white shadow-xl shadow-emerald-500/30 flex items-center justify-center transition-transform active:scale-95 hover:scale-105"
      >
        {open ? <X className="w-6 h-6" /> : <LayoutGrid className="w-6 h-6" />}
        {!open && activeOrdersCount > 0 && <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-amber-400 ring-2 ring-slate-950" />}
      </button>
    </div>
  );
};
