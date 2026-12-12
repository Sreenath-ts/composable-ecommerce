import '../../../packages/ui/src/styles/shell.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import { useCartStore } from '@composable/cart-store';
import { StandaloneFrame } from '@composable/ui';

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error('Missing #root element in index.html');
}

// The shell's layout starts the cart store; standalone, this remote must start it itself.
void useCartStore.getState().init();

createRoot(rootElement).render(
  <StrictMode>
    <BrowserRouter>
      <StandaloneFrame>
        <App />
      </StandaloneFrame>
    </BrowserRouter>
  </StrictMode>,
);
