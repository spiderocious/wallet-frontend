import { get, post } from '@shared/api/client';
import { EP } from '@shared/constants/endpoints';
import type { KoboWire } from '@shared/money';
import type { User } from '@shared/session/session';

export interface SignupRequest {
  username: string;
  name: string;
  pin: string;
}

export interface LoginRequest {
  username: string;
  pin: string;
}

export interface SessionResponse {
  token: string;
  user: User;
  wallet: { id: string; balance_kobo: KoboWire };
}

export function signup(body: SignupRequest): Promise<SessionResponse> {
  return post<SessionResponse>(EP.signup, body);
}

export function login(body: LoginRequest): Promise<SessionResponse> {
  return post<SessionResponse>(EP.login, body);
}

export function me(): Promise<User> {
  return get<User>(EP.me);
}
