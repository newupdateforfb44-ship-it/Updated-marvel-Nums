import React, { useEffect, useState } from 'react';
import { LayoutGrid, Smartphone, Mail, CalendarClock, Zap, BadgeCheck, Globe, ChevronRight, GraduationCap, MessageCircle } from 'lucide-react';
import { Page, PageHeader, WalletChip, EmptyState } from './ui/PageKit';
import { Link } from '../router';
import { api } from '../api/client';

/** Every extra service in one place. A service appears here only when the admin has switched it on. */
interface Item { to: string; title: string; text: string; icon: React.ElementType; flag?: string }
const ITEMS: Item[] = [
  { to: '/telegram-tick', title: 'Telegram Tick', text: 'Get your Telegram account verified.', icon: BadgeCheck, flag: 'tick' },
  { to: '/websites', title: 'Websites for sale', text: 'Ready-made websites with live demos.', icon: Globe, flag: 'websites' },
  { to: '/airtime', title: 'Airtime, Data & Cable', text: 'Top up airtime and data, and pay for cable TV.', icon: Zap, flag: 'vtu' },
  { to: '/buy2', title: 'Buy Number 2', text: 'More servers and countries for verification codes.', icon: Smartphone, flag: 'numbers' },
  { to: '/temp-email', title: 'Temp Email', text: 'A disposable email that receives your code.', icon: Mail, flag: 'email' },
  { to: '/rental', title: 'Rent a Number', text: 'Keep a number for days or months.', icon: CalendarClock, flag: 'rental' },
  { to: '/tutorials', title: 'Tutorials', text: 'Short guides on how to use the site.', icon: GraduationCap },
  { to: '/support-chat', title: 'Live support', text: 'Chat with our team and get replies here.', icon: MessageCircle }
];

export const ServicesHub: React.FC<{ walletBalance: number; onOpenFundWallet: () => void }> = ({ walletBalance, onOpenFundWallet }) => {
  const [flags, setFlags] = useState<Record<string, boolean> | null>(null);
  useEffect(() => {
    Promise.allSettled([api.sms.get<Record<string, boolean>>('/enabled'), api.vtu.get<{ enabled: boolean }>('/status'), api.raw<Record<string, boolean>>('/extras/enabled')]).then(([a, b, c]) => {
      setFlags({ ...(a.status === 'fulfilled' ? a.value : {}), ...(c.status === 'fulfilled' ? c.value : {}), vtu: b.status === 'fulfilled' ? !!b.value.enabled : false });
    });
  }, []);
  const shown = ITEMS.filter(i => !i.flag || flags?.[i.flag]);
  return (
    <Page narrow>
      <PageHeader icon={LayoutGrid} title="More services" subtitle="Everything else you can buy with your wallet." actions={<WalletChip balance={walletBalance} onClick={onOpenFundWallet} />} />
      {flags === null ? <div className="skeleton h-40 rounded-2xl" /> : shown.length === 0 ? <EmptyState icon={LayoutGrid} title="Nothing here yet" text="New services will show up here as they are switched on." /> : (
        <div className="space-y-2.5">
          {shown.map(i => (
            <Link key={i.to} to={i.to} className="flex items-center gap-4 p-4 rounded-2xl bg-slate-900 border border-slate-800 hover:border-emerald-500/40 transition-colors">
              <span className="w-12 h-12 rounded-2xl bg-emerald-500/12 ring-1 ring-emerald-500/25 flex items-center justify-center shrink-0"><i.icon className="w-6 h-6 text-emerald-700" /></span>
              <span className="min-w-0 flex-1"><span className="block text-sm font-extrabold text-slate-50">{i.title}</span><span className="block text-xs text-slate-400">{i.text}</span></span>
              <ChevronRight className="w-5 h-5 text-slate-500 shrink-0" />
            </Link>
          ))}
        </div>
      )}
    </Page>
  );
};
