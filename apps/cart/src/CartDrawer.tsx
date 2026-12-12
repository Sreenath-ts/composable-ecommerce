import './app.css';
import { Modal } from '@composable/ui';
import { CartContents } from './CartContents';

export interface CartDrawerProps {
  open: boolean;
  onClose: () => void;
}

// Exposed to the shell so the header cart button opens the same cart without a route change.
export default function CartDrawer({ open, onClose }: CartDrawerProps) {
  return (
    <Modal open={open} title="Your cart" placement="side" onClose={onClose}>
      <CartContents />
    </Modal>
  );
}
