// UPS OAuth 2.0 client-credentials authentication

import { AuthToken, CarrierCode } from '../../domain/models';
import { AuthenticationError } from '../../domain/errors';
import { HttpClient } from '../../http/http-client';
import { IAuthProvider } from '../interfaces';
import { UpsTokenResponse } from './ups-types';
import { CarrierConfig } from '../../config/config';

// Buffer before expiry to proactively refresh (60 seconds)
const TOKEN_EXPIRY_BUFFER_MS = 60_000;

export class UpsAuthProvider implements IAuthProvider {
  private token: AuthToken | null = null;
  private readonly httpClient: HttpClient;
  private readonly config: CarrierConfig;

  constructor(config: CarrierConfig, httpClient?: HttpClient) {
    this.config = config;
    this.httpClient = httpClient ?? new HttpClient({
      baseUrl: config.baseUrl,
      timeoutMs: 10000,
      carrier: CarrierCode.UPS,
    });
  }

  // Returns a valid token, acquiring or refreshing as needed
  async getToken(): Promise<AuthToken> {
    if (this.isTokenValid()) {
      return this.token!;
    }

    return this.acquireToken();
  }

  isTokenValid(): boolean {
    if (!this.token) return false;
    const now = new Date();
    const bufferTime = new Date(this.token.expiresAt.getTime() - TOKEN_EXPIRY_BUFFER_MS);
    return now < bufferTime;
  }

  invalidateToken(): void {
    this.token = null;
  }

  // Acquires a new token via client-credentials grant
  private async acquireToken(): Promise<AuthToken> {
    try {
      const credentials = Buffer.from(
        `${this.config.clientId}:${this.config.clientSecret}`,
      ).toString('base64');

      const response = await this.httpClient.postForm<UpsTokenResponse>(
        '/security/v1/oauth/token',
        { grant_type: 'client_credentials' },
        {
          headers: {
            Authorization: `Basic ${credentials}`,
          },
        },
      );

      this.token = this.parseTokenResponse(response.data);
      return this.token;
    } catch (error) {
      this.token = null;

      if (error instanceof AuthenticationError) throw error;

      throw new AuthenticationError({
        message: 'Failed to acquire UPS OAuth token',
        carrier: CarrierCode.UPS,
        cause: error instanceof Error ? error : undefined,
      });
    }
  }

  // Parses UPS token response into our AuthToken model
  private parseTokenResponse(data: UpsTokenResponse): AuthToken {
    if (!data.access_token) {
      throw new AuthenticationError({
        message: 'Invalid token response: missing access_token',
        carrier: CarrierCode.UPS,
      });
    }

    const expiresInSeconds = parseInt(data.expires_in, 10);
    if (isNaN(expiresInSeconds)) {
      throw new AuthenticationError({
        message: 'Invalid token response: invalid expires_in',
        carrier: CarrierCode.UPS,
      });
    }

    const expiresAt = new Date(Date.now() + expiresInSeconds * 1000);

    return {
      accessToken: data.access_token,
      tokenType: data.token_type || 'Bearer',
      expiresAt,
      scope: data.scope,
    };
  }
}
