// Configuration management — all values from environment variables

import dotenv from 'dotenv';

dotenv.config();

export interface CarrierConfig {
  clientId: string;
  clientSecret: string;
  baseUrl: string;
  authUrl: string;
  accountNumber?: string;
}

export interface HttpConfig {
  timeoutMs: number;
  maxRetries: number;
}

export interface AppConfig {
  ups: CarrierConfig;
  http: HttpConfig;
  logLevel: string;
  nodeEnv: string;
}

// Centralized config loader — reads from env with sensible defaults
export class ConfigLoader {
  private static instance: AppConfig | null = null;

  static load(): AppConfig {
    if (this.instance) return this.instance;

    this.instance = {
      ups: {
        clientId: this.requireEnv('UPS_CLIENT_ID'),
        clientSecret: this.requireEnv('UPS_CLIENT_SECRET'),
        baseUrl: this.getEnv('UPS_BASE_URL', 'https://onlinetools.ups.com'),
        authUrl: this.getEnv(
          'UPS_AUTH_URL',
          'https://onlinetools.ups.com/security/v1/oauth/token',
        ),
        accountNumber: this.getEnv('UPS_ACCOUNT_NUMBER'),
      },
      http: {
        timeoutMs: this.getEnvNumber('HTTP_TIMEOUT_MS', 10000),
        maxRetries: this.getEnvNumber('HTTP_MAX_RETRIES', 3),
      },
      logLevel: this.getEnv('LOG_LEVEL', 'info'),
      nodeEnv: this.getEnv('NODE_ENV', 'development'),
    };

    return this.instance;
  }

  // Creates config from explicit values — useful for testing
  static fromValues(config: AppConfig): AppConfig {
    this.instance = config;
    return this.instance;
  }

  static reset(): void {
    this.instance = null;
  }

  private static requireEnv(key: string): string {
    const value = process.env[key];
    if (!value) {
      throw new Error(`Missing required environment variable: ${key}`);
    }
    return value;
  }

  private static getEnv(key: string, fallback?: string): string {
    return process.env[key] ?? fallback ?? '';
  }

  private static getEnvNumber(key: string, fallback: number): number {
    const value = process.env[key];
    if (!value) return fallback;
    const parsed = parseInt(value, 10);
    return isNaN(parsed) ? fallback : parsed;
  }
}
