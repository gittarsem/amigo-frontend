export type UserRole = "USER" | "ADMIN";

export type UserResponse = {
  id: number | string;
  userName: string;
  email: string;
  firstName: string;
  lastName: string;
  profileImageUrl?: string | null;
  role: UserRole;
  emailVerified: boolean;
  faceVerified: boolean;
  livenessVerified: boolean;
};

export type AuthResponse = {
  accessToken: string;
  userResponse: UserResponse;
};

export type LoginRequest = {
  email: string;
  password: string;
};

export type SignupRequest = {
  firstName: string;
  lastName: string;
  userName: string;
  email: string;
  password: string;
};