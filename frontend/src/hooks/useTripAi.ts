import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  aiService,
  type AiApplyItineraryPayload,
  type AiAuditAndPackDto,
  type AiChatCopilotDto,
  type AiChatCopilotPayload,
  type AiGenerateItineraryPayload,
  type AiItineraryDraftDto,
  type AiStatusDto,
} from '@/services/ai.service';
import {
  sortItineraryItems,
  type ItineraryItemResponse,
} from '@/services/itinerary.service';

export function useAiStatusQuery(enabled = true) {
  return useQuery<AiStatusDto, Error>({
    queryKey: ['ai-status'],
    queryFn: () => aiService.getStatus(),
    enabled,
    staleTime: 5 * 60_000,
  });
}

export function useGenerateAiItineraryMutation(tripId: number | string) {
  return useMutation<AiItineraryDraftDto, Error, AiGenerateItineraryPayload>({
    mutationFn: (payload) => aiService.generateItineraryDraft(tripId, payload),
  });
}

export function useApplyAiItineraryMutation(tripId: number | string) {
  const queryClient = useQueryClient();
  const key = ['itinerary', String(tripId)];

  return useMutation<ItineraryItemResponse[], Error, AiApplyItineraryPayload>({
    mutationFn: (payload) => aiService.applyItineraryDraft(tripId, payload),
    onSuccess: (updatedItems) => {
      queryClient.setQueryData(key, sortItineraryItems(updatedItems));
      void queryClient.invalidateQueries({ queryKey: key });
    },
  });
}

export function useAuditAndPackMutation(tripId: number | string) {
  return useMutation<AiAuditAndPackDto, Error, void>({
    mutationFn: () => aiService.auditAndPack(tripId),
  });
}

export function useChatCopilotMutation(tripId: number | string) {
  return useMutation<AiChatCopilotDto, Error, AiChatCopilotPayload>({
    mutationFn: (payload) => aiService.analyzeChatCopilot(tripId, payload),
  });
}
