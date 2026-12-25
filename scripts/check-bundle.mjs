#!/usr/bin/env node
/**
 * 빌드 결과 점검:
 * 1) 첫 화면에서 바로 내려받는 HTML·CSS·JS의 gzip 합계가 150KB 이하인지 확인
 * 2) 산출물 index.html에 엄격한 CSP와 외부 요청 URL이 없는지 확인
 */
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dist = path.resolve(__dirname, '../dist');
const BUDGET_BYTES = 150 * 1024;

function normalizeBase(value) {
  if (!value || value === '/') return '/';
  const withLeading = value.startsWith('/') ? value : `/${value}`;
  return withLeading.endsWith('/') ? withLeading : `${withLeading}/`;
}

const base = normalizeBase(process.env.BASE_PATH ?? '/');

/** 배포 하위 경로(BASE_PATH)가 붙은 자산 URL을 dist 기준 상대 경로로 바꾼다. */
function toLocalPath(url) {
  let clean = url
    .replace(/^\.?\//, '')
    .split('?')[0]
    .split('#')[0];
  const baseWithoutLeading = base.replace(/^\//, '');
  if (baseWithoutLeading && clean.startsWith(baseWithoutLeading)) {
    clean = clean.slice(baseWithoutLeading.length);
  }
  return path.join(dist, clean);
}

async function gzipSize(filePath) {
  const buffer = await readFile(filePath);
  return gzipSync(buffer, { level: 9 }).length;
}

function formatKb(bytes) {
  return `${(bytes / 1024).toFixed(1)}KB`;
}

async function main() {
  let html;
  try {
    html = await readFile(path.join(dist, 'index.html'), 'utf8');
  } catch {
    console.error('dist/index.html이 없습니다. 먼저 npm run build를 실행해 주세요.');
    process.exit(1);
  }

  const errors = [];

  if (!/http-equiv="Content-Security-Policy"/i.test(html)) {
    errors.push('빌드된 index.html에 Content-Security-Policy 메타 태그가 없습니다.');
  }
  const decodedHtml = html.replace(/&#39;/g, "'").replace(/&quot;/g, '"');
  for (const directive of ["default-src 'self'", "script-src 'self'", "style-src 'self'"]) {
    if (!decodedHtml.includes(directive)) errors.push(`CSP에 "${directive}" 지시문이 없습니다.`);
  }
  // 기본 빌드는 connect-src 'none'(네트워크 요청 0건).
  // 실시간 방을 설정한 빌드(VITE_SUPABASE_URL)만 'self' + https Supabase origin 하나를 허용한다.
  const connectNone = decodedHtml.includes("connect-src 'none'");
  const connectScoped = /connect-src 'self' https:\/\/[a-z0-9.-]+/.test(decodedHtml);
  if (!connectNone && !connectScoped) {
    errors.push("CSP connect-src가 'none'이거나 'self'와 https Supabase origin만 허용해야 합니다.");
  }
  if (connectNone) console.log("네트워크 모드: 기본(connect-src 'none', 요청 0건)");
  else console.log('네트워크 모드: 실시간 방 설정됨(connect-src 제한 허용)');
  // OG/Twitter 메타 태그와 canonical은 운영 주소를 절대 URL로 적으므로 검사에서 제외하고,
  // 실제로 브라우저가 불러오는 자원(src/href)에 외부 URL이 없는지 확인한다.
  const resourceHtml = html
    .replace(/<meta\b[^>]*>/gi, '')
    .replace(/<link[^>]+rel="canonical"[^>]*>/gi, '');
  if (/https?:\/\//i.test(resourceHtml.replace(/xmlns="http:\/\/www\.w3\.org\/[^"]*"/g, ''))) {
    errors.push('index.html의 자원 URL에 외부 http(s) 주소가 있습니다.');
  }

  const urls = [...html.matchAll(/(?:src|href)="([^"]+)"/g)]
    .map((match) => match[1])
    .filter((url) => !/^(https?:|data:|#|mailto:)/.test(url))
    .filter((url) => /\.(?:js|css)$/.test(url.split('?')[0]));

  const initial = ['index.html', ...new Set(urls)];
  let total = 0;
  const rows = [];
  for (const file of initial) {
    const filePath = file === 'index.html' ? path.join(dist, 'index.html') : toLocalPath(file);
    await stat(filePath);
    const size = await gzipSize(filePath);
    total += size;
    rows.push({ file, size });
  }

  console.log('첫 화면 초기 전송량 (gzip):');
  for (const row of rows) console.log(`  ${row.file.padEnd(46)} ${formatKb(row.size).padStart(8)}`);
  console.log(
    `  ${'합계'.padEnd(44)} ${formatKb(total).padStart(8)}  (예산 ${formatKb(BUDGET_BYTES)})`,
  );

  if (total > BUDGET_BYTES) {
    errors.push(`초기 전송량이 예산을 넘었습니다: ${formatKb(total)} > ${formatKb(BUDGET_BYTES)}`);
  }

  // 오프라인 캐시(서비스 워커)와 매니페스트, 공유·검색용 산출물 확인
  const requiredFiles = [
    'sw.js',
    'manifest.webmanifest',
    'og-image.png',
    'app-qr.svg',
    'robots.txt',
    'sitemap.xml',
    'icons/icon-192.png',
    'icons/icon-512.png',
    'icons/icon-maskable-512.png',
  ];
  for (const file of requiredFiles) {
    try {
      await stat(path.join(dist, file));
    } catch {
      errors.push(`필수 산출물이 없습니다: dist/${file}`);
    }
  }

  // PWA 매니페스트 필수 필드·아이콘(192/512/maskable) 확인.
  // (Lighthouse 13에는 PWA 카테고리가 없어 check-bundle에서 설치 요건을 점검한다)
  try {
    const manifest = JSON.parse(await readFile(path.join(dist, 'manifest.webmanifest'), 'utf8'));
    for (const field of ['name', 'short_name', 'start_url', 'display']) {
      if (!manifest[field]) errors.push(`manifest.webmanifest에 ${field} 값이 없습니다.`);
    }
    if (!Array.isArray(manifest.icons)) {
      errors.push('manifest.webmanifest에 icons 배열이 없습니다.');
    } else {
      for (const size of ['192x192', '512x512']) {
        if (!manifest.icons.some((icon) => icon.sizes === size)) {
          errors.push(`manifest.webmanifest에 ${size} 아이콘이 없습니다.`);
        }
      }
      if (!manifest.icons.some((icon) => String(icon.purpose ?? '').includes('maskable'))) {
        errors.push('manifest.webmanifest에 maskable 아이콘이 없습니다.');
      }
    }
  } catch (error) {
    errors.push(`manifest.webmanifest를 읽지 못했습니다: ${error.message}`);
  }
  try {
    const sw = await readFile(path.join(dist, 'sw.js'), 'utf8');
    if (!sw.includes('precache') && !/workbox/i.test(sw)) {
      errors.push('sw.js가 오프라인 캐시(precache/workbox)를 담고 있지 않습니다.');
    }
  } catch {
    // 위 필수 산출물 점검에서 이미 기록됨
  }
  try {
    const ogSize = (await stat(path.join(dist, 'og-image.png'))).size;
    if (ogSize > 300 * 1024)
      errors.push(`og-image.png가 너무 큽니다: ${formatKb(ogSize)} (300KB 이하)`);
  } catch {
    // 위 필수 산출물 점검에서 이미 기록됨
  }
  // OG/Twitter 메타 태그 확인
  for (const property of ['og:title', 'og:image', 'og:description', 'twitter:card']) {
    if (!decodedHtml.includes(`"${property}"`) && !html.includes(property)) {
      errors.push(`index.html에 ${property} 메타 태그가 없습니다.`);
    }
  }

  if (errors.length > 0) {
    console.error('\n점검 실패:');
    for (const error of errors) console.error(` - ${error}`);
    process.exit(1);
  }
  console.log('\n점검 통과: CSP · 초기 전송량 · PWA 산출물');
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
