import type { CopyStatus } from '../constants/enums.js';
import type { DateString } from '../utils/date.js';
import type { ReviewDto } from './engagement.js';

export interface CategoryDto {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  bookCount?: number;
}

export interface RackDto {
  id: string;
  code: string;
  name: string;
  location: string | null;
  bookCount?: number;
}

export interface BookListItemDto {
  id: string;
  title: string;
  author: string;
  coverUrl: string | null;
  publishYear: number | null;
  averageRating: number;
  reviewCount: number;
  totalCopies: number;
  availableCopies: number;
  categories: Array<Pick<CategoryDto, 'id' | 'name' | 'slug'>>;
  rack: Pick<RackDto, 'id' | 'code' | 'name' | 'location'> | null;
}

export interface BookCopiesSummaryDto {
  total: number;
  available: number;
  borrowed: number;
  damaged: number;
  lost: number;
}

export interface BookDetailCopyDto {
  id: string;
  status: CopyStatus;
  qrCode?: string;
}

export interface BookDetailDto extends BookListItemDto {
  synopsis: string | null;
  isbn: string | null;
  publisher: string | null;
  pages: number | null;
  language: string;
  copies: BookDetailCopyDto[];
  copiesSummary: BookCopiesSummaryDto;
  recentReviews: ReviewDto[];
  similarBooks: BookListItemDto[];
  viewer?: {
    canReview: boolean;
    myReview: ReviewDto | null;
  };
}

export interface CopyActiveLoanSummaryDto {
  loanId: string;
  loanCode: string;
  memberId: string;
  memberName: string;
  memberQrCode: string | null;
  dueDate: DateString;
}

export interface CopyDto {
  id: string;
  bookId: string;
  qrCode: string;
  status: CopyStatus;
  acquiredAt: DateString | null;
  conditionNotes: string | null;
  createdAt: string;
  activeLoan?: CopyActiveLoanSummaryDto | null;
}

export interface PrintLabelDto {
  copyId: string;
  qrCode: string;
  bookTitle: string;
  bookAuthor: string;
  rackCode: string | null;
  libraryName: string;
}

export interface PrintLabelsResponseDto {
  libraryName: string;
  labels: PrintLabelDto[];
}
