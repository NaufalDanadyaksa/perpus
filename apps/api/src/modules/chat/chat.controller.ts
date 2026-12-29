import type { ChatRequestInput } from '@perpus/shared';
import type { RequestHandler } from 'express';
import { sendSuccess } from '../../lib/response.js';
import { getValidated } from '../../middlewares/validate.js';
import * as chatService from './chat.service.js';

export const getChatStatusController: RequestHandler = async (_req, res) => {
  const status = await chatService.getChatStatus();
  sendSuccess(res, status);
};

export const postChatController: RequestHandler = async (req, res) => {
  const { body } = getValidated<ChatRequestInput>(res);
  const requestId = typeof req.id === 'string' ? req.id : undefined;
  const reply = await chatService.runChat(req.user ?? null, body.messages, requestId);
  sendSuccess(res, reply);
};

export const getAiAdminStatusController: RequestHandler = async (_req, res) => {
  const status = await chatService.getAiAdminStatus();
  sendSuccess(res, status);
};

export const postAiHealthCheckController: RequestHandler = async (_req, res) => {
  const result = await chatService.runAiHealthCheck();
  sendSuccess(res, result);
};
