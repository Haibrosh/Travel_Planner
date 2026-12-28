import axiosClient from './axiosClient';
import {
  normalizeTimeForApi,
  type ItineraryItemResponse,
} from './itinerary.service';

export type AiTripPace = 'RELAXED' | 'BALANCED' | 'INTENSIVE';

export type AiTripStyle =
  | 'ATTRACTION_CULTURE'
  | 'FOOD_CAFE'
  | 'NATURE_RELAX'
  | 'PHOTO_CHECKIN';

export type AiItineraryScope = 'EMPTY_DAYS_ONLY' | 'ALL_DAYS';

export interface AiStatusDto {
  enabled: boolean;
  primaryModel: string;
}

export interface AiGenerateItineraryPayload {
  pace: AiTripPace;
  styles: AiTripStyle[];
  startHour: string;
  scope: AiItineraryScope;
  extraNote?: string;
}

export interface AiDraftStopDto {
  placeId: number;
  placeName: string;
  category: string;
  subcategory?: string | null;
  address?: string | null;
  provinceName?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  rating?: number | null;
  reviewCount?: number | null;
  photoUrl?: string | null;
  startTime: string;
  endTime: string;
  reason?: string | null;
}

export interface AiDraftDayDto {
  dayNumber: number;
  date: string;
  provinceName: string;
  themeTitle: string;
  stops: AiDraftStopDto[];
}

export interface AiItineraryDraftDto {
  tripId: number;
  summary: string;
  scope: AiItineraryScope;
  days: AiDraftDayDto[];
}

export interface AiApplyStopPayload {
  placeId: number;
  dayNumber: number;
  startTime?: string | null;
  endTime?: string | null;
  note?: string | null;
}

export interface AiApplyItineraryPayload {
  replaceTargetDays: boolean;
  clearAllScheduledDays: boolean;
  items: AiApplyStopPayload[];
}

export type AiAuditSeverity = 'HIGH' | 'MEDIUM' | 'TIP';
export type AiPackingPriority = 'ESSENTIAL' | 'RECOMMENDED';

export interface AiScoreBreakdownDto {
  pace: number;
  weatherFit: number;
  timingLogic: number;
}

export interface AiDayWeatherDigestDto {
  dayNumber: number;
  date: string;
  conditionLabel?: string | null;
  tempMinC?: number | null;
  tempMaxC?: number | null;
  precipProbability?: number | null;
}

export interface AiAuditFindingDto {
  severity: AiAuditSeverity;
  dayNumber?: number | null;
  placeId?: number | null;
  title: string;
  detail: string;
}

export interface AiPackingSuggestionDto {
  name: string;
  category: string;
  reason: string;
  priority: AiPackingPriority;
}

export interface AiAuditAndPackDto {
  tripId: number;
  overallScore: number;
  scores: AiScoreBreakdownDto;
  summary: string;
  weatherIncluded: boolean;
  weatherHighlights: AiDayWeatherDigestDto[];
  findings: AiAuditFindingDto[];
  packingSuggestions: AiPackingSuggestionDto[];
}

export type AiChatActionType =
  | 'CREATE_EXPENSE'
  | 'CREATE_POLL'
  | 'ADD_CHECKLIST'
  | 'ADD_ITINERARY_ITEM';

export interface AiExpenseActionPayload {
  title: string;
  amount: number;
  category: string;
  categoryLabel: string;
  paidByUserId: number;
  paidByName: string;
  splitMethod: 'EQUAL' | string;
  expenseDate: string;
  notes?: string | null;
}

export interface AiPollActionPayload {
  question: string;
  options: string[];
}

export interface AiChecklistActionPayload {
  name: string;
  category: string;
}

export interface AiItineraryActionPayload {
  placeId: number;
  placeName: string;
  provinceName?: string | null;
  category: string;
  dayNumber: number;
  startTime?: string | null;
  endTime?: string | null;
  note?: string | null;
}

export interface AiChatProposedAction {
  actionId: string;
  type: AiChatActionType;
  title: string;
  rationale: string;
  expense?: AiExpenseActionPayload | null;
  poll?: AiPollActionPayload | null;
  checklist?: AiChecklistActionPayload | null;
  itinerary?: AiItineraryActionPayload | null;
}

export interface AiChatCopilotPayload {
  instruction?: string;
  messageLimit?: number;
}

export interface AiChatCopilotDto {
  tripId: number;
  analyzedMessageCount: number;
  summary: string;
  keyDecisions: string[];
  openQuestions: string[];
  actions: AiChatProposedAction[];
}

export interface AiStrictItineraryItemPayload {
  placeId: number;
  dayNumber: number;
  startTime?: string | null;
  endTime?: string | null;
  note?: string | null;
}

export const aiService = {
  getStatus: async (): Promise<AiStatusDto> => {
    const response = await axiosClient.get<AiStatusDto>('/api/v1/ai/status');
    return response as unknown as AiStatusDto;
  },

  generateItineraryDraft: async (
    tripId: number | string,
    payload: AiGenerateItineraryPayload
  ): Promise<AiItineraryDraftDto> => {
    const response = await axiosClient.post<AiItineraryDraftDto>(
      `/api/v1/trips/${tripId}/ai/generate-itinerary`,
      payload,
      { timeout: 45_000 }
    );
    return response as unknown as AiItineraryDraftDto;
  },

  applyItineraryDraft: async (
    tripId: number | string,
    payload: AiApplyItineraryPayload
  ): Promise<ItineraryItemResponse[]> => {
    const response = await axiosClient.post<ItineraryItemResponse[]>(
      `/api/v1/trips/${tripId}/ai/apply-itinerary`,
      payload
    );
    return Array.isArray(response)
      ? (response as unknown as ItineraryItemResponse[])
      : [];
  },

  auditAndPack: async (tripId: number | string): Promise<AiAuditAndPackDto> => {
    const response = await axiosClient.post<AiAuditAndPackDto>(
      `/api/v1/trips/${tripId}/ai/audit-and-pack`,
      undefined,
      { timeout: 45_000 }
    );
    return response as unknown as AiAuditAndPackDto;
  },

  analyzeChatCopilot: async (
    tripId: number | string,
    payload: AiChatCopilotPayload = {}
  ): Promise<AiChatCopilotDto> => {
    const response = await axiosClient.post<AiChatCopilotDto>(
      `/api/v1/trips/${tripId}/ai/chat-copilot`,
      payload,
      { timeout: 45_000 }
    );
    return response as unknown as AiChatCopilotDto;
  },

  createItineraryStopStrict: async (
    tripId: number | string,
    payload: AiStrictItineraryItemPayload
  ): Promise<ItineraryItemResponse> => {
    const body: Record<string, unknown> = {
      placeId: Number(payload.placeId),
      dayNumber: Math.max(1, Number(payload.dayNumber || 1)),
    };
    const startTime = normalizeTimeForApi(payload.startTime);
    const endTime = normalizeTimeForApi(payload.endTime);
    if (startTime) body.startTime = startTime;
    if (endTime) body.endTime = endTime;
    if (payload.note) body.note = payload.note.trim();

    const response = await axiosClient.post<ItineraryItemResponse>(
      `/api/v1/trips/${tripId}/itinerary/items`,
      body
    );
    return response as unknown as ItineraryItemResponse;
  },
};
