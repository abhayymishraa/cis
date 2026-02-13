// Public API — single entry point for the carrier integration service

// Service
export { ShippingService, ShippingServiceOptions } from './services/shipping-service';

// Domain models
export {
  Address,
  ShipmentPackage,
  PackageDimensions,
  PackageWeight,
  MonetaryAmount,
  RateRequest,
  RateResponse,
  RateQuote,
  LabelRequest,
  LabelResponse,
  TrackingRequest,
  TrackingResponse,
  TrackingEvent,
  AuthToken,
  CarrierCode,
  Currency,
  DimensionUnit,
  WeightUnit,
  OperationType,
  OperationResult,
} from './domain/models';

// Errors
export {
  ShippingError,
  AuthenticationError,
  ValidationError,
  NetworkError,
  CarrierApiError,
  MalformedResponseError,
  ErrorCode,
  ErrorDetail,
} from './domain/errors';

// Carrier interfaces (for extending with new carriers)
export {
  ICarrier,
  IAuthProvider,
  ICarrierFactory,
  IRequestMapper,
  ICarrierOperation,
  CarrierRegistration,
} from './carriers/interfaces';

// Registry
export { CarrierRegistry } from './carriers/registry';

// Config
export { ConfigLoader, AppConfig, CarrierConfig, HttpConfig } from './config/config';

// Validation schemas
export {
  AddressSchema,
  PackageDimensionsSchema,
  PackageWeightSchema,
  ShipmentPackageSchema,
  RateRequestSchema,
  SchemaValidator,
} from './validation/schemas';

// UPS-specific exports (for advanced usage)
export { UpsCarrier } from './carriers/ups/ups-carrier';
export { UpsAuthProvider } from './carriers/ups/ups-auth';
export { UpsRateMapper } from './carriers/ups/ups-mapper';
