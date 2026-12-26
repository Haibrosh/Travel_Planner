export type TripTab = 'itinerary' | 'budget' | 'checklist' | 'collab';

export interface TripDestinationSummary {
  provinceCode: string;
  name: string;
  slug?: string;
}

export interface CreateTripRequest {
  provinceCode: string;
  provinceCodes?: string[];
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
  provinceCodes?: string[];
  destinations?: TripDestinationSummary[];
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
