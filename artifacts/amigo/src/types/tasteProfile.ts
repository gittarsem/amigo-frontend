export interface TasteQuestionOption {
  id: string;
  label: string;
}

export interface TasteQuestion {
  id: string;
  question: string;
  options: TasteQuestionOption[];
}

export interface SubmitTasteAnswersRequest {
  answers: {
    questionId: string;
    optionId: string;
  }[];
}

export interface TasteProfileResponse {
  userId: number;
  version: number;
  initialized: boolean;
  dimensions: Record<string, number>;
  confidence: Record<string, number>;
  tags: Record<string, number>;
}