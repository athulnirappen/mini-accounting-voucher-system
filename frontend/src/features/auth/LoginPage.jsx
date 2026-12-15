import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Navigate, useNavigate, useSearchParams } from 'react-router';
import { useSession } from '../../app/useSession.js';
import { Icon, Logo } from '../../components/icons.jsx';
import { Alert, Button, Field } from '../../components/ui.jsx';
import { applyServerErrors } from '../../lib/forms.js';
import { safeNext } from '../../lib/redirect.js';
import { login } from '../../lib/session.js';

// Seeded demo users (also listed in the README)
const DEMO = [
  {
    label: 'Admin',
    note: 'Everything, both branches',
    email: 'admin@demo.test',
    password: 'Admin@1234',
  },
  {
    label: 'Accountant',
    note: 'Full in DXB, read-only in AUH',
    email: 'accountant@demo.test',
    password: 'Accountant@1234',
  },
  {
    label: 'Clerk',
    note: 'Enters vouchers in DXB',
    email: 'clerk@demo.test',
    password: 'Clerk@1234',
  },
  {
    label: 'Viewer',
    note: 'Read-only, both branches',
    email: 'viewer@demo.test',
    password: 'Viewer@1234',
  },
];

const FEATURES = [
  'Every voucher posts balanced debit and credit rows',
  'Gap-free numbers per branch: DXB-SI-2026-00001',
  'A role per branch, and an audit trail of every change',
];

export function LoginPage() {
  const { status, expired } = useSession();
  const [params] = useSearchParams();
  const next = safeNext(params.get('next'));
  const navigate = useNavigate();
  const [banner, setBanner] = useState(null);
  const {
    register,
    handleSubmit,
    setValue,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({ defaultValues: { email: '', password: '' } });

  if (status === 'auth') return <Navigate to={next} replace />;

  const onSubmit = handleSubmit(async (values) => {
    setBanner(null);
    try {
      await login(values);
      navigate(next, { replace: true });
    } catch (err) {
      setBanner(applyServerErrors(err, setError, ['email', 'password']));
    }
  });

  const fillDemo = (d) => {
    setValue('email', d.email, { shouldValidate: true });
    setValue('password', d.password, { shouldValidate: true });
  };

  return (
    <div className="flex min-h-screen">
      <aside className="relative hidden w-[44%] flex-col justify-between overflow-hidden bg-slate-900 p-12 text-white lg:flex">
        <div
          className="pointer-events-none absolute -right-24 -top-24 h-96 w-96 rounded-full bg-teal-500/20 blur-3xl"
          aria-hidden
        />
        <div
          className="pointer-events-none absolute -bottom-32 -left-16 h-96 w-96 rounded-full bg-teal-700/30 blur-3xl"
          aria-hidden
        />
        <div className="relative flex items-center gap-3">
          <Logo />
          <span className="text-lg font-semibold">Mini Accounting</span>
        </div>
        <div className="relative">
          <h2 className="text-3xl font-semibold leading-tight tracking-tight">
            Double-entry accounting
            <br />
            for teams with several branches.
          </h2>
          <ul className="mt-8 space-y-3 text-slate-300">
            {FEATURES.map((f) => (
              <li key={f} className="flex items-start gap-3">
                <span className="mt-0.5 rounded-full bg-teal-500/20 p-1 text-teal-300">
                  <Icon name="shield" className="h-3.5 w-3.5" />
                </span>
                {f}
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-xs text-slate-500">
          Sales, purchases, receipts, payments, journals, credit and debit notes, with live reports.
        </p>
      </aside>

      <main className="flex flex-1 items-center justify-center px-4 py-10">
        <div className="w-full max-w-sm">
          <div className="mb-8">
            <div className="mb-6 flex items-center gap-3 lg:hidden">
              <Logo />
              <span className="text-lg font-semibold text-slate-900">Mini Accounting</span>
            </div>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Sign in</h1>
            <p className="mt-1 text-sm text-slate-500">Welcome back. Sign in to your company.</p>
          </div>
          <form onSubmit={onSubmit} noValidate className="space-y-4">
            {expired && !banner && (
              <Alert tone="info">
                Your session ended. Sign in again to continue where you were.
              </Alert>
            )}
            {banner && <Alert>{banner}</Alert>}
            <Field label="Email" htmlFor="email" error={errors.email?.message}>
              <input
                id="email"
                type="email"
                autoComplete="username"
                autoFocus
                aria-invalid={Boolean(errors.email)}
                aria-describedby={errors.email ? 'email-error' : undefined}
                className={`input ${errors.email ? 'input-error' : ''}`}
                {...register('email', {
                  required: 'Enter your email',
                  pattern: { value: /^\S+@\S+\.\S+$/, message: 'Enter a valid email' },
                })}
              />
            </Field>
            <Field label="Password" htmlFor="password" error={errors.password?.message}>
              <input
                id="password"
                type="password"
                autoComplete="current-password"
                aria-invalid={Boolean(errors.password)}
                aria-describedby={errors.password ? 'password-error' : undefined}
                className={`input ${errors.password ? 'input-error' : ''}`}
                {...register('password', { required: 'Enter your password' })}
              />
            </Field>
            <Button type="submit" busy={isSubmitting} className="w-full">
              Sign in
            </Button>
          </form>

          <div className="mt-8">
            <div className="mb-3 flex items-center gap-3">
              <span className="h-px flex-1 bg-slate-200" />
              <span className="text-xs font-medium uppercase tracking-wide text-slate-400">
                Demo logins
              </span>
              <span className="h-px flex-1 bg-slate-200" />
            </div>
            <div className="grid grid-cols-2 gap-2">
              {DEMO.map((d) => (
                <button
                  key={d.email}
                  type="button"
                  onClick={() => fillDemo(d)}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-left shadow-sm transition-colors hover:border-teal-300 hover:bg-teal-50"
                >
                  <span className="block text-sm font-medium text-slate-900">{d.label}</span>
                  <span className="block text-xs text-slate-500">{d.note}</span>
                </button>
              ))}
            </div>
            <p className="mt-4 text-center text-xs text-slate-400">
              Pick one to fill the form, then Sign in. The first sign-in can take up to a minute
              while the free server wakes up.
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
