import { Router } from 'express';
import { z } from 'zod';
import { optionalAuth } from '../../middlewares/authenticate.js';
import { validate } from '../../middlewares/validate.js';
import { getRecommendationsController } from './recommendations.controller.js';

const recommendationsQuerySchema = z
  .object({
    limit: z.coerce.number().int().min(1).max(24).default(10),
  })
  .strict();

export const recommendationsRouter = Router();

recommendationsRouter.get(
  '/',
  optionalAuth,
  validate({ query: recommendationsQuerySchema }),
  getRecommendationsController,
);
