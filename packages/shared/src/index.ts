// Constants
export { QR_ALPHABET, QR_CODE_REGEX, QR_LENGTH, QR_MAX_RETRY } from './constants/qr.js';

export {
  COPY_STATUSES,
  FINE_STATUSES,
  FINE_TYPES,
  LOAN_STATUSES,
  NOTIFICATION_TYPES,
  RETURN_CONDITIONS,
  ROLES,
  USER_STATUSES,
  type CopyStatus,
  type FineStatus,
  type FineType,
  type LoanStatus,
  type NotificationType,
  type ReturnCondition,
  type Role,
  type UserStatus,
} from './constants/enums.js';

export { AUDIT_ACTIONS, type AuditAction } from './constants/audit.js';

export {
  CSV_MAX_ROWS,
  MAX_BORROW_PER_TX,
  MAX_BULK_COPIES,
  MAX_PRINT_LABELS,
  NOTIFICATION_POLL_MS,
  PAGINATION,
  REVIEW_COMMENT_MAX,
} from './constants/limits.js';

export {
  CHAT_ASSISTANT_NAME,
  CHAT_ASSISTANT_TAGLINE,
  CHAT_BUSY_MESSAGE,
  CHAT_GREETING,
  CHAT_LIMITS,
  CHAT_REPLY_STATUSES,
  CHAT_ROLES,
  CHAT_SCOPES,
  CHAT_SUGGESTIONS_GUEST,
  CHAT_SUGGESTIONS_MEMBER,
  CHAT_TOOL_NAMES,
  type ChatReplyStatus,
  type ChatRole,
  type ChatScope,
  type ChatToolName,
} from './constants/chat.js';

export {
  DEFAULT_SETTINGS,
  FIELD_TO_SETTING_KEY,
  PUBLIC_SETTING_KEYS,
  SETTING_DESCRIPTIONS,
  SETTING_KEY_TO_FIELD,
  SETTING_KEYS,
  type PublicSettingKey,
  type SettingField,
  type SettingKey,
} from './constants/settings.js';

export {
  COPY_STATUS_LABEL,
  DAY_OF_WEEK_LABEL,
  FINE_STATUS_LABEL,
  FINE_TYPE_LABEL,
  LOAN_STATUS_LABEL,
  NOTIFICATION_TYPE_LABEL,
  RETURN_CONDITION_LABEL,
  ROLE_LABEL,
  USER_STATUS_LABEL,
} from './constants/labels.js';

// Errors
export { ERROR_CODES, type ApiErrorBody, type ErrorCode } from './errors/error-codes.js';
export {
  configureZodLocale,
  friendlyIndonesianErrorMap,
  humanizeValidationMessage,
} from './errors/validation-messages.js';

// Utilities
export {
  addCalendarDays,
  compareDateStrings,
  dateStringToUtcDate,
  diffCalendarDays,
  endOfMonthLocal,
  getDayOfWeek,
  isDateString,
  startOfMonthLocal,
  toLocalDateString,
  utcDateToDateString,
  type DateString,
  type DayOfWeek,
} from './utils/date.js';

export {
  NoOperationalDayError,
  addOperationalDays,
  buildOperatingCalendar,
  countOverdueOperationalDays,
  getOperatingStatus,
  isOperationalDay,
  nextOperationalDay,
  type HolidayInput,
  type OperatingCalendar,
  type OperatingHourInput,
  type OperatingStatusResult,
  type OperatingStatusToday,
} from './utils/operational-day.js';

export {
  RETURN_CONDITION_TO_COPY_STATUS,
  RETURN_CONDITION_TO_FINE_TYPE,
  calculateLateFine,
  calculateReturnFines,
  type CalculateReturnFinesInput,
  type CalculateReturnFinesResult,
  type FineLine,
} from './utils/fine.js';

export { isValidQrCode } from './utils/qr.js';

export { buildDocumentNumber, formatDateId, formatRupiah } from './utils/format.js';

export { buildPaginationMeta, toSkipTake, type PaginationMeta } from './utils/pagination.js';

export { slugify } from './utils/slug.js';

// Schemas
export {
  booleanQuerySchema,
  csvUuidArraySchema,
  dateRangeQuerySchema,
  dateStringSchema,
  emailSchema,
  idParamSchema,
  paginationQuerySchema,
  qrCodeSchema,
  timeStringSchema,
  uuidSchema,
  type DateRangeQuery,
  type IdParam,
  type PaginationQuery,
  type PaginationQueryInput,
} from './schemas/common.js';

export {
  changePasswordSchema,
  loginSchema,
  registerSchema,
  updateProfileSchema,
  type ChangePasswordInput,
  type LoginInput,
  type RegisterInput,
  type UpdateProfileInput,
} from './schemas/auth.js';

