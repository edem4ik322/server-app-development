export class DomainError extends Error {
  public readonly code: string;

  constructor(code: string, message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = new.target.name;
    this.code = code;
  }
}

export class ErrNotFound extends DomainError {
  constructor(message = 'not found', options?: ErrorOptions) {
    super('NOT_FOUND', message, options);
  }
}

export class ErrAlreadyExists extends DomainError {
  constructor(message = 'already exists', options?: ErrorOptions) {
    super('ALREADY_EXISTS', message, options);
  }
}

export class ErrConflict extends DomainError {
  constructor(message = 'conflict', options?: ErrorOptions) {
    super('CONFLICT', message, options);
  }
}

export class ErrInvalidInput extends DomainError {
  constructor(message = 'invalid input', options?: ErrorOptions) {
    super('INVALID_INPUT', message, options);
  }
}

export class ErrUnauthorized extends DomainError {
  constructor(message = 'unauthorized', options?: ErrorOptions) {
    super('UNAUTHORIZED', message, options);
  }
}

export class ErrForbidden extends DomainError {
  constructor(message = 'forbidden', options?: ErrorOptions) {
    super('FORBIDDEN', message, options);
  }
}
