/* unit-calc 스모크 테스트 — 외부 의존성 없이 `node --test` 로 실행.
 *
 *   cd projects/unit-calc && node --test tests/
 *
 * 대상은 calc.js(순수 계산 모듈)뿐이다. 화면(DOM)은 브라우저에서 확인한다.
 * 기대값은 손계산 상수이며, 근거를 각 케이스 주석에 적었다.
 * (반올림 규칙: 월 환산 시간 = 주 유급시간 × 365 ÷ 7 ÷ 12 반올림,
 *  최저임금 2026년 시간급 10,320원 / 월 환산 209시간 — 고용노동부 고시 제2025-47호)
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const C = require('../calc.js');

const ymd = (y, m, d) => ({ y, m, d });

test('퍼센트: 전체의 X% 와 단위별 표시', () => {
  // 250명의 15% = 37.5명 (금액이 아니므로 소수 둘째 자리까지, 뒤 0은 버림)
  assert.equal(C.calcPartOf(250, 15), 37.5);
  assert.equal(C.formatAmount(C.calcPartOf(250, 15), '명'), '37.5명');
  // 2,500,000원의 10% = 250,000원 (원은 반올림 정수 + 천단위 쉼표)
  assert.equal(C.formatAmount(C.calcPartOf(2500000, 10), '원'), '250,000원');
  // 음수도 천단위 쉼표 유지
  assert.equal(C.formatAmount(-1500, '원'), '-1,500원');
  // 입력값 정리: 쉼표·단위·유니코드 마이너스(−) 허용
  assert.equal(C.parseNumber('1,234,567원'), 1234567);
  assert.equal(C.parseNumber('−5'), -5);
  assert.ok(Number.isNaN(C.parseNumber('')));
});

test('퍼센트: 증감률·할인/할증·비율', () => {
  // 100,000 → 125,000 = +25.0% (formatDecimal 은 소수점 뒤 0 제거)
  assert.equal(C.calcChange(100000, 125000), 25);
  assert.equal(C.formatDecimal(C.calcChange(100000, 125000), 2), '25');
  // 1,000 → 800 = -20%
  assert.equal(C.formatDecimal(C.calcChange(1000, 800), 2), '-20');
  // 이전 값이 0이면 증감률 정의 불가 → NaN (화면은 오류 문구)
  assert.ok(Number.isNaN(C.calcChange(0, 5)));
  // 59,000원 30% 할인 = 41,300원 (차액 17,700원)
  const sale = C.calcSale(59000, 30, 'discount');
  assert.equal(sale.final, 41300);
  assert.equal(sale.diff, 17700);
  assert.equal(C.formatWon(sale.final), '41,300');
  // 같은 조건 할증 = 76,700원
  assert.equal(C.calcSale(59000, 30, 'markup').final, 76700);
  // A는 B의 몇 %: 15 / 50 = 30%, B가 0이면 NaN
  assert.equal(C.calcRatio(15, 50), 30);
  assert.ok(Number.isNaN(C.calcRatio(1, 0)));
});

test('날짜: 존재하지 않는 날짜 거부와 윤년', () => {
  assert.equal(C.parseYMD('2026-02-30'), null); // 2월 30일 없음
  assert.equal(C.parseYMD('2027-02-29'), null); // 평년
  assert.deepEqual(C.parseYMD('2028-02-29'), ymd(2028, 2, 29)); // 윤년
  assert.equal(C.parseYMD('2026-13-01'), null);
  assert.equal(C.parseYMD('2026-1-1'), null); // YYYY-MM-DD 형식만
  assert.deepEqual(C.parseYMD(' 2026-12-18 '), ymd(2026, 12, 18)); // 앞뒤 공백 허용
});

test('날짜: 일수 차이·더하기·요일 (UTC 기준, 시간대 오차 0)', () => {
  // 2026-12-18 + 100일 = 2027-03-28 (12월 13일 + 1월 31 + 2월 28 + 3월 28)
  assert.deepEqual(C.addDays(ymd(2026, 12, 18), 100), ymd(2027, 3, 28));
  assert.equal(C.dayDiff(ymd(2026, 12, 18), ymd(2027, 3, 28)), 100);
  // 연말 경계: 12-31 → 01-01 은 1일
  assert.equal(C.dayDiff(ymd(2026, 12, 31), ymd(2027, 1, 1)), 1);
  // 역방향은 음수
  assert.equal(C.dayDiff(ymd(2027, 3, 28), ymd(2026, 12, 18)), -100);
  // 요일: 2026-12-18 금요일, 2027-03-28 일요일
  assert.equal(C.weekdayOf(ymd(2026, 12, 18)), '금');
  assert.equal(C.weekdayOf(ymd(2027, 3, 28)), '일');
  assert.equal(C.formatKo(ymd(2027, 3, 28)), '2027년 3월 28일 (일)');
});

test('날짜: D-day 표기', () => {
  const today = ymd(2026, 12, 18);
  assert.deepEqual(C.ddayText(ymd(2026, 12, 25), today), { label: 'D-7', sub: '7일 남았습니다' });
  assert.deepEqual(C.ddayText(ymd(2026, 12, 18), today), { label: 'D-Day', sub: '오늘이 목표일입니다' });
  assert.deepEqual(C.ddayText(ymd(2026, 12, 15), today), { label: 'D+3', sub: '3일 지났습니다' });
});

test('급여: 주휴시간 법정 상한 8시간 (48h → 8h, 40h → 8h, 10h → 0)', () => {
  // 주휴시간 = 주 소정 ÷ 5, 단 법정 상한 8시간: 48h 여도 9.6h 가 아니라 8h
  const w48 = C.salaryConfig(48, 8, true);
  assert.equal(w48.holidayHours, 8);
  assert.equal(w48.paidWeekly, 56);
  assert.equal(w48.monthHours, 243); // 56 × 365 ÷ 7 ÷ 12 = 243.33 → 243
  // 40h → 8h (48h 유급), 월 209시간 (48 × 365 ÷ 7 ÷ 12 = 208.57 → 209)
  const w40 = C.salaryConfig(40, 8, true);
  assert.equal(w40.holidayHours, 8);
  assert.equal(w40.paidWeekly, 48);
  assert.equal(w40.monthHours, 209);
  // 15시간 미만은 이 계산에서 주휴 0 (실제 발생 여부는 4주 평균·개근 요건으로 판단)
  const w10 = C.salaryConfig(10, 8, true);
  assert.equal(w10.holidayHours, 0);
  assert.equal(w10.paidWeekly, 10);
  assert.equal(w10.monthHours, 43); // 10 × 365 ÷ 7 ÷ 12 = 43.45 → 43
  // 딱 15시간이면 3시간 발생
  assert.equal(C.salaryConfig(15, 8, true).holidayHours, 3);
  // 주휴수당 제외 옵션이면 주휴 0, 40h → 월 174시간
  const off = C.salaryConfig(40, 8, false);
  assert.equal(off.holidayHours, 0);
  assert.equal(off.monthHours, 174);
  // 입력 범위 보정: 68h 상한, 1h 하한, 숫자가 아니면 기본값 40/8
  assert.equal(C.salaryConfig(100, 30, true).weekly, 68);
  assert.equal(C.salaryConfig(0, 0, true).weekly, 1);
  assert.equal(C.salaryConfig('abc', 'xyz', true).weekly, 40);
  assert.equal(C.salaryConfig('abc', 'xyz', true).daily, 8);
});

test('급여: 최저임금 10,320원 환산이 4개 단위에서 서로 맞는다', () => {
  // 2026년 최저임금 시간급 10,320원 · 월 환산 209시간 = 2,156,880원
  const cfg = C.salaryConfig(40, 8, true);
  const b = C.salaryBreakdown(10320, cfg);
  assert.equal(b.hour, 10320);
  assert.equal(b.day, 82560); // 10,320 × 8
  assert.equal(b.week, 495360); // 10,320 × 48
  assert.equal(b.month, 2156880); // 10,320 × 209
  assert.equal(b.year, 25882560); // 2,156,880 × 12
  // 역산: 월급·연봉·주급·일급에서 시간급을 되돌려도 10,320원
  assert.equal(C.hourlyFrom('month', 2156880, cfg), 10320);
  assert.equal(C.hourlyFrom('year', 25882560, cfg), 10320);
  assert.equal(C.hourlyFrom('week', 495360, cfg), 10320);
  assert.equal(C.hourlyFrom('day', 82560, cfg), 10320);
  assert.equal(C.formatWon(b.month), '2,156,880');
});
