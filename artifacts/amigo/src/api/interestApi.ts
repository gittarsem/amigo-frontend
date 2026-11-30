import api from "./axios";
import type {
  InterestsResponse,
  UpdateInterestsRequest,
} from "../types/interests";

export const interestApi = {
  getInterests: async (): Promise<InterestsResponse> => {
    return api.get<InterestsResponse>("/api/interests");
  },

  updateInterests: async (
    data: UpdateInterestsRequest
  ): Promise<InterestsResponse> => {
    return api.put<InterestsResponse>("/api/interests", data);
  },
};