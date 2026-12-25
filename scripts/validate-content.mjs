#!/usr/bin/env node
/**
 * 콘텐츠팩(src/data/content.json, src/data/content.en.json) 검증 스크립트.
 * 빌드 전(prebuild)에 실행되어, 규칙을 어긴 콘텐츠는 빌드되지 않는다.
 */
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CONTENT_DIR = path.resolve(__dirname, '../src/data');

const AXES = ['morning', 'planner', 'together'];
const TYPE_CODES = ['MPS', 'MPT', 'MIS', 'MIT', 'EPS', 'EPT', 'EIS', 'EIT'];
const QUESTION_IDS = ['q1', 'q2', 'q3', 'q4', 'q5', 'q6', 'q7', 'q8', 'q9'];

const BANNED_WORDS_KO = [
  '바보',
  '멍청',
  '천재',
  '문제아',
  '열등',
  '우월',
  '꼴찌',
  '1등',
  '일등',
  '최고',
  '최악',
  '남자답',
  '여자답',
  '남학생은',
  '여학생은',
  '남자는',
  '여자는',
  '공주',
  '왕자',
  '게으',
  '산만',
  '우등생',
  '노력이 부족',
  '열정이 부족',
  '진단',
  '치료',
  '장애',
  '적성',
];

const BANNED_WORDS_EN = [
  'stupid',
  'idiot',
  'dumb',
  'genius',
  'loser',
  'inferior',
  'superior',
  'boys are',
  'girls are',
  'lazy',
  'distracted',
  'disorder',
  'therapy',
  'treatment',
  'disability',
  'aptitude',
  'diagnose',
];

