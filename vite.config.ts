import { readFileSync } from 'node:fs';
import { defineConfig, loadEnv, type Plugin } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as {
  version: string;
};

/**
 * CSP connect-src.
 * 기본 빌드는 네트워크 요청 0건(connect-src 'none')이다.
 * VITE_SUPABASE_URL을 설정한 빌드에서만 그 https origin 하나를 허용한다.
 */
export function connectSrcFor(supabaseUrl: string | undefined): string {
  const raw = (supabaseUrl ?? '').trim();
  if (!raw) return "'none'";
  try {
    const url = new URL(raw);
    if (url.protocol !== 'https:') return "'none'";
    return `'self' ${url.origin}`;
  } catch {
    return "'none'";
  }
}

export function buildProductionCsp(supabaseUrl?: string): string {
  return [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self'",
    "img-src 'self' data: blob:",
    "font-src 'self'",
    `connect-src ${connectSrcFor(supabaseUrl)}`,
    "worker-src 'self'",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join('; ');
}

function normalizeBase(value: string): string {
  if (!value || value === '/') return '/';
  const withLeading = value.startsWith('/') ? value : `/${value}`;
  return withLeading.endsWith('/') ? withLeading : `${withLeading}/`;
}

function productionCspPlugin(supabaseUrl?: string): Plugin {
  const csp = buildProductionCsp(supabaseUrl);
  return {
    name: 'study-character-card-production-csp',
    apply: 'build',
    transformIndexHtml: {
      order: 'pre',
      handler() {
        return [
          {
            tag: 'meta',
            attrs: {
              'http-equiv': 'Content-Security-Policy',
              content: csp,
            },
            injectTo: 'head-prepend',
          },
        ];
      },
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  const supabaseUrl = env.VITE_SUPABASE_URL || process.env.VITE_SUPABASE_URL || '';

  return {
    base: normalizeBase(process.env.BASE_PATH ?? '/'),
    define: {
      __APP_VERSION__: JSON.stringify(pkg.version),
    },
    plugins: [
      productionCspPlugin(supabaseUrl),
      VitePWA({
        // 새 서비스 워커가 준비되면 사용자에게 알리고, '새로고침'을 누를 때만 활성화한다.
        // (자동으로 바꾸면 열려 있던 페이지가 사라진 지연 로딩 청크를 요청할 수 있음)
        registerType: 'prompt',
        injectRegister: null,
        manifest: false,
        includeAssets: [
          'favicon.svg',
          'manifest.webmanifest',
          'icons/icon-192.png',
          'icons/icon-512.png',
          'icons/icon-maskable-512.png',
          'icons/apple-touch-icon.png',
        ],
        workbox: {
          globPatterns: ['**/*.{js,css,html,svg,png,ico,webmanifest}'],
          // 공유 미리보기용 OG 이미지는 오프라인 캐시에 넣지 않는다. (첫 방문 전송량 절약)
          globIgnores: ['og-image.png'],
          navigateFallback: 'index.html',
          cleanupOutdatedCaches: true,
          clientsClaim: true,
          skipWaiting: false,
        },
        devOptions: {
          enabled: false,
        },
      }),
    ],
    build: {
      target: 'es2022',
      cssCodeSplit: false,
    },
    server: {
      port: 5173,
    },
    preview: {
      port: 4173,
    },
  };
});
