import { DatabaseError, Pool, PoolClient, QueryResult, QueryResultRow } from 'pg';
import {
  DomainError,
  ErrAlreadyExists,
  ErrConflict,
  ErrInvalidInput,
} from '../../domain/errors';

export interface DBTX {
  query<R extends QueryResultRow = QueryResultRow>(
    text: string,
    values?: unknown[]
  ): Promise<QueryResult<R>>;
}

export function mapPgError(err: unknown): Error {
  if (err instanceof DomainError) {
    return err;
  }

  if (err instanceof DatabaseError || isPgErrorLike(err)) {
    const code = err.code;
    const constraint = err.constraint;
    switch (code) {
      case '23505':
        return new ErrAlreadyExists(
          constraint ? `record already exists (${constraint})` : 'record already exists',
          { cause: err }
        );
      case '23503':
        return new ErrConflict(
          constraint ? `foreign key conflict (${constraint})` : 'foreign key conflict',
          { cause: err }
        );
      case '23514':
      case '22P02':
      case '23502':
        return new ErrInvalidInput(err.message || 'invalid input', { cause: err });
    }
  }

  const message = err instanceof Error ? err.message : String(err);
  return new Error(`database error: ${message}`, { cause: err });
}

function isPgErrorLike(
  err: unknown
): err is { code?: string; constraint?: string; message?: string } {
  return typeof err === 'object' && err !== null && 'code' in err;
}

export async function withTx<T>(
  pool: Pool,
  fn: (tx: PoolClient) => Promise<T>
): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }
}

export function normalizePagination(
  limit: number,
  offset: number
): { limit: number; offset: number } {
  const safeLimit = limit <= 0 || limit > 100 ? 20 : Math.floor(limit);
  const safeOffset = offset < 0 ? 0 : Math.floor(offset);
  return { limit: safeLimit, offset: safeOffset };
}
