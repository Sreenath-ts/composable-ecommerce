import './app.css';
import { CartContents } from './CartContents';

export default function CartApp() {
  return (
    <section
      aria-labelledby="cart-heading"
      className="mx-auto flex w-full max-w-2xl flex-col gap-4"
    >
      <h2 id="cart-heading" className="text-2xl font-bold text-ink">
        Your cart
      </h2>
      <CartContents />
    </section>
  );
}
