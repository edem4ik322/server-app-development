import { ErrNotFound } from '../../domain/errors';
import { CreateUserInput, User } from '../../domain/user';
import { UserRepository } from '../repository';
import { DBTX, mapPgError, normalizePagination } from './db';

interface UserRow {
  id: string;
  email: string;
  password_hash: string;
  full_name: string;
  role_id: string;
  created_at: Date;
}

function toDomainUser(row: UserRow): User {
  return new User({
    id: row.id,
    email: row.email,
    passwordHash: row.password_hash,
    fullName: row.full_name,
    roleId: row.role_id,
    createdAt: row.created_at,
  });
}

export class PostgresUserRepository implements UserRepository {
  constructor(private readonly db: DBTX) {}

  async create(input: CreateUserInput): Promise<User> {
    const q = `
      INSERT INTO users (email, password_hash, full_name, role_id)
      VALUES ($1, $2, $3, $4)
      RETURNING id, email, password_hash, full_name, role_id, created_at
    `;
    try {
      const res = await this.db.query<UserRow>(q, [
        input.email,
        input.passwordHash,
        input.fullName,
        input.roleId,
      ]);
      return toDomainUser(res.rows[0]);
    } catch (err) {
      throw mapPgError(err);
    }
  }

  async getById(id: string): Promise<User> {
    const q = `
      SELECT id, email, password_hash, full_name, role_id, created_at
      FROM users
      WHERE id = $1
    `;
    try {
      const res = await this.db.query<UserRow>(q, [id]);
      if (res.rows.length === 0) {
        throw new ErrNotFound('user not found');
      }
      return toDomainUser(res.rows[0]);
    } catch (err) {
      throw mapPgError(err);
    }
  }

  async getByEmail(email: string): Promise<User> {
    const q = `
      SELECT id, email, password_hash, full_name, role_id, created_at
      FROM users
      WHERE email = $1
    `;
    try {
      const res = await this.db.query<UserRow>(q, [email]);
      if (res.rows.length === 0) {
        throw new ErrNotFound('user not found');
      }
      return toDomainUser(res.rows[0]);
    } catch (err) {
      throw mapPgError(err);
    }
  }

  async list(limit: number, offset: number): Promise<User[]> {
    const page = normalizePagination(limit, offset);
    const q = `
      SELECT id, email, password_hash, full_name, role_id, created_at
      FROM users
      ORDER BY created_at DESC, id ASC
      LIMIT $1 OFFSET $2
    `;
    try {
      const res = await this.db.query<UserRow>(q, [page.limit, page.offset]);
      return res.rows.map(toDomainUser);
    } catch (err) {
      throw mapPgError(err);
    }
  }

  async delete(id: string): Promise<void> {
    const q = `DELETE FROM users WHERE id = $1`;
    try {
      const res = await this.db.query(q, [id]);
      if ((res.rowCount ?? 0) === 0) {
        throw new ErrNotFound('user not found');
      }
    } catch (err) {
      throw mapPgError(err);
    }
  }
}