// 언어별 검증 규칙. 새 언어를 추가할 때는 content.<locale>.json과 함께 이 표에 규칙을 더한다.
const LANGUAGE_RULES = {
  ko: {
    label: '한국어',
    file: 'content.json',
    sentenceEnding: /(요|다)[.!]?$/,
    bannedWords: BANNED_WORDS_KO,
    disclaimerKeyword: /진단/,
    axisLabelMax: 6,
    length: {
      question: [12, 45],
      easyText: [8, 45],
      name: [2, 16],
      alias: [10, 45],
      description: [30, 200],
      strengths: [8, 60],
      watchOuts: [8, 65],
      tips: [10, 65],
      todayExperiment: [10, 60],
      togetherTip: [10, 65],
      disclaimer: [10, 120],
    },
  },
  en: {
    label: 'English',
    file: 'content.en.json',
    sentenceEnding: /[.!?]["')]?$/,
    bannedWords: BANNED_WORDS_EN,
    disclaimerKeyword: /diagnosis/i,
    axisLabelMax: 14,
    length: {
      question: [12, 90],
      easyText: [8, 90],
      name: [2, 32],
      alias: [10, 90],
      description: [30, 360],
      strengths: [8, 120],
      watchOuts: [8, 130],
      tips: [10, 130],
      todayExperiment: [10, 130],
      togetherTip: [10, 130],
      disclaimer: [10, 220],
    },
  },
};

const isRecord = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
const len = (value) => [...String(value ?? '').trim()].length;

function hasBannedWord(value, bannedWords) {
  const compact = value.replace(/\s+/g, ' ');
  const lower = compact.toLowerCase();
  return bannedWords.find((word) => compact.includes(word) || lower.includes(word.toLowerCase()));
}

function validate(pack, rules) {
  const errors = [];
  const lengths = rules.length;

  const checkText = (where, value, min, max, { allowBanned = false } = {}) => {
    if (typeof value !== 'string' || value.trim() === '') {
      errors.push(`${where}: 비어 있지 않은 문자열이어야 합니다.`);
      return;
    }
    const length = len(value);
    if (length < min || length > max) {
      errors.push(`${where}: 길이 ${min}~${max}자여야 합니다. (현재 ${length}자)`);
    }
    if (/[\r\n]/.test(value)) errors.push(`${where}: 줄바꿈을 넣을 수 없습니다.`);
    if (!allowBanned) {
      const banned = hasBannedWord(value, rules.bannedWords);
      if (banned) errors.push(`${where}: 금칙어 "${banned}"가 포함되어 있습니다.`);
    }
  };

  if (!isRecord(pack)) return ['콘텐츠팩은 객체여야 합니다.'];

  if (typeof pack.version !== 'number' || !Number.isInteger(pack.version) || pack.version < 1) {
    errors.push('version: 1 이상의 정수여야 합니다.');
  }
  checkText('disclaimer', pack.disclaimer, lengths.disclaimer[0], lengths.disclaimer[1], {
    allowBanned: true,
  });
  if (typeof pack.disclaimer === 'string' && !rules.disclaimerKeyword.test(pack.disclaimer)) {
    errors.push('disclaimer: "진단 아님" 안내 문구를 포함해야 합니다.');
  }

  const chars = {};
  if (!isRecord(pack.axes)) {
    errors.push('axes: 세 축의 정의가 필요합니다.');
  } else {
    for (const axis of AXES) {
      const meta = pack.axes[axis];
      if (!isRecord(meta)) {
        errors.push(`axes.${axis}: 정의가 없습니다.`);
        continue;
      }
      for (const key of ['highLabel', 'lowLabel']) {
        if (typeof meta[key] !== 'string' || !meta[key].trim())
          errors.push(`axes.${axis}.${key}: 라벨이 필요합니다.`);
        else if (len(meta[key]) > rules.axisLabelMax)
          errors.push(`axes.${axis}.${key}: 라벨은 ${rules.axisLabelMax}자 이하여야 합니다.`);
      }
      for (const key of ['highChar', 'lowChar']) {
        if (typeof meta[key] !== 'string' || !/^[A-Z]$/.test(meta[key])) {
          errors.push(`axes.${axis}.${key}: 알파벳 대문자 한 글자여야 합니다.`);
        }
      }
      if (meta.highChar === meta.lowChar) errors.push(`axes.${axis}: 두 코드 문자가 같습니다.`);
      chars[axis] = { high: meta.highChar, low: meta.lowChar };
    }
  }

  const questions = pack.questions;
  if (!Array.isArray(questions)) {
    errors.push('questions: 문항 배열이 필요합니다.');
  } else {
    if (questions.length !== 9) errors.push('questions: 문항은 정확히 9개여야 합니다.');
    const perAxis = Object.fromEntries(AXES.map((axis) => [axis, { positive: 0, reverse: 0 }]));
    const texts = new Set();
    const easyTexts = new Set();
    questions.forEach((question, index) => {
      const where = `questions[${index}]`;
      if (!isRecord(question)) {
        errors.push(`${where}: 객체여야 합니다.`);
        return;
      }
      if (question.id !== QUESTION_IDS[index])
        errors.push(`${where}.id: "${QUESTION_IDS[index]}"여야 합니다.`);
      if (!AXES.includes(question.axis)) errors.push(`${where}.axis: 알 수 없는 축입니다.`);
      if (!['positive', 'reverse'].includes(question.direction))
        errors.push(`${where}.direction: positive/reverse여야 합니다.`);
      checkText(`${where}.text`, question.text, lengths.question[0], lengths.question[1]);
      const normalized =
        typeof question.text === 'string' ? question.text.replace(/\s+/g, ' ').trim() : '';
      if (typeof question.text === 'string') {
        if (texts.has(normalized)) errors.push(`${where}.text: 문항이 중복되었습니다.`);
        texts.add(normalized);
        if (/[?？]$/.test(normalized)) errors.push(`${where}.text: 평서문으로 써 주세요.`);
      }
      // 쉬운 말 문항: 원문과 다른 더 쉬운 평서문이어야 한다.
      checkText(`${where}.easyText`, question.easyText, lengths.easyText[0], lengths.easyText[1]);
      if (typeof question.easyText === 'string') {
        const normalizedEasy = question.easyText.replace(/\s+/g, ' ').trim();
        if (normalizedEasy === normalized) {
          errors.push(`${where}.easyText: 원문과 다른 쉬운 말로 써 주세요.`);
        }
        if (easyTexts.has(normalizedEasy)) {
          errors.push(`${where}.easyText: 쉬운 말 문항이 중복되었습니다.`);
        }
        easyTexts.add(normalizedEasy);
        if (/[?？]$/.test(normalizedEasy)) errors.push(`${where}.easyText: 평서문으로 써 주세요.`);
        if (!rules.sentenceEnding.test(normalizedEasy)) {
          errors.push(`${where}.easyText: 맺음말로 끝내 주세요.`);
        }
      }
      if (
        perAxis[question.axis] &&
        (question.direction === 'positive' || question.direction === 'reverse')
      ) {
        perAxis[question.axis][question.direction] += 1;
      }
    });
    for (const axis of AXES) {
      if (perAxis[axis].positive !== 2 || perAxis[axis].reverse !== 1) {
        errors.push(
          `questions: ${axis} 축은 정문항 2개, 역문항 1개여야 합니다. (현재 정 ${perAxis[axis].positive}, 역 ${perAxis[axis].reverse})`,
        );
      }
    }
  }

  const types = pack.types;
  if (!Array.isArray(types)) {
    errors.push('types: 유형 배열이 필요합니다.');
  } else {
    if (types.length !== 8) errors.push('types: 유형은 정확히 8개여야 합니다.');
    const seenCodes = new Set();
    const expectedCodes = new Set();
    if (chars.morning && chars.planner && chars.together) {
      for (const m of [chars.morning.high, chars.morning.low]) {
        for (const p of [chars.planner.high, chars.planner.low]) {
          for (const t of [chars.together.high, chars.together.low]) {
            if (m && p && t) expectedCodes.add(`${m}${p}${t}`);
          }
        }
      }
    }
    types.forEach((type, index) => {
      const where = `types[${index}]`;
      if (!isRecord(type)) {
        errors.push(`${where}: 객체여야 합니다.`);
        return;
      }
      if (typeof type.code !== 'string' || !/^[A-Z]{3}$/.test(type.code)) {
        errors.push(`${where}.code: 세 글자 대문자 코드여야 합니다.`);
      } else {
        if (seenCodes.has(type.code))
          errors.push(`${where}.code: 코드가 중복되었습니다. (${type.code})`);
        seenCodes.add(type.code);
        if (expectedCodes.size && !expectedCodes.has(type.code))
          errors.push(`${where}.code: 축 조합으로 만들 수 없는 코드입니다. (${type.code})`);
      }
      checkText(`${where}.name`, type.name, lengths.name[0], lengths.name[1]);
      checkText(`${where}.alias`, type.alias, lengths.alias[0], lengths.alias[1]);
      checkText(
        `${where}.description`,
        type.description,
        lengths.description[0],
        lengths.description[1],
      );
      if (typeof type.description === 'string') {
        const sentences = (type.description.match(/[^.!?]+[.!?]/g) || []).length;
        if (sentences < 2 || sentences > 3)
          errors.push(`${where}.description: 2~3문장이어야 합니다. (현재 ${sentences}문장)`);
      }
      const checkList = (container, baseWhere, key, count, min, max) => {
        if (!Array.isArray(container[key])) {
          errors.push(`${baseWhere}.${key}: 배열이어야 합니다.`);
          return;
        }
        if (container[key].length !== count) {
          errors.push(
            `${baseWhere}.${key}: ${count}개여야 합니다. (현재 ${container[key].length}개)`,
          );
        }
        container[key].forEach((item, itemIndex) => {
          checkText(`${baseWhere}.${key}[${itemIndex}]`, item, min, max);
          if (typeof item === 'string' && !rules.sentenceEnding.test(item.trim())) {
            errors.push(`${baseWhere}.${key}[${itemIndex}]: 맺음말로 끝내 주세요.`);
          }
        });
      };
      checkList(type, where, 'strengths', 3, lengths.strengths[0], lengths.strengths[1]);
      checkList(type, where, 'watchOuts', 2, lengths.watchOuts[0], lengths.watchOuts[1]);
      checkList(type, where, 'tips', 3, lengths.tips[0], lengths.tips[1]);
      checkText(
        `${where}.todayExperiment`,
        type.todayExperiment,
        lengths.todayExperiment[0],
        lengths.todayExperiment[1],
      );
      checkText(
        `${where}.togetherTip`,
        type.togetherTip,
        lengths.togetherTip[0],
        lengths.togetherTip[1],
      );
      if (typeof type.themeColor !== 'string' || !/^[a-z][a-z0-9-]*$/.test(type.themeColor)) {
        errors.push(`${where}.themeColor: CSS 색상 토큰 이름이어야 합니다.`);
      }
      if (!isRecord(type.senior)) {
        errors.push(`${where}.senior: 중·고등 말투 객체가 필요합니다.`);
      } else {
        const seniorWhere = `${where}.senior`;
        checkText(
          `${seniorWhere}.description`,
          type.senior.description,
          lengths.description[0],
          lengths.description[1],
        );
        if (typeof type.senior.description === 'string') {
          const sentences = (type.senior.description.match(/[^.!?]+[.!?]/g) || []).length;
          if (sentences < 2 || sentences > 3) {
            errors.push(
              `${seniorWhere}.description: 2~3문장이어야 합니다. (현재 ${sentences}문장)`,
            );
          }
        }
        checkList(type.senior, seniorWhere, 'tips', 3, lengths.tips[0], lengths.tips[1]);
        checkText(
          `${seniorWhere}.todayExperiment`,
          type.senior.todayExperiment,
          lengths.todayExperiment[0],
          lengths.todayExperiment[1],
        );
        checkText(
          `${seniorWhere}.togetherTip`,
          type.senior.togetherTip,
          lengths.togetherTip[0],
          lengths.togetherTip[1],
        );
      }
    });
    for (const code of TYPE_CODES)
      if (!seenCodes.has(code)) errors.push(`types: 유형 코드 ${code}가 없습니다.`);
    for (const code of expectedCodes)
      if (!seenCodes.has(code)) errors.push(`types: 조합 ${code}에 해당하는 유형이 없습니다.`);
  }

  return errors;
}

async function main() {
  let failed = false;
  for (const [locale, rules] of Object.entries(LANGUAGE_RULES)) {
    const filePath = path.join(CONTENT_DIR, rules.file);
    let pack;
    try {
      pack = JSON.parse(await readFile(filePath, 'utf8'));
    } catch (error) {
      console.error(`[${locale}] 콘텐츠팩을 읽지 못했습니다 (${rules.file}): ${error.message}`);
      failed = true;
      continue;
    }
    const errors = validate(pack, rules);
    if (errors.length > 0) {
      console.error(`[${locale}] 콘텐츠팩 검증 실패 (${errors.length}건, ${rules.file})`);
      for (const error of errors) console.error(` - ${error}`);
      failed = true;
    } else {
      console.log(`[${locale}] 콘텐츠팩 검증 통과: ${rules.label} · 문항 9개 · 유형 8개`);
    }
  }
  if (failed) process.exit(1);
}

main();
