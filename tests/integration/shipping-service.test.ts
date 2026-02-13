// Integration tests for ShippingService facade — multi-carrier, validation, registry

import axios from 'axios';
import { ShippingService } from '../../src/services/shipping-service';
import { CarrierRegistry } from '../../src/carriers/registry';
import { CarrierCode, OperationType, RateResponse, Currency } from '../../src/domain/models';
import { ShippingError, ValidationError } from '../../src/domain/errors';
import { AppConfig, ConfigLoader } from '../../src/config/config';
import {
  TEST_RATE_REQUEST,
  MOCK_TOKEN_RESPONSE,
  MOCK_RATE_RESPONSE_MULTI,
} from '../fixtures/ups-fixtures';

jest.mock('axios');
const mockedAxios = axios as jest.Mocked<typeof axios>;

const TEST_APP_CONFIG: AppConfig = {
  ups: {
    clientId: 'test_client_id',
    clientSecret: 'test_client_secret',
    baseUrl: 'https://onlinetools.ups.com',
    authUrl: 'https://onlinetools.ups.com/security/v1/oauth/token',
    accountNumber: 'TEST123',
  },
  http: { timeoutMs: 10000, maxRetries: 3 },
  logLevel: 'info',
  nodeEnv: 'test',
};

describe('ShippingService', () => {
  let mockRequest: jest.Mock;

  beforeEach(() => {
    jest.clearAllMocks();
    ConfigLoader.reset();
    mockRequest = jest.fn();
    mockedAxios.create.mockReturnValue({
      request: mockRequest,
      defaults: { headers: { common: {} } },
      interceptors: { request: { use: jest.fn() }, response: { use: jest.fn() } },
    } as any);
    mockedAxios.isAxiosError.mockReturnValue(false);
  });

  function createService(): ShippingService {
    return new ShippingService({ config: TEST_APP_CONFIG });
  }

  describe('carrier registration', () => {
    it('should register UPS carrier by default', () => {
      const service = createService();
      const carriers = service.getRegisteredCarriers();

      expect(carriers).toContain(CarrierCode.UPS);
    });

    it('should report UPS supports RATE operation', () => {
      const service = createService();
      expect(service.supportsOperation(CarrierCode.UPS, OperationType.RATE)).toBe(true);
    });

    it('should report UPS does not support TRACK yet', () => {
      const service = createService();
      expect(service.supportsOperation(CarrierCode.UPS, OperationType.TRACK)).toBe(false);
    });

    it('should allow registering only specific carriers', () => {
      const service = new ShippingService({
        config: TEST_APP_CONFIG,
        carriers: [CarrierCode.UPS],
      });
      expect(service.getRegisteredCarriers()).toEqual([CarrierCode.UPS]);
    });
  });

  describe('rate shopping via service', () => {
    it('should get rates from UPS through the service facade', async () => {
      mockRequest
        .mockResolvedValueOnce({ status: 200, data: MOCK_TOKEN_RESPONSE, headers: {} })
        .mockResolvedValueOnce({ status: 200, data: MOCK_RATE_RESPONSE_MULTI, headers: {} });

      const service = createService();
      const response = await service.getRates(CarrierCode.UPS, TEST_RATE_REQUEST);

      expect(response.carrier).toBe(CarrierCode.UPS);
      expect(response.quotes.length).toBe(3);
    });

    it('should validate request before calling carrier', async () => {
      const service = createService();
      const badRequest = { ...TEST_RATE_REQUEST, packages: [] };

      await expect(service.getRates(CarrierCode.UPS, badRequest)).rejects.toThrow(
        ValidationError,
      );

      // Should not have made any HTTP calls
      expect(mockRequest).not.toHaveBeenCalled();
    });

    it('should throw when carrier does not support operation', async () => {
      const service = createService();

      // FEDEX is not registered
      await expect(
        service.getRates(CarrierCode.FEDEX, TEST_RATE_REQUEST),
      ).rejects.toThrow(ShippingError);
    });
  });

  describe('multi-carrier rate shopping', () => {
    it('should get rates from all registered carriers', async () => {
      mockRequest
        .mockResolvedValueOnce({ status: 200, data: MOCK_TOKEN_RESPONSE, headers: {} })
        .mockResolvedValueOnce({ status: 200, data: MOCK_RATE_RESPONSE_MULTI, headers: {} });

      const service = createService();
      const responses = await service.getRatesFromAll(TEST_RATE_REQUEST);

      expect(responses.length).toBeGreaterThan(0);
      expect(responses[0].carrier).toBe(CarrierCode.UPS);
    });

    it('should find cheapest rate across all carriers', async () => {
      mockRequest
        .mockResolvedValueOnce({ status: 200, data: MOCK_TOKEN_RESPONSE, headers: {} })
        .mockResolvedValueOnce({ status: 200, data: MOCK_RATE_RESPONSE_MULTI, headers: {} });

      const service = createService();
      const cheapest = await service.getCheapestRate(TEST_RATE_REQUEST);

      expect(cheapest).not.toBeNull();
      expect(cheapest!.totalCharge.value).toBe(11.30);
      expect(cheapest!.serviceName).toBe('UPS Ground');
    });
  });

  describe('custom carrier registration', () => {
    it('should allow registering a custom carrier', async () => {
      const service = createService();

      const mockRateResponse: RateResponse = {
        carrier: CarrierCode.FEDEX,
        quotes: [{
          carrier: CarrierCode.FEDEX,
          serviceCode: 'FEDEX_GROUND',
          serviceName: 'FedEx Ground',
          totalCharge: { value: 10.50, currency: Currency.USD },
          guaranteedDelivery: false,
        }],
        requestedAt: new Date(),
        respondedAt: new Date(),
      };

      service.registerCarrier({
        code: CarrierCode.FEDEX,
        name: 'Federal Express',
        factory: () => ({
          code: CarrierCode.FEDEX,
          name: 'Federal Express',
          supportedOperations: [OperationType.RATE],
          getRates: jest.fn().mockResolvedValue(mockRateResponse),
        }),
        supportedOperations: [OperationType.RATE],
      });

      expect(service.getRegisteredCarriers()).toContain(CarrierCode.FEDEX);
    });
  });
});
