// UPS Rating API request/response types — mirrors actual UPS API structure
// Reference: https://developer.ups.com/tag/Rating

// UPS Rate Request types
export interface UpsRateRequest {
  RateRequest: {
    Request: {
      SubVersion: string;
      TransactionReference?: {
        CustomerContext: string;
      };
    };
    Shipment: UpsShipment;
  };
}

export interface UpsShipment {
  Shipper: UpsShipper;
  ShipTo: UpsShipTo;
  ShipFrom: UpsShipFrom;
  Service?: UpsService;
  Package: UpsPackage[];
  ShipmentRatingOptions?: {
    NegotiatedRatesIndicator?: string;
    RateChartIndicator?: string;
  };
  DeliveryTimeInformation?: {
    PackageBillType: string;
    Pickup?: {
      Date: string;
    };
  };
}

export interface UpsShipper {
  Name: string;
  ShipperNumber?: string;
  Address: UpsAddress;
}

export interface UpsShipTo {
  Name: string;
  Address: UpsAddress;
}

export interface UpsShipFrom {
  Name: string;
  Address: UpsAddress;
}

export interface UpsService {
  Code: string;
  Description?: string;
}

export interface UpsAddress {
  AddressLine: string[];
  City: string;
  StateProvinceCode: string;
  PostalCode: string;
  CountryCode: string;
  ResidentialAddressIndicator?: string;
}

export interface UpsPackage {
  PackagingType: {
    Code: string;
    Description?: string;
  };
  Dimensions: {
    UnitOfMeasurement: { Code: string; Description?: string };
    Length: string;
    Width: string;
    Height: string;
  };
  PackageWeight: {
    UnitOfMeasurement: { Code: string; Description?: string };
    Weight: string;
  };
  PackageServiceOptions?: {
    DeclaredValue?: {
      CurrencyCode: string;
      MonetaryValue: string;
    };
  };
}

// UPS Rate Response types
export interface UpsRateResponse {
  RateResponse: {
    Response: {
      ResponseStatus: {
        Code: string;
        Description: string;
      };
      Alert?: UpsAlert[];
      TransactionReference?: {
        CustomerContext: string;
      };
    };
    RatedShipment: UpsRatedShipment | UpsRatedShipment[];
  };
}

export interface UpsAlert {
  Code: string;
  Description: string;
}

export interface UpsRatedShipment {
  Service: {
    Code: string;
    Description?: string;
  };
  RatedShipmentAlert?: UpsAlert[];
  BillingWeight: {
    UnitOfMeasurement: { Code: string; Description?: string };
    Weight: string;
  };
  TransportationCharges: UpsCharge;
  ServiceOptionsCharges: UpsCharge;
  TotalCharges: UpsCharge;
  NegotiatedRateCharges?: {
    TotalCharge: UpsCharge;
  };
  GuaranteedDelivery?: {
    BusinessDaysInTransit: string;
    DeliveryByTime?: string;
  };
  TimeInTransit?: {
    ServiceSummary?: {
      EstimatedArrival?: {
        Arrival?: {
          Date: string;
          Time?: string;
        };
        BusinessDaysInTransit?: string;
      };
    };
  };
}

export interface UpsCharge {
  CurrencyCode: string;
  MonetaryValue: string;
}

// UPS OAuth token response
export interface UpsTokenResponse {
  access_token: string;
  token_type: string;
  issued_at: string;
  client_id: string;
  expires_in: string;
  scope?: string;
  status: string;
}

// UPS Error response
export interface UpsErrorResponse {
  response: {
    errors: Array<{
      code: string;
      message: string;
    }>;
  };
}

// UPS service code mapping
export const UPS_SERVICE_CODES: Record<string, string> = {
  '01': 'UPS Next Day Air',
  '02': 'UPS 2nd Day Air',
  '03': 'UPS Ground',
  '07': 'UPS Worldwide Express',
  '08': 'UPS Worldwide Expedited',
  '11': 'UPS Standard',
  '12': 'UPS 3 Day Select',
  '13': 'UPS Next Day Air Saver',
  '14': 'UPS Next Day Air Early',
  '54': 'UPS Worldwide Express Plus',
  '59': 'UPS 2nd Day Air A.M.',
  '65': 'UPS Saver',
  '82': 'UPS Today Standard',
  '83': 'UPS Today Dedicated Courier',
  '84': 'UPS Today Intercity',
  '85': 'UPS Today Express',
  '86': 'UPS Today Express Saver',
  '96': 'UPS Worldwide Express Freight',
};
