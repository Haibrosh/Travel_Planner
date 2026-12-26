import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  friendService,
  type FriendRequestsOverviewDto,
  type FriendUserDto,
} from '@/services/friend.service';
import type { CollaboratorDto } from '@/services/collaborator.service';
import { useAuthStore } from '@/store/useAuthStore';
import { COLLAB_KEYS } from './useCollaborators';

export const FRIEND_KEYS = {
  all: ['friends'] as const,
  list: () => [...FRIEND_KEYS.all, 'list'] as const,
  requests: () => [...FRIEND_KEYS.all, 'requests'] as const,
  search: (query: string) => [...FRIEND_KEYS.all, 'search', query.trim()] as const,
};

export function useFriendsListQuery(enabled = true) {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  return useQuery<FriendUserDto[], Error>({
    queryKey: FRIEND_KEYS.list(),
    queryFn: () => friendService.listFriends(),
    enabled: enabled && isAuthenticated,
    staleTime: 20_000,
  });
}

export function useFriendRequestsQuery(enabled = true) {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  return useQuery<FriendRequestsOverviewDto, Error>({
    queryKey: FRIEND_KEYS.requests(),
    queryFn: () => friendService.getRequests(),
    enabled: enabled && isAuthenticated,
    staleTime: 15_000,
    refetchInterval: enabled && isAuthenticated ? 25_000 : false,
    refetchOnWindowFocus: true,
  });
}

export function useSearchUsersQuery(query: string, enabled = true) {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const trimmed = query.trim();
  return useQuery<FriendUserDto[], Error>({
    queryKey: FRIEND_KEYS.search(trimmed),
    queryFn: () => friendService.searchUsers(trimmed),
    enabled: enabled && isAuthenticated && trimmed.length >= 1,
    staleTime: 10_000,
  });
}

export function useSendFriendRequestMutation() {
  const queryClient = useQueryClient();
  return useMutation<FriendUserDto, Error, number>({
    mutationFn: (targetUserId) => friendService.sendRequest(targetUserId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: FRIEND_KEYS.all });
    },
  });
}

export function useAcceptFriendRequestMutation() {
  const queryClient = useQueryClient();
  return useMutation<FriendUserDto, Error, number>({
    mutationFn: (friendshipId) => friendService.acceptRequest(friendshipId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: FRIEND_KEYS.all });
    },
  });
}

export function useCancelFriendRequestMutation() {
  const queryClient = useQueryClient();
  return useMutation<{ message: string }, Error, number>({
    mutationFn: (friendshipId) => friendService.cancelOrDeclineRequest(friendshipId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: FRIEND_KEYS.all });
    },
  });
}

export function useRemoveFriendMutation() {
  const queryClient = useQueryClient();
  return useMutation<{ message: string }, Error, number>({
    mutationFn: (friendUserId) => friendService.removeFriend(friendUserId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: FRIEND_KEYS.all });
    },
  });
}

export function useAddFriendToTripMutation(tripId: number | string) {
  const queryClient = useQueryClient();
  return useMutation<CollaboratorDto, Error, number>({
    mutationFn: (friendUserId) => friendService.addFriendToTrip(tripId, friendUserId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: COLLAB_KEYS.list(tripId) });
    },
  });
}
