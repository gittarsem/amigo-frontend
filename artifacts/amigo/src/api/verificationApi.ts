import { customFetch } from "@workspace/api-client-react";
import api from "./axios";

export type VerificationStatusValue =
  | "UNVERIFIED"
  | "VERIFIED"
  | "UNDER_REVIEW"
  | "FAILED"
  | "PENDING_RETRY"
  | string;

export interface VerificationStatusResponse {
  status?: VerificationStatusValue;
  verificationStatus?: VerificationStatusValue;
  photoMatchStatus?: VerificationStatusValue;
  livenessStatus?: VerificationStatusValue;
  faceVerified?: boolean;
  livenessVerified?: boolean;
  attemptsUsed?: number;
  maxAttempts?: number;
  remainingAttempts?: number;
  canRetry?: boolean;
  retryAllowed?: boolean;
  message?: string;
  reason?: string;
}

export interface VerificationChallengeResponse {
  challengeId: string;
  instructions?: string;
  instruction?: string;
  actions?: string[];
  expiresAt?: string;
  expiresInSeconds?: number;
  durationSeconds?: number;
}

export interface VerificationLivenessResponse {
  decision?: string;
  status?: VerificationStatusValue;
  verificationStatus?: VerificationStatusValue;
  faceVerified?: boolean;
  livenessVerified?: boolean;
  message?: string;
  reason?: string;
  remainingAttempts?: number;
  canRetry?: boolean;
  retryAllowed?: boolean;
}

export const verificationApi = {
  getStatus: () => api.get<VerificationStatusResponse>("/api/verification/status"),

  submitPhotoMatch: (formData: FormData) =>
    customFetch<VerificationLivenessResponse>("/api/verification/photo-match", {
      method: "POST",
      body: formData,
    }),

  createChallenge: () =>
    api.post<VerificationChallengeResponse>("/api/verification/challenge", {}),

  submitLiveness: (formData: FormData) =>
    customFetch<VerificationLivenessResponse>("/api/verification/liveness", {
      method: "POST",
      body: formData,
    }),
};
