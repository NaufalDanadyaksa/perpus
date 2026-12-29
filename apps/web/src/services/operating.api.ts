import type {
  ApiSuccess,
  HolidayDto,
  OperatingHourDto,
  OperatingStatusDto,
  UpdateOperatingHoursInput,
} from '@perpus/shared';
import { http } from './http';

export interface OperatingHoursSummaryDto {
  hours: OperatingHourDto[];
  status: OperatingStatusDto;
  upcomingHolidays: HolidayDto[];
}

export const operatingApi = {
  async getSummary(): Promise<OperatingHoursSummaryDto> {
    const { data } = await http.get<ApiSuccess<OperatingHoursSummaryDto>>('/operating-hours');
    return data.data;
  },

  async updateHours(input: UpdateOperatingHoursInput): Promise<OperatingHourDto[]> {
    const { data } = await http.put<ApiSuccess<{ hours: OperatingHourDto[] }>>(
      '/operating-hours',
      input,
    );
    return data.data.hours;
  },
};
