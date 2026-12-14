import {
  DEFAULT_SETTINGS,
  SETTING_DESCRIPTIONS,
  SETTING_KEYS,
  SETTING_KEY_TO_FIELD,
} from '@perpus/shared';
import type { PrismaClient } from '../../src/generated/prisma/client.js';

export async function seedSettings(prisma: PrismaClient): Promise<number> {
  const rows = SETTING_KEYS.map((key) => {
    const field = SETTING_KEY_TO_FIELD[key];
    return {
      key,
      value: String(DEFAULT_SETTINGS[field]),
      description: SETTING_DESCRIPTIONS[key],
    };
  });

  // skipDuplicates = INSERT ... ON CONFLICT DO NOTHING (tidak menimpa nilai yang diubah admin)
  const result = await prisma.systemSetting.createMany({
    data: rows,
    skipDuplicates: true,
  });

  return result.count;
}
