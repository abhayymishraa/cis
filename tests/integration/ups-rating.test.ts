// Integration tests for UPS rating — request building, response parsing, normalization

import axios from 'axios';
import { UpsCarrier } from '../../src/carriers/ups/ups-carrier';
import { UpsRateMapper } from '../../src/carriers/ups/ups-mapper';
import { HttpClient } from '../../src/http/http-client';
import { CarrierConfig } from '../../src/config/config';
import { CarrierCode, Currency, RateRequest, WeightUnit, DimensionUnit } from '../../src/domain/models';
import { ValidationError } from '../../src/domain/errors';
import {
  TEST_RATE_REQUEST,
  TEST_RATE_REQUEST_WITH_SERVICE,
  TEST_ORIGIN,
  TEST_DESTINATION,
  TEST_PACKAGE,
  MOCK_TOKEN_RESPONSE,
  MOCK_RATE_RESPONSE_SINGLE,
  MOCK_RATE_RESPONSE_MULTI,
  MOCK_RATE_RESPONSE_NEGOTIATED,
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

describe('UPS Rating Integration', () => {
  let mockRequest: jest.Mock;

  beforeEach(() => {
    jest.clearAllMocks();
    mockRequest = jest.fn();
    mockedAxios.create.mockReturnValue({
      request: mockRequest,
      defaults: { headers: { common: {} } },
      interceptors: { request: { use: jest.fn() }, response: { use: jest.fn() } },
    } as any);
    mockedAxios.isAxiosError.mockReturnValue(false);
  });

  function createCarrier(): UpsCarrier {
    const httpClient = new HttpClient({
      baseUrl: TEST_CONFIG.baseUrl,
      timeoutMs: 10000,
      carrier: CarrierCode.UPS,
    });
    return new UpsCarrier(TEST_CONFIG, httpClient);
  }

  function mockAuthAndRate(rateResponse: any): void {
    mockRequest
      .mockResolvedValueOnce({ status: 200, data: MOCK_TOKEN_RESPONSE, headers: {} })
      .mockResolvedValueOnce({ status: 200, data: rateResponse, headers: {} });
  }

  describe('request building', () => {
    it('should map origin address to UPS Shipper format', () => {
      const mapper = new UpsRateMapper('TEST123');
      const external = mapper.toExternalRequest(TEST_RATE_REQUEST);
      const shipper = external.RateRequest.Shipment.Shipper;

      expect(shipper.Name).toBe(TEST_ORIGIN.name);
      expect(shipper.Address.AddressLine).toEqual(['123 Shipping Lane', 'Suite 100']);
      expect(shipper.Address.City).toBe('Atlanta');
      expect(shipper.Address.StateProvinceCode).toBe('GA');
      expect(shipper.Address.PostalCode).toBe('30328');
      expect(shipper.Address.CountryCode).toBe('US');
    });

    it('should map destination address to UPS ShipTo format', () => {
      const mapper = new UpsRateMapper();
      const external = mapper.toExternalRequest(TEST_RATE_REQUEST);
      const shipTo = external.RateRequest.Shipment.ShipTo;

      expect(shipTo.Name).toBe(TEST_DESTINATION.name);
      expect(shipTo.Address.City).toBe('New York');
      expect(shipTo.Address.ResidentialAddressIndicator).toBe('Y');
    });

    it('should map package dimensions and weight correctly', () => {
      const mapper = new UpsRateMapper();
      const external = mapper.toExternalRequest(TEST_RATE_REQUEST);
      const pkg = external.RateRequest.Shipment.Package[0];

      expect(pkg.Dimensions.Length).toBe('12');
      expect(pkg.Dimensions.Width).toBe('8');
      expect(pkg.Dimensions.Height).toBe('6');
      expect(pkg.Dimensions.UnitOfMeasurement.Code).toBe('IN');
      expect(pkg.PackageWeight.Weight).toBe('5');
      expect(pkg.PackageWeight.UnitOfMeasurement.Code).toBe('LBS');
    });

    it('should include service code when serviceLevel is specified', () => {
      const mapper = new UpsRateMapper();
      const external = mapper.toExternalRequest(TEST_RATE_REQUEST_WITH_SERVICE);

      expect(external.RateRequest.Shipment.Service).toEqual({ Code: '03' });
    });

    it('should omit service when serviceLevel is not specified', () => {
      const mapper = new UpsRateMapper();
      const external = mapper.toExternalRequest(TEST_RATE_REQUEST);

      expect(external.RateRequest.Shipment.Service).toBeUndefined();
    });

    it('should set account number on Shipper', () => {
      const mapper = new UpsRateMapper('ACCT456');
      const external = mapper.toExternalRequest(TEST_RATE_REQUEST);

      expect(external.RateRequest.Shipment.Shipper.ShipperNumber).toBe('ACCT456');
    });

    it('should map insured value to PackageServiceOptions', () => {
      const requestWithInsurance: RateRequest = {
        ...TEST_RATE_REQUEST,
        packages: [{
          ...TEST_PACKAGE,
          insuredValue: { value: 500, currency: Currency.USD },
        }],
      };

      const mapper = new UpsRateMapper();
      const external = mapper.toExternalRequest(requestWithInsurance);
      const declaredValue = external.RateRequest.Shipment.Package[0].PackageServiceOptions?.DeclaredValue;

      expect(declaredValue?.MonetaryValue).toBe('500');
      expect(declaredValue?.CurrencyCode).toBe('USD');
    });
  });

  describe('response parsing — single service', () => {
    it('should parse single rate response into domain RateResponse', async () => {
      mockAuthAndRate(MOCK_RATE_RESPONSE_SINGLE);

      const carrier = createCarrier();
      const response = await carrier.getRates(TEST_RATE_REQUEST);

      expect(response.carrier).toBe(CarrierCode.UPS);
      expect(response.quotes).toHaveLength(1);
      expect(response.requestedAt).toBeInstanceOf(Date);
      expect(response.respondedAt).toBeInstanceOf(Date);
    });

    it('should normalize rate quote fields correctly', async () => {
      mockAuthAndRate(MOCK_RATE_RESPONSE_SINGLE);

      const carrier = createCarrier();
      const response = await carrier.getRates(TEST_RATE_REQUEST);
      const quote = response.quotes[0];

      expect(quote.carrier).toBe(CarrierCode.UPS);
      expect(quote.serviceCode).toBe('03');
      expect(quote.serviceName).toBe('UPS Ground');
      expect(quote.totalCharge.value).toBe(11.30);
      expect(quote.totalCharge.currency).toBe(Currency.USD);
      expect(quote.transitDays).toBe(5);
      expect(quote.guaranteedDelivery).toBe(true);
    });

    it('should include warnings from RatedShipmentAlert', async () => {
      mockAuthAndRate(MOCK_RATE_RESPONSE_SINGLE);

      const carrier = createCarrier();
      const response = await carrier.getRates(TEST_RATE_REQUEST);

      expect(response.quotes[0].warnings).toBeDefined();
      expect(response.quotes[0].warnings).toContain(
        'Your invoice may vary from the displayed reference rates',
      );
    });
  });

  describe('response parsing — multiple services', () => {
    it('should parse multiple rated shipments', async () => {
      mockAuthAndRate(MOCK_RATE_RESPONSE_MULTI);

      const carrier = createCarrier();
      const response = await carrier.getRates(TEST_RATE_REQUEST);

      expect(response.quotes).toHaveLength(3);
    });

    it('should correctly map each service name', async () => {
      mockAuthAndRate(MOCK_RATE_RESPONSE_MULTI);

      const carrier = createCarrier();
      const response = await carrier.getRates(TEST_RATE_REQUEST);
      const names = response.quotes.map((q) => q.serviceName);

      expect(names).toContain('UPS Ground');
      expect(names).toContain('UPS 2nd Day Air');
      expect(names).toContain('UPS Next Day Air');
    });

    it('should order quotes as received from API', async () => {
      mockAuthAndRate(MOCK_RATE_RESPONSE_MULTI);

      const carrier = createCarrier();
      const response = await carrier.getRates(TEST_RATE_REQUEST);

      expect(response.quotes[0].totalCharge.value).toBe(11.30);
      expect(response.quotes[1].totalCharge.value).toBe(24.50);
      expect(response.quotes[2].totalCharge.value).toBe(45.80);
    });
  });

  describe('negotiated rates', () => {
    it('should prefer negotiated rate when available', async () => {
      mockAuthAndRate(MOCK_RATE_RESPONSE_NEGOTIATED);

      const carrier = createCarrier();
      const response = await carrier.getRates(TEST_RATE_REQUEST);

      expect(response.quotes[0].totalCharge.value).toBe(9.45);
    });
  });

  describe('input validation', () => {
    it('should reject request with missing origin', async () => {
      const badRequest = { ...TEST_RATE_REQUEST, origin: null } as any;

      const carrier = createCarrier();
      await expect(carrier.getRates(badRequest)).rejects.toThrow(ValidationError);
    });

    it('should reject request with empty packages array', async () => {
      const badRequest = { ...TEST_RATE_REQUEST, packages: [] };

      const carrier = createCarrier();
      await expect(carrier.getRates(badRequest)).rejects.toThrow(ValidationError);
    });

    it('should reject package with zero weight', async () => {
      const badRequest: RateRequest = {
        ...TEST_RATE_REQUEST,
        packages: [{
          weight: { value: 0, unit: WeightUnit.LBS },
          dimensions: { length: 12, width: 8, height: 6, unit: DimensionUnit.IN },
        }],
      };

      const carrier = createCarrier();
      await expect(carrier.getRates(badRequest)).rejects.toThrow(ValidationError);
    });

    it('should reject address with missing country', async () => {
      const badRequest: RateRequest = {
        ...TEST_RATE_REQUEST,
        destination: { ...TEST_DESTINATION, country: '' },
      };

      const carrier = createCarrier();
      await expect(carrier.getRates(badRequest)).rejects.toThrow(ValidationError);
    });
  });
});
