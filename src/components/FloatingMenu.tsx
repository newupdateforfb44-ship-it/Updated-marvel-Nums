import React, { useEffect, useRef, useState } from 'react';
import { LayoutGrid, X, PhoneCall, Wallet, Headphones, Image as ImageIcon, Wrench, Rocket, Store, Layers } from 'lucide-react';
import { navigate, usePath } from '../router';
import { api } from '../api/client';
import { useFeatures } from '../features';

interface FloatingMenuProps {
  onOpenFundWallet: () => void;
  activeOrdersCount: number;
}

/**
 * Floating quick-menu for signed-in customers.
 * One round button that fans its tools out as round buttons in two circles (arcs),
 * instead of opening a box.
 *
 * To change what appears, edit the `items` list. They fill the arcs in RINGS below, closest arc first.
 * Spacing is worked out so no round button or name ever covers another one
 * (r = distance from the button, angles go from straight up (0) to straight left (90)).
 */
const RINGS = [
  // Two clean quarter-circles around the button: 3 tools on the inner circle, 5 on the outer one.
  { r: 110, angles: [10, 45, 80] },
  { r: 210, angles: [5, 27, 49, 71, 90] }
];
const BTN = 48; // size of each round tool button, in px

export const FloatingMenu: React.FC<FloatingMenuProps> = ({ onOpenFundWallet, activeOrdersCount }) => {
  const [open, setOpen] = useState(false);
  const path = usePath();
  const feats = useFeatures();
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => { setOpen(false); }, [path]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  const openSupport = () => {
    api.getSupportSettings().then(res => {
      const num = res.whatsappNumber.replace(/[^0-9]/g, '');
      window.open(`https://wa.me/${num}?text=${encodeURIComponent(res.whatsappDefaultMessage)}`, '_blank', 'noopener');
    }).catch(() => {});
  };

  const allItems: { icon: React.ElementType; title: string; badge?: number; to?: string; run: () => void }[] = [
    { icon: PhoneCall, title: 'Buy number', badge: activeOrdersCount, run: () => navigate('/buy') },
    { icon: Wallet, title: 'Fund wallet', run: onOpenFundWallet },
    { icon: Headphones, title: 'Support', run: openSupport },
    { icon: Rocket, title: 'Boosting', to: '/boosting', run: () => navigate('/boosting') },
    { icon: Store, title: 'Market', to: '/marketplace', run: () => navigate('/marketplace') },
    { icon: ImageIcon, title: 'Pictures', to: '/pictures', run: () => navigate('/pictures') },
    { icon: Wrench, title: 'Tools', to: '/tools', run: () => navigate('/tools') },
    { icon: Layers, title: 'More', run: () => navigate('/more') }
  ];

  const items = allItems.filter(i => !i.to || feats.pageOn(i.to));

  const place = (i: number) => {
    let n = i;
    for (const ring of RINGS) {
      if (n < ring.angles.length) {
        const a = ring.angles[n] * Math.PI / 180;
        return { x: -ring.r * Math.sin(a), y: -ring.r * Math.cos(a) };
      }
      n -= ring.angles.length;
    }
    return { x: 0, y: 0 };
  };

  return (
    <>
      {open && (
        <div
          onClick={() => setOpen(false)}
          className="fixed inset-0 z-30 bg-slate-50/25 backdrop-blur-[2px] dialog-fade"
          aria-hidden="true"
        />
      )}
      <div ref={ref} className="fixed right-4 sm:right-6 bottom-[8.75rem] lg:bottom-6 z-40 w-14 h-14">
        {items.map((item, i) => {
          const { x, y } = place(i);
          return (
            <div
              key={item.title}
              role="menu"
              aria-label="Quick menu"
              className="absolute flex flex-col items-center"
              style={{
                left: `calc(50% - ${BTN / 2}px)`,
                top: `calc(50% - ${BTN / 2}px)`,
                width: BTN,
                transform: open ? `translate(${x}px, ${y}px) scale(1)` : 'translate(0px, 0px) scale(0.2)',
                opacity: open ? 1 : 0,
                pointerEvents: open ? 'auto' : 'none',
                transition: 'transform 320ms cubic-bezier(.34,1.56,.64,1), opacity 200ms ease',
                transitionDelay: open ? `${i * 35}ms` : '0ms'
              }}
            >
              <button
                role="menuitem"
                tabIndex={open ? 0 : -1}
                onClick={() => { setOpen(false); item.run(); }}
                aria-label={item.title}
                style={{ width: BTN, height: BTN }}
                className="relative rounded-full bg-slate-900 text-emerald-600 ring-1 ring-slate-700 shadow-lg shadow-slate-900/25 flex items-center justify-center hover:bg-emerald-500 hover:text-white active:scale-90"
              >
                <item.icon className="w-5 h-5" />
                {item.badge ? (
                  <span className="absolute -top-1 -right-1 min-w-5 h-5 px-1 rounded-full bg-amber-400 text-slate-50 text-[11px] font-bold flex items-center justify-center ring-2 ring-slate-900">{item.badge}</span>
                ) : null}
              </button>
              <span className="relative z-10 mt-1 px-2 py-0.5 rounded-full bg-slate-50 text-white text-[10px] font-semibold whitespace-nowrap shadow">{item.title}</span>
            </div>
          );
        })}

        <button
          onClick={() => setOpen(o => !o)}
          aria-expanded={open}
          aria-label={open ? 'Close quick menu' : 'Open quick menu'}
          className="relative w-14 h-14 rounded-full bg-emerald-500 hover:bg-emerald-600 text-white shadow-xl shadow-emerald-500/30 flex items-center justify-center"
        >
          <span className="transition-transform duration-300" style={{ transform: open ? 'rotate(90deg)' : 'rotate(0deg)' }}>
            {open ? <X className="w-6 h-6" /> : <LayoutGrid className="w-6 h-6" />}
          </span>
          {!open && activeOrdersCount > 0 && <span className="absolute top-0 right-0 w-4 h-4 rounded-full bg-amber-400 ring-2 ring-slate-950" />}
        </button>
      </div>
    </>
  );
};
