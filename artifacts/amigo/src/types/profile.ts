export interface ProfileResponse {
  id: number;
  userId: number;
  userName: string;
  firstName: string;
  lastName: string;
  email: string;
  bio: string;
  dateOfBirth: string;
  gender: string;
  city: string;
  profileImageUrl: string | null;
  emailVerified: boolean;
  faceVerified: boolean;
  livenessVerified: boolean;
  role: string;
}

export interface UpdateProfileRequest {
  firstName?: string;
  lastName?: string;
  userName?: string;
  bio?: string;
  dateOfBirth?: string;
  gender?: string;
  city?: string;
  profileImageUrl?: string | null;
}