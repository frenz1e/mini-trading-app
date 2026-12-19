import type { RouteObject } from 'react-router';

import { StockDetailPage } from '@/features/stock-detail';
import { StockListPage } from '@/features/stock-list';

import { ErrorPage } from './error-page';
import { Layout } from './layout';
import { NotFoundPage } from './not-found-page';

// The app's addresses, declared once: the app runs them in a browser router,
// the tests in a memory router. None starts with /api: the dev proxy sends
// those to the backend.
export const routes: RouteObject[] = [
  {
    Component: Layout,
    children: [
      {
        // Under the layout, so the header stays when a page throws.
        ErrorBoundary: ErrorPage,
        children: [
          { index: true, Component: StockListPage },
          { path: 'stocks/:symbol', Component: StockDetailPage },
          { path: '*', Component: NotFoundPage },
        ],
      },
    ],
  },
];
