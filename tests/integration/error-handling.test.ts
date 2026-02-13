// Integration tests for error handling — network, HTTP, malformed responses, rate limiting

import axios, { AxiosError } from 'axios';
import { UpsCarrier } from '../../src/carriers/ups/ups-carrier';
import { HttpClient } from '../../src/http/http-client';
import { CarrierConfig } from '../../src/config/config';
import { CarrierCode } from '../../src/domain/models';
import {
  CarrierApiError,
  NetworkError,
  MalformedResponseError,
  ErrorCode,
  ShippingError,
} from '../../src/domain/errors';
import {
  TEST_RATE_REQUEST,
  MOCK_TOKEN_RESPONSE,
  MOCK_AUTH_ERROR,
  MOCK_RATE_ERROR_INVALID_ADDRESS,
  MOCK_RATE_LIMIT_ERROR,
  MOCK_SERVER_ERROR,
} from '../fixtures/ups-fixtures';

jest.mock('axios');
const mockedAxios = axios as jest.Mocked<typeof axios>;

const TEST_CONFIG: CarrierConfig = {
  clientId: 'test_client_id',
  clientSecret: 'test_client_secret',
  baseUrl: 'https://onlinetools.ups.com',
  authUrl: 'https://onlinetools.ups.com/security/v1/oauth/token',
  accountNumber: 'TEST123',
};

