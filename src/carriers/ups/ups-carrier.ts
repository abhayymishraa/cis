// UPS carrier implementation — orchestrates auth, mapping, and API calls

import {
  CarrierCode,
  OperationType,
  RateRequest,
  RateResponse,
} from '../../domain/models';
import {
  CarrierApiError,
  MalformedResponseError,
  ValidationError,
} from '../../domain/errors';
import { HttpClient } from '../../http/http-client';
import { CarrierConfig } from '../../config/config';
import { RateRequestSchema, SchemaValidator } from '../../validation/schemas';
import { ICarrier } from '../interfaces';
import { UpsAuthProvider } from './ups-auth';
import { UpsRateMapper } from './ups-mapper';
import { UpsRateResponse } from './ups-types';

export class UpsCarrier implements ICarrier {
  readonly code = CarrierCode.UPS;
  readonly name = 'United Parcel Service';
  readonly supportedOperations = [OperationType.RATE];

  private readonly auth: UpsAuthProvider;
  private readonly httpClient: HttpClient;
  private readonly rateMapper: UpsRateMapper;
  private readonly config: CarrierConfig;

  constructor(config: CarrierConfig, httpClient?: HttpClient, auth?: UpsAuthProvider) {
    this.config = config;
    this.httpClient = httpClient ?? new HttpClient({
      baseUrl: config.baseUrl,
      timeoutMs: 10000,
      carrier: CarrierCode.UPS,
    });
    this.auth = auth ?? new UpsAuthProvider(config, this.httpClient);
    this.rateMapper = new UpsRateMapper(config.accountNumber);
  }

  async getRates(request: RateRequest): Promise<RateResponse> {
    this.validateRequest(request);

    const token = await this.auth.getToken();
    const externalRequest = this.rateMapper.toExternalRequest(request);

    try {
      const response = await this.httpClient.post<UpsRateResponse>(
        '/api/rating/v2403/Rate',
        externalRequest,
        {
          headers: {
            Authorization: `Bearer ${token.accessToken}`,
            transId: `rate-${Date.now()}`,
            transactionSrc: 'cybership',
          },
        },
      );

      return this.rateMapper.toDomainResponse(response.data);
    } catch (error) {
      // On auth failure, invalidate token and let caller retry
      if (error instanceof CarrierApiError && error.httpStatus === 401) {
        this.auth.invalidateToken();
      }
      throw error;
    }
  }

  private validateRequest(request: RateRequest): void {
    try {
      SchemaValidator.validate(RateRequestSchema, request);
    } catch (error: any) {
      throw new ValidationError({
        message: 'Invalid rate request',
        details: error.validationDetails ?? [{ message: error.message }],
        carrier: CarrierCode.UPS,
      });
    }
  }
}
