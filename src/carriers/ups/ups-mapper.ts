// Maps between domain models and UPS API request/response formats

import {
  Address,
  CarrierCode,
  Currency,
  DimensionUnit,
  RateQuote,
  RateRequest,
  RateResponse,
  WeightUnit,
} from '../../domain/models';
import { MalformedResponseError } from '../../domain/errors';
import { IRequestMapper } from '../interfaces';
import {
  UpsAddress,
  UpsPackage,
  UpsRateRequest,
  UpsRateResponse,
  UpsRatedShipment,
  UPS_SERVICE_CODES,
} from './ups-types';

export class UpsRateMapper
  implements IRequestMapper<UpsRateRequest, UpsRateResponse, RateRequest, RateResponse>
{
  private readonly accountNumber?: string;

  constructor(accountNumber?: string) {
    this.accountNumber = accountNumber;
  }

  // Converts domain RateRequest to UPS API format
  toExternalRequest(domain: RateRequest): UpsRateRequest {
    return {
      RateRequest: {
        Request: {
          SubVersion: '1801',
          TransactionReference: {
            CustomerContext: `rate-${Date.now()}`,
          },
        },
        Shipment: {
          Shipper: {
            Name: domain.origin.name,
            ShipperNumber: domain.accountNumber ?? this.accountNumber,
            Address: this.mapAddress(domain.origin),
          },
          ShipTo: {
            Name: domain.destination.name,
            Address: this.mapAddress(domain.destination),
          },
          ShipFrom: {
            Name: domain.origin.name,
            Address: this.mapAddress(domain.origin),
          },
          Service: domain.serviceLevel
            ? { Code: domain.serviceLevel }
            : undefined,
          Package: domain.packages.map((pkg) => this.mapPackage(pkg)),
          ShipmentRatingOptions: {
            NegotiatedRatesIndicator: this.accountNumber ? '1' : undefined,
          },
        },
      },
    };
  }

  // Converts UPS API response to domain RateResponse
  toDomainResponse(external: UpsRateResponse): RateResponse {
    try {
      const ratedShipments = this.normalizeRatedShipments(
        external.RateResponse.RatedShipment,
      );

      const quotes = ratedShipments.map((shipment) =>
        this.mapRatedShipment(shipment),
      );

      return {
        quotes,
        requestedAt: new Date(),
        respondedAt: new Date(),
        carrier: CarrierCode.UPS,
      };
    } catch (error) {
      if (error instanceof MalformedResponseError) throw error;

      throw new MalformedResponseError({
        message: 'Failed to parse UPS rate response',
        carrier: CarrierCode.UPS,
        cause: error instanceof Error ? error : undefined,
      });
    }
  }

  private mapAddress(address: Address): UpsAddress {
    const lines = [address.street1];
    if (address.street2) lines.push(address.street2);

    return {
      AddressLine: lines,
      City: address.city,
      StateProvinceCode: address.state,
      PostalCode: address.postalCode,
      CountryCode: address.country,
      ResidentialAddressIndicator: address.residential ? 'Y' : undefined,
    };
  }

  private mapPackage(pkg: {
    weight: { value: number; unit: WeightUnit };
    dimensions: { length: number; width: number; height: number; unit: DimensionUnit };
    insuredValue?: { value: number; currency: Currency };
  }): UpsPackage {
    const upsPackage: UpsPackage = {
      PackagingType: { Code: '02', Description: 'Customer Supplied Package' },
      Dimensions: {
        UnitOfMeasurement: {
          Code: pkg.dimensions.unit === DimensionUnit.IN ? 'IN' : 'CM',
        },
        Length: pkg.dimensions.length.toString(),
        Width: pkg.dimensions.width.toString(),
        Height: pkg.dimensions.height.toString(),
      },
      PackageWeight: {
        UnitOfMeasurement: {
          Code: pkg.weight.unit === WeightUnit.LBS ? 'LBS' : 'KGS',
        },
        Weight: pkg.weight.value.toString(),
      },
    };

    if (pkg.insuredValue) {
      upsPackage.PackageServiceOptions = {
        DeclaredValue: {
          CurrencyCode: pkg.insuredValue.currency,
          MonetaryValue: pkg.insuredValue.value.toString(),
        },
      };
    }

    return upsPackage;
  }

  // UPS returns single object or array — normalize to array
  private normalizeRatedShipments(
    shipments: UpsRatedShipment | UpsRatedShipment[],
  ): UpsRatedShipment[] {
    return Array.isArray(shipments) ? shipments : [shipments];
  }

  private mapRatedShipment(shipment: UpsRatedShipment): RateQuote {
    const serviceCode = shipment.Service.Code;
    const charges = shipment.NegotiatedRateCharges?.TotalCharge ?? shipment.TotalCharges;

    const quote: RateQuote = {
      carrier: CarrierCode.UPS,
      serviceCode,
      serviceName: UPS_SERVICE_CODES[serviceCode] ?? `UPS Service ${serviceCode}`,
      totalCharge: {
        value: parseFloat(charges.MonetaryValue),
        currency: (charges.CurrencyCode as Currency) || Currency.USD,
      },
      guaranteedDelivery: !!shipment.GuaranteedDelivery,
    };

    if (shipment.GuaranteedDelivery?.BusinessDaysInTransit) {
      quote.transitDays = parseInt(shipment.GuaranteedDelivery.BusinessDaysInTransit, 10);
    }

    if (shipment.TimeInTransit?.ServiceSummary?.EstimatedArrival?.Arrival?.Date) {
      const dateStr = shipment.TimeInTransit.ServiceSummary.EstimatedArrival.Arrival.Date;
      quote.deliveryDate = new Date(
        `${dateStr.slice(0, 4)}-${dateStr.slice(4, 6)}-${dateStr.slice(6, 8)}`,
      );
    }

    // Collect warnings from alerts
    if (shipment.RatedShipmentAlert?.length) {
      quote.warnings = shipment.RatedShipmentAlert.map((a) => a.Description);
    }

    return quote;
  }
}
