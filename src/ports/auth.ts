import type { Result } from './result';

export interface Identity {
  userId: string;
  email: string;
}

/** Dos variantes y no un `Error` genérico: es lo que permite al motor decidir entre
 * reintentar y pedir contraseña, sin inspeccionar strings. Ver documento 02 §5.4. */
export type AuthFailure = { kind: 'network' } | { kind: 'invalid'; message: string };

export interface AuthPort {
  signIn(email: string, password: string): Promise<Result<Identity, AuthFailure>>;
  signUp(email: string, password: string): Promise<Result<Identity, AuthFailure>>;
  refresh(): Promise<Result<void, AuthFailure>>;
  requestPasswordReset(email: string): Promise<Result<void, AuthFailure>>;
  changePassword(next: string): Promise<Result<void, AuthFailure>>;
  deleteAccount(): Promise<Result<void, AuthFailure>>;
  signOut(): Promise<void>;
}

/** Identidad persistida localmente: es lo que permite abrir la app sin red.
 * Ver documento 03 §1.7. */
export interface IdentityStore {
  read(): Promise<Identity | null>;
  write(identity: Identity): Promise<void>;
  clear(): Promise<void>;
}
