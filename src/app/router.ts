export type RouteName =
  'home' | 'test' | 'result' | 'class' | 'experiments' | 'exam-routine' | 'join';

export interface Route {
  name: RouteName;
  query: URLSearchParams;
  raw: string;
}

const ROUTE_NAMES: RouteName[] = [
  'home',
  'test',
  'result',
  'class',
  'experiments',
  'exam-routine',
  'join',
];

export function parseHash(hash: string): Route {
  const raw = hash.replace(/^#/, '') || '/home';
  const [pathPart, queryPart = ''] = raw.split('?');
  const pathName = pathPart.replace(/^\/+|\/+$/g, '').toLowerCase();
  const name = (ROUTE_NAMES as string[]).includes(pathName) ? (pathName as RouteName) : 'home';
  return { name, query: new URLSearchParams(queryPart), raw };
}

export function currentRoute(): Route {
  return parseHash(window.location.hash);
}

export function navigate(to: string): void {
  const normalized = to.startsWith('#') ? to : `#${to.startsWith('/') ? to : `/${to}`}`;
  if (window.location.hash === normalized) {
    window.dispatchEvent(new HashChangeEvent('hashchange'));
    return;
  }
  window.location.hash = normalized;
}

export function onRouteChange(handler: (route: Route) => void): () => void {
  const listener = () => handler(currentRoute());
  window.addEventListener('hashchange', listener);
  return () => window.removeEventListener('hashchange', listener);
}
