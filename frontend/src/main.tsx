import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import { App } from '@/app/app';
import { livePrices } from '@/features/live-prices';

// The theme, with the Inter font it imports.
import './index.css';

const root = document.getElementById('root');
if (!root) {
  throw new Error('index.html has no #root element');
}

// The app's one connection opens here, once per page and outside React, so
// StrictMode's second run of effects does not touch it. Keep the connect in
// the entry: since the entry imports the instance, an edit of the instance in
// development reloads the page instead of opening a second connection.
// docs/stages/06-live-prices.md, "In development, an edit of the instance
// reloads the page".
livePrices.connect();

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
