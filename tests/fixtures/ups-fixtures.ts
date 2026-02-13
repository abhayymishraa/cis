// Realistic UPS API response fixtures based on UPS Rating API documentation

import {
  UpsRateResponse,
  UpsTokenResponse,
  UpsErrorResponse,
} from '../../src/carriers/ups/ups-types';
import {
  RateRequest,
  WeightUnit,
  DimensionUnit,
  Currency,
  Address,
  ShipmentPackage,
} from '../../src/domain/models';

// Standard test addresses
export const TEST_ORIGIN: Address = {
  name: 'Cybership Warehouse',
  street1: '123 Shipping Lane',
  street2: 'Suite 100',
  city: 'Atlanta',
  state: 'GA',
  postalCode: '30328',
  country: 'US',
  residential: false,
};

export const TEST_DESTINATION: Address = {
  name: 'John Doe',
  street1: '456 Delivery Ave',
  city: 'New York',
  state: 'NY',
  postalCode: '10001',
  country: 'US',
  residential: true,
};

export const TEST_PACKAGE: ShipmentPackage = {
  weight: { value: 5.0, unit: WeightUnit.LBS },
  dimensions: { length: 12, width: 8, height: 6, unit: DimensionUnit.IN },
  description: 'Test package',
};

export const TEST_RATE_REQUEST: RateRequest = {
  origin: TEST_ORIGIN,
  destination: TEST_DESTINATION,
  packages: [TEST_PACKAGE],
};

export const TEST_RATE_REQUEST_WITH_SERVICE: RateRequest = {
  ...TEST_RATE_REQUEST,
  serviceLevel: '03',
};

// UPS OAuth token response
export const MOCK_TOKEN_RESPONSE: UpsTokenResponse = {
  access_token: 'eyJhbGciOiJSUzM4NCJ9.mock_token_payload.signature',
  token_type: 'Bearer',
  issued_at: '1706140800000',
  client_id: 'test_client_id',
  expires_in: '14399',
  scope: 'public',
  status: 'approved',
};

export const MOCK_EXPIRED_TOKEN_RESPONSE: UpsTokenResponse = {
  ...MOCK_TOKEN_RESPONSE,
  expires_in: '0',
};

// Successful rate response — single service (UPS Ground)
export const MOCK_RATE_RESPONSE_SINGLE: UpsRateResponse = {
  RateResponse: {
    Response: {
      ResponseStatus: { Code: '1', Description: 'Success' },
      Alert: [
        { Code: '110971', Description: 'Your invoice may vary from the displayed reference rates' },
      ],
      TransactionReference: { CustomerContext: 'rate-test' },
    },
    RatedShipment: {
      Service: { Code: '03', Description: 'UPS Ground' },
      RatedShipmentAlert: [
        { Code: '110971', Description: 'Your invoice may vary from the displayed reference rates' },
      ],
      BillingWeight: {
        UnitOfMeasurement: { Code: 'LBS', Description: 'Pounds' },
        Weight: '5.0',
      },
      TransportationCharges: { CurrencyCode: 'USD', MonetaryValue: '11.30' },
      ServiceOptionsCharges: { CurrencyCode: 'USD', MonetaryValue: '0.00' },
      TotalCharges: { CurrencyCode: 'USD', MonetaryValue: '11.30' },
      GuaranteedDelivery: {
        BusinessDaysInTransit: '5',
      },
    },
  },
};

// Successful rate response — multiple services (rate shopping)
export const MOCK_RATE_RESPONSE_MULTI: UpsRateResponse = {
  RateResponse: {
    Response: {
      ResponseStatus: { Code: '1', Description: 'Success' },
    },
    RatedShipment: [
      {
        Service: { Code: '03', Description: 'UPS Ground' },
        BillingWeight: {
          UnitOfMeasurement: { Code: 'LBS' },
          Weight: '5.0',
        },
        TransportationCharges: { CurrencyCode: 'USD', MonetaryValue: '11.30' },
        ServiceOptionsCharges: { CurrencyCode: 'USD', MonetaryValue: '0.00' },
        TotalCharges: { CurrencyCode: 'USD', MonetaryValue: '11.30' },
        GuaranteedDelivery: { BusinessDaysInTransit: '5' },
      },
      {
        Service: { Code: '02', Description: 'UPS 2nd Day Air' },
        BillingWeight: {
          UnitOfMeasurement: { Code: 'LBS' },
          Weight: '5.0',
        },
        TransportationCharges: { CurrencyCode: 'USD', MonetaryValue: '24.50' },
        ServiceOptionsCharges: { CurrencyCode: 'USD', MonetaryValue: '0.00' },
        TotalCharges: { CurrencyCode: 'USD', MonetaryValue: '24.50' },
        GuaranteedDelivery: { BusinessDaysInTransit: '2' },
      },
      {
        Service: { Code: '01', Description: 'UPS Next Day Air' },
        BillingWeight: {
          UnitOfMeasurement: { Code: 'LBS' },
          Weight: '5.0',
        },
        TransportationCharges: { CurrencyCode: 'USD', MonetaryValue: '45.80' },
        ServiceOptionsCharges: { CurrencyCode: 'USD', MonetaryValue: '0.00' },
        TotalCharges: { CurrencyCode: 'USD', MonetaryValue: '45.80' },
        GuaranteedDelivery: { BusinessDaysInTransit: '1' },
      },
    ],
  },
};

// Rate response with negotiated rates
export const MOCK_RATE_RESPONSE_NEGOTIATED: UpsRateResponse = {
  RateResponse: {
    Response: {
      ResponseStatus: { Code: '1', Description: 'Success' },
    },
    RatedShipment: {
      Service: { Code: '03', Description: 'UPS Ground' },
      BillingWeight: {
        UnitOfMeasurement: { Code: 'LBS' },
        Weight: '5.0',
      },
      TransportationCharges: { CurrencyCode: 'USD', MonetaryValue: '11.30' },
      ServiceOptionsCharges: { CurrencyCode: 'USD', MonetaryValue: '0.00' },
      TotalCharges: { CurrencyCode: 'USD', MonetaryValue: '11.30' },
      NegotiatedRateCharges: {
        TotalCharge: { CurrencyCode: 'USD', MonetaryValue: '9.45' },
      },
    },
  },
};

// UPS error responses
export const MOCK_AUTH_ERROR: UpsErrorResponse = {
  response: {
    errors: [
      { code: '250003', message: 'Invalid Access License number' },
    ],
  },
};

export const MOCK_RATE_ERROR_INVALID_ADDRESS: UpsErrorResponse = {
  response: {
    errors: [
      { code: '111100', message: 'The requested service is unavailable between the selected locations' },
    ],
  },
};

export const MOCK_RATE_LIMIT_ERROR = {
  message: 'Rate limit exceeded. Please retry after some time.',
};

export const MOCK_SERVER_ERROR = {
  response: {
    errors: [
      { code: '999999', message: 'Internal server error' },
    ],
  },
};
