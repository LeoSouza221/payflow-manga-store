export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}

export interface AccessTokenClaims {
  userId: string;
  sessionId: string;
}
