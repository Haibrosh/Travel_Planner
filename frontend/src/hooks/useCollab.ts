import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  collabService,
  sortAndDedupeChatMessages,
  type CreatePollPayload,
  type TripMessageDto,
  type TripPollDto,
} from '@/services/collab.service';
import { CHAT_POLL_KEYS } from './useTripRealtime';

/**
 * Hook lấy lịch sử tin nhắn chat của chuyến đi (GET /api/v1/trips/{tripId}/messages)
 */
export function useChatMessagesQuery(
  tripId: number | string | null | undefined
) {
  return useQuery<TripMessageDto[], Error>({
    queryKey: CHAT_POLL_KEYS.messages(tripId ?? ''),
    queryFn: () => collabService.getMessages(tripId as number | string),
    enabled: Boolean(tripId),
    staleTime: 15 * 1000,
  });
}

/**
 * Hook gửi tin nhắn văn bản vào chuyến đi (POST /api/v1/trips/{tripId}/messages)
 */
export function useSendChatMessageMutation(tripId: number | string) {
  const queryClient = useQueryClient();

  return useMutation<TripMessageDto, Error, string>({
    mutationFn: (content) => collabService.sendMessage(tripId, content, 'TEXT'),
    onSuccess: (created) => {
      queryClient.setQueryData<TripMessageDto[]>(
        CHAT_POLL_KEYS.messages(tripId),
        (prev) => sortAndDedupeChatMessages([...(prev ?? []), created])
      );
    },
  });
}

/**
 * Hook tải ảnh lên Cloudinary và gửi tin nhắn dạng IMAGE vào chuyến đi
 * (POST /api/v1/trips/{tripId}/messages/image)
 */
export function useSendChatImageMutation(tripId: number | string) {
  const queryClient = useQueryClient();

  return useMutation<TripMessageDto, Error, File>({
    mutationFn: (file) => collabService.sendImageMessage(tripId, file),
    onSuccess: (created) => {
      queryClient.setQueryData<TripMessageDto[]>(
        CHAT_POLL_KEYS.messages(tripId),
        (prev) => sortAndDedupeChatMessages([...(prev ?? []), created])
      );
    },
  });
}

/**
 * Hook lấy danh sách các cuộc bình chọn của chuyến đi (GET /api/v1/trips/{tripId}/polls)
 */
export function useTripPollsQuery(
  tripId: number | string | null | undefined,
  currentUserId?: number | null
) {
  return useQuery<TripPollDto[], Error>({
    queryKey: CHAT_POLL_KEYS.polls(tripId ?? ''),
    queryFn: () =>
      collabService.getPolls(tripId as number | string, currentUserId),
    enabled: Boolean(tripId),
    staleTime: 15 * 1000,
  });
}

/**
 * Hook tạo cuộc bình chọn mới (POST /api/v1/trips/{tripId}/polls)
 */
export function useCreatePollMutation(
  tripId: number | string,
  currentUserId?: number | null
) {
  const queryClient = useQueryClient();

  return useMutation<TripPollDto, Error, CreatePollPayload>({
    mutationFn: (payload) =>
      collabService.createPoll(tripId, payload, currentUserId),
    onSuccess: (created) => {
      queryClient.setQueryData<TripPollDto[]>(
        CHAT_POLL_KEYS.polls(tripId),
        (prev) => {
          const current = prev ?? [];
          const exists = current.some(
            (p) => Number(p.pollId) === Number(created.pollId)
          );
          return exists
            ? current.map((p) =>
                Number(p.pollId) === Number(created.pollId) ? created : p
              )
            : [created, ...current];
        }
      );
    },
  });
}

interface OptimisticPollsContext {
  previousPolls?: TripPollDto[];
}

function applyOptimisticVote(
  polls: TripPollDto[],
  pollId: number,
  nextOptionId: number | null,
  currentUserId?: number | null
): TripPollDto[] {
  return polls.map((poll) => {
    if (Number(poll.pollId) !== pollId) return poll;

    const updatedOptions = poll.options.map((opt) => {
      const wasVoted = opt.votedByMe;
      const willBeVoted =
        nextOptionId !== null && Number(opt.optionId) === nextOptionId;

      if (wasVoted === willBeVoted) return opt;

      const delta = willBeVoted ? 1 : -1;
      const nextCount = Math.max(0, opt.voteCount + delta);
      let nextVoterIds = opt.voterIds;
      if (currentUserId !== undefined && currentUserId !== null) {
        const uid = Number(currentUserId);
        nextVoterIds = willBeVoted
          ? opt.voterIds.includes(uid)
            ? opt.voterIds
            : [...opt.voterIds, uid]
          : opt.voterIds.filter((id) => id !== uid);
      }

      return {
        ...opt,
        votedByMe: willBeVoted,
        voteCount: nextCount,
        voterIds: nextVoterIds,
      };
    });

    const totalVotes = updatedOptions.reduce((sum, o) => sum + o.voteCount, 0);

    return {
      ...poll,
      totalVotes,
      myVotedOptionId: nextOptionId,
      options: updatedOptions.map((opt) => ({
        ...opt,
        percentage:
          totalVotes > 0
            ? Math.round((opt.voteCount * 10000) / totalVotes) / 100
            : 0,
      })),
    };
  });
}

