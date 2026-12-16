export interface UserProps {
  id?: string;
  email: string;
  passwordHash: string;
  fullName: string;
  roleId: string;
  createdAt?: Date;
}

export interface CreateUserInput {
  email: string;
  passwordHash: string;
  fullName: string;
  roleId: string;
}

export class User {
  public id: string;
  public email: string;
  public passwordHash: string;
  public fullName: string;
  public roleId: string;
  public createdAt: Date;

  constructor(props: UserProps) {
    this.id = props.id ?? '';
    this.email = props.email;
    this.passwordHash = props.passwordHash;
    this.fullName = props.fullName;
    this.roleId = props.roleId;
    this.createdAt = props.createdAt ?? new Date(0);
  }

  toJSON() {
    return {
      id: this.id,
      email: this.email,
      full_name: this.fullName,
      role_id: this.roleId,
      created_at: this.createdAt,
    };
  }
}
