import axiosClient from './axiosClient';

export type ChatMessageType = 'TEXT' | 'IMAGE';

export interface TripMessageDto {
  messageId: number;
  tripId: number;
  senderId: number;
  senderName: string;
  senderAvatarUrl: string | null;
  content: string;
  messageType: ChatMessageType;
  createdAt: string;
}

export interface PollOptionDto {
  optionId: number;
  optionText: string;
  sortOrder: number;
  voteCount: number;
  percentage: number;
  votedByMe: boolean;
  voterIds: number[];
}

export type PollStatusType = 'OPEN' | 'CLOSED';

export interface TripPollDto {
  pollId: number;
  tripId: number;
  createdById: number;
  createdByName: string;
  question: string;
  status: PollStatusType;
  closesAt: string | null;
  totalVotes: number;
  myVotedOptionId: number | null;
  options: PollOptionDto[];
  createdAt: string;
  updatedAt: string;
}

export interface CreatePollPayload {
  question: string;
  options: string[];
  closesAt?: string | null;
}

const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
]);

const MAX_CHAT_IMAGE_BYTES = 10 * 1024 * 1024; // 10MB khớp với ImageStorageService.java

export function normalizeChatMessageDto(
  raw: Record<string, unknown>,
  fallbackTripId?: number
): TripMessageDto {
  const rawType = String(raw.messageType ?? 'TEXT').trim().toUpperCase();
  const messageType: ChatMessageType = rawType === 'IMAGE' ? 'IMAGE' : 'TEXT';

  return {
    messageId: Number(raw.messageId ?? raw.id ?? Date.now()),
    tripId: Number(raw.tripId ?? fallbackTripId ?? 0),
    senderId: Number(raw.senderId ?? 0),
    senderName: String(raw.senderName ?? 'Thành viên'),
    senderAvatarUrl:
      raw.senderAvatarUrl !== undefined && raw.senderAvatarUrl !== null
        ? String(raw.senderAvatarUrl)
        : null,
    content: String(raw.content ?? ''),
    messageType,
    createdAt: raw.createdAt
      ? String(raw.createdAt)
      : new Date().toISOString(),
  };
}

/**
 * Sắp xếp tin nhắn theo thứ tự thời gian tăng dần (cũ ở trên, mới nhất ở dưới cùng khung chat)
 * và loại bỏ các bản ghi trùng messageId.
 */
export function sortAndDedupeChatMessages(
  messages: TripMessageDto[]
): TripMessageDto[] {
  const byId = new Map<number, TripMessageDto>();
  for (const msg of messages) {
    byId.set(Number(msg.messageId), msg);
  }
  return Array.from(byId.values()).sort((a, b) => {
    const timeA = Date.parse(a.createdAt);
    const timeB = Date.parse(b.createdAt);
    if (!Number.isNaN(timeA) && !Number.isNaN(timeB) && timeA !== timeB) {
      return timeA - timeB;
    }
    return Number(a.messageId) - Number(b.messageId);
  });
}

