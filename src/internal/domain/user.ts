export type UserRole = 'STOREKEEPER' | 'PROCUREMENT_ANALYST' | 'ADMIN';

export interface UserProps {
  id?: string;
  email: string;
  passwordHash: string;
  fullName: string;
  roleId: string;
  roleCode?: UserRole;
  createdAt?: Date;
}

export interface CreateUserInput {
  email: string;
  passwordHash: string;
  fullName: string;
  roleId: string;
}

export interface CreateUserWithRoleInput {
  email: string;
  passwordHash: string;
  fullName: string;
  roleCode: UserRole;
}

export class User {
  public id: string;
  public email: string;
  public passwordHash: string;
  public fullName: string;
  public roleId: string;
  public roleCode?: UserRole;
  public createdAt: Date;

  constructor(props: UserProps) {
    this.id = props.id ?? '';
    this.email = props.email;
    this.passwordHash = props.passwordHash;
    this.fullName = props.fullName;
    this.roleId = props.roleId;
    this.roleCode = props.roleCode;
    this.createdAt = props.createdAt ?? new Date(0);
  }

  toJSON() {
    return {
      id: this.id,
      email: this.email,
      full_name: this.fullName,
      role_id: this.roleId,
      role: this.roleCode,
      created_at: this.createdAt,
    };
  }
}
