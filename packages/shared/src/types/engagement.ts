import type { NotificationType } from '../constants/enums.js';
import type { BookListItemDto } from './catalog.js';

export interface ReviewDto {
  id: string;
  bookId: string;
  bookTitle?: string;
  userId: string;
  userName: string;
  rating: number;
  comment: string | null;
  isHidden: boolean;
  hiddenReason: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface RecommendationDto {
  book: BookListItemDto;
  score: number;
  reason: string;
}

export interface NotificationDto {
  id: string;
  type: NotificationType;
  title: string;
  message: string;
  isRead: boolean;
  readAt: string | null;
  referenceKey: string | null;
  createdAt: string;
}
