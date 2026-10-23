// Every API path, relative to the versioned base. The client prefixes
// `${API_BASE}` so callers never build URLs by hand.
export const API_BASE = `${import.meta.env.VITE_API_URL ?? ''}/api/v1`;

export const EP = {
  ping: 'ping',
  signup: 'auth/signup',
  login: 'auth/login',
  me: 'auth/me',
  wallet: 'wallet',
  transfers: 'transfers',
  transactions: 'transactions',
  users: 'users',
  events: 'events',
  stage: 'ops/stage',
  telemetry: 'telemetry',
} as const;

/** The probe the sync engine uses to decide "online". Absolute, bypasses the SW. */
export const PROBE_URL = `${API_BASE}/${EP.ping}`;
