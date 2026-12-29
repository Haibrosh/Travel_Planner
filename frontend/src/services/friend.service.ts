import axiosClient from './axiosClient';
import type { CollaboratorDto } from './collaborator.service';

export type FriendRelationStatus =
  | 'NONE'
  | 'PENDING_SENT'
  | 'PENDING_RECEIVED'
  | 'FRIENDS';

export interface FriendUserDto {
  friendshipId: number | null;
  userId: number;
  username: string;
  displayName: string;
  email: string;
  avatarUrl: string | null;
  relationStatus: FriendRelationStatus;
  since?: string | null;
}

export interface FriendRequestsOverviewDto {
  incoming: FriendUserDto[];
  outgoing: FriendUserDto[];
}

export const friendService = {
  listFriends: async (): Promise<FriendUserDto[]> => {
    const response = await axiosClient.get<FriendUserDto[]>('/api/v1/friends');
    return Array.isArray(response) ? (response as unknown as FriendUserDto[]) : [];
  },

  getRequests: async (): Promise<FriendRequestsOverviewDto> => {
    const response = await axiosClient.get<FriendRequestsOverviewDto>(
      '/api/v1/friends/requests'
    );
    const data = response as unknown as FriendRequestsOverviewDto;
    return {
      incoming: Array.isArray(data?.incoming) ? data.incoming : [],
      outgoing: Array.isArray(data?.outgoing) ? data.outgoing : [],
    };
  },

  searchUsers: async (query: string): Promise<FriendUserDto[]> => {
    const trimmed = query.trim();
    if (!trimmed) return [];
    const response = await axiosClient.get<FriendUserDto[]>(
      '/api/v1/friends/search',
      { params: { q: trimmed } }
    );
    return Array.isArray(response) ? (response as unknown as FriendUserDto[]) : [];
  },

  sendRequest: async (targetUserId: number): Promise<FriendUserDto> => {
    const response = await axiosClient.post<FriendUserDto>(
      '/api/v1/friends/requests',
      { targetUserId }
    );
    return response as unknown as FriendUserDto;
  },

  acceptRequest: async (friendshipId: number): Promise<FriendUserDto> => {
    const response = await axiosClient.post<FriendUserDto>(
      `/api/v1/friends/requests/${friendshipId}/accept`
    );
    return response as unknown as FriendUserDto;
  },

  cancelOrDeclineRequest: async (
    friendshipId: number
  ): Promise<{ message: string }> => {
    const response = await axiosClient.delete<{ message: string }>(
      `/api/v1/friends/requests/${friendshipId}`
    );
    return response as unknown as { message: string };
  },

  removeFriend: async (friendUserId: number): Promise<{ message: string }> => {
    const response = await axiosClient.delete<{ message: string }>(
      `/api/v1/friends/${friendUserId}`
    );
    return response as unknown as { message: string };
  },

  addFriendToTrip: async (
    tripId: number | string,
    friendUserId: number
  ): Promise<CollaboratorDto> => {
    const response = await axiosClient.post<CollaboratorDto>(
      `/api/v1/trips/${tripId}/collaborators/friends`,
      { friendUserId }
    );
    return response as unknown as CollaboratorDto;
  },
};
