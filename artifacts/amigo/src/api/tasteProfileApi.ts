import api from "./axios";
import type {
  TasteProfileResponse,
  TasteQuestion,
  SubmitTasteAnswersRequest,
} from "../types/tasteProfile";

export const tasteProfileApi = {
  getProfile: async (): Promise<TasteProfileResponse> => {
    return api.get<TasteProfileResponse>("/api/taste-profile");
  },

  getQuestions: async (): Promise<TasteQuestion[]> => {
    return api.get<TasteQuestion[]>("/api/taste-profile/questions");
  },

  generate: async (
    data: SubmitTasteAnswersRequest
  ): Promise<TasteProfileResponse> => {
    return api.post<TasteProfileResponse>(
      "/api/taste-profile/generate",
      data
    );
  },
};