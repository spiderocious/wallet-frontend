import { ROUTES } from '@shared/constants/routes';

import { login } from './auth.api';
import { AuthForm, AuthLink } from './auth-form';

export function LoginPage() {
  return (
    <AuthForm
      title="Wallet"
      lead="Sign in on any device and pick up where you left off."
      submitLabel="Sign in"
      request={({ username, pin }) => login({ username, pin })}
      footer={
        <>
          New here? <AuthLink to={ROUTES.signup}>Open a wallet</AuthLink>
        </>
      }
    />
  );
}
