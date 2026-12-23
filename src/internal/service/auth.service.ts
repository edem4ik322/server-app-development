import bcrypt from 'bcryptjs';
import { ErrNotFound, ErrUnauthorized } from '../domain/errors';
import { User } from '../domain/user';
import { UserRepository } from '../repository/repository';
import { JwtProvider } from './jwt.provider';

export interface RegisterInput {
  email: string;
  password: string;
  fullName?: string;
}

export interface LoginInput {
  email: string;
  password: string;
}

export interface AuthResult {
  accessToken: string;
  tokenType: 'Bearer';
  expiresIn: number;
}

export interface AuthService {
  register(input: RegisterInput): Promise<User>;
  login(input: LoginInput): Promise<AuthResult>;
}

const BCRYPT_ROUNDS = 10;

export class DefaultAuthService implements AuthService {
  constructor(
    private readonly users: UserRepository,
    private readonly jwt: JwtProvider
  ) {}

  async register(input: RegisterInput): Promise<User> {
    const email = input.email.trim().toLowerCase();
    const fullName = input.fullName?.trim() || email.split('@')[0];
    const passwordHash = await bcrypt.hash(input.password, BCRYPT_ROUNDS);

    return this.users.createWithRoleCode({
      email,
      passwordHash,
      fullName,
      roleCode: 'STOREKEEPER',
    });
  }

  async login(input: LoginInput): Promise<AuthResult> {
    const email = input.email.trim().toLowerCase();
    let user: User;
    try {
      user = await this.users.getByEmail(email);
    } catch (err) {
      if (err instanceof ErrNotFound) {
        throw new ErrUnauthorized('invalid email or password');
      }
      throw err;
    }

    const matches = await bcrypt.compare(input.password, user.passwordHash);
    if (!matches) {
      throw new ErrUnauthorized('invalid email or password');
    }

    const role = user.roleCode ?? 'STOREKEEPER';
    const accessToken = this.jwt.generateToken(user.id, role);
    return {
      accessToken,
      tokenType: 'Bearer',
      expiresIn: this.jwt.getTtlSeconds(),
    };
  }
}
