import { ROUTES } from '@shared/constants/routes';

import { signup } from './auth.api';
import { AuthForm, AuthLink } from './auth-form';

export function SignupPage() {
  return (
    <AuthForm
      title="Open a wallet"
      lead="Every new wallet starts with ₦5,000 to play with."
      submitLabel="Create wallet"
      withName
      request={({ name, username, pin }) => signup({ name, username, pin })}
      footer={
        <>
          Already have one? <AuthLink to={ROUTES.login}>Sign in</AuthLink>
        </>
      }
    />
  );
}
