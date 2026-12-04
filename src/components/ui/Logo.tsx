import React, { useId } from 'react';

export const LogoMark: React.FC<{ size?: number; className?: string }> = ({ size = 36, className = '' }) => {
  // Each logo needs its own gradient id. With a shared id, a logo inside a hidden
  // element (the desktop sidebar on phones) makes every other logo lose its fill.
  const gid = 'lm-' + useId().replace(/:/g, '');
  return (
  <svg width={size} height={size} viewBox="0 0 64 64" className={className} aria-hidden="true">
    <defs>
      <linearGradient id={gid} x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#5b92ff" />
        <stop offset="1" stopColor="#2046ad" />
      </linearGradient>
    </defs>
    <rect width="64" height="64" rx="16" fill={`url(#${gid})`} />
    <path d="M16 46V20l16 16 16-16v26" fill="none" stroke="#fff" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
  );
};

export const Logo: React.FC<{ name: string; size?: number; onDark?: boolean }> = ({ name, size = 34, onDark }) => (
  <span className="inline-flex items-center gap-2.5">
    <LogoMark size={size} />
    <span className={`font-display font-extrabold text-[17px] tracking-tight ${onDark ? 'text-[#fff]' : 'text-slate-50'}`}>{name}</span>
  </span>
);
