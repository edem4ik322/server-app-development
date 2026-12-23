import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });

export interface AppConfig {
  appName: string;
  appEnv: string;
  appVersion: string;
  port: number;
  dbHost: string;
  dbPort: number;
  dbUser: string;
  dbPassword: string;
  dbName: string;
  dbMaxConns: number;
  jwtSecret: string;
  jwtTtlSeconds: number;
}

function getEnv(key: string, fallback: string): string {
  const value = process.env[key];
  return value !== undefined && value.trim() !== '' ? value.trim() : fallback;
}

function parsePositiveInt(key: string, rawValue: string): number {
  const parsed = Number(rawValue);
  if (!Number.isInteger(parsed) || parsed < 1) {
    throw new Error(`${key} must be a positive integer`);
  }
  return parsed;
}

export function loadConfig(): AppConfig {
  const requiredKeys = [
    'DB_HOST',
    'DB_USER',
    'DB_PASSWORD',
    'DB_NAME',
    'JWT_SECRET',
  ] as const;

  for (const key of requiredKeys) {
    const value = process.env[key];
    if (!value || value.trim() === '') {
      throw new Error(`required environment variable ${key} is not set`);
    }
  }

  return {
    appName: getEnv('APP_NAME', 'WMS Inventory Management API'),
    appEnv: getEnv('APP_ENV', 'development'),
    appVersion: getEnv('APP_VERSION', '1.0.0'),
    port: parsePositiveInt('HTTP_PORT', getEnv('HTTP_PORT', '8080')),
    dbHost: process.env.DB_HOST!.trim(),
    dbPort: parsePositiveInt('DB_PORT', getEnv('DB_PORT', '5432')),
    dbUser: process.env.DB_USER!.trim(),
    dbPassword: process.env.DB_PASSWORD!.trim(),
    dbName: process.env.DB_NAME!.trim(),
    dbMaxConns: parsePositiveInt('DB_MAX_CONNS', getEnv('DB_MAX_CONNS', '10')),
    jwtSecret: process.env.JWT_SECRET!.trim(),
    jwtTtlSeconds: parsePositiveInt('JWT_TTL', getEnv('JWT_TTL', '3600')),
  };
}
