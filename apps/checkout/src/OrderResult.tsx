import { useParams } from 'react-router-dom';
import { OrderStatus } from './OrderStatus';

export function OrderResult() {
  const { orderId = '' } = useParams();
  return (
    <section
      aria-labelledby="order-heading"
      className="mx-auto flex w-full max-w-md flex-col gap-4"
    >
      <h1 id="order-heading" className="sr-only">
        Order status
      </h1>
      <OrderStatus orderId={orderId} />
    </section>
  );
}
