// Carrier abstraction interfaces — strategy pattern for multi-carrier support

import {
  AuthToken,
  CarrierCode,
  LabelRequest,
  LabelResponse,
  OperationType,
  RateRequest,
  RateResponse,
  TrackingRequest,
  TrackingResponse,
} from '../domain/models';

// Auth provider interface — each carrier implements its own auth flow
export interface IAuthProvider {
  getToken(): Promise<AuthToken>;
  invalidateToken(): void;
  isTokenValid(): boolean;
}

// Core carrier interface — defines what operations a carrier supports
export interface ICarrier {
  readonly code: CarrierCode;
  readonly name: string;
  readonly supportedOperations: OperationType[];

  getRates(request: RateRequest): Promise<RateResponse>;

  // Extensibility: future operations follow the same pattern
  purchaseLabel?(request: LabelRequest): Promise<LabelResponse>;
  track?(request: TrackingRequest): Promise<TrackingResponse>;
}

// Carrier factory — creates carrier instances from config
export interface ICarrierFactory {
  create(code: CarrierCode): ICarrier;
  supports(code: CarrierCode): boolean;
}

// Carrier registration entry
export interface CarrierRegistration {
  code: CarrierCode;
  name: string;
  factory: () => ICarrier;
  supportedOperations: OperationType[];
}

// Request/response mapper — translates between domain and carrier-specific types
export interface IRequestMapper<TExternalRequest, TExternalResponse, TDomainRequest, TDomainResponse> {
  toExternalRequest(domain: TDomainRequest): TExternalRequest;
  toDomainResponse(external: TExternalResponse): TDomainResponse;
}

// Carrier operation — encapsulates a single API operation
export interface ICarrierOperation<TRequest, TResponse> {
  readonly operationType: OperationType;
  execute(request: TRequest): Promise<TResponse>;
}

// Rate operation contract
export type IRateOperation = ICarrierOperation<RateRequest, RateResponse>;

// Label operation contract
export type ILabelOperation = ICarrierOperation<LabelRequest, LabelResponse>;

// Tracking operation contract
export type ITrackingOperation = ICarrierOperation<TrackingRequest, TrackingResponse>;
