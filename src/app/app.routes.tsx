import { Navigate, Outlet, Route, Routes } from 'react-router-dom';

import { LoginPage } from '@features/auth/login.page';
import { SignupPage } from '@features/auth/signup.page';
import { SendPage } from '@features/send/send.page';
import { StagePage } from '@features/stage/stage.page';
import { SyncPage } from '@features/sync-status/sync.page';
import { HomePage } from '@features/wallet/home.page';
import { ROUTES } from '@shared/constants/routes';
import { useSession } from '@shared/session/session';

function RequireSession() {
  const { session, ready } = useSession();
  if (!ready) return null;
  if (!session) return <Navigate to={ROUTES.login} replace />;
  return <Outlet />;
}

export function AppRoutes() {
  return (
    <Routes>
      <Route path={ROUTES.login} element={<LoginPage />} />
      <Route path={ROUTES.signup} element={<SignupPage />} />
      <Route element={<RequireSession />}>
        <Route path={ROUTES.home} element={<HomePage />} />
        <Route path={ROUTES.send} element={<SendPage />} />
        <Route path={ROUTES.sync} element={<SyncPage />} />
        <Route path={ROUTES.stage} element={<StagePage />} />
      </Route>
      <Route path="*" element={<Navigate to={ROUTES.home} replace />} />
    </Routes>
  );
}
