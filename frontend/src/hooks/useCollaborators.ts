import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  collaboratorService,
  type CollaboratorDto,
  type InviteLinkDto,
  type JoinTripDto,
} from '@/services/collaborator.service';
import { TRIP_KEYS } from './useTrips';

export const COLLAB_KEYS = {
  all: ['collaborators'] as const,
  list: (tripId: number | string) => [...COLLAB_KEYS.all, 'list', String(tripId)] as const,
  inviteLink: (tripId: number | string) =>
    [...COLLAB_KEYS.all, 'invite-link', String(tripId)] as const,
};

export function useCollaboratorsQuery(tripId: number | string | null | undefined) {
  return useQuery<CollaboratorDto[], Error>({
    queryKey: COLLAB_KEYS.list(tripId ?? ''),
    queryFn: () => collaboratorService.getCollaborators(tripId as number | string),
    enabled: Boolean(tripId),
    staleTime: 30 * 1000,
  });
}

export function useCreateInviteLinkMutation(tripId: number | string) {
  const queryClient = useQueryClient();

  return useMutation<InviteLinkDto, Error, string | undefined>({
    mutationFn: (role) => collaboratorService.createInviteLink(tripId, role),
    onSuccess: (data) => {
      queryClient.setQueryData(COLLAB_KEYS.inviteLink(tripId), data);
    },
  });
}

export function useJoinTripMutation() {
  const queryClient = useQueryClient();

  return useMutation<JoinTripDto, Error, string>({
    mutationFn: (token) => collaboratorService.joinTripByToken(token),
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: TRIP_KEYS.lists() });
      if (result.trip && result.tripId) {
        queryClient.setQueryData(TRIP_KEYS.detail(result.tripId), result.trip);
      } else if (result.tripId) {
        queryClient.invalidateQueries({ queryKey: TRIP_KEYS.detail(result.tripId) });
      }
    },
  });
}

export function useRemoveCollaboratorMutation(tripId: number | string) {
  const queryClient = useQueryClient();

  return useMutation<
    { message: string },
    Error,
    number | string,
    { prevList?: CollaboratorDto[] }
  >({
    mutationFn: (userId) => collaboratorService.removeCollaborator(tripId, userId),
    onMutate: async (userId) => {
      await queryClient.cancelQueries({ queryKey: COLLAB_KEYS.list(tripId) });
      const prevList = queryClient.getQueryData<CollaboratorDto[]>(
        COLLAB_KEYS.list(tripId)
      );

      if (prevList) {
        queryClient.setQueryData<CollaboratorDto[]>(
          COLLAB_KEYS.list(tripId),
          prevList.filter((m) => String(m.userId) !== String(userId))
        );
      }

      return { prevList };
    },
    onError: (_err, _userId, ctx) => {
      if (ctx?.prevList) {
        queryClient.setQueryData(COLLAB_KEYS.list(tripId), ctx.prevList);
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: COLLAB_KEYS.list(tripId) });
    },
  });
}
