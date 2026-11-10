import type { Permission, SessionUser } from '@s7etna/shared-types';
import { create } from 'zustand';
import { api, queryClient } from './api';
import { disconnectRealtime } from './realtime';

interface SessionState {
  user: SessionUser | null;
  status: 'loading' | 'anonymous' | 'authenticated';
  setUser(u: SessionUser | null): void;
  logout(): Promise<void>;
}

export const useSession = create<SessionState>((set) => ({
  user: null,
  status: 'loading',
  setUser: (user) => set({ user, status: user ? 'authenticated' : 'anonymous' }),
  logout: async () => {
    await api().logout();
    disconnectRealtime();
    // Nothing clinical may remain visible or cached after logout.
    queryClient.clear();
    set({ user: null, status: 'anonymous' });
  },
}));

/** UI-only convenience. The API enforces every permission independently. */
export function useCan(...perms: Permission[]): boolean {
  const user = useSession((s) => s.user);
  return !!user && perms.every((p) => user.permissions.includes(p));
}
