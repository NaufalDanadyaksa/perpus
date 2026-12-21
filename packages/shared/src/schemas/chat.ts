import { z } from 'zod';
import { CHAT_LIMITS, CHAT_ROLES } from '../constants/chat.js';
import { configureZodLocale } from '../errors/validation-messages.js';

configureZodLocale();

export const chatMessageSchema = z
  .object({
    role: z.enum(CHAT_ROLES, {
      error: 'Peran pesan tidak valid',
    }),
    content: z
      .string()
      .trim()
      .min(1, 'Pesan tidak boleh kosong')
      .max(
        CHAT_LIMITS.MAX_MESSAGE_CHARS,
        `Pesan maksimal ${String(CHAT_LIMITS.MAX_MESSAGE_CHARS)} karakter`,
      ),
  })
  .strict();

export const chatRequestSchema = z
  .object({
    messages: z
      .array(chatMessageSchema)
      .min(1, 'Minimal satu pesan harus dikirim')
      .max(
        CHAT_LIMITS.MAX_HISTORY_MESSAGES,
        `Riwayat percakapan maksimal ${String(CHAT_LIMITS.MAX_HISTORY_MESSAGES)} pesan`,
      ),
  })
  .strict()
  .refine(
    (data) => {
      const lastMessage = data.messages[data.messages.length - 1];
      return lastMessage?.role === 'user';
    },
    {
      error: 'Pesan terakhir harus berasal dari pengguna',
      path: ['messages'],
    },
  );

export type ChatMessageInput = z.infer<typeof chatMessageSchema>;
export type ChatRequestInput = z.infer<typeof chatRequestSchema>;
