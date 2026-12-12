import { useState, type FormEvent, type ReactNode } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useCartStore } from '@composable/cart-store';
import { Button, Card, Input } from '@composable/ui';
import { registerAccount } from './register-api';

const SIGNED_IN_REDIRECT = '/';

export function LoginPage() {
  const navigate = useNavigate();
  const signIn = useCartStore((store) => store.signIn);
  const authError = useCartStore((store) => store.authError);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    await signIn(email, password);
    setPassword('');
    setSubmitting(false);
    if (useCartStore.getState().signedIn === true) {
      navigate(SIGNED_IN_REDIRECT);
    }
  }

  return (
    <AuthCard
      title="Sign in"
      footer={
        <Link to="/register" className="text-brand-700 underline">
          Create an account
        </Link>
      }
    >
      <form onSubmit={(event) => void handleSubmit(event)} className="flex flex-col gap-4">
        <Input
          label="Email"
          type="email"
          autoComplete="username"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          required
        />
        <Input
          label="Password"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          required
        />
        {authError !== null && <FormError message={authError} />}
        <Button type="submit" disabled={submitting}>
          {submitting ? 'Signing in...' : 'Sign in'}
        </Button>
      </form>
    </AuthCard>
  );
}

export function RegisterPage() {
  const navigate = useNavigate();
  const signIn = useCartStore((store) => store.signIn);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await registerAccount(email, password);
      await signIn(email, password);
      setPassword('');
      if (useCartStore.getState().signedIn === true) {
        navigate(SIGNED_IN_REDIRECT);
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not create the account');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthCard
      title="Create an account"
      footer={
        <Link to="/login" className="text-brand-700 underline">
          Already have an account? Sign in
        </Link>
      }
    >
      <form onSubmit={(event) => void handleSubmit(event)} className="flex flex-col gap-4">
        <Input
          label="Email"
          type="email"
          autoComplete="username"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          required
        />
        <Input
          label="Password"
          type="password"
          autoComplete="new-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          required
        />
        {error !== null && <FormError message={error} />}
        <Button type="submit" disabled={submitting}>
          {submitting ? 'Creating account...' : 'Create account'}
        </Button>
      </form>
    </AuthCard>
  );
}

interface AuthCardProps {
  title: string;
  footer: ReactNode;
  children: ReactNode;
}

function AuthCard({ title, footer, children }: AuthCardProps) {
  return (
    <section className="mx-auto w-full max-w-sm">
      <Card className="flex flex-col gap-6 p-6">
        <h1 className="text-2xl font-bold text-ink">{title}</h1>
        {children}
        <p className="text-center text-sm">{footer}</p>
      </Card>
    </section>
  );
}

function FormError({ message }: { message: string }) {
  return (
    <p role="alert" className="rounded-control bg-danger-100 px-3 py-2 text-sm text-danger-800">
      {message}
    </p>
  );
}
