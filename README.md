# Cybership Carrier Integration Service

A TypeScript service that wraps shipping carrier APIs (starting with UPS) to provide rate quotes. Built to be extended with more carriers (FedEx, USPS, DHL) and more operations (labels, tracking) without changing existing code.

## How It Works

The service sits between your application and carrier APIs. You send a simple rate request with origin, destination, and package info. The service handles authentication, builds the carrier-specific API request, parses the response, and returns clean, normalized rate quotes. Your code never touches raw UPS payloads.

## Project Structure

```
src/
├── config/          Loads settings from environment variables
├── domain/
│   ├── models.ts    Shared types (Address, Package, RateQuote, etc.)
│   └── errors.ts    Error classes for different failure types
├── validation/      Zod schemas that check input before any API call
├── http/            HTTP client that wraps axios and normalizes errors
├── carriers/
│   ├── interfaces.ts  Contracts that every carrier must follow
│   ├── registry.ts    Keeps track of available carriers
│   └── ups/           UPS-specific code
│       ├── ups-auth.ts    Gets and caches OAuth tokens
│       ├── ups-carrier.ts Main UPS class that ties it all together
│       ├── ups-mapper.ts  Converts between our types and UPS API types
│       └── ups-types.ts   TypeScript types matching UPS API shapes
├── services/
│   └── shipping-service.ts  The main class your code talks to
└── index.ts         Everything exported from one place
```

## Design Decisions

**Each carrier is its own module.** UPS lives in `src/carriers/ups/`. To add FedEx, you create `src/carriers/fedex/` with its own auth, mapper, and types. Nothing in the UPS folder changes.

**Your code never sees carrier-specific types.** Domain models like `RateRequest` and `RateQuote` are shared across all carriers. Each carrier has a mapper class that handles the translation to/from its own API format.

**Errors tell you what went wrong and what to do.** Every error has a code, a message, and a `retryable` flag. A timeout is retryable. A validation error is not. A 429 rate limit is retryable. A 400 bad request is not.

**Tokens are managed automatically.** The auth provider gets a token, caches it, and refreshes it 60 seconds before it expires. If a request gets a 401, the token is thrown away and a fresh one is fetched next time.

**Input is validated before any network call.** Zod schemas check every field (address, package weight, dimensions) so bad requests fail fast with clear messages instead of making a round trip to UPS.

## Setup

```bash
npm install

cp .env.example .env
# Edit .env with your UPS credentials
```

## Running Tests

```bash
# Run all 53 tests
npm test

# Watch mode for development
npm run test:watch

# Generate coverage report
npm run test:coverage
```

All tests use stubbed HTTP responses based on actual UPS API payloads. No live API calls are made.

## Usage

```typescript
import {
  ShippingService,
  CarrierCode,
  WeightUnit,
  DimensionUnit,
} from 'cybership-carrier-service';

const service = new ShippingService();

const response = await service.getRates(CarrierCode.UPS, {
  origin: {
    name: 'Warehouse',
    street1: '123 Shipping Lane',
    city: 'Atlanta',
    state: 'GA',
    postalCode: '30328',
    country: 'US',
  },
  destination: {
    name: 'Customer',
    street1: '456 Delivery Ave',
    city: 'New York',
    state: 'NY',
    postalCode: '10001',
    country: 'US',
  },
  packages: [{
    weight: { value: 5.0, unit: WeightUnit.LBS },
    dimensions: { length: 12, width: 8, height: 6, unit: DimensionUnit.IN },
  }],
});

// Each quote has: carrier, serviceName, totalCharge, transitDays, etc.
console.log(response.quotes);

// Or get the cheapest rate across all registered carriers
const cheapest = await service.getCheapestRate(request);
```

## What the Tests Cover

The test suite has 53 tests across 4 files:

- **Auth lifecycle** - Token acquisition, caching, reuse, refresh on expiry, invalidation, and error cases
- **Request building** - Verifies our domain models map correctly to UPS API format (addresses, packages, service codes, insurance)
- **Response parsing** - Verifies UPS responses are correctly parsed into our normalized types (single service, multiple services, negotiated rates, warnings)
- **Error handling** - HTTP 400, 403, 429, 500, 503, timeouts, connection failures, malformed JSON, null responses
- **Service facade** - Carrier registration, multi-carrier rate shopping, cheapest rate, custom carrier plug-in
- **Validation** - Missing fields, empty packages, zero weight, invalid country codes

## Adding a New Carrier

1. Create `src/carriers/fedex/` with these files:
   - `fedex-types.ts` - Types matching the FedEx API
   - `fedex-auth.ts` - FedEx auth flow (implements `IAuthProvider`)
   - `fedex-mapper.ts` - Translates between domain types and FedEx types (implements `IRequestMapper`)
   - `fedex-carrier.ts` - Main FedEx class (implements `ICarrier`)

2. Register it in `ShippingService.registerDefaultCarriers()`:
   ```typescript
   if (shouldRegister(CarrierCode.FEDEX)) {
     this.registry.register({
       code: CarrierCode.FEDEX,
       name: 'FedEx',
       factory: () => new FedExCarrier(this.config.fedex),
       supportedOperations: [OperationType.RATE],
     });
   }
   ```

3. Existing UPS code, domain models, and tests stay unchanged.

## Adding a New Operation (e.g. Label Purchase)

1. Add the method to the `ICarrier` interface (already stubbed for `purchaseLabel` and `track`)
2. Implement it in the carrier class
3. Create a mapper for the new operation's request/response types
4. The `OperationType` enum and registry already support it

## What I Would Improve With More Time

- **Retry with backoff** - The HTTP client does not retry failed requests. Adding exponential backoff with jitter would help with transient failures.
- **Request logging** - Structured logs with correlation IDs for tracing requests through the system.
- **Rate caching** - Cache responses for identical requests to reduce API calls.
- **Circuit breaker** - Stop calling a carrier API that keeps failing, try again after a cooldown.
- **Label and tracking** - The domain models are ready. Implementation would follow the same mapper pattern used for rating.
- **Observability** - OpenTelemetry tracing to see how long each carrier call takes.

## Environment Variables

| Variable | Description | Default |
|----------|-------------|---------|
| `UPS_CLIENT_ID` | UPS OAuth client ID | Required |
| `UPS_CLIENT_SECRET` | UPS OAuth client secret | Required |
| `UPS_BASE_URL` | UPS API base URL | `https://onlinetools.ups.com` |
| `UPS_AUTH_URL` | UPS OAuth token endpoint | `https://onlinetools.ups.com/security/v1/oauth/token` |
| `UPS_ACCOUNT_NUMBER` | UPS account number | Optional |
| `HTTP_TIMEOUT_MS` | Request timeout in milliseconds | `10000` |
| `HTTP_MAX_RETRIES` | Max retry attempts | `3` |
| `LOG_LEVEL` | Log level | `info` |
| `NODE_ENV` | Environment name | `development` |
