import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import { z } from 'zod';

function loadDotEnv(): void {
  const candidates = [
    path.resolve(process.cwd(), '.env'),
    path.resolve(process.cwd(), 'apps/api/.env'),
  ];
  for (const envPath of candidates) {
    if (fs.existsSync(envPath)) {
      dotenv.config({ path: envPath, quiet: true });
      break;
    }
  }
}

loadDotEnv();

function isValidTimeZone(tz: string): boolean {
  try {
    Intl.DateTimeFormat(undefined, { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

function isValidHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

const booleanEnvSchema = z.preprocess((val) => {
  if (typeof val === 'boolean') return val;
  if (typeof val === 'string') {
    const normalized = val.trim().toLowerCase();
    if (normalized === 'true' || normalized === '1') return true;
    if (normalized === 'false' || normalized === '0' || normalized === '') return false;
  }
  return val;
}, z.boolean());

export const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  APP_TIMEZONE: z
    .string()
    .trim()
    .min(1)
    .default('Asia/Jakarta')
    .refine(isValidTimeZone, { error: 'APP_TIMEZONE bukan zona waktu IANA yang valid' }),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL wajib diisi'),
  DATABASE_URL_TEST: z.string().min(1).optional(),
  CORS_ORIGIN: z.string().trim().min(1).default('http://localhost:5173'),
  TRUST_PROXY: booleanEnvSchema.default(false),
  JWT_ACCESS_SECRET: z.string().min(32, 'JWT_ACCESS_SECRET minimal 32 karakter acak'),
  JWT_ACCESS_EXPIRES_IN: z.string().trim().min(1).default('15m'),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().min(1).max(90).default(7),
  BCRYPT_ROUNDS: z.coerce.number().int().min(10).max(12).default(12),
  UPLOAD_DIR: z.string().trim().min(1).default('uploads/covers'),
  UPLOAD_MAX_BYTES: z.coerce.number().int().min(1024).max(10_485_760).default(2_097_152),
  CRON_ENABLED: booleanEnvSchema.default(true),
  CRON_SCHEDULE: z.string().trim().min(1).default('0 8 * * *'),
  DEBUG_SQL: booleanEnvSchema.default(false),
  AI_BASE_URL: z
    .string()
    .trim()
    .default('https://generativelanguage.googleapis.com/v1beta/openai')
    .refine(isValidHttpUrl, { error: 'AI_BASE_URL harus berupa URL http/https yang valid' }),
  AI_API_KEY: z.string().trim().default(''),
  AI_MODEL: z.string().trim().default('gemini-2.5-flash'),
  AI_TEMPERATURE: z.coerce.number().min(0).max(2).default(0.2),
  AI_MAX_OUTPUT_TOKENS: z.coerce.number().int().min(64).max(4096).default(700),
  AI_TIMEOUT_MS: z.coerce.number().int().min(1000).max(120_000).default(20_000),
  AI_MAX_TOOL_ROUNDS: z.coerce.number().int().min(1).max(6).default(3),
  CHAT_RATE_LIMIT_PER_10_MIN: z.coerce.number().int().min(1).max(200).default(20),
});

export type Env = z.infer<typeof envSchema>;

export function parseEnv(source: NodeJS.ProcessEnv): Env {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    const details = result.error.issues
      .map((issue) => `  - ${issue.path.join('.') || 'env'}: ${issue.message}`)
      .join('\n');
    console.error(`Konfigurasi environment tidak valid:\n${details}`);
    process.exit(1);
  }
  return result.data;
}

export const env: Env = parseEnv(process.env);

export function getAiProviderHost(source: Pick<Env, 'AI_BASE_URL'> = env): string | null {
  try {
    const parsed = new URL(source.AI_BASE_URL);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    return parsed.hostname || null;
  } catch {
    return null;
  }
}

export function isAiConfigured(
  source: Pick<Env, 'AI_BASE_URL' | 'AI_API_KEY' | 'AI_MODEL'> = env,
): boolean {
  return (
    source.AI_API_KEY.trim().length > 0 &&
    source.AI_MODEL.trim().length > 0 &&
    getAiProviderHost(source) !== null
  );
}
