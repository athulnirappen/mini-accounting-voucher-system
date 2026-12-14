import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Navigate, useNavigate, useSearchParams } from 'react-router';
import { useSession } from '../../app/useSession.js';
import { Alert, Button, Field } from '../../components/ui.jsx';
import { applyServerErrors } from '../../lib/forms.js';
import { safeNext } from '../../lib/redirect.js';
import { login } from '../../lib/session.js';

// Seeded demo users (also listed in the README)
const DEMO = [
  { label: 'Admin', email: 'admin@demo.test', password: 'Admin@1234' },
  { label: 'Accountant', email: 'accountant@demo.test', password: 'Accountant@1234' },
  { label: 'Clerk', email: 'clerk@demo.test', password: 'Clerk@1234' },
  { label: 'Viewer', email: 'viewer@demo.test', password: 'Viewer@1234' },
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
    <div className="flex min-h-screen items-center justify-center px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-6 text-center">
          <h1 className="text-2xl font-semibold text-slate-900">Mini Accounting</h1>
          <p className="mt-1 text-sm text-slate-500">Sign in to your company</p>
        </div>
        <form onSubmit={onSubmit} noValidate className="card space-y-4 p-6">
          {expired && !banner && (
            <Alert tone="info">Your session ended. Sign in again to continue where you were.</Alert>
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

        <div className="mt-6">
          <p className="mb-2 text-center text-xs font-medium uppercase tracking-wide text-slate-400">
            Demo logins
          </p>
          <div className="grid grid-cols-2 gap-2">
            {DEMO.map((d) => (
              <Button key={d.email} variant="secondary" onClick={() => fillDemo(d)}>
                {d.label}
              </Button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
