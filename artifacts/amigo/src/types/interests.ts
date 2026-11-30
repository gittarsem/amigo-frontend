export interface Interest {
  category: string;
  tag: string;
}

export interface InterestsResponse {
  interests: Interest[];
}

export interface UpdateInterestsRequest {
  interests: Interest[];
}