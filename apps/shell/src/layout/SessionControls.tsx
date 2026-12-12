import { Link } from 'react-router-dom';
import { useCartStore } from '@composable/cart-store';
import { Button, buttonClasses } from '@composable/ui';
import { useAccount } from '../auth/use-account';

const PROFILE_INITIAL_FALLBACK = '?';

// Sign-in state is shared through the cart store, so every remote sees the same session.
export function SessionControls() {
  const signedIn = useCartStore((store) => store.signedIn);
  const signOut = useCartStore((store) => store.signOut);
  const account = useAccount();

  if (signedIn === null) {
    return null;
  }

  if (signedIn) {
    return (
      <div className="flex items-center gap-2">
        <Link
          to="/profile"
          aria-label="Your profile"
          className="flex size-11 items-center justify-center rounded-full bg-brand-50 font-semibold text-brand-700 outline-offset-2 focus-visible:outline-2 focus-visible:outline-focus"
        >
          {account?.email.charAt(0).toUpperCase() ?? PROFILE_INITIAL_FALLBACK}
        </Link>
        <Button variant="ghost" onClick={() => void signOut()}>
          Sign out
        </Button>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2">
      <Link to="/login" className={buttonClasses('ghost')}>
        Sign in
      </Link>
      <Link to="/register" className={buttonClasses('primary')}>
        Register
      </Link>
    </div>
  );
}
