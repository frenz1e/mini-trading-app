import type { RouteObject } from 'react-router';

import { AssetDetailPage } from '@/pages/asset-detail';
import { AssetListPage } from '@/pages/asset-list';
import { ErrorPage } from '@/pages/error-page';
import { NotFoundPage } from '@/pages/not-found-page';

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
          // The address assetPath in entities/asset builds: keep in step.
          { path: 'assets/:symbol', Component: AssetDetailPage },
          { path: '*', Component: NotFoundPage },
        ],
      },
    ],
  },
];
