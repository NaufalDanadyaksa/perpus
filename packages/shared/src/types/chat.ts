import type { ChatReplyStatus, ChatScope, ChatToolName } from '../constants/chat.js';

export interface ChatBookCardDto {
  id: string;
  title: string;
  author: string;
  coverUrl: string | null;
  availableCopies: number;
  rackCode: string | null;
}

export interface ChatLinkDto {
  label: string;
  to: string;
}

export interface ChatReplyDto {
  status: ChatReplyStatus;
  reply: string;
  books: ChatBookCardDto[];
  links: ChatLinkDto[];
  usedTools: ChatToolName[];
  scope: ChatScope;
}

export interface ChatStatusDto {
  assistantName: string;
  available: boolean;
}

export interface AiChatAdminStatusDto {
  enabled: boolean;
  configured: boolean;
  available: boolean;
  model: string | null;
  providerHost: string | null;
}

export interface AiChatHealthCheckDto {
  ok: boolean;
  latencyMs: number | null;
  checkedAt: string;
  message: string;
}
