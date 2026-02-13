// CLI demo — shows how to use the ShippingService

import {
  ShippingService,
  CarrierCode,
  WeightUnit,
  DimensionUnit,
  RateRequest,
  ShippingError,
} from './index';
import { ConfigLoader } from './config/config';

async function main(): Promise<void> {
  console.log('=== Cybership Carrier Integration Service ===\n');

  // Construct a rate request
  const rateRequest: RateRequest = {
    origin: {
      name: 'Cybership Warehouse',
      street1: '123 Shipping Lane',
      city: 'Atlanta',
      state: 'GA',
      postalCode: '30328',
      country: 'US',
    },
    destination: {
      name: 'John Doe',
      street1: '456 Delivery Ave',
      city: 'New York',
      state: 'NY',
      postalCode: '10001',
      country: 'US',
      residential: true,
    },
    packages: [
      {
        weight: { value: 5.0, unit: WeightUnit.LBS },
        dimensions: { length: 12, width: 8, height: 6, unit: DimensionUnit.IN },
        description: 'Electronics',
      },
    ],
  };

  console.log('Rate Request:');
  console.log(`  From: ${rateRequest.origin.city}, ${rateRequest.origin.state}`);
  console.log(`  To:   ${rateRequest.destination.city}, ${rateRequest.destination.state}`);
  console.log(`  Package: ${rateRequest.packages[0].weight.value} ${rateRequest.packages[0].weight.unit}`);
  console.log();

  try {
    const service = new ShippingService();
    const response = await service.getRates(CarrierCode.UPS, rateRequest);

    console.log(`Found ${response.quotes.length} rate(s):\n`);
    for (const quote of response.quotes) {
      console.log(`  ${quote.serviceName} (${quote.serviceCode})`);
      console.log(`    Price: $${quote.totalCharge.value} ${quote.totalCharge.currency}`);
      if (quote.transitDays) console.log(`    Transit: ${quote.transitDays} business days`);
      console.log(`    Guaranteed: ${quote.guaranteedDelivery ? 'Yes' : 'No'}`);
      console.log();
    }
  } catch (error) {
    if (error instanceof ShippingError) {
      console.error('Shipping Error:', JSON.stringify(error.toJSON(), null, 2));
    } else {
      console.error('Unexpected error:', error);
    }
  }
}

main().catch(console.error);
