

export type SwipeAction = "like" | "pass";

export interface PublicProfile {
  id: string;
  name: string;
  age: number;
  photoUrl: string;
  bio: string;
  city: string | null;
  college: string | null;
  interests: string[];
}

export interface PublicMatch {
  id: number;
  profile: PublicProfile;
  createdAt: string;
}

export interface FeedResponse {
  profiles: PublicProfile[];
}

export interface SwipeRequest {
  profileId: string;
  action: SwipeAction;
}

export type SwipeResponse =
  | {
      success: true;
      matched: false;
      match: null;
    }
  | {
      success: true;
      matched: true;
      match: PublicMatch;
    };

export interface MatchesResponse {
  matches: PublicMatch[];
}

export type ApiErrorCode =
  | "INVALID_REQUEST"
  | "PROFILE_NOT_FOUND"
  | "SELF_SWIPE_NOT_ALLOWED"
  | "SWIPE_CONFLICT"
  | "INTERNAL_ERROR";

export interface ApiErrorResponse {
  success: false;
  error: {
    code: ApiErrorCode;
    message: string;
  };
}