export function normalizePollDto(
  raw: Record<string, unknown>,
  currentUserId?: number | null,
  fallbackTripId?: number
): TripPollDto {
  const rawOptions = Array.isArray(raw.options)
    ? (raw.options as Record<string, unknown>[])
    : [];

  const resolvedUserId =
    currentUserId !== undefined &&
    currentUserId !== null &&
    !Number.isNaN(Number(currentUserId))
      ? Number(currentUserId)
      : null;

  let detectedMyVotedOptionId: number | null =
    raw.myVotedOptionId !== undefined && raw.myVotedOptionId !== null
      ? Number(raw.myVotedOptionId)
      : null;

  const options: PollOptionDto[] = rawOptions
    .map((opt, idx) => {
      const optionId = Number(opt.optionId ?? opt.id ?? idx + 1);
      const voterIds = Array.isArray(opt.voterIds)
        ? opt.voterIds
            .map((v) => Number(v))
            .filter((n) => !Number.isNaN(n) && n > 0)
        : [];

      const votedFromRoster =
        resolvedUserId !== null && voterIds.includes(resolvedUserId);
      const votedByMe =
        resolvedUserId !== null
          ? votedFromRoster || Boolean(opt.votedByMe)
          : Boolean(opt.votedByMe);

      if (votedByMe) {
        detectedMyVotedOptionId = optionId;
      }

      return {
        optionId,
        optionText: String(opt.optionText ?? opt.label ?? ''),
        sortOrder:
          opt.sortOrder !== undefined && opt.sortOrder !== null
            ? Number(opt.sortOrder)
            : idx,
        voteCount: Number(opt.voteCount ?? opt.votes ?? voterIds.length ?? 0),
        percentage: Number(opt.percentage ?? 0),
        votedByMe,
        voterIds,
      };
    })
    .sort((a, b) => a.sortOrder - b.sortOrder || a.optionId - b.optionId);

  const totalVotes =
    raw.totalVotes !== undefined && raw.totalVotes !== null
      ? Number(raw.totalVotes)
      : options.reduce((sum, o) => sum + o.voteCount, 0);

  const normalizedOptions = options.map((opt) => ({
    ...opt,
    percentage:
      totalVotes > 0
        ? Math.round((opt.voteCount * 10000) / totalVotes) / 100
        : 0,
  }));

  const rawStatus = String(raw.status ?? 'OPEN').trim().toUpperCase();
  const status: PollStatusType = rawStatus === 'CLOSED' ? 'CLOSED' : 'OPEN';

  return {
    pollId: Number(raw.pollId ?? raw.id ?? Date.now()),
    tripId: Number(raw.tripId ?? fallbackTripId ?? 0),
    createdById: Number(raw.createdById ?? 0),
    createdByName: String(raw.createdByName ?? raw.createdBy ?? 'Thành viên'),
    question: String(raw.question ?? ''),
    status,
    closesAt:
      raw.closesAt !== undefined && raw.closesAt !== null
        ? String(raw.closesAt)
        : null,
    totalVotes,
    myVotedOptionId: detectedMyVotedOptionId,
    options: normalizedOptions,
    createdAt: raw.createdAt
      ? String(raw.createdAt)
      : new Date().toISOString(),
    updatedAt: raw.updatedAt
      ? String(raw.updatedAt)
      : new Date().toISOString(),
  };
}

export function validateChatImageFile(file: File): string | null {
  if (!ALLOWED_IMAGE_MIME_TYPES.has(file.type.toLowerCase())) {
    return 'Định dạng ảnh không hợp lệ. Chỉ chấp nhận: JPEG, PNG, WEBP, GIF.';
  }
  if (file.size > MAX_CHAT_IMAGE_BYTES) {
    return 'Kích thước ảnh không được vượt quá 10MB.';
  }
  return null;
}

