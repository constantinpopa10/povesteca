import { useEffect, useState } from 'preact/hooks';
import { useT } from './store.js';
import {
  ADMIN_UNAUTHORIZED_EVENT, getAdminSession, loginAdmin, logoutAdmin,
} from './admin-auth.js';

export function AdminGate({ children }) {
  const [t] = useT();
  const [status, setStatus] = useState('checking');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    const check = () => getAdminSession().then(session => {
      if (!active) return;
      setStatus(session.passwordRequired === false ? 'ready'
        : !session.configured ? 'unconfigured' : session.authenticated ? 'ready' : 'login');
    }).catch(() => { if (active) setStatus('login'); });
    check();
    const unauthorized = () => { setPassword(''); setError(''); setStatus('login'); };
    window.addEventListener(ADMIN_UNAUTHORIZED_EVENT, unauthorized);
    return () => { active = false; window.removeEventListener(ADMIN_UNAUTHORIZED_EVENT, unauthorized); };
  }, []);

  async function submit(event) {
    event.preventDefault();
    if (busy || !password) return;
    setBusy(true);
    setError('');
    const result = await loginAdmin(password);
    setBusy(false);
    if (result.ok) { setPassword(''); setStatus('ready'); }
    else setError(result.error === 'admin_rate_limit' ? t.adminLoginRateLimit : t.adminInvalidPassword);
  }

  if (status === 'checking') return <main id="main" tabIndex="-1" class="wrap page admin-page"><p role="status">{t.adminCheckingSession}</p></main>;
  if (status === 'unconfigured') return <main id="main" tabIndex="-1" class="wrap page admin-page"><h1>{t.adminTitle}</h1><p role="alert">{t.adminNotConfigured}</p></main>;
  if (status === 'login') return (
    <main id="main" tabIndex="-1" class="wrap page admin-page">
      <header class="page-head"><h1>{t.adminTitle}</h1><p class="lead">{t.adminLoginHint}</p></header>
      <form class="admin-login" onSubmit={submit}>
        <label>
          <strong>{t.adminPassword}</strong>
          <input type="password" value={password} autoComplete="current-password" autoFocus
            onInput={event => setPassword(event.currentTarget.value)} />
        </label>
        {error && <p role="alert">{error}</p>}
        <button type="submit" class="btn primary" disabled={busy || !password}>
          {busy ? t.adminLoggingIn : t.adminLogin}
        </button>
      </form>
    </main>
  );
  return <>
    <div class="admin-session"><button type="button" class="btn ghost small" onClick={async () => {
      await logoutAdmin(); setStatus('login');
    }}>{t.adminLogout}</button></div>
    {children}
  </>;
}
