import type {
  AiChatAdminStatusDto,
  AiChatHealthCheckDto,
  ApiSuccess,
  ChatMessageInput,
  ChatReplyDto,
  ChatStatusDto,
} from '@perpus/shared';
import { http } from './http';

const CHAT_REQUEST_TIMEOUT_MS = 60_000;
const HEALTH_CHECK_TIMEOUT_MS = 30_000;

export async function getChatStatus(): Promise<ChatStatusDto> {
  const { data } = await http.get<ApiSuccess<ChatStatusDto>>('/chat/status');
  return data.data;
}

export async function sendChatMessage(messages: ChatMessageInput[]): Promise<ChatReplyDto> {
  const { data } = await http.post<ApiSuccess<ChatReplyDto>>(
    '/chat',
    { messages },
    { timeout: CHAT_REQUEST_TIMEOUT_MS },
  );
  return data.data;
}

export async function getAiAdminStatus(): Promise<AiChatAdminStatusDto> {
  const { data } = await http.get<ApiSuccess<AiChatAdminStatusDto>>('/chat/admin-status');
  return data.data;
}

export async function runAiHealthCheck(): Promise<AiChatHealthCheckDto> {
  const { data } = await http.post<ApiSuccess<AiChatHealthCheckDto>>(
    '/chat/health-check',
    undefined,
    { timeout: HEALTH_CHECK_TIMEOUT_MS },
  );
  return data.data;
}

export const chatApi = {
  getChatStatus,
  sendChatMessage,
  getAiAdminStatus,
  runAiHealthCheck,
};
