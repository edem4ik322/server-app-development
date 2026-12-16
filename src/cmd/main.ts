import express from 'express';
import { AppConfig, loadConfig } from '../internal/config/config';
import { connectDatabase } from '../internal/database/postgres';
import { HealthRepository } from '../internal/repository/health.repository';
import { HealthService } from '../internal/service/health.service';
import { HealthController } from '../internal/controller/health.controller';

async function bootstrap() {
  let config: AppConfig;
  try {
    config = loadConfig();
    console.log('[CONFIG] Environment variables loaded successfully');
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error(`[CONFIG] ${message}`);
    process.exit(1);
  }

  let pool;
  try {
    pool = await connectDatabase(config);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error(`[DATABASE] ${message}`);
    process.exit(1);
  }

  const healthRepository = new HealthRepository(pool);
  const healthService = new HealthService(config, healthRepository);
  const healthController = new HealthController(healthService);

  const app = express();
  app.use(express.json());

  app.get('/api/v1/health', healthController.getHealth);
  app.get('/health', healthController.getHealth);

  const server = app.listen(config.port, () => {
    console.log(`[HTTP] Server starting on port ${config.port}...`);
  });

  const shutdown = async (signal: string) => {
    console.log(`[HTTP] Received ${signal}, shutting down gracefully...`);
    server.close(async () => {
      await pool.end();
      console.log('[DATABASE] Connection pool closed');
      process.exit(0);
    });
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

void bootstrap();
