import React, { createContext, useContext, useEffect, useState } from 'react';
import { api } from './api/client';

export interface AppConfig {
  brandName: string;
  googleClientId: string;
  adminPath: string;
}

/** Makes the admin address forgiving: accepts "panel-x", "/panel-x/", " /panel-x " or a full link, and always returns "/panel-x". */
const cleanAdminPath = (raw: string): string => {
  let v = (raw || '').trim().replace(/^["']|["']$/g, '');
  v = v.replace(/^https?:\/\/[^/]+/i, '').split(/[?#]/)[0];
  v = '/' + v.replace(/^\/+/, '').replace(/\/+$/, '');
  return v === '/' ? '/staff-portal' : v;
};

const DEFAULT: AppConfig = { brandName: 'Marvel Nums', googleClientId: '', adminPath: '/staff-portal' };
const ConfigContext = createContext<AppConfig>(DEFAULT);

export const useConfig = () => useContext(ConfigContext);

export const ConfigProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [config, setConfig] = useState<AppConfig>(DEFAULT);

  useEffect(() => {
    api.getConfig()
      .then(c => setConfig({ brandName: c.brandName, googleClientId: c.googleClientId, adminPath: cleanAdminPath(c.adminPath) }))
      .catch(() => { /* keep defaults */ });
  }, []);

  return <ConfigContext.Provider value={config}>{children}</ConfigContext.Provider>;
};
