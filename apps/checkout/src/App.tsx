import './app.css';
import { Route, Routes } from 'react-router-dom';
import { CheckoutPage } from './CheckoutPage';
import { OrderResult } from './OrderResult';

// Mounted at /checkout/* in the shell; standalone it sits at the root of its own port.
export default function CheckoutApp() {
  return (
    <Routes>
      <Route index element={<CheckoutPage />} />
      <Route path="orders/:orderId" element={<OrderResult />} />
    </Routes>
  );
}
