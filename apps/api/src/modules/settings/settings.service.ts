import {
  DEFAULT_SETTINGS,
  FIELD_TO_SETTING_KEY,
  SETTING_DESCRIPTIONS,
  SETTING_KEYS,
  SETTING_KEY_TO_FIELD,
  systemSettingsSchema,
  type PublicSettingsDto,
  type SettingField,
  type SettingKey,
  type SystemSettingsDto,
  type UpdateSettingsInput,
} from '@perpus/shared';
import { isAiConfigured } from '../../config/env.js';
import { prisma } from '../../config/prisma.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { AppError } from '../../lib/app-error.js';
import type { Db } from '../../lib/db-types.js';
import { logger } from '../../lib/logger.js';

const NUMERIC_SETTING_FIELDS: ReadonlySet<SettingField> = new Set<SettingField>([
  'maxBooksPerMember',
  'loanDurationDays',
  'maxRenewals',
  'renewalDurationDays',
  'lateFinePerDay',
  'damagedFineDefault',
  'lostFineDefault',
]);

const BOOLEAN_SETTING_FIELDS: ReadonlySet<SettingField> = new Set<SettingField>(['aiChatEnabled']);

function parseRawSettingCandidate(field: SettingField, rawValue: string): unknown {
  if (NUMERIC_SETTING_FIELDS.has(field)) {
    return Number(rawValue);
  }
  if (BOOLEAN_SETTING_FIELDS.has(field)) {
    if (rawValue === 'true') {
      return true;
    }
    if (rawValue === 'false') {
      return false;
    }
    return rawValue;
  }
  return rawValue;
}

function parseSettingValue<K extends SettingField>(
  key: SettingKey,
  field: K,
  rawValue: string | undefined,
): SystemSettingsDto[K] {
  if (rawValue === undefined) {
    return DEFAULT_SETTINGS[field];
  }

  const candidate = parseRawSettingCandidate(field, rawValue);
  const fieldSchema = systemSettingsSchema.shape[field];
  const parsed = fieldSchema.safeParse(candidate);

  if (!parsed.success) {
    logger.warn(
      { key, rawValue, issues: parsed.error.issues },
      'Nilai pengaturan tidak valid di database, menggunakan nilai default',
    );
    return DEFAULT_SETTINGS[field];
  }

  return parsed.data as SystemSettingsDto[K];
}

export async function getSettings(db: Db = prisma): Promise<SystemSettingsDto> {
  const rows = await db.systemSetting.findMany({
    select: {
      key: true,
      value: true,
    },
  });

  const valueByKey = new Map<string, string>();
  for (const row of rows) {
    valueByKey.set(row.key, row.value);
  }

  const settings: SystemSettingsDto = {
    libraryName: parseSettingValue('library_name', 'libraryName', valueByKey.get('library_name')),
    libraryAddress: parseSettingValue(
      'library_address',
      'libraryAddress',
      valueByKey.get('library_address'),
    ),
    maxBooksPerMember: parseSettingValue(
      'max_books_per_member',
      'maxBooksPerMember',
      valueByKey.get('max_books_per_member'),
    ),
    loanDurationDays: parseSettingValue(
      'loan_duration_days',
      'loanDurationDays',
      valueByKey.get('loan_duration_days'),
    ),
    maxRenewals: parseSettingValue('max_renewals', 'maxRenewals', valueByKey.get('max_renewals')),
    renewalDurationDays: parseSettingValue(
      'renewal_duration_days',
      'renewalDurationDays',
      valueByKey.get('renewal_duration_days'),
    ),
    lateFinePerDay: parseSettingValue(
      'late_fine_per_day',
      'lateFinePerDay',
      valueByKey.get('late_fine_per_day'),
    ),
    damagedFineDefault: parseSettingValue(
      'damaged_fine_default',
      'damagedFineDefault',
      valueByKey.get('damaged_fine_default'),
    ),
    lostFineDefault: parseSettingValue(
      'lost_fine_default',
      'lostFineDefault',
      valueByKey.get('lost_fine_default'),
    ),
    aiChatEnabled: parseSettingValue(
      'ai_chat_enabled',
      'aiChatEnabled',
      valueByKey.get('ai_chat_enabled'),
    ),
  };

  return settings;
}

export function pickPublicSettings(settings: SystemSettingsDto): PublicSettingsDto {
  return {
    libraryName: settings.libraryName,
    libraryAddress: settings.libraryAddress,
    maxBooksPerMember: settings.maxBooksPerMember,
    loanDurationDays: settings.loanDurationDays,
    maxRenewals: settings.maxRenewals,
    renewalDurationDays: settings.renewalDurationDays,
    lateFinePerDay: settings.lateFinePerDay,
  };
}

export async function getPublicSettings(db: Db = prisma): Promise<PublicSettingsDto> {
  const settings = await getSettings(db);
  return pickPublicSettings(settings);
}

export async function updateSettings(
  actorId: string,
  input: UpdateSettingsInput,
  ip: string | null,
): Promise<SystemSettingsDto> {
  if (input.aiChatEnabled === true && !isAiConfigured()) {
    throw new AppError('AI_NOT_CONFIGURED');
  }

  const current = await getSettings(prisma);
  const before: Record<string, string | number | boolean> = {};
  const after: Record<string, string | number | boolean> = {};
  const upserts: Array<Prisma.PrismaPromise<unknown>> = [];

  for (const key of SETTING_KEYS) {
    const field = SETTING_KEY_TO_FIELD[key];
    const nextValue = input[field];
    if (nextValue === undefined) {
      continue;
    }

    const prevValue = current[field];
    if (prevValue !== nextValue) {
      before[field] = prevValue;
      after[field] = nextValue;
    }

    const dbKey = FIELD_TO_SETTING_KEY[field];
    upserts.push(
      prisma.systemSetting.upsert({
        where: { key: dbKey },
        update: { value: String(nextValue) },
        create: {
          key: dbKey,
          value: String(nextValue),
          description: SETTING_DESCRIPTIONS[dbKey],
        },
      }),
    );
  }

  if (Object.keys(after).length > 0) {
    upserts.push(
      prisma.auditLog.create({
        data: {
          actorId,
          action: 'SETTINGS_UPDATE',
          entityType: 'SystemSetting',
          entityId: null,
          metadata: { before, after },
          ipAddress: ip,
        },
      }),
    );
  }

  if (upserts.length > 0) {
    await prisma.$transaction(upserts);
  }

  return getSettings(prisma);
}
