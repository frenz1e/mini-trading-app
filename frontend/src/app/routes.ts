import type { RouteObject } from 'react-router';

import { NotFoundPage } from '@/components/not-found-page';
import { AssetDetailPage } from '@/features/asset-detail';
import { AssetListPage } from '@/features/asset-list';

import { ErrorPage } from './error-page';
import { Layout } from './layout';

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
          { index: true, Component: AssetListPage },
          { path: 'assets/:symbol', Component: AssetDetailPage },
          { path: '*', Component: NotFoundPage },
        ],
      },
    ],
  },
];
