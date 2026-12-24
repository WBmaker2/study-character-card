import type { CardTheme, TypeCode } from '../domain/types';

export interface StampPalette {
  paper: string;
  ink: string;
  accent: string;
  accentSoft: string;
  pop: string;
  cheek: string;
}

export const STAMP_PALETTES: Record<CardTheme, StampPalette> = {
  basic: {
    paper: '#FFFFFF',
    ink: '#14213D',
    accent: '#1F44D6',
    accentSoft: '#E5EBFF',
    pop: '#FFD23F',
    cheek: '#FF8E7A',
  },
  sunset: {
    paper: '#FFF9EA',
    ink: '#3B2113',
    accent: '#B84416',
    accentSoft: '#FFE0A8',
    pop: '#FFB627',
    cheek: '#E8693A',
  },
  forest: {
    paper: '#F8FCF6',
    ink: '#153326',
    accent: '#1E6B49',
    accentSoft: '#CFE6D2',
    pop: '#F4C84A',
    cheek: '#E58A6B',
  },
};

function sunDecor(p: StampPalette): string {
  const rays = Array.from({ length: 8 }, (_, index) => {
    const angle = (Math.PI / 4) * index;
    const x1 = 24 + Math.cos(angle) * 14.5;
    const y1 = 25 + Math.sin(angle) * 14.5;
    const x2 = 24 + Math.cos(angle) * 20;
    const y2 = 25 + Math.sin(angle) * 20;
    return `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}"/>`;
  }).join('');
  return `<g stroke="${p.ink}" stroke-width="2.8" stroke-linecap="round">
    <circle cx="24" cy="25" r="10" fill="${p.pop}"/>
    ${rays}
  </g>`;
}

function moonDecor(p: StampPalette): string {
  return `<g stroke="${p.ink}" stroke-width="2.8" stroke-linejoin="round">
    <path d="M33 11c-8.5 1.5-14 8.2-14 15.5C19 35.7 26.3 42 34 42c3.6 0 7-.5 10-2.2-7.6-1.5-12.4-7-12.4-14.3 0-5.7 2.8-10.5 1.4-14.5Z" fill="${p.pop}"/>
    <path d="m51 14 2.1 4.4 4.4 2.1-4.4 2.1-2.1 4.4-2.1-4.4-4.4-2.1 4.4-2.1Z" fill="${p.paper}" stroke-width="2.2"/>
    <path d="m37 4 .9 1.9 1.9.9-1.9.9-.9 1.9-.9-1.9-1.9-.9 1.9-.9Z" fill="${p.ink}" stroke="none"/>
  </g>`;
}

function sparkle(cx: number, cy: number, size: number, fill: string, stroke: string): string {
  const s = size;
  const s2 = size * 0.34;
  return `<path d="M${cx} ${cy - s} L${cx + s2} ${cy - s2} L${cx + s} ${cy} L${cx + s2} ${cy + s2} L${cx} ${cy + s} L${cx - s2} ${cy + s2} L${cx - s} ${cy} L${cx - s2} ${cy - s2} Z" fill="${fill}" stroke="${stroke}" stroke-width="2.2" stroke-linejoin="round"/>`;
}

/**
 * 3축 조합을 하나의 "공부 친구" 도장으로 그린다.
 * M/E: 해 또는 달 · P/I: 체크리스트 또는 번개 · T/S: 친구 또는 헤드폰
 */