/**
 * Hook bỏ phiếu hoặc đổi lựa chọn kèm Optimistic Update
 * (POST /api/v1/trips/{tripId}/polls/{pollId}/vote)
 */
export function useVotePollMutation(
  tripId: number | string,
  currentUserId?: number | null
) {
  const queryClient = useQueryClient();

  return useMutation<
    TripPollDto,
    Error,
    { pollId: number | string; optionId: number | string },
    OptimisticPollsContext
  >({
    mutationFn: ({ pollId, optionId }) =>
      collabService.votePoll(tripId, pollId, optionId, currentUserId),
    onMutate: async ({ pollId, optionId }) => {
      const key = CHAT_POLL_KEYS.polls(tripId);
      await queryClient.cancelQueries({ queryKey: key });
      const previousPolls = queryClient.getQueryData<TripPollDto[]>(key);

      if (previousPolls) {
        queryClient.setQueryData<TripPollDto[]>(
          key,
          applyOptimisticVote(
            previousPolls,
            Number(pollId),
            Number(optionId),
            currentUserId
          )
        );
      }

      return { previousPolls };
    },
    onError: (_err, _vars, ctx) => {
      if (ctx?.previousPolls) {
        queryClient.setQueryData<TripPollDto[]>(
          CHAT_POLL_KEYS.polls(tripId),
          ctx.previousPolls
        );
      }
    },
    onSuccess: (updated) => {
      queryClient.setQueryData<TripPollDto[]>(
        CHAT_POLL_KEYS.polls(tripId),
        (prev) =>
          (prev ?? []).map((p) =>
            Number(p.pollId) === Number(updated.pollId) ? updated : p
          )
      );
    },
  });
}

/**
 * Hook hủy lựa chọn đã bình chọn kèm Optimistic Update
 * (DELETE /api/v1/trips/{tripId}/polls/{pollId}/vote)
 */
export function useUnvotePollMutation(
  tripId: number | string,
  currentUserId?: number | null
) {
  const queryClient = useQueryClient();

  return useMutation<
    TripPollDto,
    Error,
    { pollId: number | string },
    OptimisticPollsContext
  >({
    mutationFn: ({ pollId }) =>
      collabService.unvotePoll(tripId, pollId, currentUserId),
    onMutate: async ({ pollId }) => {
      const key = CHAT_POLL_KEYS.polls(tripId);
      await queryClient.cancelQueries({ queryKey: key });
      const previousPolls = queryClient.getQueryData<TripPollDto[]>(key);

      if (previousPolls) {
        queryClient.setQueryData<TripPollDto[]>(
          key,
          applyOptimisticVote(previousPolls, Number(pollId), null, currentUserId)
        );
      }

      return { previousPolls };
    },
    onError: (_err, _vars, ctx) => {
      if (ctx?.previousPolls) {
        queryClient.setQueryData<TripPollDto[]>(
          CHAT_POLL_KEYS.polls(tripId),
          ctx.previousPolls
        );
      }
    },
    onSuccess: (updated) => {
      queryClient.setQueryData<TripPollDto[]>(
        CHAT_POLL_KEYS.polls(tripId),
        (prev) =>
          (prev ?? []).map((p) =>
            Number(p.pollId) === Number(updated.pollId) ? updated : p
          )
      );
    },
  });
}

/**
 * Hook đóng cuộc bình chọn (PATCH /api/v1/trips/{tripId}/polls/{pollId}/close)
 */
export function useClosePollMutation(
  tripId: number | string,
  currentUserId?: number | null
) {
  const queryClient = useQueryClient();

  return useMutation<TripPollDto, Error, number | string>({
    mutationFn: (pollId) =>
      collabService.closePoll(tripId, pollId, currentUserId),
    onSuccess: (updated) => {
      queryClient.setQueryData<TripPollDto[]>(
        CHAT_POLL_KEYS.polls(tripId),
        (prev) =>
          (prev ?? []).map((p) =>
            Number(p.pollId) === Number(updated.pollId) ? updated : p
          )
      );
    },
  });
}

/**
 * Hook xóa cuộc bình chọn (DELETE /api/v1/trips/{tripId}/polls/{pollId})
 */
export function useDeletePollMutation(tripId: number | string) {
  const queryClient = useQueryClient();

  return useMutation<void, Error, number | string, OptimisticPollsContext>({
    mutationFn: (pollId) => collabService.deletePoll(tripId, pollId),
    onMutate: async (pollId) => {
      const key = CHAT_POLL_KEYS.polls(tripId);
      await queryClient.cancelQueries({ queryKey: key });
      const previousPolls = queryClient.getQueryData<TripPollDto[]>(key);
      if (previousPolls) {
        queryClient.setQueryData<TripPollDto[]>(
          key,
          previousPolls.filter((p) => Number(p.pollId) !== Number(pollId))
        );
      }
      return { previousPolls };
    },
    onError: (_err, _vars, ctx) => {
      if (ctx?.previousPolls) {
        queryClient.setQueryData<TripPollDto[]>(
          CHAT_POLL_KEYS.polls(tripId),
          ctx.previousPolls
        );
      }
    },
  });
}
