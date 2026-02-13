// Integration tests for UPS OAuth 2.0 authentication lifecycle

import axios from 'axios';
import { UpsAuthProvider } from '../../src/carriers/ups/ups-auth';
import { HttpClient } from '../../src/http/http-client';
import { CarrierConfig } from '../../src/config/config';
import { CarrierCode } from '../../src/domain/models';
import { AuthenticationError } from '../../src/domain/errors';
import { MOCK_TOKEN_RESPONSE } from '../fixtures/ups-fixtures';

jest.mock('axios');
const mockedAxios = axios as jest.Mocked<typeof axios>;

const TEST_CONFIG: CarrierConfig = {
  clientId: 'test_client_id',
  clientSecret: 'test_client_secret',
  baseUrl: 'https://onlinetools.ups.com',
  authUrl: 'https://onlinetools.ups.com/security/v1/oauth/token',
  accountNumber: 'TEST123',
};

describe('UpsAuthProvider', () => {
  let mockRequest: jest.Mock;

  beforeEach(() => {
    jest.clearAllMocks();
    mockRequest = jest.fn();
    mockedAxios.create.mockReturnValue({
      request: mockRequest,
      defaults: { headers: { common: {} } },
      interceptors: { request: { use: jest.fn() }, response: { use: jest.fn() } },
    } as any);
  });

  function createAuth(): UpsAuthProvider {
    const httpClient = new HttpClient({
      baseUrl: TEST_CONFIG.baseUrl,
      timeoutMs: 10000,
      carrier: CarrierCode.UPS,
    });
    return new UpsAuthProvider(TEST_CONFIG, httpClient);
  }

  describe('token acquisition', () => {
    it('should acquire a new token via client-credentials grant', async () => {
      mockRequest.mockResolvedValueOnce({
        status: 200,
        data: MOCK_TOKEN_RESPONSE,
        headers: {},
      });

      const auth = createAuth();
      const token = await auth.getToken();

      expect(token.accessToken).toBe(MOCK_TOKEN_RESPONSE.access_token);
      expect(token.tokenType).toBe('Bearer');
      expect(token.expiresAt).toBeInstanceOf(Date);
      expect(token.expiresAt.getTime()).toBeGreaterThan(Date.now());
    });

    it('should send Basic auth header with base64-encoded credentials', async () => {
      mockRequest.mockResolvedValueOnce({
        status: 200,
        data: MOCK_TOKEN_RESPONSE,
        headers: {},
      });

      const auth = createAuth();
      await auth.getToken();

      const expectedAuth = Buffer.from(
        `${TEST_CONFIG.clientId}:${TEST_CONFIG.clientSecret}`,
      ).toString('base64');

      expect(mockRequest).toHaveBeenCalledWith(
        expect.objectContaining({
          url: '/security/v1/oauth/token',
          method: 'POST',
          headers: expect.objectContaining({
            Authorization: `Basic ${expectedAuth}`,
          }),
        }),
      );
    });

    it('should send grant_type=client_credentials as form data', async () => {
      mockRequest.mockResolvedValueOnce({
        status: 200,
        data: MOCK_TOKEN_RESPONSE,
        headers: {},
      });

      const auth = createAuth();
      await auth.getToken();

      expect(mockRequest).toHaveBeenCalledWith(
        expect.objectContaining({
          data: 'grant_type=client_credentials',
        }),
      );
    });
  });

  describe('token caching and reuse', () => {
    it('should reuse a valid cached token', async () => {
      mockRequest.mockResolvedValueOnce({
        status: 200,
        data: MOCK_TOKEN_RESPONSE,
        headers: {},
      });

      const auth = createAuth();

      const token1 = await auth.getToken();
      const token2 = await auth.getToken();

      expect(token1.accessToken).toBe(token2.accessToken);
      expect(mockRequest).toHaveBeenCalledTimes(1);
    });

    it('should report token as valid when not expired', async () => {
      mockRequest.mockResolvedValueOnce({
        status: 200,
        data: MOCK_TOKEN_RESPONSE,
        headers: {},
      });

      const auth = createAuth();
      await auth.getToken();

      expect(auth.isTokenValid()).toBe(true);
    });

    it('should report token as invalid when not acquired', () => {
      const auth = createAuth();
      expect(auth.isTokenValid()).toBe(false);
    });
  });

  describe('token refresh on expiry', () => {
    it('should refresh token when expired', async () => {
      const expiredToken = { ...MOCK_TOKEN_RESPONSE, expires_in: '1' };
      const freshToken = { ...MOCK_TOKEN_RESPONSE, access_token: 'fresh_token' };

      mockRequest
        .mockResolvedValueOnce({ status: 200, data: expiredToken, headers: {} })
        .mockResolvedValueOnce({ status: 200, data: freshToken, headers: {} });

      const auth = createAuth();
      await auth.getToken();

      // Wait for token to expire (1 second + buffer)
      await new Promise((r) => setTimeout(r, 100));

      const token = await auth.getToken();
      expect(token.accessToken).toBe('fresh_token');
      expect(mockRequest).toHaveBeenCalledTimes(2);
    });

    it('should fetch new token after invalidation', async () => {
      const freshToken = { ...MOCK_TOKEN_RESPONSE, access_token: 'refreshed_token' };

      mockRequest
        .mockResolvedValueOnce({ status: 200, data: MOCK_TOKEN_RESPONSE, headers: {} })
        .mockResolvedValueOnce({ status: 200, data: freshToken, headers: {} });

      const auth = createAuth();
      await auth.getToken();

      auth.invalidateToken();
      expect(auth.isTokenValid()).toBe(false);

      const token = await auth.getToken();
      expect(token.accessToken).toBe('refreshed_token');
      expect(mockRequest).toHaveBeenCalledTimes(2);
    });
  });

  describe('auth error handling', () => {
    it('should throw AuthenticationError on 401', async () => {
      mockRequest.mockRejectedValueOnce({
        isAxiosError: true,
        response: {
          status: 401,
          data: { response: { errors: [{ code: '250003', message: 'Invalid credentials' }] } },
        },
        config: { url: '/security/v1/oauth/token' },
        message: 'Request failed with status code 401',
      });

      // Patch axios.isAxiosError for the mock
      mockedAxios.isAxiosError.mockReturnValue(true);

      const auth = createAuth();
      await expect(auth.getToken()).rejects.toThrow(AuthenticationError);
    });

    it('should throw AuthenticationError for invalid token response', async () => {
      mockRequest.mockResolvedValueOnce({
        status: 200,
        data: { access_token: '', token_type: 'Bearer', expires_in: '14399' },
        headers: {},
      });

      const auth = createAuth();
      await expect(auth.getToken()).rejects.toThrow(AuthenticationError);
    });

    it('should throw AuthenticationError for non-numeric expires_in', async () => {
      mockRequest.mockResolvedValueOnce({
        status: 200,
        data: { access_token: 'valid_token', token_type: 'Bearer', expires_in: 'invalid' },
        headers: {},
      });

      const auth = createAuth();
      await expect(auth.getToken()).rejects.toThrow(AuthenticationError);
    });
  });
});