export function characterStampSvg(code: TypeCode, theme: CardTheme): string {
  const p = STAMP_PALETTES[theme];
  const time = code[0];
  const plan = code[1];
  const social = code[2];
  const together = social === 'T';
  const solo = social === 'S';
  const cx = together ? 71 : 80;
  const cy = 76;

  const decor = time === 'M' ? sunDecor(p) : moonDecor(p);
  const topRightSparkle =
    time === 'E' ? '' : sparkle(139, 28, 9, p.paper, p.ink);

  // 헤드폰(혼자형): 머리 뒤로 아치, 귀 옆에 이어컵
  const headphoneBand = solo
    ? `<path d="M${cx - 38} 76 A38 38 0 0 1 ${cx + 38} 76" fill="none" stroke="${p.ink}" stroke-width="5"/>`
    : '';
  const headphoneCups = solo
    ? `<g stroke="${p.ink}" stroke-width="3">
        <rect x="${cx - 48}" y="65" width="17" height="27" rx="8.5" fill="${p.pop}"/>
        <rect x="${cx + 31}" y="65" width="17" height="27" rx="8.5" fill="${p.pop}"/>
      </g>`
    : '';

  // 표정
  const eyes =
    plan === 'I'
      ? `<g fill="${p.ink}">
          <circle cx="${cx - 11}" cy="${cy - 2}" r="4.3"/>
          <circle cx="${cx + 11}" cy="${cy - 2}" r="4.3"/>
          <circle cx="${cx - 9.5}" cy="${cy - 3.8}" r="1.4" fill="${p.paper}"/>
          <circle cx="${cx + 12.5}" cy="${cy - 3.8}" r="1.4" fill="${p.paper}"/>
        </g>`
      : `<g fill="${p.ink}">
          <ellipse cx="${cx - 11}" cy="${cy - 2}" rx="3.4" ry="4.4"/>
          <ellipse cx="${cx + 11}" cy="${cy - 2}" rx="3.4" ry="4.4"/>
          <circle cx="${cx - 12}" cy="${cy - 3.6}" r="1.1" fill="${p.paper}"/>
          <circle cx="${cx + 10}" cy="${cy - 3.6}" r="1.1" fill="${p.paper}"/>
        </g>`;

  const mouth =
    plan === 'I'
      ? `<path d="M${cx - 9} 86 Q${cx} 84 ${cx + 9} 86 Q${cx + 7.5} 97 ${cx} 97 Q${cx - 7.5} 97 ${cx - 9} 86 Z" fill="${p.ink}" stroke="${p.ink}" stroke-width="2.2" stroke-linejoin="round"/>
         <path d="M${cx - 2.8} 93.5 Q${cx} 91.5 ${cx + 2.8} 93.5" fill="none" stroke="${p.cheek}" stroke-width="2.4" stroke-linecap="round"/>`
      : time === 'M'
        ? `<path d="M${cx - 8} 86 Q${cx} 95 ${cx + 8} 86" fill="none" stroke="${p.ink}" stroke-width="3.2" stroke-linecap="round"/>`
        : `<path d="M${cx - 6} 87 Q${cx} 93 ${cx + 6} 87" fill="none" stroke="${p.ink}" stroke-width="3.2" stroke-linecap="round"/>`;

  const cheeks = `<g fill="${p.cheek}" opacity="0.55">
    <circle cx="${cx - 21}" cy="86" r="4.6"/>
    <circle cx="${cx + 21}" cy="86" r="4.6"/>
  </g>`;

  const head = `
    <circle cx="${cx}" cy="${cy}" r="33" fill="${p.paper}" stroke="${p.ink}" stroke-width="3.4"/>
    <path d="M${cx - 4} 45 Q${cx + 1} 33 ${cx + 8} 42" fill="none" stroke="${p.ink}" stroke-width="3.2" stroke-linecap="round"/>
    ${cheeks}
    ${eyes}
    ${mouth}
  `;

  const body = `<rect x="${cx - 27}" y="102" width="54" height="44" rx="21" fill="${p.accent}" stroke="${p.ink}" stroke-width="3.2"/>`;

  // 함께형 친구
  const buddy = together
    ? `<g>
        <circle cx="128" cy="112" r="19" fill="${p.pop}" stroke="${p.ink}" stroke-width="3.2"/>
        <circle cx="121.5" cy="109" r="2.3" fill="${p.ink}"/>
        <circle cx="134.5" cy="109" r="2.3" fill="${p.ink}"/>
        <path d="M122.5 116 Q128 121 133.5 116" fill="none" stroke="${p.ink}" stroke-width="2.8" stroke-linecap="round"/>
        <circle cx="116.5" cy="115" r="2.8" fill="${p.cheek}" opacity="0.6"/>
        <circle cx="139.5" cy="115" r="2.8" fill="${p.cheek}" opacity="0.6"/>
      </g>`
    : '';

  // 계획형: 체크리스트 카드 / 즉흥형: 번개
  const accessory =
    plan === 'P'
      ? `<g transform="rotate(-5 ${cx} 120)">
          <rect x="${cx - 18}" y="103" width="36" height="35" rx="6" fill="${p.paper}" stroke="${p.ink}" stroke-width="2.8"/>
          <path d="M${cx - 11} 114.5 l3 3 5-6" fill="none" stroke="${p.accent}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
          <path d="M${cx - 11} 124 l3 3 5-6" fill="none" stroke="${p.accent}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
          <path d="M${cx} 115.5 h10" stroke="${p.ink}" stroke-width="2.6" stroke-linecap="round"/>
          <path d="M${cx} 125 h10" stroke="${p.ink}" stroke-width="2.6" stroke-linecap="round"/>
          <path d="M${cx - 4} 132 h14" stroke="${p.ink}" stroke-width="2.6" stroke-linecap="round" opacity="0.45"/>
        </g>`
      : `<g>
          <path d="M${cx + 5} 98 L${cx - 12} 121 H${cx - 2} L${cx - 7} 144 L${cx + 15} 115 H${cx + 4} Z" fill="${p.pop}" stroke="${p.ink}" stroke-width="2.9" stroke-linejoin="round"/>
          <path d="M${cx + 1} 108 l-5 7" stroke="${p.ink}" stroke-width="2" stroke-linecap="round" opacity="0.4"/>
        </g>`;

  const extraSparkles = together
    ? sparkle(143, 62, 6.5, p.pop, p.ink)
    : solo
      ? sparkle(29, 139, 6.5, p.pop, p.ink)
      : '';

  return `<svg class="stamp-svg" viewBox="0 0 160 160" aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg">
    ${decor}
    ${topRightSparkle}
    ${headphoneBand}
    ${body}
    ${buddy}
    ${head}
    ${headphoneCups}
    ${accessory}
    ${extraSparkles}
  </svg>`;
}

export function stampBadgeHtml(code: TypeCode, theme: CardTheme, extraClass = ''): string {
  return `<span class="stamp-badge ${extraClass}" data-theme="${theme}">${characterStampSvg(code, theme)}</span>`;
}
