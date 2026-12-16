import { Pool } from 'pg';

export interface IHealthRepository {
  checkConnection(): Promise<boolean>;
}

export class HealthRepository implements IHealthRepository {
  private pool: Pool;

  constructor(pool: Pool) {
    this.pool = pool;
  }

  async checkConnection(): Promise<boolean> {
    let timer: NodeJS.Timeout | undefined;
    try {
      const timeoutPromise = new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('Database ping timeout')), 2000);
      });

      await Promise.race([this.pool.query('SELECT 1'), timeoutPromise]);
      return true;
    } catch {
      return false;
    } finally {
      if (timer) {
        clearTimeout(timer);
      }
    }
  }
}
