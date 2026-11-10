import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { ApiRequestError, MemoryTokenStore, S7etnaClient } from './index';

function jsonResponse(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

test('refreshes once on 401 and retries the request with the new token', async () => {
  const store = new MemoryTokenStore();
  await store.setRefreshToken('r'.repeat(40));
  let refreshCalls = 0;
  const seen: string[] = [];
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    const auth = (init.headers as Record<string, string>).Authorization ?? '';
    seen.push(`${url.split('/api/v1')[1]} ${auth}`);
    if (url.endsWith('/auth/refresh')) {
      refreshCalls++;
      return jsonResponse(200, { accessToken: 'fresh', refreshToken: 'n'.repeat(40), accessTokenExpiresAt: '', user: { id: 'u' } });
    }
    return auth === 'Bearer fresh' ? jsonResponse(200, { ok: true }) : jsonResponse(401, { message: 'expired' });
  }) as typeof fetch;

  const c = new S7etnaClient({ baseUrl: 'http://api', tokenStore: store, clientName: 'test' });
  const [a, b] = await Promise.all([c.get<{ ok: boolean }>('/x'), c.get<{ ok: boolean }>('/y')]);
  assert.equal(a.ok && b.ok, true);
  assert.equal(refreshCalls, 1, 'concurrent 401s share a single refresh');
  assert.equal(await store.getRefreshToken(), 'n'.repeat(40), 'rotated refresh token is persisted');
});

test('maps network failures and API errors to ApiRequestError', async () => {
  globalThis.fetch = (async () => { throw new TypeError('offline'); }) as typeof fetch;
  const c = new S7etnaClient({ baseUrl: 'http://api', tokenStore: new MemoryTokenStore(), clientName: 'test' });
  await assert.rejects(c.get('/x'), (e: unknown) => e instanceof ApiRequestError && e.isNetwork);
  globalThis.fetch = (async () => jsonResponse(403, { message: 'Access denied', code: 'NO_PATIENT_ACCESS' })) as typeof fetch;
  await assert.rejects(c.get('/x'), (e: unknown) => e instanceof ApiRequestError && e.isForbidden && e.code === 'NO_PATIENT_ACCESS');
});