export const collabService = {
  /**
   * Lấy lịch sử tin nhắn chat của chuyến đi (GET /api/v1/trips/{tripId}/messages)
   */
  getMessages: async (
    tripId: number | string,
    page = 0,
    size = 80
  ): Promise<TripMessageDto[]> => {
    const numericTripId = Number(tripId);
    const response = await axiosClient.get(
      `/api/v1/trips/${tripId}/messages`,
      {
        params: { page, size },
      }
    );

    const rawObj = response as unknown;
    let rawList: Record<string, unknown>[] = [];
    if (Array.isArray(rawObj)) {
      rawList = rawObj as Record<string, unknown>[];
    } else if (rawObj && typeof rawObj === 'object') {
      const pageRecord = rawObj as Record<string, unknown>;
      if (Array.isArray(pageRecord.content)) {
        rawList = pageRecord.content as Record<string, unknown>[];
      }
    }

    const normalized = rawList.map((item) =>
      normalizeChatMessageDto(item, numericTripId)
    );
    return sortAndDedupeChatMessages(normalized);
  },

  /**
   * Gửi tin nhắn văn bản vào chuyến đi (POST /api/v1/trips/{tripId}/messages)
   */
  sendMessage: async (
    tripId: number | string,
    content: string,
    messageType: ChatMessageType = 'TEXT'
  ): Promise<TripMessageDto> => {
    const trimmed = content.trim();
    if (!trimmed) {
      throw new Error('Nội dung tin nhắn không được để trống.');
    }

    const response = await axiosClient.post(
      `/api/v1/trips/${tripId}/messages`,
      {
        content: trimmed,
        messageType,
      }
    );

    return normalizeChatMessageDto(
      (response as unknown as Record<string, unknown>) ?? {},
      Number(tripId)
    );
  },

  /**
   * Upload ảnh lên Cloudinary và gửi tin nhắn dạng IMAGE vào chuyến đi
   * (POST /api/v1/trips/{tripId}/messages/image)
   */
  sendImageMessage: async (
    tripId: number | string,
    file: File
  ): Promise<TripMessageDto> => {
    const validationErr = validateChatImageFile(file);
    if (validationErr) {
      throw new Error(validationErr);
    }

    const formData = new FormData();
    formData.append('file', file);

    const response = await axiosClient.post(
      `/api/v1/trips/${tripId}/messages/image`,
      formData
    );

    return normalizeChatMessageDto(
      (response as unknown as Record<string, unknown>) ?? {},
      Number(tripId)
    );
  },

  /**
   * Lấy danh sách các cuộc bình chọn của chuyến đi (GET /api/v1/trips/{tripId}/polls)
   */
  getPolls: async (
    tripId: number | string,
    currentUserId?: number | null
  ): Promise<TripPollDto[]> => {
    const numericTripId = Number(tripId);
    const response = await axiosClient.get(`/api/v1/trips/${tripId}/polls`);
    const rawList = Array.isArray(response)
      ? (response as Record<string, unknown>[])
      : [];
    return rawList.map((row) =>
      normalizePollDto(row, currentUserId, numericTripId)
    );
  },

  /**
   * Tạo mới cuộc bình chọn (POST /api/v1/trips/{tripId}/polls)
   */
  createPoll: async (
    tripId: number | string,
    payload: CreatePollPayload,
    currentUserId?: number | null
  ): Promise<TripPollDto> => {
    const response = await axiosClient.post(`/api/v1/trips/${tripId}/polls`, {
      question: payload.question.trim(),
      options: payload.options.map((o) => o.trim()).filter(Boolean),
      closesAt: payload.closesAt ?? null,
    });
    return normalizePollDto(
      (response as unknown as Record<string, unknown>) ?? {},
      currentUserId,
      Number(tripId)
    );
  },

  /**
   * Bỏ phiếu hoặc đổi lựa chọn (POST /api/v1/trips/{tripId}/polls/{pollId}/vote)
   */
  votePoll: async (
    tripId: number | string,
    pollId: number | string,
    optionId: number | string,
    currentUserId?: number | null
  ): Promise<TripPollDto> => {
    const response = await axiosClient.post(
      `/api/v1/trips/${tripId}/polls/${pollId}/vote`,
      {
        optionId: Number(optionId),
      }
    );
    return normalizePollDto(
      (response as unknown as Record<string, unknown>) ?? {},
      currentUserId,
      Number(tripId)
    );
  },

  /**
   * Hủy lựa chọn đã bình chọn (DELETE /api/v1/trips/{tripId}/polls/{pollId}/vote)
   */
  unvotePoll: async (
    tripId: number | string,
    pollId: number | string,
    currentUserId?: number | null
  ): Promise<TripPollDto> => {
    const response = await axiosClient.delete(
      `/api/v1/trips/${tripId}/polls/${pollId}/vote`
    );
    return normalizePollDto(
      (response as unknown as Record<string, unknown>) ?? {},
      currentUserId,
      Number(tripId)
    );
  },

  /**
   * Đóng cuộc bình chọn (PATCH /api/v1/trips/{tripId}/polls/{pollId}/close)
   */
  closePoll: async (
    tripId: number | string,
    pollId: number | string,
    currentUserId?: number | null
  ): Promise<TripPollDto> => {
    const response = await axiosClient.patch(
      `/api/v1/trips/${tripId}/polls/${pollId}/close`
    );
    return normalizePollDto(
      (response as unknown as Record<string, unknown>) ?? {},
      currentUserId,
      Number(tripId)
    );
  },

  /**
   * Xóa cuộc bình chọn (DELETE /api/v1/trips/{tripId}/polls/{pollId})
   */
  deletePoll: async (
    tripId: number | string,
    pollId: number | string
  ): Promise<void> => {
    await axiosClient.delete(`/api/v1/trips/${tripId}/polls/${pollId}`);
  },
};
