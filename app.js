/* 퍼센트 · 날짜 · 급여 계산기 — 100% 브라우저 로컬 처리. 서버 전송·저장 없음. */
(function () {
  'use strict';

  function byId(id) { return document.getElementById(id); }
  function on(el, ev, fn) { if (el) el.addEventListener(ev, fn); }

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

  function idle(el) {
    if (!el) return;
    el.classList.add('is-idle');
    el.textContent = '값을 입력하면 바로 계산됩니다';
  }

  function show(el, main, sub, tone, isStrong) {
    if (!el) return;
    el.classList.remove('is-idle');
    el.textContent = '';
    var mainEl = document.createElement('span');
    if (isStrong !== false) mainEl.className = 'strong';
    if (tone) mainEl.className += ' ' + tone;
    mainEl.textContent = main;
    el.appendChild(mainEl);
    if (sub) {
      var subEl = document.createElement('span');
      subEl.className = 'sub';
      subEl.textContent = sub;
      el.appendChild(subEl);
    }
  }

  function showError(el, message) {
    if (!el) return;
    el.classList.remove('is-idle');
    el.textContent = '';
    var span = document.createElement('span');
    span.className = 'err';
    span.textContent = message;
    el.appendChild(span);
  }

  /* =========================================================
     탭
     ========================================================= */
  var tabIds = ['tabPercent', 'tabDate', 'tabSalary'];
  var panelIds = { tabPercent: 'panelPercent', tabDate: 'panelDate', tabSalary: 'panelSalary' };

  function activateTab(tabId, focus) {
    tabIds.forEach(function (id) {
      var tab = byId(id);
      var panel = byId(panelIds[id]);
      var selected = id === tabId;
      if (tab) {
        tab.setAttribute('aria-selected', selected ? 'true' : 'false');
        tab.tabIndex = selected ? 0 : -1;
        if (selected && focus) tab.focus();
      }
      if (panel) panel.hidden = !selected;
    });
  }

  tabIds.forEach(function (id, index) {
    var tab = byId(id);
    on(tab, 'click', function () { activateTab(id, false); });
    on(tab, 'keydown', function (event) {
      var next = null;
      if (event.key === 'ArrowRight') next = tabIds[(index + 1) % tabIds.length];
      else if (event.key === 'ArrowLeft') next = tabIds[(index - 1 + tabIds.length) % tabIds.length];
      else if (event.key === 'Home') next = tabIds[0];
      else if (event.key === 'End') next = tabIds[tabIds.length - 1];
      else if (event.key === ' ' || event.key === 'Enter') { event.preventDefault(); activateTab(id, true); return; }
      if (next) { event.preventDefault(); activateTab(next, true); }
    });
  });

  /* =========================================================
     퍼센트 계산
     ========================================================= */
  var pAll = byId('pAll');
  var pRate = byId('pRate');
  var pUnit = byId('pUnit');
  var rPAll = byId('rPAll');

  function selectedUnit() {
    return pUnit ? pUnit.value : '원';
  }

  function calcPartOf(total, rate) {
    return total * rate / 100;
  }

  function updatePart() {
    var unit = selectedUnit();
    var total = parseNumber(pAll.value);
    var rate = parseNumber(pRate.value);
    if (isNaN(total) || isNaN(rate)) { idle(rPAll); return; }
    var part = calcPartOf(total, rate);
    show(rPAll, formatAmount(part, unit),
      formatAmount(total, unit) + '의 ' + formatDecimal(rate, 2) + '% = ' + formatAmount(part, unit));
  }

  var pctFrom = byId('pctFrom');
  var pctTo = byId('pctTo');
  var rChange = byId('rChange');

  function calcChange(from, to) {
    if (from === 0) return NaN;
    return (to - from) / from * 100;
  }

  function updateChange() {
    var unit = selectedUnit();
    var from = parseNumber(pctFrom.value);
    var to = parseNumber(pctTo.value);
    if (isNaN(from) || isNaN(to)) { idle(rChange); return; }
    if (from === 0) { showError(rChange, '이전 값이 0이면 증감률을 계산할 수 없습니다'); return; }
    var rate = calcChange(from, to);
    var delta = to - from;
    var tone = rate > 0 ? 'up' : (rate < 0 ? 'down' : null);
    var sign = rate > 0 ? '+' : '';
    var word = delta > 0 ? '증가' : (delta < 0 ? '감소' : '변화 없음');
    var deltaText = delta === 0
      ? '차이 ' + formatAmount(0, unit)
      : word + ' ' + formatAmount(Math.abs(delta), unit);
    show(rChange, sign + formatDecimal(rate, 2) + '%',
      deltaText + ' (' + formatAmount(from, unit) + ' → ' + formatAmount(to, unit) + ')', tone);
  }

  var salePrice = byId('salePrice');
  var saleRate = byId('saleRate');
  var saleMode = byId('saleMode');
  var rSale = byId('rSale');

  function calcSale(price, rate, mode) {
    var diff = price * rate / 100;
    var final = mode === 'markup' ? price + diff : price - diff;
    return { diff: Math.abs(diff), final: final };
  }

  function updateSale() {
    var price = parseNumber(salePrice.value);
    var rate = parseNumber(saleRate.value);
    if (isNaN(price) || isNaN(rate)) { idle(rSale); return; }
    var mode = saleMode.value;
    var res = calcSale(price, rate, mode);
    var verb = mode === 'markup' ? '할증' : '할인';
    show(rSale, formatWon(res.final) + '원',
      formatWon(price) + '원에서 ' + formatDecimal(rate, 2) + '% ' + verb + ' · 차액 ' + formatWon(res.diff) + '원');
  }

  var ratioA = byId('ratioA');
  var ratioB = byId('ratioB');
  var rRatio = byId('rRatio');

  function calcRatio(a, b) {
    if (b === 0) return NaN;
    return a / b * 100;
  }

  function updateRatio() {
    var unit = selectedUnit();
    var a = parseNumber(ratioA.value);
    var b = parseNumber(ratioB.value);
    if (isNaN(a) || isNaN(b)) { idle(rRatio); return; }
    if (b === 0) { showError(rRatio, 'B가 0이면 비율을 계산할 수 없습니다'); return; }
    var pct = calcRatio(a, b);
    show(rRatio, formatDecimal(pct, 2) + '%',
      formatAmount(a, unit) + '은 ' + formatAmount(b, unit) + '의 ' + formatDecimal(pct, 2) + '%');
  }

  function updatePercentAll() {
    var label = byId('pUnitLabel');
    if (label) label.textContent = selectedUnit();
    updatePart(); updateChange(); updateRatio();
  }

  [pAll, pRate].forEach(function (el) { on(el, 'input', updatePart); });
  on(pUnit, 'change', updatePercentAll);
  [pctFrom, pctTo].forEach(function (el) { on(el, 'input', updateChange); });
  [salePrice, saleRate].forEach(function (el) { on(el, 'input', updateSale); });
  on(saleMode, 'change', updateSale);
  [ratioA, ratioB].forEach(function (el) { on(el, 'input', updateRatio); });

  /* =========================================================
     날짜 계산 (YYYY-MM-DD를 정수로 나눠 UTC 기준 일수로 계산)
     ========================================================= */
  var WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];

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

  function toDayNumber(ymd) {
    return Math.round(Date.UTC(ymd.y, ymd.m - 1, ymd.d) / 86400000);
  }

  function fromDayNumber(days) {
    var date = new Date(days * 86400000);
    return { y: date.getUTCFullYear(), m: date.getUTCMonth() + 1, d: date.getUTCDate() };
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

  function todayYMD() {
    var now = new Date();
    return { y: now.getFullYear(), m: now.getMonth() + 1, d: now.getDate() };
  }

  function toInputValue(ymd) {
    var mm = ymd.m < 10 ? '0' + ymd.m : String(ymd.m);
    var dd = ymd.d < 10 ? '0' + ymd.d : String(ymd.d);
    return ymd.y + '-' + mm + '-' + dd;
  }

  var dStart = byId('dStart');
  var dEnd = byId('dEnd');
  var chkInclusive = byId('chkInclusive');
  var rDays = byId('rDays');

  function updateDays() {
    var start = parseYMD(dStart.value);
    var end = parseYMD(dEnd.value);
    if (!start || !end) { idle(rDays); return; }
    var diff = dayDiff(start, end);
    var inclusive = !!(chkInclusive && chkInclusive.checked);
    var total = diff + (inclusive ? 1 : 0);
    var absTotal = Math.abs(total);
    var weekPart = total === 0 ? '0주' : (absTotal / 7).toFixed(1) + '주';
    var label = inclusive ? '초일 포함' : '초일 미포함';
    var orderNote = diff < 0 ? ' · 종료일이 시작일보다 빠릅니다' : '';
    show(rDays, (total < 0 ? '−' : '') + absTotal + '일',
      '약 ' + weekPart + ' · ' + label + ' · ' + formatKo(start) + ' ~ ' + formatKo(end) + orderNote);
  }

  var baseDate = byId('baseDate');
  var offsetN = byId('offsetN');
  var offsetDir = byId('offsetDir');
  var rOffset = byId('rOffset');

  function updateOffset() {
    var base = parseYMD(baseDate.value);
    var n = parseNumber(offsetN.value);
    if (!base || isNaN(n)) { idle(rOffset); return; }
    if (n < 0 || Math.floor(n) !== n) { showError(rOffset, '일수는 0 이상의 정수로 입력하세요'); return; }
    var dir = offsetDir.value === 'before' ? -1 : 1;
    var result = addDays(base, dir * n);
    show(rOffset, formatKo(result),
      formatKo(base) + '에서 ' + n + '일 ' + (dir > 0 ? '후' : '전'));
  }

  var ddayTarget = byId('ddayTarget');
  var rDday = byId('rDday');
  var ddayTodayNote = byId('ddayToday');

  function ddayText(target, today) {
    var diff = dayDiff(today, target);
    if (diff === 0) return { label: 'D-Day', sub: '오늘이 목표일입니다' };
    if (diff > 0) return { label: 'D-' + diff, sub: diff + '일 남았습니다' };
    return { label: 'D+' + Math.abs(diff), sub: Math.abs(diff) + '일 지났습니다' };
  }

  function updateDday() {
    var target = parseYMD(ddayTarget.value);
    if (!target) { idle(rDday); return; }
    var today = todayYMD();
    var res = ddayText(target, today);
    show(rDday, res.label, res.sub + ' · 목표일 ' + formatKo(target) + ' · 오늘 ' + formatKo(today));
  }

  on(dStart, 'input', updateDays);
  on(dEnd, 'input', updateDays);
  on(chkInclusive, 'change', updateDays);
  on(baseDate, 'input', updateOffset);
  on(offsetN, 'input', updateOffset);
  on(offsetDir, 'change', updateOffset);
  on(ddayTarget, 'input', updateDday);

  /* =========================================================
     급여 환산
     ========================================================= */
  var wHours = byId('wHours');
  var wDaily = byId('wDaily');
  var chkHoliday = byId('chkHoliday');
  var wHoursNote = byId('wHoursNote');
  var hourNote = byId('hourNote');
  var payInputs = {
    hour: byId('payHour'),
    day: byId('payDay'),
    week: byId('payWeek'),
    month: byId('payMonth'),
    year: byId('payYear')
  };
  var lastSource = null;

  function clampNumber(value, min, max, fallback) {
    var n = parseNumber(value);
    if (isNaN(n)) return fallback;
    if (n < min) return min;
    if (n > max) return max;
    return n;
  }

  function salaryConfig() {
    var weekly = clampNumber(wHours ? wHours.value : 40, 1, 68, 40);
    var daily = clampNumber(wDaily ? wDaily.value : 8, 1, 24, 8);
    var holiday = !!(chkHoliday && chkHoliday.checked);
    /* 주휴시간은 주 소정근로시간 ÷ 5이지만, 법정 상한이 8시간이라 주 40시간을 넘어도 8시간까지만 더합니다. */
    var holidayHours = holiday && weekly >= 15 ? Math.min(weekly, 40) / 5 : 0;
    var paidWeekly = weekly + holidayHours;
    var monthHours = Math.round(paidWeekly * 365 / 7 / 12);
    return {
      weekly: weekly, daily: daily, holiday: holiday,
      holidayHours: holidayHours, paidWeekly: paidWeekly, monthHours: monthHours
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

  function writeSalary(breakdown, skipUnit) {
    Object.keys(payInputs).forEach(function (unit) {
      var el = payInputs[unit];
      if (!el || unit === skipUnit) return;
      var value = breakdown[unit];
      el.value = isFinite(value) ? formatWon(value) : '';
    });
  }

  function updateSalaryNotes(cfg, sourceValue) {
    if (wHoursNote) {
      if (cfg.holiday && cfg.weekly < 15) {
        wHoursNote.textContent = '입력한 주 소정근로시간이 15시간 미만이라 이 계산에서는 주휴시간을 0으로 두었습니다. 실제 발생 여부는 4주 평균과 소정근로일 개근 요건으로 판단합니다.';
      } else if (cfg.holiday && cfg.weekly > 40) {
        wHoursNote.textContent = '주휴시간은 법정 상한 8시간까지만 더했습니다(주 40시간 초과분은 주휴에 반영되지 않음).';
      } else if (cfg.holiday) {
        wHoursNote.textContent = '주휴 ' + formatDecimal(cfg.holidayHours, 2) + '시간을 유급시간에 더했습니다.';
      } else {
        wHoursNote.textContent = '주휴수당을 빼고 소정근로시간만으로 계산합니다.';
      }
    }
    if (hourNote) {
      hourNote.textContent = '주 유급 ' + formatDecimal(cfg.paidWeekly, 2) + '시간 · 월 환산 ' +
        cfg.monthHours + '시간(' + formatDecimal(cfg.paidWeekly, 2) + ' × 4.345주 반올림)';
    }
    updateNet(sourceValue);
  }

  function syncSalary(unit) {
    var cfg = salaryConfig();
    var el = payInputs[unit];
    if (!el) return;
    var value = parseNumber(el.value);
    if (isNaN(value) || value === 0) {
      Object.keys(payInputs).forEach(function (key) {
        if (key !== unit && payInputs[key]) payInputs[key].value = '';
      });
      updateSalaryNotes(cfg, NaN);
      return;
    }
    var hourly = hourlyFrom(unit, value, cfg);
    if (!isFinite(hourly) || hourly <= 0) {
      Object.keys(payInputs).forEach(function (key) {
        if (key !== unit && payInputs[key]) payInputs[key].value = '';
      });
      updateSalaryNotes(cfg, NaN);
      return;
    }
    lastSource = unit;
    writeSalary(salaryBreakdown(hourly, cfg), unit);
    updateSalaryNotes(cfg, salaryBreakdown(hourly, cfg).month);
  }

  Object.keys(payInputs).forEach(function (unit) {
    var el = payInputs[unit];
    on(el, 'input', function () { syncSalary(unit); });
    on(el, 'blur', function () {
      var value = parseNumber(el.value);
      if (!isNaN(value) && el.value !== '') el.value = formatWon(value);
    });
  });

  [wHours, wDaily].forEach(function (el) {
    on(el, 'input', function () {
      syncSalary(lastSource || 'hour');
    });
    on(el, 'blur', function () {
      var cfg = salaryConfig();
      if (el === wHours) el.value = cfg.weekly;
      if (el === wDaily) el.value = cfg.daily;
    });
  });
  on(chkHoliday, 'change', function () { syncSalary(lastSource || 'hour'); });

  var btnMinWage = byId('btnMinWage');
  on(btnMinWage, 'click', function () {
    payInputs.hour.value = formatWon(10320);
    syncSalary('hour');
    payInputs.hour.focus();
  });

  /* ---------- 실수령 참고 추정 ---------- */
  var dedRate = byId('dedRate');
  var dedRange = byId('dedRange');
  var rNet = byId('rNet');
  var currentMonthPay = NaN;

  function updateNet(monthValue) {
    if (typeof monthValue === 'number') currentMonthPay = monthValue;
    var rate = clampNumber(dedRate ? dedRate.value : 10, 0, 40, 10);
    if (!isFinite(currentMonthPay) || currentMonthPay <= 0) { idle(rNet); return; }
    var net = currentMonthPay * (1 - rate / 100);
    show(rNet, '월 ' + formatWon(net) + '원',
      '연 ' + formatWon(net * 12) + '원 · 세전 ' + formatWon(currentMonthPay) + '원에서 ' + formatDecimal(rate, 2) + '% 공제(참고용)');
  }

  on(dedRate, 'input', function () {
    if (dedRange) dedRange.value = dedRate.value;
    updateNet();
  });
  on(dedRange, 'input', function () {
    if (dedRate) dedRate.value = dedRange.value;
    updateNet();
  });

  /* =========================================================
     테마
     ========================================================= */
  var themeToggle = byId('themeToggle');

  function setTheme(theme) {
    if (theme === 'dark') document.documentElement.setAttribute('data-theme', 'dark');
    else if (theme === 'light') document.documentElement.setAttribute('data-theme', 'light');
    else document.documentElement.removeAttribute('data-theme');
    if (themeToggle) {
      var isDark = theme === 'dark';
      themeToggle.setAttribute('aria-pressed', isDark ? 'true' : 'false');
      themeToggle.setAttribute('aria-label', isDark ? '라이트 모드로 전환' : '다크 모드로 전환');
    }
  }

  on(themeToggle, 'click', function () {
    var isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    setTheme(isDark ? 'light' : 'dark');
  });

  /* =========================================================
     초기화
     ========================================================= */
  var yearEl = byId('year');
  if (yearEl) yearEl.textContent = String(new Date().getFullYear());

  var today = todayYMD();
  if (dStart && !dStart.value) dStart.value = toInputValue(today);
  if (dEnd && !dEnd.value) dEnd.value = toInputValue(today);
  if (baseDate && !baseDate.value) baseDate.value = toInputValue(today);
  if (ddayTodayNote) ddayTodayNote.textContent = '오늘 ' + formatKo(today);

  updatePart();
  updateChange();
  updateSale();
  updateRatio();
  updateDays();
  updateOffset();
  updateDday();
  updateSalaryNotes(salaryConfig(), NaN);

  /* 테스트용 노출 (브라우저 화면에는 영향 없음) */
  window.UnitCalc = {
    parseNumber: parseNumber,
    formatAmount: formatAmount,
    calcPartOf: calcPartOf,
    calcChange: calcChange,
    calcSale: calcSale,
    calcRatio: calcRatio,
    parseYMD: parseYMD,
    toDayNumber: toDayNumber,
    dayDiff: dayDiff,
    addDays: addDays,
    weekdayOf: weekdayOf,
    formatKo: formatKo,
    salaryConfig: salaryConfig,
    hourlyFrom: hourlyFrom,
    salaryBreakdown: salaryBreakdown,
    ddayText: ddayText,
    syncSalary: syncSalary,
    setTheme: setTheme,
    activateTab: activateTab
  };
})();
