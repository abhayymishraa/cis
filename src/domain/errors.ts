// Structured error hierarchy for the shipping service

import { CarrierCode } from './models';

export enum ErrorCode {
  // Auth errors
  AUTH_FAILED = 'AUTH_FAILED',
  TOKEN_EXPIRED = 'TOKEN_EXPIRED',
  INVALID_CREDENTIALS = 'INVALID_CREDENTIALS',

  // Validation errors
  VALIDATION_ERROR = 'VALIDATION_ERROR',
  INVALID_ADDRESS = 'INVALID_ADDRESS',
  INVALID_PACKAGE = 'INVALID_PACKAGE',

  // Network errors
  NETWORK_ERROR = 'NETWORK_ERROR',
  TIMEOUT = 'TIMEOUT',
  CONNECTION_REFUSED = 'CONNECTION_REFUSED',

  // Carrier API errors
  CARRIER_ERROR = 'CARRIER_ERROR',
  RATE_NOT_AVAILABLE = 'RATE_NOT_AVAILABLE',
  SERVICE_UNAVAILABLE = 'SERVICE_UNAVAILABLE',
  RATE_LIMIT_EXCEEDED = 'RATE_LIMIT_EXCEEDED',

  // Response errors
  MALFORMED_RESPONSE = 'MALFORMED_RESPONSE',
  UNEXPECTED_ERROR = 'UNEXPECTED_ERROR',
}

export interface ErrorDetail {
  field?: string;
  message: string;
  value?: unknown;
}

// Base error class for all shipping-related errors
export class ShippingError extends Error {
  public readonly code: ErrorCode;
  public readonly carrier?: CarrierCode;
  public readonly httpStatus?: number;
  public readonly details: ErrorDetail[];
  public readonly retryable: boolean;
  public readonly timestamp: Date;

  constructor(params: {
    message: string;
    code: ErrorCode;
    carrier?: CarrierCode;
    httpStatus?: number;
    details?: ErrorDetail[];
    retryable?: boolean;
    cause?: Error;
  }) {
    super(params.message);
    this.name = 'ShippingError';
    this.code = params.code;
    this.carrier = params.carrier;
    this.httpStatus = params.httpStatus;
    this.details = params.details ?? [];
    this.retryable = params.retryable ?? false;
    this.timestamp = new Date();

    if (params.cause) {
      this.cause = params.cause;
    }
  }

  toJSON(): Record<string, unknown> {
    return {
      name: this.name,
      message: this.message,
      code: this.code,
      carrier: this.carrier,
      httpStatus: this.httpStatus,
      details: this.details,
      retryable: this.retryable,
      timestamp: this.timestamp.toISOString(),
    };
  }
}

// Auth-specific errors
export class AuthenticationError extends ShippingError {
  constructor(params: {
    message: string;
    carrier?: CarrierCode;
    httpStatus?: number;
    cause?: Error;
  }) {
    super({
      ...params,
      code: ErrorCode.AUTH_FAILED,
      retryable: false,
    });
    this.name = 'AuthenticationError';
  }
}

// Validation errors with field-level detail
export class ValidationError extends ShippingError {
  constructor(params: {
    message: string;
    details: ErrorDetail[];
    carrier?: CarrierCode;
  }) {
    super({
      ...params,
      code: ErrorCode.VALIDATION_ERROR,
      retryable: false,
    });
    this.name = 'ValidationError';
  }
}

// Network-level errors (timeouts, connection failures)
export class NetworkError extends ShippingError {
  constructor(params: {
    message: string;
    code?: ErrorCode;
    carrier?: CarrierCode;
    cause?: Error;
  }) {
    super({
      message: params.message,
      code: params.code ?? ErrorCode.NETWORK_ERROR,
      carrier: params.carrier,
      retryable: true,
      cause: params.cause,
    });
    this.name = 'NetworkError';
  }
}

// Carrier API returned an error response
export class CarrierApiError extends ShippingError {
  public readonly rawResponse?: unknown;

  constructor(params: {
    message: string;
    carrier: CarrierCode;
    httpStatus: number;
    details?: ErrorDetail[];
    rawResponse?: unknown;
    cause?: Error;
  }) {
    const retryable = params.httpStatus >= 500 || params.httpStatus === 429;
    const code = params.httpStatus === 429
      ? ErrorCode.RATE_LIMIT_EXCEEDED
      : params.httpStatus >= 500
        ? ErrorCode.SERVICE_UNAVAILABLE
        : ErrorCode.CARRIER_ERROR;

    super({
      ...params,
      code,
      retryable,
    });
    this.name = 'CarrierApiError';
    this.rawResponse = params.rawResponse;
  }
}

// Malformed or unexpected response from carrier
export class MalformedResponseError extends ShippingError {
  constructor(params: {
    message: string;
    carrier: CarrierCode;
    cause?: Error;
  }) {
    super({
      ...params,
      code: ErrorCode.MALFORMED_RESPONSE,
      retryable: false,
    });
    this.name = 'MalformedResponseError';
  }
}
