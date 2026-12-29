import type { Role, UserStatus } from '../constants/enums.js';

export interface AuthUserDto {
  id: string;
  name: string;
  email: string;
  role: Role;
  status: UserStatus;
  memberQrCode: string | null;
  phone: string | null;
  address: string | null;
  avatarUrl: string | null;
  createdAt: string;
}

export interface MemberCardDto {
  id: string;
  name: string;
  email: string;
  status: UserStatus;
  memberQrCode: string;
  avatarUrl: string | null;
  activeLoansCount: number;
  maxBooksPerMember: number;
  joinedAt: string;
  libraryName: string;
}

export interface UserListItemDto {
  id: string;
  name: string;
  email: string;
  role: Role;
  status: UserStatus;
  memberQrCode: string | null;
  phone: string | null;
  avatarUrl: string | null;
  createdAt: string;
}

export interface UserDetailDto extends AuthUserDto {
  suspendedReason: string | null;
  updatedAt: string;
  stats: {
    activeLoans: number;
    totalLoans: number;
    unpaidFinesTotal: number;
  };
}
