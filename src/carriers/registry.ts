// Carrier registry — manages available carriers and creates instances

import { CarrierCode, OperationType } from '../domain/models';
import { ShippingError, ErrorCode } from '../domain/errors';
import { ICarrier, CarrierRegistration } from './interfaces';

export class CarrierRegistry {
  private readonly carriers = new Map<CarrierCode, CarrierRegistration>();

  register(registration: CarrierRegistration): void {
    if (this.carriers.has(registration.code)) {
      throw new ShippingError({
        message: `Carrier ${registration.code} is already registered`,
        code: ErrorCode.UNEXPECTED_ERROR,
      });
    }
    this.carriers.set(registration.code, registration);
  }

  // Creates a carrier instance by code
  getCarrier(code: CarrierCode): ICarrier {
    const registration = this.carriers.get(code);
    if (!registration) {
      throw new ShippingError({
        message: `Carrier ${code} is not registered`,
        code: ErrorCode.UNEXPECTED_ERROR,
      });
    }
    return registration.factory();
  }

  // Returns all registered carrier codes
  getRegisteredCarriers(): CarrierCode[] {
    return Array.from(this.carriers.keys());
  }

  // Check if a carrier supports a specific operation
  supportsOperation(code: CarrierCode, operation: OperationType): boolean {
    const registration = this.carriers.get(code);
    if (!registration) return false;
    return registration.supportedOperations.includes(operation);
  }

  // Get all carriers that support a specific operation
  getCarriersForOperation(operation: OperationType): CarrierCode[] {
    return Array.from(this.carriers.values())
      .filter((reg) => reg.supportedOperations.includes(operation))
      .map((reg) => reg.code);
  }

  isRegistered(code: CarrierCode): boolean {
    return this.carriers.has(code);
  }

  unregister(code: CarrierCode): void {
    this.carriers.delete(code);
  }

  clear(): void {
    this.carriers.clear();
  }
}
