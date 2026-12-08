import React, { createContext, useContext, useEffect, useState } from 'react';
import { apiRequest, clearStoredTokens, getStoredTokens, setStoredTokens } from '../api/client.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [publicConfig, setPublicConfig] = useState({
    allowRegistration: true,
    gamificationEnabled: true,
    defaultTheme: 'dark',
    defaultFocusMinutes: 25,
    defaultBreakMinutes: 5,
    mcpEnabled: true,
    mcpAllowWrites: false,
  });
  const [loading, setLoading] = useState(true);

  async function bootstrap() {
    try {
      const cfg = await apiRequest('/public-config', { auth: false });
      setPublicConfig(cfg);
    } catch {
      // keep defaults
    }

    const { accessToken, refreshToken } = getStoredTokens();
    if (accessToken || refreshToken) {
      try {
        const profile = await apiRequest('/auth/me');
        setUser(profile);
      } catch {
        clearStoredTokens();
        setUser(null);
      }
    }
    setLoading(false);
  }

  useEffect(() => {
    bootstrap();
  }, []);

  async function login(email, password) {
    const data = await apiRequest('/auth/login', {
      method: 'POST',
      auth: false,
      body: { email, password, platform: 'web', deviceName: navigator.userAgent.slice(0, 80) },
    });
    setStoredTokens(data.accessToken, data.refreshToken);
    setUser(data.user);
    return data.user;
  }

  async function register({ name, email, password }) {
    const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
    const data = await apiRequest('/auth/register', {
      method: 'POST',
      auth: false,
      body: { name, email, password, timezone, platform: 'web', deviceName: navigator.userAgent.slice(0, 80) },
    });
    setStoredTokens(data.accessToken, data.refreshToken);
    setUser(data.user);
    return data.user;
  }

  async function logout() {
    const { refreshToken } = getStoredTokens();
    try {
      await apiRequest('/auth/logout', { method: 'POST', auth: false, body: { refreshToken } });
    } catch {
      // ignore network failures during logout
    }
    clearStoredTokens();
    setUser(null);
  }

  async function refreshProfile() {
    const profile = await apiRequest('/auth/me');
    setUser(profile);
    return profile;
  }

  return (
    <AuthContext.Provider
      value={{ user, setUser, publicConfig, loading, login, register, logout, refreshProfile }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
