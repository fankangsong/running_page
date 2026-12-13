import React from 'react';
import ReactDOM from 'react-dom/client';
import { RouterProvider, createHashRouter } from 'react-router-dom';
import { HelmetProvider } from 'react-helmet-async';
import Index from './pages';
import Tracks from './pages/Tracks';
import RunDetail from './pages/RunDetail';
import WorkoutDetail from './pages/WorkoutDetail';
import Maps from './pages/maps';
import Hiking from './pages/hiking';
import NotFound from './pages/404';
import ReactGA from 'react-ga4';
import {
  GOOGLE_ANALYTICS_TRACKING_ID,
  USE_GOOGLE_ANALYTICS,
} from './utils/const';
import '@/styles/index.scss';
import '@/styles/fonts.css';
import '@/styles/tailwind.css';
import 'material-icons/iconfont/material-icons.css';
import { revealAppAfterFontsReady } from './utils/fontReady';
import { withOptionalGAPageTracking } from './utils/trackRoute';

if (USE_GOOGLE_ANALYTICS) {
  ReactGA.initialize(GOOGLE_ANALYTICS_TRACKING_ID);
}

const routes = createHashRouter([
  {
    path: '/map',
    element: withOptionalGAPageTracking(<Maps />),
  },
  {
    path: '/',
    element: withOptionalGAPageTracking(<Index />),
  },
  {
    path: '/tracks',
    element: withOptionalGAPageTracking(<Tracks />),
  },
  {
    path: '/hiking',
    element: withOptionalGAPageTracking(<Hiking />),
  },
  {
    path: '/run/:runId',
    element: withOptionalGAPageTracking(<RunDetail />),
  },
  {
    path: '/workout/:date',
    element: withOptionalGAPageTracking(<WorkoutDetail />),
  },
  {
    path: '*',
    element: withOptionalGAPageTracking(<NotFound />),
  },
]);

// 先启动字体加载（与 React 挂载并行），字体就绪后再揭示页面，避免换字抖动
revealAppAfterFontsReady();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <HelmetProvider>
      <RouterProvider router={routes} />
    </HelmetProvider>
  </React.StrictMode>
);
