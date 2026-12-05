import React from 'react';

/** Your Marvelnum "M" logo (public/logo-mark.png). Same size options as before, so every place that shows the logo updates at once. */
export const LogoMark: React.FC<{ size?: number; className?: string }> = ({ size = 36, className = '' }) => (
  <img
    src="/logo-mark.png"
    alt=""
    width={size}
    height={size}
    draggable={false}
    className={`shrink-0 object-cover ${className}`}
    style={{ width: size, height: size, borderRadius: Math.round(size * 0.22) }}
  />
);

export const Logo: React.FC<{ name: string; size?: number; onDark?: boolean }> = ({ name, size = 34, onDark }) => (
  <span className="inline-flex items-center gap-2.5">
    <LogoMark size={size} />
    <span className={`font-display font-extrabold text-[17px] tracking-tight ${onDark ? 'text-[#fff]' : 'text-slate-50'}`}>{name}</span>
  </span>
);
