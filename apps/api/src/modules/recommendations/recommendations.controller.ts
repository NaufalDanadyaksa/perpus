import type { RequestHandler } from 'express';
import { sendSuccess } from '../../lib/response.js';
import { getValidated } from '../../middlewares/validate.js';
import * as recommendationsService from './recommendations.service.js';

interface RecommendationsQuery {
  limit: number;
}

export const getRecommendationsController: RequestHandler = async (req, res) => {
  const { query } = getValidated<undefined, RecommendationsQuery>(res);
  const items = await recommendationsService.getRecommendations(req.user, query.limit);
  sendSuccess(res, items);
};