export {
  createUserSchema,
  listUsersQuerySchema,
  updateUserSchema,
  updateUserStatusSchema,
  userIdParamSchema,
  type CreateUserInput,
  type ListUsersQuery,
  type UpdateUserInput,
  type UpdateUserStatusInput,
  type UserIdParam,
} from './schemas/user.js';

export {
  createCategorySchema,
  listCategoriesQuerySchema,
  updateCategorySchema,
  type CreateCategoryInput,
  type ListCategoriesQuery,
  type UpdateCategoryInput,
} from './schemas/category.js';

export {
  createRackSchema,
  listRacksQuerySchema,
  updateRackSchema,
  type CreateRackInput,
  type ListRacksQuery,
  type UpdateRackInput,
} from './schemas/rack.js';

export {
  bookCatalogQuerySchema,
  createBookSchema,
  updateBookSchema,
  type BookCatalogQuery,
  type BookCatalogQueryInput,
  type CreateBookInput,
  type UpdateBookInput,
} from './schemas/book.js';

export {
  addCopiesSchema,
  copyIdParamSchema,
  listCopiesQuerySchema,
  printLabelsSchema,
  updateCopySchema,
  type AddCopiesInput,
  type CopyIdParam,
  type ListCopiesQuery,
  type PrintLabelsInput,
  type UpdateCopyInput,
} from './schemas/copy.js';

export {
  borrowSchema,
  copyQrParamSchema,
  listLoansQuerySchema,
  loanIdParamSchema,
  returnSchema,
  type BorrowInput,
  type CopyQrParam,
  type ListLoansQuery,
  type LoanIdParam,
  type ReturnInput,
} from './schemas/loan.js';

export {
  listFinesQuerySchema,
  waiveFineSchema,
  type ListFinesQuery,
  type WaiveFineInput,
} from './schemas/fine.js';

export {
  listAdminReviewsQuerySchema,
  listReviewsQuerySchema,
  moderateReviewSchema,
  upsertReviewSchema,
  type ListAdminReviewsQuery,
  type ListReviewsQuery,
  type ModerateReviewInput,
  type UpsertReviewInput,
} from './schemas/review.js';

export {
  listNotificationsQuerySchema,
  type ListNotificationsQuery,
} from './schemas/notification.js';

export {
  createHolidaySchema,
  listHolidaysQuerySchema,
  operatingHourItemSchema,
  updateOperatingHoursSchema,
  type CreateHolidayInput,
  type ListHolidaysQuery,
  type OperatingHourItemInput,
  type UpdateOperatingHoursInput,
} from './schemas/operating.js';

export {
  chatMessageSchema,
  chatRequestSchema,
  type ChatMessageInput,
  type ChatRequestInput,
} from './schemas/chat.js';

export {
  systemSettingsSchema,
  updateSettingsSchema,
  type SystemSettingsInput,
  type UpdateSettingsInput,
} from './schemas/settings.js';

export {
  auditLogQuerySchema,
  dashboardQuerySchema,
  fineReportQuerySchema,
  loanReportQuerySchema,
  type AuditLogQuery,
  type DashboardQuery,
  type FineReportQuery,
  type LoanReportQuery,
} from './schemas/report.js';

// DTO Types
export type { ApiSuccess, Paginated, PaginatedMeta } from './types/api.js';

export type { AuthUserDto, MemberCardDto, UserDetailDto, UserListItemDto } from './types/user.js';

export type {
  BookCopiesSummaryDto,
  BookDetailCopyDto,
  BookDetailDto,
  BookListItemDto,
  CategoryDto,
  CopyActiveLoanSummaryDto,
  CopyDto,
  PrintLabelDto,
  PrintLabelsResponseDto,
  RackDto,
} from './types/catalog.js';

export type {
  EligibilityBlockReason,
  FineDto,
  FineReceiptDto,
  LoanDetailDto,
  LoanDto,
  LoanRenewalDto,
  MemberEligibilityDto,
  QrBookCopyLookupDto,
  QrLookupResult,
  QrMemberLookupDto,
  ReturnPreviewDto,
  ReturnResultDto,
} from './types/circulation.js';

export type { NotificationDto, RecommendationDto, ReviewDto } from './types/engagement.js';

export type {
  AiChatAdminStatusDto,
  AiChatHealthCheckDto,
  ChatBookCardDto,
  ChatLinkDto,
  ChatReplyDto,
  ChatStatusDto,
} from './types/chat.js';

export type {
  AuditLogDto,
  DashboardDto,
  DashboardOverdueLoanDto,
  DashboardTopBookDto,
  DashboardTrendPointDto,
  HolidayDto,
  OperatingHourDto,
  OperatingStatusDto,
  PublicSettingsDto,
  SystemSettingsDto,
} from './types/operations.js';
