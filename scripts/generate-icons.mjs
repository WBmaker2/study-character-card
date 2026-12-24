#!/usr/bin/env node
/**
 * PWA 아이콘과 favicon을 SVG 원본에서 PNG로 만든다.
 * 사용: npm run icons
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import sharp from 'sharp';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const publicDir = path.join(root, 'public');
const iconsDir = path.join(publicDir, 'icons');

const PAPER = '#FFFDF5';
const INK = '#14213D';
const COBALT = '#1F44D6';
const SUN = '#FFD23F';
const CORAL = '#FF7A59';

/** 마스커블 아이콘은 가장자리 10%가 잘릴 수 있어 내용을 80% 안전 영역에 둔다. */
function iconSvg({ maskable = false } = {}) {
  const inner = `
    <g transform="rotate(-9 244 306)">
      <rect x="118" y="154" width="236" height="286" rx="36" fill="${SUN}" stroke="${INK}" stroke-width="12"/>
    </g>
    <g transform="rotate(3 270 260)">
      <rect x="164" y="104" width="236" height="296" rx="38" fill="${PAPER}" stroke="${INK}" stroke-width="12"/>
      <path d="M252 106 Q262 76 286 98" fill="none" stroke="${INK}" stroke-width="12" stroke-linecap="round"/>
      <circle cx="282" cy="214" r="58" fill="${SUN}" stroke="${INK}" stroke-width="11"/>
      <circle cx="261" cy="208" r="8" fill="${INK}"/>
      <circle cx="303" cy="208" r="8" fill="${INK}"/>
      <path d="M260 232 Q282 252 304 232" fill="none" stroke="${INK}" stroke-width="11" stroke-linecap="round"/>
      <circle cx="246" cy="228" r="9" fill="${CORAL}" opacity="0.75"/>
      <circle cx="318" cy="228" r="9" fill="${CORAL}" opacity="0.75"/>
      <rect x="216" y="276" width="132" height="90" rx="34" fill="${COBALT}" stroke="${INK}" stroke-width="11"/>
      <g transform="rotate(-5 282 320)">
        <rect x="242" y="292" width="80" height="66" rx="12" fill="${PAPER}" stroke="${INK}" stroke-width="9"/>
        <path d="M256 312 l9 9 15-17" fill="none" stroke="${COBALT}" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="M256 334 l9 9 15-17" fill="none" stroke="${COBALT}" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="M288 316 h22 M288 336 h22" stroke="${INK}" stroke-width="8" stroke-linecap="round"/>
      </g>
    </g>
    <path d="M430 102 l10 22 22 10 -22 10 -10 22 -10 -22 -22 -10 22 -10Z" fill="${SUN}" stroke="${INK}" stroke-width="9" stroke-linejoin="round"/>
    <circle cx="94" cy="420" r="20" fill="${CORAL}" stroke="${INK}" stroke-width="9"/>
  `;
  const content = maskable
    ? `<g transform="translate(51.2 51.2) scale(0.8)">${inner}</g>`
    : inner;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <rect width="512" height="512" fill="${COBALT}"/>
  <circle cx="62" cy="86" r="78" fill="${SUN}" opacity="0.16"/>
  <circle cx="462" cy="452" r="96" fill="${SUN}" opacity="0.14"/>
  ${content}
</svg>`;
}

const favicon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <rect width="64" height="64" rx="14" fill="${COBALT}"/>
  <g transform="rotate(-8 30 34)">
    <rect x="13" y="18" width="28" height="36" rx="5" fill="${SUN}" stroke="${INK}" stroke-width="3"/>
  </g>
  <g transform="rotate(3 34 32)">
    <rect x="20" y="10" width="30" height="40" rx="6" fill="${PAPER}" stroke="${INK}" stroke-width="3"/>
    <circle cx="35" cy="25" r="8" fill="${SUN}" stroke="${INK}" stroke-width="2.4"/>
    <circle cx="32" cy="24" r="1.4" fill="${INK}"/>
    <circle cx="38" cy="24" r="1.4" fill="${INK}"/>
    <path d="M32 28 Q35 31 38 28" fill="none" stroke="${INK}" stroke-width="2" stroke-linecap="round"/>
    <rect x="26" y="36" width="18" height="10" rx="4" fill="${COBALT}"/>
  </g>
</svg>`;

async function main() {
  await mkdir(iconsDir, { recursive: true });
  await writeFile(path.join(publicDir, 'favicon.svg'), favicon, 'utf8');

  const jobs = [
    { file: 'icons/icon-192.png', size: 192, maskable: false },
    { file: 'icons/icon-512.png', size: 512, maskable: false },
    { file: 'icons/icon-maskable-512.png', size: 512, maskable: true },
    { file: 'icons/apple-touch-icon.png', size: 180, maskable: false },
  ];

  for (const job of jobs) {
    const svg = Buffer.from(iconSvg({ maskable: job.maskable }), 'utf8');
    await sharp(svg).resize(job.size, job.size).png({ compressionLevel: 9 }).toFile(path.join(publicDir, job.file));
    console.log(`생성: public/${job.file} (${job.size}×${job.size})`);
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
