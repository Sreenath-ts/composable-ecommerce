import './app.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { initAnalytics } from '@composable/analytics-client';
import App from './App';
import { analyticsSettings } from './analytics/analytics-settings';

initAnalytics(analyticsSettings);

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error('Missing #root element in index.html');
}

createRoot(rootElement).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
