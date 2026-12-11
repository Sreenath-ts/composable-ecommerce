import { useState, type FormEvent } from 'react';
import { useCartStore } from '@composable/cart-store';

// Sign-in lives in the shell so every remote sees the same session. Passwords stay in this form's state only.
export function SessionControls() {
  const signedIn = useCartStore((store) => store.signedIn);
  const authError = useCartStore((store) => store.authError);
  const signIn = useCartStore((store) => store.signIn);
  const signOut = useCartStore((store) => store.signOut);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  if (signedIn === null) {
    return null;
  }

  if (signedIn) {
    return (
      <div>
        <button type="button" onClick={() => void signOut()}>
          Sign out
        </button>
      </div>
    );
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void signIn(email, password).then(() => setPassword(''));
  }

  return (
    <form onSubmit={handleSubmit}>
      <label>
        Email
        <input
          type="email"
          autoComplete="username"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />
      </label>
      <label>
        Password
        <input
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />
      </label>
      <button type="submit">Sign in</button>
      {authError !== null && <p role="alert">{authError}</p>}
    </form>
  );
}
