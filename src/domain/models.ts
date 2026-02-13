// Carrier-agnostic domain models for the shipping service

export enum WeightUnit {
  LBS = 'LBS',
  KGS = 'KGS',
}

export enum DimensionUnit {
  IN = 'IN',
  CM = 'CM',
}

export enum Currency {
  USD = 'USD',
  CAD = 'CAD',
  EUR = 'EUR',
  GBP = 'GBP',
}

export enum CarrierCode {
  UPS = 'UPS',
  FEDEX = 'FEDEX',
  USPS = 'USPS',
  DHL = 'DHL',
}

export interface Address {
  name: string;
  street1: string;
  street2?: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
  residential?: boolean;
}

export interface PackageDimensions {
  length: number;
  width: number;
  height: number;
  unit: DimensionUnit;
}

export interface PackageWeight {
  value: number;
  unit: WeightUnit;
}

export interface ShipmentPackage {
  weight: PackageWeight;
  dimensions: PackageDimensions;
  description?: string;
  insuredValue?: MonetaryAmount;
}

export interface MonetaryAmount {
  value: number;
  currency: Currency;
}

// Normalized rate request — carrier-agnostic
export interface RateRequest {
  origin: Address;
  destination: Address;
  packages: ShipmentPackage[];
  serviceLevel?: string;
  shipDate?: Date;
  accountNumber?: string;
}

// Single rate quote returned by a carrier
export interface RateQuote {
  carrier: CarrierCode;
  serviceCode: string;
  serviceName: string;
  totalCharge: MonetaryAmount;
  transitDays?: number;
  deliveryDate?: Date;
  guaranteedDelivery: boolean;
  warnings?: string[];
}

// Complete response from rate shopping
export interface RateResponse {
  quotes: RateQuote[];
  requestedAt: Date;
  respondedAt: Date;
  carrier: CarrierCode;
}

// Auth token representation
export interface AuthToken {
  accessToken: string;
  tokenType: string;
  expiresAt: Date;
  scope?: string;
}

// Carrier operation types — extensible for future operations
export enum OperationType {
  RATE = 'RATE',
  LABEL = 'LABEL',
  TRACK = 'TRACK',
  ADDRESS_VALIDATION = 'ADDRESS_VALIDATION',
  VOID = 'VOID',
}

// Generic operation result wrapper
export interface OperationResult<T> {
  success: boolean;
  data?: T;
  errors?: string[];
  metadata?: Record<string, unknown>;
}

// Label purchase models (stubbed for extensibility)
export interface LabelRequest {
  origin: Address;
  destination: Address;
  packages: ShipmentPackage[];
  serviceCode: string;
  labelFormat?: 'PDF' | 'PNG' | 'ZPL';
}

export interface LabelResponse {
  carrier: CarrierCode;
  trackingNumber: string;
  labelData: string;
  labelFormat: string;
  totalCharge: MonetaryAmount;
}

// Tracking models (stubbed for extensibility)
export interface TrackingRequest {
  trackingNumber: string;
  carrier: CarrierCode;
}

export interface TrackingEvent {
  timestamp: Date;
  location: string;
  description: string;
  status: string;
}

export interface TrackingResponse {
  carrier: CarrierCode;
  trackingNumber: string;
  status: string;
  estimatedDelivery?: Date;
  events: TrackingEvent[];
}
