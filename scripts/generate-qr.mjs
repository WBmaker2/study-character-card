#!/usr/bin/env node
/**
 * 인쇄물·학급 화면에 넣는 앱 QR 이미지(public/app-qr.svg)를 만든다.
 * 운영 주소가 바뀌면 APP_URL을 고친 뒤 `npm run qr`(또는 npm run icons)로 다시 만든다.
 * 사용: npm run qr
 */
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import QRCode from 'qrcode';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const publicDir = path.resolve(__dirname, '../public');

export const APP_URL = 'https://wbmaker2.github.io/study-character-card/';

async function main() {
  const svg = await QRCode.toString(APP_URL, {
    type: 'svg',
    margin: 1,
    width: 240,
    errorCorrectionLevel: 'M',
  });
  await writeFile(path.join(publicDir, 'app-qr.svg'), svg, 'utf8');
  console.log('생성: public/app-qr.svg');
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
