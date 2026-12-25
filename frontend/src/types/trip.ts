export type TripTab = 'itinerary' | 'budget' | 'checklist' | 'collab';

export interface CreateTripRequest {
  provinceCode: string;
  destinationId?: number;
  name: string;
  description?: string;
  startDate: string; // YYYY-MM-DD
  endDate: string;   // YYYY-MM-DD
  budget?: number | null;
}

export type UpdateTripRequest = CreateTripRequest & {
  status?: 'PLANNING' | 'COMPLETED';
};

export interface TripResponse {
  tripId: number;
  ownerId: number;
  ownerUsername: string;
  provinceCode?: string;
  destinationName?: string;
  destinationSlug?: string;
  destinationId?: number;
  name: string;
  description?: string | null;
  startDate: string;
  endDate: string;
  status: 'PLANNING' | 'COMPLETED' | string;
  budget?: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface OnlineMember {
  userId: number;
  username: string;
  avatarUrl: string | null;
}
