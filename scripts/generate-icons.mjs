#!/usr/bin/env node
/**
 * PWA 아이콘과 favicon을 SVG 원본에서 PNG로 만든다.
 * 사용: npm run icons
 */
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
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
  const content = maskable ? `<g transform="translate(51.2 51.2) scale(0.8)">${inner}</g>` : inner;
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

function ogSvg() {
  const serif =
    "'AppleMyungjo','Nanum Myeongjo','Batang','Noto Serif CJK KR','Times New Roman',serif";
  const sans =
    "'Apple SD Gothic Neo','Malgun Gothic','Noto Sans KR','Helvetica Neue',Arial,sans-serif";
  const mono = "'SF Mono','Menlo','Consolas','Courier New',monospace";
  const card = (x, y, rotate, bg, ink, accent, code, name, soft) => {
    const words = name.split(' ');
    const line1 = words.slice(0, 2).join(' ');
    const line2 = words.slice(2).join(' ');
    return `
    <g transform="rotate(${rotate} ${x + 95} ${y + 136})">
      <rect x="${x}" y="${y}" width="190" height="272" rx="24" fill="${bg}" stroke="${INK}" stroke-width="5"/>
      <text x="${x + 18}" y="${y + 38}" font-family="${mono}" font-size="8.5" font-weight="700" letter-spacing="0.5" fill="${ink}" opacity="0.72">STUDY CHARACTER</text>
      <rect x="${x + 112}" y="${y + 22}" width="60" height="60" rx="15" fill="${soft}" stroke="${ink}" stroke-width="4"/>
      <circle cx="${x + 142}" cy="${y + 48}" r="18" fill="${bg}" stroke="${ink}" stroke-width="3.5"/>
      <circle cx="${x + 135}" cy="${y + 45}" r="2.8" fill="${ink}"/>
      <circle cx="${x + 149}" cy="${y + 45}" r="2.8" fill="${ink}"/>
      <path d="M${x + 134} ${y + 55} Q${x + 142} ${y + 63} ${x + 150} ${y + 55}" fill="none" stroke="${ink}" stroke-width="3.5" stroke-linecap="round"/>
      <rect x="${x + 20}" y="${y + 104}" width="52" height="24" rx="7" fill="${accent}"/>
      <text x="${x + 46}" y="${y + 121}" text-anchor="middle" font-family="${mono}" font-size="14" font-weight="700" fill="#ffffff">${code}</text>
      <text x="${x + 20}" y="${y + 170}" font-family="${serif}" font-size="25" font-weight="700" fill="${ink}">${line1}</text>
      ${line2 ? `<text x="${x + 20}" y="${y + 202}" font-family="${serif}" font-size="25" font-weight="700" fill="${ink}">${line2}</text>` : ''}
      <path d="M${x + 20} ${y + 226} H${x + 170}" stroke="${ink}" stroke-width="2" stroke-dasharray="5 6" opacity="0.45"/>
    </g>`;
  };

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 630" width="1200" height="630">
  <defs>
    <pattern id="dots-blue" width="13" height="13" patternUnits="userSpaceOnUse">
      <circle cx="4" cy="4" r="2" fill="${COBALT}"/>
    </pattern>
    <pattern id="dots-coral" width="11" height="11" patternUnits="userSpaceOnUse">
      <circle cx="4" cy="4" r="1.8" fill="${CORAL}"/>
    </pattern>
    <pattern id="bg-dots" width="22" height="22" patternUnits="userSpaceOnUse">
      <circle cx="4" cy="4" r="1.3" fill="${INK}" opacity="0.1"/>
    </pattern>
  </defs>
  <rect width="1200" height="630" fill="#EDE4CF"/>
  <rect width="1200" height="630" fill="url(#bg-dots)"/>
  <circle cx="1090" cy="90" r="185" fill="url(#dots-blue)" opacity="0.38"/>
  <circle cx="95" cy="575" r="150" fill="url(#dots-coral)" opacity="0.3"/>

  <g>
    <rect x="76" y="66" width="168" height="46" rx="12" fill="${SUN}" stroke="${INK}" stroke-width="4" transform="rotate(-2 160 89)"/>
    <text x="160" y="98" text-anchor="middle" font-family="${sans}" font-size="23" font-weight="800" fill="${INK}" transform="rotate(-2 160 89)">9문항 · 약 2분</text>
    <text x="262" y="98" font-family="${mono}" font-size="23" font-weight="700" fill="#3F382B">/ 정답 없음 / 진단 아님</text>

    <text x="72" y="236" font-family="${serif}" font-size="80" font-weight="800" letter-spacing="-3.5" fill="${INK}">공부 캐릭터 카드</text>
    <rect x="72" y="270" width="596" height="22" fill="${SUN}" rx="6" transform="rotate(-0.8 370 281)"/>
    <text x="76" y="352" font-family="${sans}" font-size="35" font-weight="800" letter-spacing="-1.5" fill="${INK}">9문항으로 찾는 나의 공부 습관 캐릭터</text>
    <text x="76" y="408" font-family="${sans}" font-size="25" font-weight="600" fill="#3F382B">아침·저녁 / 계획·즉흥 / 함께·혼자, 세 가지 축으로</text>
    <text x="76" y="444" font-family="${sans}" font-size="25" font-weight="600" fill="#3F382B">나에게 편한 공부 환경을 카드로 만들어 봐요.</text>

    <g font-family="${sans}" font-size="22" font-weight="800">
      <rect x="76" y="486" width="148" height="48" rx="14" fill="${INK}"/>
      <text x="150" y="518" text-anchor="middle" fill="#FFFDF5">아침 · 저녁</text>
      <rect x="238" y="486" width="148" height="48" rx="14" fill="${PAPER}" stroke="${INK}" stroke-width="3"/>
      <text x="312" y="518" text-anchor="middle" fill="${INK}">계획 · 즉흥</text>
      <rect x="400" y="486" width="148" height="48" rx="14" fill="${PAPER}" stroke="${INK}" stroke-width="3"/>
      <text x="474" y="518" text-anchor="middle" fill="${INK}">함께 · 혼자</text>
    </g>
    <text x="76" y="588" font-family="${mono}" font-size="20" font-weight="700" fill="#B8341F">wbmaker2.github.io/study-character-card</text>
  </g>

  ${card(734, 168, -6, '#FFF6DD', '#3A2414', '#C2491A', 'MPT', '햇살 아침 메이트', '#FFE0A8')}
  ${card(946, 142, 6, '#EDF5EC', '#153326', '#1F6A48', 'EIS', '심야 번개 몰입러', '#D5E9D8')}
  <g transform="rotate(5 1062 86)">
    <rect x="992" y="62" width="140" height="48" rx="24" fill="${INK}" stroke="${INK}" stroke-width="4"/>
    <text x="1062" y="94" text-anchor="middle" font-family="${mono}" font-size="19" font-weight="700" fill="#FFFDF5">카드 예시</text>
  </g>
  <g transform="rotate(-12 704 112)">
    <circle cx="704" cy="112" r="17" fill="${CORAL}" stroke="${INK}" stroke-width="5"/>
  </g>
  <path d="m718 430 9 19 19 9 -19 9 -9 19 -9 -19 -19 -9 19 -9Z" fill="${SUN}" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/>
  <path d="m1150 462 6 13 13 6 -13 6 -6 13 -6 -13 -13 -6 13 -6Z" fill="${SUN}" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>
</svg>`;
}

async function main() {
  await mkdir(iconsDir, { recursive: true });
  await writeFile(path.join(publicDir, 'favicon.svg'), favicon, 'utf8');

  const og = Buffer.from(ogSvg(), 'utf8');
  await sharp(og)
    .resize(1200, 630)
    .png({ compressionLevel: 9 })
    .toFile(path.join(publicDir, 'og-image.png'));
  console.log('생성: public/og-image.png (1200×630)');

  const jobs = [
    { file: 'icons/icon-192.png', size: 192, maskable: false },
    { file: 'icons/icon-512.png', size: 512, maskable: false },
    { file: 'icons/icon-maskable-512.png', size: 512, maskable: true },
    { file: 'icons/apple-touch-icon.png', size: 180, maskable: false },
  ];

  for (const job of jobs) {
    const svg = Buffer.from(iconSvg({ maskable: job.maskable }), 'utf8');
    await sharp(svg)
      .resize(job.size, job.size)
      .png({ compressionLevel: 9 })
      .toFile(path.join(publicDir, job.file));
    console.log(`생성: public/${job.file} (${job.size}×${job.size})`);
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
