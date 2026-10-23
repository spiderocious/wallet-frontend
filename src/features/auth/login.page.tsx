import { ROUTES } from '@shared/constants/routes';

import { login } from './auth.api';
import { AuthForm, AuthLink } from './auth-form';

export function LoginPage() {
  return (
    <AuthForm
      title="Wallet"
      lead="Sign in on any device. Your balance lives on the server; your queued sends live on this phone."
      submitLabel="Sign in"
      request={({ phone, pin }) => login({ phone, pin })}
      footer={
        <>
          New here? <AuthLink to={ROUTES.signup}>Open a wallet</AuthLink>
        </>
      }
    />
  );
}
