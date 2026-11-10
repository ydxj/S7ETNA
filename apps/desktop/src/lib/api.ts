import { ApiRequestError, S7etnaClient, errorMessage } from '@s7etna/api-client';
import { QueryClient } from '@tanstack/react-query';
import { bridge } from './platform';

export { ApiRequestError, errorMessage };

let client: S7etnaClient | null = null;
let sessionExpiredHandler: () => void = () => undefined;

export function onSessionExpired(cb: () => void) {
  sessionExpiredHandler = cb;
}

export async function initClient(): Promise<S7etnaClient> {
  if (client) return client;
  const info = await bridge.appInfo();
  client = new S7etnaClient({
    baseUrl: info.apiUrl,
    clientName: `s7etna-desktop/${info.version}`,
    deviceId: info.deviceId,
    tokenStore: {
      getRefreshToken: () => bridge.secure.get('refreshToken'),
      setRefreshToken: (t) => bridge.secure.set('refreshToken', t),
    },
    onSessionExpired: () => sessionExpiredHandler(),
  });
  return client;
}

export function api(): S7etnaClient {
  if (!client) throw new Error('API client not initialised');
  return client;
}

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 15_000,
      refetchOnWindowFocus: true,
      // Never retry authorization failures; retry network errors briefly.
      retry: (count, err) => !(err instanceof ApiRequestError && err.status >= 400 && err.status < 500) && count < 2,
    },
    mutations: { retry: false },
  },
});
