import { ApiRequestError, S7etnaClient, errorMessage } from '@s7etna/api-client';
import { QueryClient } from '@tanstack/react-query';
import Constants from 'expo-constants';
import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

export { ApiRequestError, errorMessage };

const API_URL: string = process.env.EXPO_PUBLIC_API_URL ?? (Constants.expoConfig?.extra?.apiUrl as string) ?? 'http://10.0.2.2:4000';

/** Only the refresh token and a device identifier are persisted — in the OS keystore. No medical data is stored on the device. */
const secure = {
  get: (k: string) => SecureStore.getItemAsync(k, { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY }),
  set: (k: string, v: string | null) =>
    v === null ? SecureStore.deleteItemAsync(k) : SecureStore.setItemAsync(k, v, { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY }),
};

let client: S7etnaClient | null = null;
let expiredHandler: () => void = () => undefined;
export const onSessionExpired = (cb: () => void) => (expiredHandler = cb);

export async function initClient() {
  if (client) return client;
  let deviceId = await secure.get('s7.deviceId');
  if (!deviceId) {
    deviceId = Crypto.randomUUID();
    await secure.set('s7.deviceId', deviceId);
  }
  client = new S7etnaClient({
    baseUrl: API_URL,
    clientName: `s7etna-mobile/${Constants.expoConfig?.version ?? '0'} ${Platform.OS}`,
    deviceId,
    timeoutMs: 12000,
    tokenStore: { getRefreshToken: () => secure.get('s7.refresh'), setRefreshToken: (t) => secure.set('s7.refresh', t) },
    onSessionExpired: () => expiredHandler(),
  });
  return client;
}

export function api() {
  if (!client) throw new Error('API client not initialised');
  return client;
}

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 15_000,
      gcTime: 5 * 60_000,
      retry: (n, e) => !(e instanceof ApiRequestError && e.status >= 400 && e.status < 500) && n < 2,
      networkMode: 'online',
    },
    // Clinical writes are never auto-retried or queued offline.
    mutations: { retry: false, networkMode: 'online' },
  },
});

export const apiUrl = API_URL;
