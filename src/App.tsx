import { lazy, Suspense, type ComponentType, type ReactNode } from 'react';
import { createBrowserRouter, Navigate, RouterProvider, useParams } from 'react-router-dom';
import { AppShell, CourseShell } from './components/shell/Shells';
import { RouteError } from './components/shell/RouteError';
import { Home } from './pages/Home';

/**
 * Lazy page loader. If a page file fails to download (for example right after
 * the dev server restarts or the app is updated), reload once to pick up the
 * fresh files instead of showing an error.
 */
function page<T extends Record<string, ComponentType>>(load: () => Promise<T>, name: keyof T) {
  return lazy(async () => {
    try {
      const m = await load();
      sessionStorage.removeItem('racikilmu-reloaded');
      return { default: m[name] };
    } catch (err) {
      if (!sessionStorage.getItem('racikilmu-reloaded')) {
        sessionStorage.setItem('racikilmu-reloaded', '1');
        window.location.reload();
        return { default: (() => null) as ComponentType };
      }
      throw err;
    }
  });
}

const NewCourse = page(() => import('./pages/NewCourse'), 'NewCourse');
const PromptLibrary = page(() => import('./pages/PromptLibrary'), 'PromptLibrary');
const Overview = page(() => import('./pages/course/Overview'), 'Overview');
const Sources = page(() => import('./pages/course/Sources'), 'Sources');
const Blueprint = page(() => import('./pages/course/Blueprint'), 'Blueprint');
const Outline = page(() => import('./pages/course/Outline'), 'Outline');
const Approve = page(() => import('./pages/course/Approve'), 'Approve');
const Content = page(() => import('./pages/course/Content'), 'Content');
const VideoList = page(() => import('./pages/course/Videos'), 'VideoList');
const VideoEditor = page(() => import('./pages/course/video/VideoEditor'), 'VideoEditor');
const Assessment = page(() => import('./pages/course/Assessment'), 'Assessment');
const Deliver = page(() => import('./pages/course/Deliver'), 'Deliver');

/** Unknown page inside a course: go back to that course's overview. */
function CourseFallback() {
  const { courseId = '' } = useParams();
  return <Navigate to={`/c/${courseId}`} replace />;
}

const S = (node: ReactNode) => <Suspense fallback={<div className="route-loading" aria-busy="true" aria-label="Loading page" />}>{node}</Suspense>;

const router = createBrowserRouter([
  {
    element: <AppShell />,
    errorElement: <RouteError />,
    children: [
      { path: '/', element: <Home /> },
      { path: '/new', element: S(<NewCourse />) },
      { path: '/prompts', element: S(<PromptLibrary />) },
      {
        path: '/c/:courseId',
        element: <CourseShell />,
        errorElement: <RouteError inCourse />,
        children: [
          { index: true, element: S(<Overview />) },
          { path: 'sources', element: S(<Sources />) },
          { path: 'blueprint', element: S(<Blueprint />) },
          { path: 'outline', element: S(<Outline />) },
          { path: 'approve', element: S(<Approve />) },
          { path: 'content', element: S(<Content />) },
          { path: 'videos', element: S(<VideoList />) },
          { path: 'videos/:videoId', element: S(<VideoEditor />) },
          { path: 'assessment', element: S(<Assessment />) },
          { path: 'deliver', element: S(<Deliver />) },
          { path: '*', element: <CourseFallback /> },
        ],
      },
      { path: '*', element: <Navigate to="/" replace /> },
    ],
  },
]);

export function App() {
  return <RouterProvider router={router} />;
}
