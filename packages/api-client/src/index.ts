import type { ApiError, AuthTokens, SessionUser } from '@s7etna/shared-types';

/**
 * Persistence for the refresh token. Desktop implements it through Electron safeStorage
 * (preload bridge); mobile through expo-secure-store. Access tokens stay in memory only.
 */
export interface TokenStore {
  getRefreshToken(): Promise<string | null>;
  setRefreshToken(token: string | null): Promise<void>;
}

export class MemoryTokenStore implements TokenStore {
  private token: string | null = null;
  async getRefreshToken() { return this.token; }
  async setRefreshToken(t: string | null) { this.token = t; }
}

export class ApiRequestError extends Error {
  constructor(public readonly status: number, public readonly body: ApiError | null, message: string) {
    super(message);
    this.name = 'ApiRequestError';
  }
  get code() { return this.body?.code; }
  get isNetwork() { return this.status === 0; }
  get isForbidden() { return this.status === 403; }
  get isConflict() { return this.status === 409; }
}

export interface ClientOptions {
  baseUrl: string;
  tokenStore: TokenStore;
  clientName: string; // e.g. "s7etna-desktop/0.1.0"
  timeoutMs?: number;
  onSessionExpired?: () => void;
  deviceId?: string;
}

type Query = Record<string, string | number | boolean | undefined | null>;

function newCorrelationId(): string {
  const c = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  if (c?.randomUUID) return c.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (ch) => {
    const r = (Math.random() * 16) | 0;
    return (ch === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}

export class S7etnaClient {
  private accessToken: string | null = null;
  private refreshing: Promise<boolean> | null = null;
  user: SessionUser | null = null;

  constructor(private readonly opts: ClientOptions) {}

  get baseUrl() { return this.opts.baseUrl; }
  get isAuthenticated() { return !!this.accessToken; }
  getAccessToken() { return this.accessToken; }

  /* ---------------- authentication ---------------- */

  async login(email: string, password: string, deviceName?: string): Promise<AuthTokens> {
    const tokens = await this.request<AuthTokens>('POST', '/auth/login', {
      body: { email, password, deviceId: this.opts.deviceId, deviceName },
      auth: false,
    });
    await this.applyTokens(tokens);
    return tokens;
  }

  async demoLogin(username: string): Promise<AuthTokens> {
    const tokens = await this.request<AuthTokens>('POST', '/auth/demo-login', {
      body: { username, deviceId: this.opts.deviceId },
      auth: false,
    });
    await this.applyTokens(tokens);
    return tokens;
  }

  /** Restores a session from the stored refresh token (app start). */
  async restore(): Promise<SessionUser | null> {
    const ok = await this.refresh();
    return ok ? this.user : null;
  }

  async logout(): Promise<void> {
    const refreshToken = await this.opts.tokenStore.getRefreshToken();
    try {
      if (this.accessToken) await this.request('POST', '/auth/logout', { body: { refreshToken } });
    } catch {
      /* logout must always succeed locally even if the network fails */
    }
    this.accessToken = null;
    this.user = null;
    await this.opts.tokenStore.setRefreshToken(null);
  }

  private async applyTokens(tokens: AuthTokens) {
    this.accessToken = tokens.accessToken;
    this.user = tokens.user;
    await this.opts.tokenStore.setRefreshToken(tokens.refreshToken);
  }

  private refresh(): Promise<boolean> {
    if (!this.refreshing) {
      this.refreshing = (async () => {
        const refreshToken = await this.opts.tokenStore.getRefreshToken();
        if (!refreshToken) return false;
        try {
          const tokens = await this.request<AuthTokens>('POST', '/auth/refresh', {
            body: { refreshToken, deviceId: this.opts.deviceId },
            auth: false,
            retryOnUnauthorized: false,
          });
          await this.applyTokens(tokens);
          return true;
        } catch (e) {
          if (e instanceof ApiRequestError && (e.status === 401 || e.status === 403)) {
            this.accessToken = null;
            this.user = null;
            await this.opts.tokenStore.setRefreshToken(null);
          }
          return false;
        } finally {
          setTimeout(() => (this.refreshing = null), 0);
        }
      })();
    }
    return this.refreshing;
  }

  /* ---------------- HTTP ---------------- */

  get<T>(path: string, query?: Query) { return this.request<T>('GET', path, { query }); }
  post<T>(path: string, body?: unknown, headers?: Record<string, string>) { return this.request<T>('POST', path, { body, headers }); }
  patch<T>(path: string, body?: unknown) { return this.request<T>('PATCH', path, { body }); }
  del<T>(path: string) { return this.request<T>('DELETE', path); }

  async upload<T>(path: string, form: FormData): Promise<T> {
    return this.request<T>('POST', path, { form });
  }

  async request<T>(
    method: string,
    path: string,
    o: { body?: unknown; query?: Query; auth?: boolean; retryOnUnauthorized?: boolean; headers?: Record<string, string>; form?: FormData } = {},
  ): Promise<T> {
    const { auth = true, retryOnUnauthorized = true } = o;
    let url = `${this.opts.baseUrl}/api/v1${path}`;
    if (o.query) {
      const qs = Object.entries(o.query)
        .filter(([, v]) => v !== undefined && v !== null && v !== '')
        .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
        .join('&');
      if (qs) url += `?${qs}`;
    }
    const headers: Record<string, string> = {
      Accept: 'application/json',
      'X-Correlation-Id': newCorrelationId(),
      'X-S7-Client': this.opts.clientName,
      ...(o.headers ?? {}),
    };
    if (o.body !== undefined) headers['Content-Type'] = 'application/json';
    if (auth && this.accessToken) headers.Authorization = `Bearer ${this.accessToken}`;

    const controller = typeof AbortController !== 'undefined' ? new AbortController() : undefined;
    const timer = controller ? setTimeout(() => controller.abort(), this.opts.timeoutMs ?? 15000) : undefined;
    let res: Response;
    try {
      res = await fetch(url, {
        method,
        headers,
        body: o.form ?? (o.body !== undefined ? JSON.stringify(o.body) : undefined),
        signal: controller?.signal,
      });
    } catch (e) {
      throw new ApiRequestError(0, null, (e as Error)?.name === 'AbortError' ? 'Request timed out' : 'Network unavailable');
    } finally {
      if (timer) clearTimeout(timer);
    }

    if (res.status === 401 && auth && retryOnUnauthorized) {
      const ok = await this.refresh();
      if (ok) return this.request<T>(method, path, { ...o, retryOnUnauthorized: false });
      this.opts.onSessionExpired?.();
    }

    if (res.status === 204) return undefined as T;
    const text = await res.text();
    const data = text ? safeJson(text) : null;
    if (!res.ok) {
      const body = (data as ApiError) ?? null;
      const msg = body?.message ? (Array.isArray(body.message) ? body.message.join(', ') : body.message) : res.statusText;
      throw new ApiRequestError(res.status, body, msg);
    }
    return data as T;
  }
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return { message: text };
  }
}

export function errorMessage(e: unknown, fallback = 'Error'): string {
  if (e instanceof ApiRequestError) return e.message || fallback;
  if (e instanceof Error) return e.message;
  return fallback;
}
