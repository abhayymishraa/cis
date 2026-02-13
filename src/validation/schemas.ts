// Zod validation schemas for all domain models

import { z } from 'zod';
import { Currency, DimensionUnit, WeightUnit } from '../domain/models';

export const AddressSchema = z.object({
  name: z.string().min(1, 'Name is required'),
  street1: z.string().min(1, 'Street address is required'),
  street2: z.string().optional(),
  city: z.string().min(1, 'City is required'),
  state: z.string().min(1, 'State is required'),
  postalCode: z.string().min(1, 'Postal code is required'),
  country: z.string().length(2, 'Country must be 2-letter ISO code'),
  residential: z.boolean().optional(),
});

export const PackageDimensionsSchema = z.object({
  length: z.number().positive('Length must be positive'),
  width: z.number().positive('Width must be positive'),
  height: z.number().positive('Height must be positive'),
  unit: z.nativeEnum(DimensionUnit),
});

export const PackageWeightSchema = z.object({
  value: z.number().positive('Weight must be positive'),
  unit: z.nativeEnum(WeightUnit),
});

export const MonetaryAmountSchema = z.object({
  value: z.number().min(0),
  currency: z.nativeEnum(Currency),
});

export const ShipmentPackageSchema = z.object({
  weight: PackageWeightSchema,
  dimensions: PackageDimensionsSchema,
  description: z.string().optional(),
  insuredValue: MonetaryAmountSchema.optional(),
});

export const RateRequestSchema = z.object({
  origin: AddressSchema,
  destination: AddressSchema,
  packages: z.array(ShipmentPackageSchema).min(1, 'At least one package is required'),
  serviceLevel: z.string().optional(),
  shipDate: z.date().optional(),
  accountNumber: z.string().optional(),
});

export const LabelRequestSchema = z.object({
  origin: AddressSchema,
  destination: AddressSchema,
  packages: z.array(ShipmentPackageSchema).min(1, 'At least one package is required'),
  serviceCode: z.string().min(1, 'Service code is required'),
  labelFormat: z.enum(['PDF', 'PNG', 'ZPL']).optional(),
});

export const TrackingRequestSchema = z.object({
  trackingNumber: z.string().min(1, 'Tracking number is required'),
  carrier: z.string().min(1, 'Carrier is required'),
});

// Validates input and returns typed result or throws ValidationError
export class SchemaValidator {
  static validate<T>(schema: z.ZodSchema<T>, data: unknown): T {
    const result = schema.safeParse(data);

    if (!result.success) {
      const details = result.error.errors.map((err) => ({
        field: err.path.join('.'),
        message: err.message,
        value: undefined,
      }));

      // Import dynamically avoided — we throw a plain object that callers convert
      const error = new Error('Validation failed');
      (error as any).validationDetails = details;
      throw error;
    }

    return result.data;
  }

  static isValid<T>(schema: z.ZodSchema<T>, data: unknown): boolean {
    return schema.safeParse(data).success;
  }
}
