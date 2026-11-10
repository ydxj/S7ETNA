/** Typed, validated environment configuration. Fails fast on insecure production settings. */
function req(name: string): string {
  const v = process.env[name];
  if (v === undefined || v === '') throw new Error(`Missing required environment variable ${name}`);
  return v;
}
const int = (name: string, fallback: number) => {
  const raw = process.env[name];
  const n = raw ? Number(raw) : fallback;
  if (!Number.isFinite(n)) throw new Error(`Invalid numeric environment variable ${name}`);
  return n;
};

export interface AppConfig {
  env: string;
  isProduction: boolean;
  port: number;
  jwtAccessSecret: string;
  jwtRefreshSecret: string;
  identityPepper: string;
  accessTtlSeconds: number;
  refreshTtlDays: number;
  qrTtlSeconds: number;
  emergencyTtlMinutes: number;
  medicalIdPrefix: string;
  medicalIdCountry: string;
  corsOrigins: string[];
  demoMode: boolean;
  documentDir: string;
  maxUploadBytes: number;
  aiProvider: string;
  aiAllowExternalPhi: boolean;
  anthropicApiKey?: string;
  aiModel: string;
}

let cached: AppConfig | null = null;

export function loadConfig(): AppConfig {
  if (cached) return cached;
  const env = process.env.NODE_ENV ?? 'development';
  const isProduction = env === 'production';
  const cfg: AppConfig = {
    env,
    isProduction,
    port: int('PORT', 4000),
    jwtAccessSecret: req('JWT_ACCESS_SECRET'),
    jwtRefreshSecret: req('JWT_REFRESH_SECRET'),
    identityPepper: req('IDENTITY_TOKEN_PEPPER'),
    accessTtlSeconds: int('ACCESS_TOKEN_TTL_SECONDS', 900),
    refreshTtlDays: int('REFRESH_TOKEN_TTL_DAYS', 7),
    qrTtlSeconds: int('QR_CREDENTIAL_TTL_SECONDS', 300),
    emergencyTtlMinutes: int('EMERGENCY_ACCESS_TTL_MINUTES', 60),
    medicalIdPrefix: process.env.MEDICAL_ID_PREFIX ?? 'S7',
    medicalIdCountry: process.env.MEDICAL_ID_COUNTRY ?? 'MA',
    corsOrigins: (process.env.CORS_ORIGINS ?? '').split(',').map((s) => s.trim()).filter(Boolean),
    // Demo login can never be enabled in production.
    demoMode: !isProduction && process.env.DEMO_MODE === 'true',
    documentDir: process.env.DOCUMENT_STORAGE_DIR ?? './storage/documents',
    maxUploadBytes: int('MAX_UPLOAD_BYTES', 10 * 1024 * 1024),
    aiProvider: process.env.AI_PROVIDER ?? 'mock',
    aiAllowExternalPhi: process.env.AI_ALLOW_EXTERNAL_PHI === 'true',
    anthropicApiKey: process.env.ANTHROPIC_API_KEY || undefined,
    aiModel: process.env.AI_MODEL ?? 'claude-opus-5-5',
  };
  const secrets: [string, string][] = [
    ['JWT_ACCESS_SECRET', cfg.jwtAccessSecret],
    ['JWT_REFRESH_SECRET', cfg.jwtRefreshSecret],
    ['IDENTITY_TOKEN_PEPPER', cfg.identityPepper],
  ];
  for (const [k, v] of secrets) {
    if (v.length < 32) throw new Error(`${k} must be at least 32 characters`);
    if (isProduction && v.startsWith('change-me')) throw new Error(`${k} uses the example value in production`);
  }
  cached = cfg;
  return cfg;
}

export function resetConfigCache() {
  cached = null;
}
