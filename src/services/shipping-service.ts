// Main service facade — entry point for all shipping operations

import {
  CarrierCode,
  OperationType,
  RateRequest,
  RateResponse,
  RateQuote,
} from '../domain/models';
import { ShippingError, ErrorCode, ValidationError } from '../domain/errors';
import { CarrierRegistry } from '../carriers/registry';
import { ICarrier, CarrierRegistration } from '../carriers/interfaces';
import { UpsCarrier } from '../carriers/ups/ups-carrier';
import { ConfigLoader, AppConfig } from '../config/config';
import { RateRequestSchema, SchemaValidator } from '../validation/schemas';

export interface ShippingServiceOptions {
  config?: AppConfig;
  carriers?: CarrierCode[];
}

export class ShippingService {
  private readonly registry: CarrierRegistry;
  private readonly config: AppConfig;

  constructor(options?: ShippingServiceOptions) {
    this.config = options?.config ?? ConfigLoader.load();
    this.registry = new CarrierRegistry();
    this.registerDefaultCarriers(options?.carriers);
  }

  // Get rates from a specific carrier
  async getRates(carrier: CarrierCode, request: RateRequest): Promise<RateResponse> {
    this.validateRateRequest(request);
    this.ensureOperationSupported(carrier, OperationType.RATE);

    const carrierInstance = this.registry.getCarrier(carrier);
    return carrierInstance.getRates(request);
  }

  // Get rates from all registered carriers that support rating
  async getRatesFromAll(request: RateRequest): Promise<RateResponse[]> {
    this.validateRateRequest(request);

    const rateCarriers = this.registry.getCarriersForOperation(OperationType.RATE);

    if (rateCarriers.length === 0) {
      throw new ShippingError({
        message: 'No carriers registered for rate shopping',
        code: ErrorCode.UNEXPECTED_ERROR,
      });
    }

    const results = await Promise.allSettled(
      rateCarriers.map((code) => this.getRates(code, request)),
    );

    const responses: RateResponse[] = [];
    const errors: ShippingError[] = [];

    for (const result of results) {
      if (result.status === 'fulfilled') {
        responses.push(result.value);
      } else {
        errors.push(result.reason);
      }
    }

    // If all carriers failed, throw the first error
    if (responses.length === 0 && errors.length > 0) {
      throw errors[0];
    }

    return responses;
  }

  // Get cheapest rate across all carriers
  async getCheapestRate(request: RateRequest): Promise<RateQuote | null> {
    const responses = await this.getRatesFromAll(request);
    const allQuotes = responses.flatMap((r) => r.quotes);

    if (allQuotes.length === 0) return null;

    return allQuotes.reduce((cheapest, quote) =>
      quote.totalCharge.value < cheapest.totalCharge.value ? quote : cheapest,
    );
  }

  // Register a custom carrier
  registerCarrier(registration: CarrierRegistration): void {
    this.registry.register(registration);
  }

  // Get list of registered carriers
  getRegisteredCarriers(): CarrierCode[] {
    return this.registry.getRegisteredCarriers();
  }

  // Check if a carrier supports an operation
  supportsOperation(carrier: CarrierCode, operation: OperationType): boolean {
    return this.registry.supportsOperation(carrier, operation);
  }

  private validateRateRequest(request: RateRequest): void {
    try {
      SchemaValidator.validate(RateRequestSchema, request);
    } catch (error: any) {
      throw new ValidationError({
        message: 'Invalid rate request',
        details: error.validationDetails ?? [{ message: error.message }],
      });
    }
  }

  private ensureOperationSupported(carrier: CarrierCode, operation: OperationType): void {
    if (!this.registry.supportsOperation(carrier, operation)) {
      throw new ShippingError({
        message: `Carrier ${carrier} does not support ${operation}`,
        code: ErrorCode.CARRIER_ERROR,
      });
    }
  }

  private registerDefaultCarriers(requestedCarriers?: CarrierCode[]): void {
    const shouldRegister = (code: CarrierCode) =>
      !requestedCarriers || requestedCarriers.includes(code);

    if (shouldRegister(CarrierCode.UPS)) {
      this.registry.register({
        code: CarrierCode.UPS,
        name: 'United Parcel Service',
        factory: () => new UpsCarrier(this.config.ups),
        supportedOperations: [OperationType.RATE],
      });
    }

    // Future carriers register here:
    // if (shouldRegister(CarrierCode.FEDEX)) { ... }
    // if (shouldRegister(CarrierCode.USPS)) { ... }
  }
}
