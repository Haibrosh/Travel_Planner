import axiosClient from './axiosClient';
import type { TripResponse } from '@/types/trip';

export interface CollaboratorDto {
  tripId: number;
  userId: number;
  username: string;
  email: string;
  avatarUrl?: string | null;
  role: 'OWNER' | 'COLLABORATOR' | string;
  status: 'ACTIVE' | 'LEFT' | string;
  isOwner: boolean;
  joinedAt?: string;
}

export interface InviteLinkDto {
  tripId: number;
  token: string;
  inviteLink: string;
  role: string;
  expiresInSeconds?: number;
  expiresAt?: string;
}

export interface JoinTripDto {
  tripId: number;
  tripName?: string;
  userId: number;
  username: string;
  email: string;
  role: string;
  status: string;
  alreadyMember: boolean;
  joinedAt?: string;
  message: string;
  trip?: TripResponse;
}

export interface InviteTokenPreview {
  tripId: number | null;
  role: string | null;
  exp: number | null;
  isExpired: boolean;
}

/**
 * Giải mã phần payload JWT của invite token phía trình duyệt (không cần secret)
 * để hiển thị nhanh thông tin trước/sau khi gọi API xác thực thật trên Backend.
 */
export function decodeInviteTokenPreview(token?: string | null): InviteTokenPreview {
  if (!token || !token.includes('.')) {
    return { tripId: null, role: null, exp: null, isExpired: false };
  }

  try {
    const parts = token.trim().split('.');
    if (parts.length < 2) {
      return { tripId: null, role: null, exp: null, isExpired: false };
    }
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=');
    const jsonStr =
      typeof window !== 'undefined'
        ? window.atob(padded)
        : Buffer.from(padded, 'base64').toString('utf-8');
    const payload = JSON.parse(jsonStr) as Record<string, unknown>;

    const tripId =
      payload.tripId !== undefined && payload.tripId !== null
        ? Number(payload.tripId)
        : null;
    const role = payload.role ? String(payload.role) : null;
    const exp =
      payload.exp !== undefined && payload.exp !== null ? Number(payload.exp) : null;
    const isExpired = exp !== null ? exp * 1000 < Date.now() : false;

    return {
      tripId: tripId !== null && !Number.isNaN(tripId) ? tripId : null,
      role,
      exp,
      isExpired,
    };
  } catch {
    return { tripId: null, role: null, exp: null, isExpired: false };
  }
}

export function buildClientInviteUrl(token: string): string {
  const origin =
    typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';
  return `${origin}/trips/join?token=${encodeURIComponent(token)}`;
}

export const collaboratorService = {
  /**
   * Lấy danh sách thành viên đang ACTIVE của chuyến đi
   * GET /api/v1/trips/{tripId}/collaborators
   */
  getCollaborators: async (tripId: number | string): Promise<CollaboratorDto[]> => {
    const response = await axiosClient.get(`/api/v1/trips/${tripId}/collaborators`);
    const list = Array.isArray(response) ? (response as Record<string, unknown>[]) : [];
    return list.map((raw) => ({
      tripId: Number(raw.tripId ?? tripId),
      userId: Number(raw.userId ?? 0),
      username: String(raw.username ?? 'Thành viên'),
      email: String(raw.email ?? ''),
      avatarUrl: raw.avatarUrl ? String(raw.avatarUrl) : null,
      role: String(raw.role ?? 'COLLABORATOR'),
      status: String(raw.status ?? 'ACTIVE'),
      isOwner: Boolean(raw.isOwner ?? String(raw.role).toUpperCase() === 'OWNER'),
      joinedAt: raw.joinedAt ? String(raw.joinedAt) : undefined,
    }));
  },

  /**
   * Chủ chuyến đi (OWNER) tạo link mời cộng tác chứa JWT hiệu lực 7 ngày
   * POST /api/v1/trips/{tripId}/invite-link
   */
  createInviteLink: async (
    tripId: number | string,
    role: string = 'COLLABORATOR'
  ): Promise<InviteLinkDto> => {
    const response = await axiosClient.post(`/api/v1/trips/${tripId}/invite-link`, {
      role,
    });
    const raw = (response as unknown as Record<string, unknown>) || {};
    const token = String(raw.token ?? '');
    const clientUrl = token ? buildClientInviteUrl(token) : String(raw.inviteLink ?? '');

    return {
      tripId: Number(raw.tripId ?? tripId),
      token,
      inviteLink: clientUrl,
      role: String(raw.role ?? role),
      expiresInSeconds:
        raw.expiresInSeconds !== undefined ? Number(raw.expiresInSeconds) : undefined,
      expiresAt: raw.expiresAt ? String(raw.expiresAt) : undefined,
    };
  },

  /**
   * Người dùng xác thực JWT lời mời để tham gia chuyến đi chung
   * POST /api/v1/trips/join?token=...
   */
  joinTripByToken: async (token: string): Promise<JoinTripDto> => {
    const cleanToken = token.trim();
    const response = await axiosClient.post(
      `/api/v1/trips/join`,
      { token: cleanToken },
      { params: { token: cleanToken } }
    );
    const raw = (response as unknown as Record<string, unknown>) || {};
    return {
      tripId: Number(raw.tripId ?? 0),
      tripName: raw.tripName ? String(raw.tripName) : undefined,
      userId: Number(raw.userId ?? 0),
      username: String(raw.username ?? ''),
      email: String(raw.email ?? ''),
      role: String(raw.role ?? 'COLLABORATOR'),
      status: String(raw.status ?? 'ACTIVE'),
      alreadyMember: Boolean(raw.alreadyMember),
      joinedAt: raw.joinedAt ? String(raw.joinedAt) : undefined,
      message: String(raw.message ?? 'Tham gia chuyến đi thành công.'),
      trip: raw.trip ? (raw.trip as TripResponse) : undefined,
    };
  },

  /**
   * Xóa thành viên khỏi chuyến đi (hoặc thành viên tự rời nhóm)
   * DELETE /api/v1/trips/{tripId}/collaborators/{userId}
   */
  removeCollaborator: async (
    tripId: number | string,
    userId: number | string
  ): Promise<{ message: string }> => {
    const response = await axiosClient.delete(
      `/api/v1/trips/${tripId}/collaborators/${userId}`
    );
    return (response as unknown as { message: string }) || { message: 'Đã xóa thành viên' };
  },
};
