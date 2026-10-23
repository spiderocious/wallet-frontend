// Shared frame for sign-up and sign-in: same layout, same inline errors,
// same session hand-off on success.
import { useMutation } from '@tanstack/react-query';
import { Show } from 'meemaw';
import { useState, type FormEvent, type ReactNode } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';

import { useOffline } from '@app/app/app.provider';
import { setConfirmedBalance } from '@features/wallet/wallet.repo';
import { ApiError } from '@shared/api/client';
import { ROUTES } from '@shared/constants/routes';
import { toKobo } from '@shared/money';
import { saveSession, useSession } from '@shared/session/session';
import { Button } from '@ui/button';
import { Field } from '@ui/field';
import { InlineError } from '@ui/inline-error';

import type { SessionResponse } from './auth.api';

interface Props {
  title: string;
  lead: string;
  submitLabel: string;
  /** Sign-up asks for a name; sign-in does not. */
  withName?: boolean;
  request: (input: { name: string; username: string; pin: string }) => Promise<SessionResponse>;
  footer: ReactNode;
}

export function AuthForm({ title, lead, submitLabel, withName = false, request, footer }: Readonly<Props>) {
  const navigate = useNavigate();
  const { db } = useOffline();
  const { session, ready } = useSession();
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [pin, setPin] = useState('');

  const mutation = useMutation({
    mutationFn: request,
    onSuccess: async (res) => {
      await setConfirmedBalance(db, toKobo(res.wallet.balance_kobo));
      await saveSession({ token: res.token, user: res.user, walletId: res.wallet.id });
      navigate(ROUTES.home, { replace: true });
    },
  });

  if (ready && session) return <Navigate to={ROUTES.home} replace />;

  const err = mutation.error instanceof ApiError ? mutation.error : null;
  const fieldError = (n: string) => err?.fieldErrors[n]?.[0];
  const topError = err && Object.keys(err.fieldErrors).length === 0 ? err.message : null;

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    mutation.mutate({ name: name.trim(), username: username.trim().toLowerCase(), pin });
  }

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-lg flex-col justify-center px-6 py-10">
      <div className="mb-8">
        <div className="mb-4 flex size-12 items-center justify-center rounded-[var(--radius-md)] border-2 border-ink bg-brand text-xl font-bold text-white">₦</div>
        <h1 className="text-2xl font-semibold text-ink">{title}</h1>
        <p className="mt-1 text-ink-soft">{lead}</p>
      </div>
      <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
        <Show when={withName}>
          <Field label="Your name" name="name" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} error={fieldError('name')} />
        </Show>
        <Field
          label="Username"
          name="username"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          autoComplete="username"
          value={username}
          onChange={(e) => setUsername(e.target.value.replace(/[^a-zA-Z0-9_]/g, ''))}
          error={fieldError('username')}
          placeholder="tunde_b"
          hint={withName ? 'Letters, numbers and underscores. This is how people send to you.' : undefined}
        />
        <Field
          label="4-digit PIN"
          name="pin"
          type="password"
          inputMode="numeric"
          autoComplete={withName ? 'new-password' : 'current-password'}
          maxLength={4}
          value={pin}
          onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
          error={fieldError('pin')}
        />
        <InlineError message={topError} />
        <Button type="submit" size="lg" loading={mutation.isPending} className="mt-2">
          {submitLabel}
        </Button>
      </form>
      <p className="mt-6 text-center text-sm text-ink-soft">{footer}</p>
    </div>
  );
}

export function AuthLink({ to, children }: Readonly<{ to: string; children: ReactNode }>) {
  return (
    <Link to={to} className="font-medium text-ink underline underline-offset-2 hover:underline">
      {children}
    </Link>
  );
}
