import React, { createContext, useContext, useEffect, useState } from 'react';
import { api } from './api/client';

export interface AppConfig {
  brandName: string;
  googleClientId: string;
  adminPath: string;
}

const DEFAULT: AppConfig = { brandName: 'Marvel Nums', googleClientId: '', adminPath: '/staff-portal' };
const ConfigContext = createContext<AppConfig>(DEFAULT);

export const useConfig = () => useContext(ConfigContext);

export const ConfigProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [config, setConfig] = useState<AppConfig>(DEFAULT);

  useEffect(() => {
    api.getConfig()
      .then(c => setConfig({ brandName: c.brandName, googleClientId: c.googleClientId, adminPath: c.adminPath }))
      .catch(() => { /* keep defaults */ });
  }, []);

  return <ConfigContext.Provider value={config}>{children}</ConfigContext.Provider>;
};
