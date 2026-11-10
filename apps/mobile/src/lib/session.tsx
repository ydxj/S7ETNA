import type { SessionUser } from '@s7etna/shared-types';
import * as LocalAuthentication from 'expo-local-authentication';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';
import { api, initClient, onSessionExpired, queryClient } from './api';
import { connectRealtime, disconnectRealtime } from './realtime';

interface Session {
  status: 'loading' | 'anonymous' | 'authenticated';
  user: SessionUser | null;
  locked: boolean;
  setUser(u: SessionUser | null): void;
  logout(): Promise<void>;
  unlock(): Promise<boolean>;
}
const Ctx = createContext<Session | null>(null);

/** Professional devices lock after 2 minutes in the background: possessing the phone is not proof of identity. */
const LOCK_AFTER_MS = 2 * 60 * 1000;

export function SessionProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Session['status']>('loading');
  const [user, setUserState] = useState<SessionUser | null>(null);
  const [locked, setLocked] = useState(false);
  const backgroundAt = useRef<number | null>(null);

  const setUser = useCallback((u: SessionUser | null) => {
    setUserState(u);
    setStatus(u ? 'authenticated' : 'anonymous');
    if (u) connectRealtime();
  }, []);

  const logout = useCallback(async () => {
    try {
      await api().logout();
    } finally {
      disconnectRealtime();
      queryClient.clear(); // nothing clinical remains in memory after logout
      setUserState(null);
      setLocked(false);
      setStatus('anonymous');
    }
  }, []);

  useEffect(() => {
    (async () => {
      const c = await initClient();
      onSessionExpired(() => {
        queryClient.clear();
        setUserState(null);
        setStatus('anonymous');
      });
      try {
        setUser(await c.restore());
      } catch {
        setStatus('anonymous');
      }
    })();
  }, [setUser]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'background' || s === 'inactive') backgroundAt.current = Date.now();
      if (s === 'active' && backgroundAt.current && user && Date.now() - backgroundAt.current > LOCK_AFTER_MS) {
        queryClient.clear();
        setLocked(true);
      }
    });
    return () => sub.remove();
  }, [user]);

  const unlock = useCallback(async () => {
    const has = await LocalAuthentication.hasHardwareAsync();
    const enrolled = has && (await LocalAuthentication.isEnrolledAsync());
    if (!enrolled) {
      await logout(); // no biometrics: fall back to a full sign-in
      return false;
    }
    const r = await LocalAuthentication.authenticateAsync({ promptMessage: 'S7ETNA', disableDeviceFallback: false });
    if (r.success) setLocked(false);
    return r.success;
  }, [logout]);

  return <Ctx.Provider value={{ status, user, locked, setUser, logout, unlock }}>{children}</Ctx.Provider>;
}

export function useSession() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useSession outside provider');
  return v;
}

export function useCan(p: string) {
  const { user } = useSession();
  return !!user?.permissions.includes(p as never);
}
