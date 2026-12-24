import { readFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as {
  version: string;
};

/**
 * Phase 1은 네트워크 요청 0건인 정적 앱이다.
 * 빌드 결과물에만 엄격한 CSP를 넣는다. (개발 서버는 HMR 때문에 인라인 스타일이 필요)
 */
export const PRODUCTION_CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  "connect-src 'none'",
  "worker-src 'self'",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join('; ');

function normalizeBase(value: string): string {
  if (!value || value === '/') return '/';
  const withLeading = value.startsWith('/') ? value : `/${value}`;
  return withLeading.endsWith('/') ? withLeading : `${withLeading}/`;
}

function productionCspPlugin(): Plugin {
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
              content: PRODUCTION_CSP,
            },
            injectTo: 'head-prepend',
          },
        ];
      },
    },
  };
}

export default defineConfig({
  base: normalizeBase(process.env.BASE_PATH ?? '/'),
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
  },
  plugins: [
    productionCspPlugin(),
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
});
