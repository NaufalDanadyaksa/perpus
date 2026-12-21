import { DEFAULT_SETTINGS } from '@perpus/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { env } from '../../../config/env.js';
import { AppError } from '../../../lib/app-error.js';
import type { Db } from '../../../lib/db-types.js';
import { logger } from '../../../lib/logger.js';
import { getSettings, pickPublicSettings, updateSettings } from '../settings.service.js';

function createFakeDb(rows: Array<{ key: string; value: string }>): Db {
  return {
    systemSetting: {
      findMany: vi.fn().mockResolvedValue(rows),
    },
  } as unknown as Db;
}

describe('settings.service (ai_chat_enabled boolean handling)', () => {
  const originalApiKey = env.AI_API_KEY;
  const originalModel = env.AI_MODEL;

  afterEach(() => {
    env.AI_API_KEY = originalApiKey;
    env.AI_MODEL = originalModel;
    vi.restoreAllMocks();
  });

  it('parses ai_chat_enabled true/false and excludes it from pickPublicSettings', async () => {
    const enabled = await getSettings(createFakeDb([{ key: 'ai_chat_enabled', value: 'true' }]));
    expect(enabled.aiChatEnabled).toBe(true);

    const disabled = await getSettings(createFakeDb([{ key: 'ai_chat_enabled', value: 'false' }]));
    expect(disabled.aiChatEnabled).toBe(false);

    const missing = await getSettings(createFakeDb([]));
    expect(missing.aiChatEnabled).toBe(DEFAULT_SETTINGS.aiChatEnabled);

    const pub = pickPublicSettings(enabled);
    expect('aiChatEnabled' in pub).toBe(false);
  });

  it('falls back to false and logs a warning when ai_chat_enabled has a corrupted DB value', async () => {
    const warnSpy = vi.spyOn(logger, 'warn').mockImplementation(() => undefined);

    const result = await getSettings(
      createFakeDb([{ key: 'ai_chat_enabled', value: 'yes-invalid' }]),
    );
    expect(result.aiChatEnabled).toBe(false);
    expect(warnSpy).toHaveBeenCalledTimes(1);
  });

  it('rejects enabling aiChatEnabled with AI_NOT_CONFIGURED (422) when AI env is not configured', async () => {
    env.AI_API_KEY = '';

    await expect(updateSettings('admin-id', { aiChatEnabled: true }, null)).rejects.toSatisfy(
      (err: unknown) =>
        err instanceof AppError && err.code === 'AI_NOT_CONFIGURED' && err.status === 422,
    );
  });
});
