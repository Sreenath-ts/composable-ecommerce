import { Navigate } from 'react-router-dom';
import { useCartStore } from '@composable/cart-store';
import { Button, Card, Skeleton } from '@composable/ui';
import { useAccount } from './use-account';

export function ProfilePage() {
  const signedIn = useCartStore((store) => store.signedIn);
  const signOut = useCartStore((store) => store.signOut);
  const account = useAccount();

  if (signedIn === false) {
    return <Navigate to="/login" replace />;
  }

  return (
    <section className="mx-auto flex w-full max-w-sm flex-col gap-4">
      <h1 className="text-2xl font-bold text-ink">Your profile</h1>
      <Card className="flex flex-col gap-4 p-6">
        {account === null ? (
          <Skeleton className="h-16 w-full" />
        ) : (
          <dl className="flex flex-col gap-3 text-sm">
            <div>
              <dt className="text-muted">Email</dt>
              <dd className="font-semibold text-ink break-all">{account.email}</dd>
            </div>
            <div>
              <dt className="text-muted">Role</dt>
              <dd className="font-semibold text-ink capitalize">{account.role}</dd>
            </div>
          </dl>
        )}
        <Button variant="danger" onClick={() => void signOut()}>
          Sign out
        </Button>
      </Card>
    </section>
  );
}
