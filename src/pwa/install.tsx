import React, { useCallback, useEffect, useState } from 'react';
import { Download, Share, SquarePlus, X, Smartphone } from 'lucide-react';
import { LogoMark } from '../components/ui/Logo';

interface BIPEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

let deferred: BIPEvent | null = null;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach(l => l());

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', e => {
    e.preventDefault(); // we show our own install button instead of the browser's mini bar
    deferred = e as BIPEvent;
    notify();
  });
  window.addEventListener('appinstalled', () => {
    deferred = null;
    try { localStorage.setItem('mn_installed', '1'); } catch { /* ignore */ }
    notify();
  });
}

const isStandalone = () =>
  window.matchMedia?.('(display-mode: standalone)').matches || (navigator as any).standalone === true;
const isIOS = () =>
  /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

export function useInstall() {
  const [, force] = useState(0);
  const [iosHelp, setIosHelp] = useState(false);

  useEffect(() => {
    const l = () => force(n => n + 1);
    listeners.add(l);
    return () => { listeners.delete(l); };
  }, []);

  const standalone = typeof window !== 'undefined' && isStandalone();
  const ios = typeof window !== 'undefined' && isIOS();
  // Show the button when installed apps are possible: Chrome/Edge/Android gave us a prompt, or it's an iPhone/iPad.
  const canInstall = !standalone && (!!deferred || ios);

  const install = useCallback(async () => {
    if (deferred) {
      await deferred.prompt();
      await deferred.userChoice.catch(() => null);
      deferred = null;
      notify();
    } else if (ios) {
      setIosHelp(true);
    }
  }, [ios]);

  return { canInstall, install, iosHelp, closeIosHelp: () => setIosHelp(false) };
}

/** Step-by-step sheet for iPhone/iPad, where Apple has no install button. */
export const IosInstallSheet: React.FC<{ open: boolean; onClose: () => void; brand: string }> = ({ open, onClose, brand }) => {
  if (!open) return null;
  const steps: [React.ReactNode, string][] = [
    [<Share className="w-5 h-5" />, 'Tap the Share button at the bottom of Safari'],
    [<SquarePlus className="w-5 h-5" />, 'Scroll down and tap "Add to Home Screen"'],
    [<Smartphone className="w-5 h-5" />, `Tap Add. ${brand} now opens like a normal app`]
  ];
  return (
    <div className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center bg-slate-50/40 backdrop-blur-sm" onClick={onClose}>
      <div className="w-full sm:max-w-sm bg-slate-950 rounded-t-3xl sm:rounded-3xl border border-slate-800 p-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] page-enter" onClick={e => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <LogoMark size={44} />
            <div>
              <div className="text-base font-extrabold text-slate-50">Install {brand}</div>
              <div className="text-xs text-slate-400">Add it to your home screen</div>
            </div>
          </div>
          <button onClick={onClose} aria-label="Close" className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-800"><X className="w-5 h-5" /></button>
        </div>
        <ol className="mt-5 space-y-3">
          {steps.map(([icon, text], i) => (
            <li key={i} className="flex items-center gap-3 p-3 rounded-xl bg-slate-900 border border-slate-800">
              <span className="w-9 h-9 shrink-0 rounded-lg bg-emerald-500/10 text-emerald-700 grid place-items-center">{icon}</span>
              <span className="text-sm text-slate-300">{text}</span>
            </li>
          ))}
        </ol>
        <p className="mt-4 text-[11px] text-slate-500">This works in Safari. If you are in another browser, open this page in Safari first.</p>
      </div>
    </div>
  );
};

/** Compact button for menus and headers. */
export const InstallButton: React.FC<{ brand: string; className?: string; label?: string }> = ({ brand, className = '', label = 'Install app' }) => {
  const { canInstall, install, iosHelp, closeIosHelp } = useInstall();
  if (!canInstall && !iosHelp) return null;
  return (
    <>
      {canInstall && (
        <button type="button" onClick={install} className={className}>
          <Download className="w-[18px] h-[18px]" /> {label}
        </button>
      )}
      <IosInstallSheet open={iosHelp} onClose={closeIosHelp} brand={brand} />
    </>
  );
};

/** Dismissible banner shown to customers inside the dashboard. */
export const InstallBanner: React.FC<{ brand: string }> = ({ brand }) => {
  const { canInstall, install, iosHelp, closeIosHelp } = useInstall();
  const [hidden, setHidden] = useState(() => {
    try { return Date.now() - Number(localStorage.getItem('mn_install_dismissed') || 0) < 7 * 864e5; } catch { return false; }
  });
  if ((!canInstall || hidden) && !iosHelp) return null;
  const dismiss = () => {
    try { localStorage.setItem('mn_install_dismissed', String(Date.now())); } catch { /* ignore */ }
    setHidden(true);
  };
  return (
    <>
      {canInstall && !hidden && (
        <div className="px-4 sm:px-8 pt-4 max-w-6xl w-full mx-auto">
          <div className="flex items-center gap-3 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-3.5">
            <LogoMark size={40} />
            <div className="flex-1 min-w-0">
              <div className="text-sm font-bold text-slate-50">Install the {brand} app</div>
              <div className="text-xs text-slate-400">Opens full screen from your home screen, like a normal app.</div>
            </div>
            <button onClick={install} className="shrink-0 px-4 py-2 rounded-xl bg-emerald-500 text-white text-sm font-semibold hover:bg-emerald-600">Install</button>
            <button onClick={dismiss} aria-label="Not now" className="shrink-0 p-1.5 text-slate-500 hover:text-slate-50"><X className="w-4 h-4" /></button>
          </div>
        </div>
      )}
      <IosInstallSheet open={iosHelp} onClose={closeIosHelp} brand={brand} />
    </>
  );
};