describe('Error Handling Integration', () => {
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

  function createCarrier(): UpsCarrier {
    const httpClient = new HttpClient({
      baseUrl: TEST_CONFIG.baseUrl,
      timeoutMs: 10000,
      carrier: CarrierCode.UPS,
    });
    return new UpsCarrier(TEST_CONFIG, httpClient);
  }

  function createAxiosError(
    status: number,
    data: unknown,
    code?: string,
  ): Partial<AxiosError> {
    return {
      isAxiosError: true,
      response: { status, data, headers: {}, statusText: '', config: {} as any },
      config: { url: '/api/rating/v2403/Rate' } as any,
      message: `Request failed with status code ${status}`,
      code,
    } as any;
  }

  describe('HTTP 4xx errors', () => {
    it('should produce CarrierApiError for 400 Bad Request', async () => {
      mockedAxios.isAxiosError.mockReturnValue(true);

      mockRequest
        .mockResolvedValueOnce({ status: 200, data: MOCK_TOKEN_RESPONSE, headers: {} })
        .mockRejectedValueOnce(createAxiosError(400, MOCK_RATE_ERROR_INVALID_ADDRESS));

      const carrier = createCarrier();

      try {
        await carrier.getRates(TEST_RATE_REQUEST);
        fail('Should have thrown');
      } catch (error) {
        expect(error).toBeInstanceOf(CarrierApiError);
        const apiError = error as CarrierApiError;
        expect(apiError.httpStatus).toBe(400);
        expect(apiError.carrier).toBe(CarrierCode.UPS);
        expect(apiError.retryable).toBe(false);
        expect(apiError.code).toBe(ErrorCode.CARRIER_ERROR);
      }
    });

    it('should extract error details from UPS error response', async () => {
      mockedAxios.isAxiosError.mockReturnValue(true);

      mockRequest
        .mockResolvedValueOnce({ status: 200, data: MOCK_TOKEN_RESPONSE, headers: {} })
        .mockRejectedValueOnce(createAxiosError(400, MOCK_RATE_ERROR_INVALID_ADDRESS));

      const carrier = createCarrier();

      try {
        await carrier.getRates(TEST_RATE_REQUEST);
        fail('Should have thrown');
      } catch (error) {
        const apiError = error as CarrierApiError;
        expect(apiError.details.length).toBeGreaterThan(0);
        expect(apiError.details[0].message).toContain('unavailable between');
      }
    });

    it('should produce CarrierApiError for 403 Forbidden', async () => {
      mockedAxios.isAxiosError.mockReturnValue(true);

      mockRequest
        .mockResolvedValueOnce({ status: 200, data: MOCK_TOKEN_RESPONSE, headers: {} })
        .mockRejectedValueOnce(createAxiosError(403, { message: 'Forbidden' }));

      const carrier = createCarrier();
      await expect(carrier.getRates(TEST_RATE_REQUEST)).rejects.toThrow(CarrierApiError);
    });
  });

  describe('HTTP 429 Rate Limiting', () => {
    it('should mark rate limit errors as retryable', async () => {
      mockedAxios.isAxiosError.mockReturnValue(true);

      mockRequest
        .mockResolvedValueOnce({ status: 200, data: MOCK_TOKEN_RESPONSE, headers: {} })
        .mockRejectedValueOnce(createAxiosError(429, MOCK_RATE_LIMIT_ERROR));

      const carrier = createCarrier();

      try {
        await carrier.getRates(TEST_RATE_REQUEST);
        fail('Should have thrown');
      } catch (error) {
        const apiError = error as CarrierApiError;
        expect(apiError.httpStatus).toBe(429);
        expect(apiError.retryable).toBe(true);
        expect(apiError.code).toBe(ErrorCode.RATE_LIMIT_EXCEEDED);
      }
    });
  });

  describe('HTTP 5xx Server Errors', () => {
    it('should mark 500 errors as retryable', async () => {
      mockedAxios.isAxiosError.mockReturnValue(true);

      mockRequest
        .mockResolvedValueOnce({ status: 200, data: MOCK_TOKEN_RESPONSE, headers: {} })
        .mockRejectedValueOnce(createAxiosError(500, MOCK_SERVER_ERROR));

      const carrier = createCarrier();

      try {
        await carrier.getRates(TEST_RATE_REQUEST);
        fail('Should have thrown');
      } catch (error) {
        const apiError = error as CarrierApiError;
        expect(apiError.httpStatus).toBe(500);
        expect(apiError.retryable).toBe(true);
        expect(apiError.code).toBe(ErrorCode.SERVICE_UNAVAILABLE);
      }
    });

    it('should mark 503 Service Unavailable as retryable', async () => {
      mockedAxios.isAxiosError.mockReturnValue(true);

      mockRequest
        .mockResolvedValueOnce({ status: 200, data: MOCK_TOKEN_RESPONSE, headers: {} })
        .mockRejectedValueOnce(createAxiosError(503, { message: 'Service Unavailable' }));

      const carrier = createCarrier();

      try {
        await carrier.getRates(TEST_RATE_REQUEST);
        fail('Should have thrown');
      } catch (error) {
        const apiError = error as CarrierApiError;
        expect(apiError.retryable).toBe(true);
      }
    });
  });

  describe('Network Errors', () => {
    it('should handle connection timeout', async () => {
      mockedAxios.isAxiosError.mockReturnValue(true);

      const timeoutError = {
        isAxiosError: true,
        code: 'ECONNABORTED',
        message: 'timeout of 10000ms exceeded',
        config: { url: '/api/rating/v2403/Rate' },
        response: undefined,
      };

      mockRequest
        .mockResolvedValueOnce({ status: 200, data: MOCK_TOKEN_RESPONSE, headers: {} })
        .mockRejectedValueOnce(timeoutError);

      const carrier = createCarrier();

      try {
        await carrier.getRates(TEST_RATE_REQUEST);
        fail('Should have thrown');
      } catch (error) {
        expect(error).toBeInstanceOf(NetworkError);
        const netError = error as NetworkError;
        expect(netError.code).toBe(ErrorCode.TIMEOUT);
        expect(netError.retryable).toBe(true);
      }
    });

    it('should handle connection refused', async () => {
      mockedAxios.isAxiosError.mockReturnValue(true);

      const connError = {
        isAxiosError: true,
        code: 'ECONNREFUSED',
        message: 'connect ECONNREFUSED 127.0.0.1:443',
        config: { url: '/api/rating/v2403/Rate' },
        response: undefined,
      };

      mockRequest
        .mockResolvedValueOnce({ status: 200, data: MOCK_TOKEN_RESPONSE, headers: {} })
        .mockRejectedValueOnce(connError);

      const carrier = createCarrier();

      try {
        await carrier.getRates(TEST_RATE_REQUEST);
        fail('Should have thrown');
      } catch (error) {
        expect(error).toBeInstanceOf(NetworkError);
        const netError = error as NetworkError;
        expect(netError.retryable).toBe(true);
      }
    });
  });

  describe('Malformed Responses', () => {
    it('should handle completely malformed JSON response', async () => {
      mockRequest
        .mockResolvedValueOnce({ status: 200, data: MOCK_TOKEN_RESPONSE, headers: {} })
        .mockResolvedValueOnce({ status: 200, data: { garbage: 'data' }, headers: {} });

      const carrier = createCarrier();

      await expect(carrier.getRates(TEST_RATE_REQUEST)).rejects.toThrow(MalformedResponseError);
    });

    it('should handle response with missing RatedShipment', async () => {
      const badResponse = {
        RateResponse: {
          Response: { ResponseStatus: { Code: '1', Description: 'Success' } },
        },
      };

      mockRequest
        .mockResolvedValueOnce({ status: 200, data: MOCK_TOKEN_RESPONSE, headers: {} })
        .mockResolvedValueOnce({ status: 200, data: badResponse, headers: {} });

      const carrier = createCarrier();
      await expect(carrier.getRates(TEST_RATE_REQUEST)).rejects.toThrow(MalformedResponseError);
    });

    it('should handle null response body', async () => {
      mockRequest
        .mockResolvedValueOnce({ status: 200, data: MOCK_TOKEN_RESPONSE, headers: {} })
        .mockResolvedValueOnce({ status: 200, data: null, headers: {} });

      const carrier = createCarrier();
      await expect(carrier.getRates(TEST_RATE_REQUEST)).rejects.toThrow();
    });
  });

  describe('Error serialization', () => {
    it('should produce JSON-serializable error objects', () => {
      const error = new CarrierApiError({
        message: 'Test error',
        carrier: CarrierCode.UPS,
        httpStatus: 400,
        details: [{ message: 'Invalid address' }],
      });

      const json = error.toJSON();
      expect(json.name).toBe('CarrierApiError');
      expect(json.code).toBe(ErrorCode.CARRIER_ERROR);
      expect(json.carrier).toBe(CarrierCode.UPS);
      expect(json.httpStatus).toBe(400);
      expect(json.retryable).toBe(false);
      expect(json.timestamp).toBeDefined();
    });

    it('should include all error details in JSON output', () => {
      const error = new CarrierApiError({
        message: 'Multiple errors',
        carrier: CarrierCode.UPS,
        httpStatus: 400,
        details: [
          { field: 'origin.postalCode', message: 'Invalid postal code' },
          { field: 'destination.state', message: 'Invalid state' },
        ],
      });

      const json = error.toJSON();
      expect((json.details as any[]).length).toBe(2);
    });
  });

  describe('Auth failure during rating', () => {
    it('should invalidate token on 401 and propagate error', async () => {
      mockedAxios.isAxiosError.mockReturnValue(true);

      mockRequest
        .mockResolvedValueOnce({ status: 200, data: MOCK_TOKEN_RESPONSE, headers: {} })
        .mockRejectedValueOnce(createAxiosError(401, MOCK_AUTH_ERROR));

      const carrier = createCarrier();
      await expect(carrier.getRates(TEST_RATE_REQUEST)).rejects.toThrow(CarrierApiError);
    });
  });
});
