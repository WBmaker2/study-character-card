#!/usr/bin/env node
/**
 * 빌드 결과 점검:
 * 1) 첫 화면에서 바로 내려받는 HTML·CSS·JS의 gzip 합계가 150KB 이하인지 확인
 * 2) 산출물 index.html에 엄격한 CSP와 외부 요청 URL이 없는지 확인
 */
import { readFile, stat } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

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
  let clean = url.replace(/^\.?\//, '').split('?')[0].split('#')[0];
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
  for (const directive of ["default-src 'self'", "script-src 'self'", "style-src 'self'", "connect-src 'none'"]) {
    if (!decodedHtml.includes(directive)) errors.push(`CSP에 "${directive}" 지시문이 없습니다.`);
  }
  if (/https?:\/\//i.test(html.replace(/xmlns="http:\/\/www\.w3\.org\/[^"]*"/g, ''))) {
    errors.push('index.html에 외부 http(s) URL이 있습니다.');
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
  console.log(`  ${'합계'.padEnd(44)} ${formatKb(total).padStart(8)}  (예산 ${formatKb(BUDGET_BYTES)})`);

  if (total > BUDGET_BYTES) {
    errors.push(`초기 전송량이 예산을 넘었습니다: ${formatKb(total)} > ${formatKb(BUDGET_BYTES)}`);
  }

  // 오프라인 캐시(서비스 워커)와 매니페스트가 생성되었는지 확인
  const requiredFiles = ['sw.js', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png'];
  for (const file of requiredFiles) {
    try {
      await stat(path.join(dist, file));
    } catch {
      errors.push(`필수 산출물이 없습니다: dist/${file}`);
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
