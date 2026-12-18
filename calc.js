/* 퍼센트 · 날짜 · 급여 계산기 — 순수 계산 모듈 (DOM 의존 0).
   브라우저에서는 <script src="calc.js"> 로 먼저 불러 window.UnitCalcCore 로 쓰고,
   Node 에서는 require('./calc.js') 로 그대로 테스트한다(외부 의존성 없음).
   값·반올림·오차 처리 규칙은 기존 app.js 와 100% 동일하게 옮긴 것이다. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.UnitCalcCore = factory();
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* ---------- 숫자·표시 도우미 ---------- */
  function parseNumber(value) {
    if (value == null) return NaN;
    var cleaned = String(value)
      .replace(/,/g, '')
      .replace(/\s/g, '')
      .replace(/원|%|일|시간/g, '')
      .replace(/−/g, '-');
    if (cleaned === '' || cleaned === '-' || cleaned === '.') return NaN;
    var n = Number(cleaned);
    return isFinite(n) ? n : NaN;
  }

  function groupThousands(value) {
    var text = String(value);
    var negative = text.charAt(0) === '-';
    if (negative) text = text.slice(1);
    text = text.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return negative ? '-' + text : text;
  }

  function formatWon(n) { return groupThousands(Math.round(n)); }

  /* 퍼센트 탭의 값 단위(원·명·개·㎡·없음)에 맞춰 표시합니다. 금액이 아니면 소수 둘째 자리까지 보여 줍니다. */
  function formatAmount(n, unit) {
    if (!isFinite(n)) return '';
    if (unit === '원') return groupThousands(Math.round(n)) + '원';
    var text = groupThousands(String(parseFloat(n.toFixed(2))));
    return text + (unit || '');
  }

  function formatDecimal(n, digits) {
    if (!isFinite(n)) return '';
    var fixed = n.toFixed(digits);
    return fixed.replace(/\.0+$/, '').replace(/(\.\d*?)0+$/, '$1');
  }

  /* ---------- 퍼센트 ---------- */
  function calcPartOf(total, rate) {
    return total * rate / 100;
  }

  function calcChange(from, to) {
    if (from === 0) return NaN;
    return (to - from) / from * 100;
  }

  function calcSale(price, rate, mode) {
    var diff = price * rate / 100;
    var final = mode === 'markup' ? price + diff : price - diff;
    return { diff: Math.abs(diff), final: final };
  }

  function calcRatio(a, b) {
    if (b === 0) return NaN;
    return a / b * 100;
  }

  /* ---------- 날짜 (YYYY-MM-DD를 정수로 나눠 UTC 기준 일수로 계산) ---------- */
  var WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];

  function toDayNumber(ymd) {
    return Math.round(Date.UTC(ymd.y, ymd.m - 1, ymd.d) / 86400000);
  }

  function fromDayNumber(days) {
    var date = new Date(days * 86400000);
    return { y: date.getUTCFullYear(), m: date.getUTCMonth() + 1, d: date.getUTCDate() };
  }

  /* 없는 날짜(2026-02-30)는 UTC 왕복 검증으로 거부한다. */
  function parseYMD(value) {
    var match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value || '').trim());
    if (!match) return null;
    var y = Number(match[1]);
    var m = Number(match[2]);
    var d = Number(match[3]);
    if (m < 1 || m > 12 || d < 1 || d > 31) return null;
    var ymd = { y: y, m: m, d: d };
    var roundTrip = fromDayNumber(toDayNumber(ymd));
    if (roundTrip.y !== y || roundTrip.m !== m || roundTrip.d !== d) return null;
    return ymd;
  }

  function addDays(ymd, amount) {
    return fromDayNumber(toDayNumber(ymd) + amount);
  }

  function dayDiff(startYmd, endYmd) {
    return toDayNumber(endYmd) - toDayNumber(startYmd);
  }

  function weekdayOf(ymd) {
    var date = new Date(Date.UTC(ymd.y, ymd.m - 1, ymd.d));
    return WEEKDAYS[date.getUTCDay()];
  }

  function formatKo(ymd) {
    return ymd.y + '년 ' + ymd.m + '월 ' + ymd.d + '일 (' + weekdayOf(ymd) + ')';
  }

  function ddayText(target, today) {
    var diff = dayDiff(today, target);
    if (diff === 0) return { label: 'D-Day', sub: '오늘이 목표일입니다' };
    if (diff > 0) return { label: 'D-' + diff, sub: diff + '일 남았습니다' };
    return { label: 'D+' + Math.abs(diff), sub: Math.abs(diff) + '일 지났습니다' };
  }

  /* ---------- 급여 ---------- */
  function clampNumber(value, min, max, fallback) {
    var n = parseNumber(value);
    if (isNaN(n)) return fallback;
    if (n < min) return min;
    if (n > max) return max;
    return n;
  }

  /* 주휴시간은 주 소정근로시간 ÷ 5이지만, 법정 상한이 8시간이라 주 40시간을 넘어도 8시간까지만 더한다.
     15시간 미만이면 이 계산에서는 0(실제 발생 여부는 4주 평균·소정근로일 개근 요건으로 판단). */
  function holidayHoursFor(weekly, holiday) {
    return holiday && weekly >= 15 ? Math.min(weekly, 40) / 5 : 0;
  }

  /* 월 환산 시간: 주 유급시간 × 365 ÷ 7 ÷ 12 반올림 (40시간 근무 → 209시간) */
  function monthlyHours(paidWeekly) {
    return Math.round(paidWeekly * 365 / 7 / 12);
  }

  function salaryConfig(weeklyInput, dailyInput, holiday) {
    var weekly = clampNumber(weeklyInput == null ? 40 : weeklyInput, 1, 68, 40);
    var daily = clampNumber(dailyInput == null ? 8 : dailyInput, 1, 24, 8);
    var on = !!holiday;
    var holidayHours = holidayHoursFor(weekly, on);
    var paidWeekly = weekly + holidayHours;
    return {
      weekly: weekly, daily: daily, holiday: on,
      holidayHours: holidayHours, paidWeekly: paidWeekly, monthHours: monthlyHours(paidWeekly)
    };
  }

  function hourlyFrom(unit, value, cfg) {
    switch (unit) {
      case 'hour': return value;
      case 'day': return value / cfg.daily;
      case 'week': return value / cfg.paidWeekly;
      case 'month': return value / cfg.monthHours;
      case 'year': return value / cfg.monthHours / 12;
      default: return NaN;
    }
  }

  function salaryBreakdown(hourly, cfg) {
    var month = hourly * cfg.monthHours;
    return {
      hour: hourly,
      day: hourly * cfg.daily,
      week: hourly * cfg.paidWeekly,
      month: month,
      year: month * 12
    };
  }

  return {
    WEEKDAYS: WEEKDAYS,
    parseNumber: parseNumber,
    groupThousands: groupThousands,
    formatWon: formatWon,
    formatAmount: formatAmount,
    formatDecimal: formatDecimal,
    calcPartOf: calcPartOf,
    calcChange: calcChange,
    calcSale: calcSale,
    calcRatio: calcRatio,
    toDayNumber: toDayNumber,
    fromDayNumber: fromDayNumber,
    parseYMD: parseYMD,
    addDays: addDays,
    dayDiff: dayDiff,
    weekdayOf: weekdayOf,
    formatKo: formatKo,
    ddayText: ddayText,
    clampNumber: clampNumber,
    holidayHoursFor: holidayHoursFor,
    monthlyHours: monthlyHours,
    salaryConfig: salaryConfig,
    hourlyFrom: hourlyFrom,
    salaryBreakdown: salaryBreakdown
  };
}));
