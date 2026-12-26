// ===== Request Types (khớp DTO Backend của Hồng) =====

export interface LoginRequest {
  email: string;
  password: string;
}

export interface RegisterRequest {
  email: string;
  username: string;
  password: string;
}

// ===== Response Types (khớp AuthResponse.java của Hồng) =====

export interface NotificationPreferences {
  chatMessages: boolean;
  budgetUpdates: boolean;
  tripActivity: boolean;
}

export interface AuthResponse {
  userId?: number;
  id?: number;
  token: string;
  email: string;
  username: string;
  displayName?: string | null;
  avatarUrl?: string | null;
  role?: string;
}

export interface UserInfo {
  id?: string | number;
  username: string;
  displayName?: string | null;
  email: string;
  avatarUrl?: string | null;
  role?: string;
  notificationPrefs?: NotificationPreferences;
}

// ===== API Error Type (khớp GlobalExceptionHandler.java) =====

export interface ApiError {
  timestamp?: string;
  status: number;
  error?: string;
  message: string;
}

