import { Pool } from 'pg';
import { AppConfig } from '../config/config';

const MAX_ATTEMPTS = 10;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function connectDatabase(config: AppConfig): Promise<Pool> {
  let lastError: unknown;

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    const pool = new Pool({
      host: config.dbHost,
      port: config.dbPort,
      user: config.dbUser,
      password: config.dbPassword,
      database: config.dbName,
      max: config.dbMaxConns,
      idleTimeoutMillis: 300000,
      connectionTimeoutMillis: 3000,
    });

    pool.on('error', (err) => {
      console.error(`[DATABASE] Pool client error: ${err.message}`);
    });

    try {
      await pool.query('SELECT 1');
      console.log(
        `[DATABASE] Successfully connected to PostgreSQL at ${config.dbHost}:${config.dbPort}`
      );
      return pool;
    } catch (err) {
      lastError = err;
      await pool.end().catch(() => undefined);

      const waitMs = attempt * 1000;
      const message = err instanceof Error ? err.message : String(err);
      console.warn(
        `[DATABASE] attempt ${attempt}/${MAX_ATTEMPTS} failed: ${message}; retry in ${attempt}s`
      );
      await sleep(waitMs);
    }
  }

  const finalMessage = lastError instanceof Error ? lastError.message : String(lastError);
  throw new Error(`database is unavailable after ${MAX_ATTEMPTS} attempts: ${finalMessage}`);
}

