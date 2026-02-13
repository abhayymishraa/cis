// HTTP client wrapper with timeout, retry, and error normalization

import axios, {
  AxiosInstance,
  AxiosRequestConfig,
  AxiosResponse,
  AxiosError,
} from 'axios';
import { CarrierCode } from '../domain/models';
import {
  NetworkError,
  CarrierApiError,
  ErrorCode,
} from '../domain/errors';

export interface HttpRequestOptions {
  headers?: Record<string, string>;
  params?: Record<string, string>;
  timeoutMs?: number;
}

export interface HttpResponse<T = unknown> {
  status: number;
  data: T;
  headers: Record<string, string>;
}

export class HttpClient {
  private readonly client: AxiosInstance;
  private readonly carrier: CarrierCode;

  constructor(params: {
    baseUrl: string;
    timeoutMs: number;
    carrier: CarrierCode;
    defaultHeaders?: Record<string, string>;
  }) {
    this.carrier = params.carrier;
    this.client = axios.create({
      baseURL: params.baseUrl,
      timeout: params.timeoutMs,
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        ...params.defaultHeaders,
      },
    });
  }

  async post<T>(
    path: string,
    body: unknown,
    options?: HttpRequestOptions,
  ): Promise<HttpResponse<T>> {
    return this.execute<T>({
      method: 'POST',
      url: path,
      data: body,
      ...this.buildConfig(options),
    });
  }

  async get<T>(
    path: string,
    options?: HttpRequestOptions,
  ): Promise<HttpResponse<T>> {
    return this.execute<T>({
      method: 'GET',
      url: path,
      ...this.buildConfig(options),
    });
  }

  // Specialized method for form-encoded requests (OAuth)
  async postForm<T>(
    path: string,
    body: Record<string, string>,
    options?: HttpRequestOptions,
  ): Promise<HttpResponse<T>> {
    const formData = new URLSearchParams(body).toString();
    return this.execute<T>({
      method: 'POST',
      url: path,
      data: formData,
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        ...options?.headers,
      },
      ...(options?.timeoutMs ? { timeout: options.timeoutMs } : {}),
    });
  }

  private buildConfig(options?: HttpRequestOptions): AxiosRequestConfig {
    const config: AxiosRequestConfig = {};
    if (options?.headers) config.headers = options.headers;
    if (options?.params) config.params = options.params;
    if (options?.timeoutMs) config.timeout = options.timeoutMs;
    return config;
  }

  private async execute<T>(config: AxiosRequestConfig): Promise<HttpResponse<T>> {
    try {
      const response: AxiosResponse<T> = await this.client.request(config);
      return {
        status: response.status,
        data: response.data,
        headers: response.headers as Record<string, string>,
      };
    } catch (error) {
      throw this.normalizeError(error);
    }
  }

  // Converts axios errors into our structured error types
  private normalizeError(error: unknown): Error {
    if (!axios.isAxiosError(error)) {
      return new NetworkError({
        message: 'Unexpected HTTP error',
        carrier: this.carrier,
        cause: error instanceof Error ? error : undefined,
      });
    }

    const axiosErr = error as AxiosError;

    if (axiosErr.code === 'ECONNABORTED' || axiosErr.code === 'ETIMEDOUT') {
      return new NetworkError({
        message: `Request timed out: ${axiosErr.config?.url}`,
        code: ErrorCode.TIMEOUT,
        carrier: this.carrier,
        cause: axiosErr,
      });
    }

    if (!axiosErr.response) {
      return new NetworkError({
        message: `Network error: ${axiosErr.message}`,
        carrier: this.carrier,
        cause: axiosErr,
      });
    }

    const { status, data } = axiosErr.response;

    // Try to extract error details from carrier response
    const details = this.extractErrorDetails(data);

    return new CarrierApiError({
      message: `Carrier API error (HTTP ${status})`,
      carrier: this.carrier,
      httpStatus: status,
      details,
      rawResponse: data,
      cause: axiosErr,
    });
  }

  private extractErrorDetails(data: unknown): { field?: string; message: string }[] {
    if (!data || typeof data !== 'object') return [];

    const response = data as Record<string, any>;
    const errors: { field?: string; message: string }[] = [];

    // UPS-style error structure
    if (response.response?.errors) {
      for (const err of response.response.errors) {
        errors.push({ message: err.message || err.description || 'Unknown error' });
      }
    }

    if (errors.length === 0 && response.message) {
      errors.push({ message: response.message });
    }

    return errors;
  }
}
