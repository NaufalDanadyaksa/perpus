import type { ApiSuccess, RecommendationDto } from '@perpus/shared';
import { http } from './http';

export const recommendationsApi = {
  async list(limit = 8): Promise<RecommendationDto[]> {
    const { data } = await http.get<ApiSuccess<RecommendationDto[]>>('/recommendations', {
      params: { limit },
    });
    return data.data;
  },
};
