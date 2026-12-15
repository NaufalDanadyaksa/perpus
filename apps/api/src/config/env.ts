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
