/* =============================================================================
 * core/stair-wsd-hca.js — Stair Design WSD (EIT Standard 011007-19)
 * with Optional Hill Climbing Algorithm (HCA) Cost Optimizer
 * Classic global script (NO ES modules) — safe for file:// & GitHub Pages
 * Does NOT mutate calculateBOQ() / ปร.4 / ปร.5 totals (0.00 diff)
 * ============================================================================= */
(function (global) {
  'use strict';

  var BAR_SIZES_MM = [12, 16, 20, 25, 28];
  var BAR_SPACINGS_CM = [10, 12.5, 15, 17.5, 20, 22.5, 25, 30];
  var TEMP_BAR_SIZES_MM = [9, 10, 12];

  // Default paper unit prices (THB)
  var DEFAULT_PRICES = {
    concretePerM3: 2431, // THB/m3 @ 240 ksc
    formworkPerM2: 770,  // THB/m2
    steelPerKg: {
      9: 31.19,
      10: 31.19,
      12: 31.19,
      16: 31.70,
      20: 32.25,
      25: 32.80,
      28: 33.33
    },
    steelDefaultPerKg: 32.00
  };

  function _num(v, fallback) {
    var n = Number(v);
    return Number.isFinite(n) ? n : fallback;
  }

  function _esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function _barAreaCm2(diaMm) {
    var dCm = diaMm / 10;
    return Math.PI * dCm * dCm / 4;
  }

  function _barWeightKgPerM(diaMm) {
    return 0.006165 * diaMm * diaMm;
  }

  function _ceilCount(spanCm, spacingCm) {
    var sp = Math.max(1, _num(spacingCm, 15));
    var len = Math.max(0, _num(spanCm, 0));
    return Math.max(1, Math.ceil(len / sp) + 1);
  }

  function _steelGradeInfo(grade, fyOverride) {
    var g = String(grade || '').toUpperCase();
    var fyIn = _num(fyOverride, 0);
    if (!g) {
      if (fyIn > 0 && fyIn <= 2600) g = 'SR24';
      else if (fyIn > 0 && fyIn <= 3400) g = 'SD30';
      else g = 'SD40';
    }
    if (g === 'SR24') {
      var fy24 = fyIn > 0 ? fyIn : 2400;
      return { grade: 'SR24', fy: fy24, fs: Math.min(0.5 * fy24, 1200), rhoT: 0.0025 };
    }
    if (g === 'SD30') {
      var fy30 = fyIn > 0 ? fyIn : 3000;
      return { grade: 'SD30', fy: fy30, fs: Math.min(0.5 * fy30, 1500), rhoT: 0.0020 };
    }
    var fy40 = fyIn > 0 ? fyIn : 4000;
    return { grade: 'SD40', fy: fy40, fs: 1700, rhoT: 0.0018 };
  }

  function _minThickDivisor(supportCondition) {
    var sc = String(supportCondition || 'simple').toLowerCase();
    if (sc === 'one_end' || sc === 'landing_1' || sc === '1end') {
      return { key: 'one_end', label: 'ต่อเนื่อง 1 ด้าน (L/24)', div: 24 };
    }
    if (sc === 'two_end' || sc === 'continuous_slab' || sc === 'landing_2' || sc === '2end') {
      return { key: 'two_end', label: 'ต่อเนื่อง 2 ด้าน (L/28)', div: 28 };
    }
    if (sc === 'cantilever') {
      return { key: 'cantilever', label: 'คานยื่น (L/10)', div: 10 };
    }
    return { key: 'simple', label: 'วางธรรมดา Simple (L/20)', div: 20 };
  }

  function _steelUnitPrice(diaMm, prices) {
    var p = prices || DEFAULT_PRICES;
    if (p.steelPerKg && typeof p.steelPerKg === 'object' && Number.isFinite(Number(p.steelPerKg[diaMm]))) {
      return Number(p.steelPerKg[diaMm]);
    }
    if (Number.isFinite(Number(p.steelOverridePerKg)) && Number(p.steelOverridePerKg) > 0) {
      return Number(p.steelOverridePerKg);
    }
    return DEFAULT_PRICES.steelPerKg[diaMm] || DEFAULT_PRICES.steelDefaultPerKg;
  }

  /**
   * 7-step WSD Stair Design per EIT Standard 011007-19
   */
  function calculateStairWsd(input) {
    var c = input || {};

    // Core geometry & material inputs (accept meters or cm clearly)
    var fcPrime = Math.max(100, _num(c.fcPrime, 240));
    var gradeInfo = _steelGradeInfo(c.steelGrade, c.fy);
    var H_m = Math.max(0.5, _num(c.H_m, 1.60));
    var L_m = Math.max(0.8, _num(c.L_m, 3.00));
    var landing_m = Math.max(0, _num(c.landing_m, 1.00));
    var W_m = Math.max(0.6, _num(c.W_m, 1.20));
    var Nr = Math.max(2, Math.round(_num(c.Nr, Math.round(H_m / 0.175) || 9)));
    var S_cm = Math.max(8, _num(c.S_cm, 15));
    var cover_cm = Math.max(1.5, _num(c.cover_cm, 2.5));
    var DL_other = Math.max(0, _num(c.DL_other, 100)); // kg/m2 (default 100)
    var LL = Math.max(0, _num(c.LL, 300));             // kg/m2
    var support = _minThickDivisor(c.supportCondition || 'simple');

    // Reinforcement selections
    var dia_mm = _num(c.dia_mm, 12);
    var spacing_cm = Math.max(5, _num(c.spacing_cm, 15));
    var tempDia_mm = _num(c.tempDia_mm, 9);
    var tempSpacing_cm = Math.max(5, _num(c.tempSpacing_cm, 20));
    var cornerDia_mm = _num(c.cornerDia_mm, 9);

    // ---------------- STEP 1: Materials ----------------
    var Ec = 15120 * Math.sqrt(fcPrime);
    var Es = 2.04e6;
    var n = Math.max(6, Math.round(Es / Ec));
    var fc = Math.min(0.375 * fcPrime, 65);
    var fs = gradeInfo.fs;
    var step1Pass = fcPrime >= 140 && fs > 0 && fc > 0;

    // ---------------- STEP 2: Geometry & Min Thickness ----------------
    var H_cm = H_m * 100;
    var L_cm = L_m * 100;
    var landing_cm = landing_m * 100;
    var Sr = H_cm / Nr;
    var Nt = Math.max(1, Nr - 1);
    var Th = L_cm / Nt;
    var T_less = L_cm / support.div;
    var passSr = Sr <= 20;
    var passTh = Th >= 25;
    var passThick = S_cm >= T_less;
    var step2Pass = passSr && passTh && passThick;

    // ---------------- STEP 3: Horizontal Load Wt (kg/m2) ----------------
    var Wr = 12 * Sr;
    var Ws = 24 * S_cm * Math.sqrt(Sr * Sr + Th * Th) / Th;
    var Wt = Wr + Ws + DL_other + LL;
    var step3Pass = Number.isFinite(Wt) && Wt > 0;

    // ---------------- STEP 4: Flexure & Depth Check (b = 100 cm) ----------------
    var b_cm = 100;
    var k = 1 / (1 + fs / (n * fc));
    var j = 1 - k / 3;
    var R = 0.5 * fc * j * k;
    var isCantilever = support.key === 'cantilever';
    var M = Wt * (L_m * L_m) / (isCantilever ? 2 : 8); // kg-m per m width (cantilever flagged *)
    var d_req = Math.sqrt((M * 100) / (R * b_cm));
    var dr = S_cm - cover_cm - (dia_mm / 10) / 2;
    var passDepth = dr > 0 && dr >= d_req;
    var step4Pass = passDepth;

    // ---------------- STEP 5: Shear Check ----------------
    var V = Math.max(0, Wt * (L_m / 2 - dr / 100));
    var Vc = dr > 0 ? 0.29 * Math.sqrt(fcPrime) * b_cm * dr : 0;
    var passShear = Vc >= V;
    var step5Pass = passShear;

    // ---------------- STEP 6: Main Steel ----------------
    var As_req = dr > 0 ? (M * 100) / (fs * j * dr) : 999;
    var A_bar = _barAreaCm2(dia_mm);
    var As_prov = A_bar * (100 / spacing_cm);
    var mainCountW = _ceilCount(W_m * 100, spacing_cm);
    var maxMainSpacing = Math.min(3 * S_cm, 45);
    var passMainAs = As_prov >= As_req;
    var passMainSpace = spacing_cm <= maxMainSpacing;
    var step6Pass = passMainAs && passMainSpace;

    // ---------------- STEP 7: Shrinkage/Temp & Step Steel ----------------
    var rhoT = gradeInfo.rhoT;
    var Ast_req = rhoT * 100 * S_cm;
    var A_temp = _barAreaCm2(tempDia_mm);
    var Ast_prov = A_temp * (100 / tempSpacing_cm);
    var L_inc_m = Math.sqrt(L_m * L_m + H_m * H_m);
    var tempCountFlight = _ceilCount((L_inc_m + landing_m) * 100, tempSpacing_cm);
    var passTempAs = Ast_prov >= Ast_req;
    var zigzagSpacing_cm = tempSpacing_cm;
    var cornerBarPcs = 2 * Nt; // RB9 every corner = 2 * Nt pcs
    var step7Pass = passTempAs;

    var allPass = step1Pass && step2Pass && step3Pass && step4Pass && step5Pass && step6Pass && step7Pass;

    // Quantity & Cost Breakdown (for HCA Optimizer — read-only, never mutates calculateBOQ())
    var prices = Object.assign({}, DEFAULT_PRICES, c.prices || {});
    var concreteVolM3 = W_m * (L_inc_m * (S_cm / 100) + 0.5 * L_m * (Sr / 100) + landing_m * (S_cm / 100));
    var formworkAreaM2 = W_m * (L_inc_m + landing_m) + 2 * (L_inc_m * (S_cm / 100) + landing_m * (S_cm / 100));

    var mainSteelLenM = mainCountW * (L_inc_m + landing_m + 2 * 0.12 * (dia_mm / 10));
    var tempSteelLenM = tempCountFlight * (W_m + 0.24);
    var zigzagCountW = _ceilCount(W_m * 100, zigzagSpacing_cm);
    var zigzagSteelLenM = zigzagCountW * (Nt * ((Sr + Th) / 100) + 0.30);
    var cornerSteelLenM = cornerBarPcs * (W_m + 0.18);

    var wMainKg = mainSteelLenM * _barWeightKgPerM(dia_mm);
    var wTempKg = tempSteelLenM * _barWeightKgPerM(tempDia_mm);
    var wZigzagKg = zigzagSteelLenM * _barWeightKgPerM(tempDia_mm);
    var wCornerKg = cornerSteelLenM * _barWeightKgPerM(cornerDia_mm);
    var steelWeightKg = wMainKg + wTempKg + wZigzagKg + wCornerKg;

    var concreteCost = concreteVolM3 * _num(prices.concretePerM3, DEFAULT_PRICES.concretePerM3);
    var formworkCost = formworkAreaM2 * _num(prices.formworkPerM2, DEFAULT_PRICES.formworkPerM2);
    var steelCost =
      wMainKg * _steelUnitPrice(dia_mm, prices) +
      (wTempKg + wZigzagKg) * _steelUnitPrice(tempDia_mm, prices) +
      wCornerKg * _steelUnitPrice(cornerDia_mm, prices);
    var totalCost = concreteCost + steelCost + formworkCost;

    return {
      standard: 'EIT 011007-19 (WSD)',
      draftStamp: 'NOT FOR ISSUE',
      hookDefault: 'ขอ 135°',
      input: {
        fcPrime: fcPrime,
        steelGrade: gradeInfo.grade,
        fy: gradeInfo.fy,
        H_m: H_m,
        L_m: L_m,
        landing_m: landing_m,
        W_m: W_m,
        Nr: Nr,
        S_cm: S_cm,
        cover_cm: cover_cm,
        DL_other: DL_other,
        LL: LL,
        supportCondition: support.key,
        supportLabel: support.label,
        dia_mm: dia_mm,
        spacing_cm: spacing_cm,
        tempDia_mm: tempDia_mm,
        tempSpacing_cm: tempSpacing_cm,
        cornerDia_mm: cornerDia_mm
      },
      step1: { Ec: Ec, Es: Es, n: n, fc: fc, fs: fs, pass: step1Pass },
      step2: { Nr: Nr, Nt: Nt, Sr: Sr, Th: Th, T_less: T_less, S_cm: S_cm, supportLabel: support.label, passSr: passSr, passTh: passTh, passThick: passThick, pass: step2Pass },
      step3: { Wr: Wr, Ws: Ws, DL_other: DL_other, LL: LL, Wt: Wt, pass: step3Pass },
      step4: { k: k, j: j, R: R, M: M, d_req: d_req, dr: dr, isCantilever: isCantilever, pass: step4Pass },
      step5: { V: V, Vc: Vc, pass: step5Pass },
      step6: { As_req: As_req, As_prov: As_prov, dia_mm: dia_mm, spacing_cm: spacing_cm, mainCountW: mainCountW, maxMainSpacing: maxMainSpacing, passMainAs: passMainAs, passMainSpace: passMainSpace, pass: step6Pass },
      step7: { rhoT: rhoT, Ast_req: Ast_req, Ast_prov: Ast_prov, tempDia_mm: tempDia_mm, tempSpacing_cm: tempSpacing_cm, tempCountFlight: tempCountFlight, zigzagSpacing_cm: zigzagSpacing_cm, cornerDia_mm: cornerDia_mm, cornerBarPcs: cornerBarPcs, pass: step7Pass },
      cost: {
        concreteVolM3: concreteVolM3,
        steelWeightKg: steelWeightKg,
        formworkAreaM2: formworkAreaM2,
        concreteCost: concreteCost,
        steelCost: steelCost,
        formworkCost: formworkCost,
        totalCost: totalCost,
        prices: prices
      },
      allPass: allPass
    };
  }

  /**
   * Hill Climbing Algorithm (HCA) Optimizer
   * Minimizes f(x) = Vc*Cc + Ws*Cs + Vf*Cf starting from S=30 cm & dense large steel.
   */
  function optimizeStairWsdHCA(baseInput, opts) {
    var o = opts || {};
    var maxSteps = Math.max(100, Math.min(3000, Math.round(_num(o.maxSteps, 3000))));
    var base = Object.assign({}, baseInput || {});
    var support = _minThickDivisor(base.supportCondition || 'simple');
    var minS = Math.max(10, Math.ceil((_num(base.L_m, 3.0) * 100) / support.div));
    var maxS = Math.max(30, minS + 5);

    // Deterministic LCG PRNG
    var seed = _num(o.seed, 1100719);
    function rand() {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    }

    function _withCheapestTemp(cfg) {
      var gradeInfo = _steelGradeInfo(cfg.steelGrade, cfg.fy);
      var astReq = gradeInfo.rhoT * 100 * cfg.S_cm;
      var bestPair = { dia: 12, sp: 10, area: _barAreaCm2(12) * 10 };
      var bestW = Infinity;
      for (var ti = 0; ti < TEMP_BAR_SIZES_MM.length; ti++) {
        var td = TEMP_BAR_SIZES_MM[ti];
        for (var si = BAR_SPACINGS_CM.length - 1; si >= 0; si--) {
          var tsp = BAR_SPACINGS_CM[si];
          var area = _barAreaCm2(td) * (100 / tsp);
          var maxSp = Math.min(5 * cfg.S_cm, 45);
          if (area >= astReq && tsp <= maxSp) {
            var wProxy = _barWeightKgPerM(td) * (100 / tsp);
            if (wProxy < bestW) {
              bestW = wProxy;
              bestPair = { dia: td, sp: tsp, area: area };
            }
          }
        }
      }
      return Object.assign({}, cfg, { tempDia_mm: bestPair.dia, tempSpacing_cm: bestPair.sp });
    }

    var startCfg = _withCheapestTemp(Object.assign({}, base, {
      S_cm: 30,
      dia_mm: 28,
      spacing_cm: 10
    }));
    var current = calculateStairWsd(startCfg);
    var startCost = current.cost.totalCost;
    var accepted = 0;

    for (var i = 0; i < maxSteps; i++) {
      var cand = Object.assign({}, current.input);
      var move = Math.floor(rand() * 3);
      if (move === 0) {
        var deltaS = rand() < 0.7 ? -1 : 1;
        cand.S_cm = Math.max(minS, Math.min(maxS, cand.S_cm + deltaS));
        cand = _withCheapestTemp(cand);
      } else if (move === 1) {
        var dIdx = BAR_SIZES_MM.indexOf(cand.dia_mm);
        if (dIdx < 0) dIdx = 0;
        var nextD = dIdx + (rand() < 0.65 ? -1 : 1);
        nextD = Math.max(0, Math.min(BAR_SIZES_MM.length - 1, nextD));
        cand.dia_mm = BAR_SIZES_MM[nextD];
      } else {
        var sIdx = BAR_SPACINGS_CM.indexOf(cand.spacing_cm);
        if (sIdx < 0) sIdx = 2;
        var nextS = sIdx + (rand() < 0.65 ? 1 : -1);
        nextS = Math.max(0, Math.min(BAR_SPACINGS_CM.length - 1, nextS));
        cand.spacing_cm = BAR_SPACINGS_CM[nextS];
      }
      cand.prices = base.prices;

      var evalCand = calculateStairWsd(cand);
      if (evalCand.allPass && evalCand.cost.totalCost < current.cost.totalCost - 1e-6) {
        current = evalCand;
        accepted++;
      } else if (!current.allPass && evalCand.allPass) {
        current = evalCand;
        accepted++;
      }
    }

    // Ensure valid temp steel spacing (keep lightest passing)
    var bestTemp = current.input;
    for (var ti = 0; ti < TEMP_BAR_SIZES_MM.length; ti++) {
      for (var si = BAR_SPACINGS_CM.length - 1; si >= 0; si--) {
        var tCand = calculateStairWsd(Object.assign({}, bestTemp, {
          tempDia_mm: TEMP_BAR_SIZES_MM[ti],
          tempSpacing_cm: BAR_SPACINGS_CM[si],
          prices: base.prices
        }));
        if (tCand.allPass && tCand.cost.totalCost < current.cost.totalCost - 1e-6) {
          current = tCand;
          accepted++;
        }
      }
    }

    var manualRes = calculateStairWsd(base);
    var diffThb = current.cost.totalCost - manualRes.cost.totalCost;
    var diffPct = manualRes.cost.totalCost > 0 ? (diffThb / manualRes.cost.totalCost) * 100 : 0;

    return {
      best: current,
      manual: manualRes,
      startCost: startCost,
      bestCost: current.cost.totalCost,
      iterations: maxSteps,
      accepted: accepted,
      comparison: {
        diffThb: diffThb,
        diffPct: diffPct,
        savingsThb: -diffThb,
        savingsPct: -diffPct
      }
    };
  }

  /**
   * Clean printable Thai WSD report HTML + HCA side-by-side comparison
   */
  function renderStairWsdReportHtml(wsd, hcaResult) {
    var r = wsd || calculateStairWsd({});
    var badge = function (ok) {
      return ok
        ? '<span style="display:inline-block;padding:2px 8px;border-radius:4px;background:#dcfce7;color:#166534;border:1px solid #86efac;font-weight:700;font-size:10px;font-family:monospace;">PASS</span>'
        : '<span style="display:inline-block;padding:2px 8px;border-radius:4px;background:#fee2e2;color:#991b1b;border:1px solid #fca5a5;font-weight:700;font-size:10px;font-family:monospace;">FAIL</span>';
    };

    var rowStyle = 'border-bottom:1px solid #e2e8f0;padding:8px 10px;';
    var f2 = function (v) { return Number(v).toFixed(2); };
    var f3 = function (v) { return Number(v).toFixed(3); };

    var hcaHtml = '';
    if (hcaResult && hcaResult.best) {
      var m = hcaResult.manual;
      var b = hcaResult.best;
      var dPct = hcaResult.comparison.diffPct;
      var pctColor = dPct <= 0 ? '#166534' : '#b91c1c';
      var pctSign = dPct > 0 ? '+' : '';
      hcaHtml = [
        '<div style="margin-top:14px;border:1.5px solid #0ea5e9;border-radius:8px;overflow:hidden;">',
        '<div style="background:#0c4a6e;color:#ffffff;padding:6px 10px;font-weight:700;font-size:12px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;">',
        '<span>⚡ เปรียบเทียบ HCA vs. หน้าตัดปัจจุบัน/Manual (' + hcaResult.iterations + ' ก้าว, ยอมรับ ' + hcaResult.accepted + ' ครั้ง)</span>',
        '<span style="font-family:monospace;font-size:11px;background:#0369a1;padding:1px 6px;border-radius:4px;">Start S=30 cm: ' + Math.round(hcaResult.startCost).toLocaleString() + ' ฿</span>',
        '</div>',
        '<table style="width:100%;border-collapse:collapse;font-size:11.5px;background:#ffffff;color:#0f172a;">',
        '<thead><tr style="background:#f1f5f9;text-align:left;">',
        '<th style="padding:6px 8px;border-bottom:1px solid #cbd5e1;">รายการ</th>',
        '<th style="padding:6px 8px;border-bottom:1px solid #cbd5e1;">ปัจจุบัน / Manual</th>',
        '<th style="padding:6px 8px;border-bottom:1px solid #cbd5e1;">HCA ประหยัดสุด</th>',
        '<th style="padding:6px 8px;border-bottom:1px solid #cbd5e1;text-align:right;">ผลต่าง</th>',
        '</tr></thead><tbody>',
        '<tr><td style="padding:5px 8px;border-bottom:1px solid #e2e8f0;">ความหนาท้องบันได S (cm)</td><td style="padding:5px 8px;border-bottom:1px solid #e2e8f0;font-family:monospace;">' + f2(m.input.S_cm) + '</td><td style="padding:5px 8px;border-bottom:1px solid #e2e8f0;font-family:monospace;font-weight:700;color:#0369a1;">' + f2(b.input.S_cm) + '</td><td style="padding:5px 8px;border-bottom:1px solid #e2e8f0;text-align:right;font-family:monospace;">' + (b.input.S_cm - m.input.S_cm >= 0 ? '+' : '') + f2(b.input.S_cm - m.input.S_cm) + ' cm</td></tr>',
        '<tr><td style="padding:5px 8px;border-bottom:1px solid #e2e8f0;">เหล็กหลัก (Main Steel)</td><td style="padding:5px 8px;border-bottom:1px solid #e2e8f0;font-family:monospace;">DB' + m.input.dia_mm + ' @ ' + m.input.spacing_cm + ' cm</td><td style="padding:5px 8px;border-bottom:1px solid #e2e8f0;font-family:monospace;font-weight:700;color:#0369a1;">DB' + b.input.dia_mm + ' @ ' + b.input.spacing_cm + ' cm</td><td style="padding:5px 8px;border-bottom:1px solid #e2e8f0;text-align:right;">' + badge(b.allPass) + '</td></tr>',
        '<tr><td style="padding:5px 8px;border-bottom:1px solid #e2e8f0;">คอนกรีต V<sub>c</sub> (m³)</td><td style="padding:5px 8px;border-bottom:1px solid #e2e8f0;font-family:monospace;">' + f3(m.cost.concreteVolM3) + '</td><td style="padding:5px 8px;border-bottom:1px solid #e2e8f0;font-family:monospace;">' + f3(b.cost.concreteVolM3) + '</td><td style="padding:5px 8px;border-bottom:1px solid #e2e8f0;text-align:right;font-family:monospace;">' + Math.round(b.cost.concreteCost - m.cost.concreteCost).toLocaleString() + ' ฿</td></tr>',
        '<tr><td style="padding:5px 8px;border-bottom:1px solid #e2e8f0;">เหล็กเสริม W<sub>s</sub> (kg)</td><td style="padding:5px 8px;border-bottom:1px solid #e2e8f0;font-family:monospace;">' + f2(m.cost.steelWeightKg) + '</td><td style="padding:5px 8px;border-bottom:1px solid #e2e8f0;font-family:monospace;">' + f2(b.cost.steelWeightKg) + '</td><td style="padding:5px 8px;border-bottom:1px solid #e2e8f0;text-align:right;font-family:monospace;">' + Math.round(b.cost.steelCost - m.cost.steelCost).toLocaleString() + ' ฿</td></tr>',
        '<tr><td style="padding:5px 8px;border-bottom:1px solid #e2e8f0;">ไม้แบบ V<sub>f</sub> (m²)</td><td style="padding:5px 8px;border-bottom:1px solid #e2e8f0;font-family:monospace;">' + f2(m.cost.formworkAreaM2) + '</td><td style="padding:5px 8px;border-bottom:1px solid #e2e8f0;font-family:monospace;">' + f2(b.cost.formworkAreaM2) + '</td><td style="padding:5px 8px;border-bottom:1px solid #e2e8f0;text-align:right;font-family:monospace;">' + Math.round(b.cost.formworkCost - m.cost.formworkCost).toLocaleString() + ' ฿</td></tr>',
        '<tr style="background:#f8fafc;font-weight:700;"><td style="padding:6px 8px;">ราคารวม f(x) (บาท)</td><td style="padding:6px 8px;font-family:monospace;">' + Math.round(m.cost.totalCost).toLocaleString() + ' ฿</td><td style="padding:6px 8px;font-family:monospace;color:#0369a1;">' + Math.round(b.cost.totalCost).toLocaleString() + ' ฿</td><td style="padding:6px 8px;text-align:right;font-family:monospace;color:' + pctColor + ';">' + pctSign + f2(dPct) + '%</td></tr>',
        '</tbody></table></div>'
      ].join('');
    }

    return [
      '<div style="background:#ffffff;color:#0f172a;border-radius:10px;padding:16px;font-family:\'Sarabun\',\'Noto Sans Thai\',sans-serif;line-height:1.45;border:1px solid #cbd5e1;">',
      '<div style="display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #0f172a;padding-bottom:8px;margin-bottom:10px;gap:8px;flex-wrap:wrap;">',
      '<div>',
      '<div style="font-size:15px;font-weight:800;color:#0f172a;">รายการคำนวณบันได คสล. — วิธีหน่วยแรงใช้งาน (WSD, วสท. 011007-19)</div>',
      '<div style="font-size:11px;color:#475569;">f\'c = ' + r.input.fcPrime + ' ksc • เหล็ก ' + _esc(r.input.steelGrade) + ' (f<sub>y</sub>=' + r.input.fy + ' ksc) • L = ' + f2(r.input.L_m) + ' ม. • H = ' + f2(r.input.H_m) + ' ม. • ชานพัก ' + f2(r.input.landing_m) + ' ม. • LL = ' + r.input.LL + ' kg/m²</div>',
      '</div>',
      '<div style="text-align:right;">',
      '<div style="display:inline-block;background:#fee2e2;color:#b91c1c;border:1px solid #fca5a5;padding:2px 8px;border-radius:4px;font-weight:800;font-size:11px;font-family:monospace;">NOT FOR ISSUE</div>',
      '<div style="font-size:10px;color:#b45309;font-weight:700;margin-top:2px;">* รอวิศวกรยืนยัน • ขอ 135°</div>',
      '</div></div>',

      '<div style="border:1px solid #e2e8f0;border-radius:6px;overflow:hidden;font-size:11.5px;">',
      '<div style="' + rowStyle + 'display:flex;justify-content:space-between;align-items:center;gap:8px;"><div><b>1. คุณสมบัติวัสดุ (Materials)</b><br/><span style="font-family:monospace;color:#334155;">E<sub>c</sub> = ' + Math.round(r.step1.Ec).toLocaleString() + ' ksc, E<sub>s</sub> = 2.04×10⁶ ksc, n = ' + r.step1.n + ', f<sub>c</sub> = ' + f2(r.step1.fc) + ' ksc, f<sub>s</sub> = ' + f2(r.step1.fs) + ' ksc</span></div>' + badge(r.step1.pass) + '</div>',
      '<div style="' + rowStyle + 'display:flex;justify-content:space-between;align-items:center;gap:8px;"><div><b>2. เรขาคณิต &amp; ความหนาขั้นต่ำ (' + _esc(r.step2.supportLabel) + ')</b><br/><span style="font-family:monospace;color:#334155;">N<sub>r</sub>=' + r.step2.Nr + ', N<sub>t</sub>=' + r.step2.Nt + ' | S<sub>r</sub>=' + f2(r.step2.Sr) + ' cm (≤20) | T<sub>h</sub>=' + f2(r.step2.Th) + ' cm (≥25) | T<sub>less</sub>=' + f2(r.step2.T_less) + ' cm ≤ S=' + f2(r.step2.S_cm) + ' cm</span></div>' + badge(r.step2.pass) + '</div>',
      '<div style="' + rowStyle + 'display:flex;justify-content:space-between;align-items:center;gap:8px;"><div><b>3. น้ำหนักบรรทุกแนวนอน (Horizontal Load W<sub>t</sub>)</b><br/><span style="font-family:monospace;color:#334155;">W<sub>r</sub>=' + f2(r.step3.Wr) + ' + W<sub>s</sub>=' + f2(r.step3.Ws) + ' + DL<sub>other</sub>=' + f2(r.step3.DL_other) + ' + LL=' + f2(r.step3.LL) + ' = <b>' + f2(r.step3.Wt) + ' kg/m²</b></span></div>' + badge(r.step3.pass) + '</div>',
      '<div style="' + rowStyle + 'display:flex;justify-content:space-between;align-items:center;gap:8px;"><div><b>4. โมเมนต์ดัด &amp; ความลึกประสิทธิผล (b = 100 cm)</b>' + (r.step4.isCantilever ? ' <span style="color:#b45309;font-weight:700;">*</span>' : '') + '<br/><span style="font-family:monospace;color:#334155;">k=' + f3(r.step4.k) + ', j=' + f3(r.step4.j) + ', R=' + f2(r.step4.R) + ' ksc | M=' + f2(r.step4.M) + ' kg-m | d<sub>req</sub>=' + f2(r.step4.d_req) + ' cm ≤ d<sub>r</sub>=' + f2(r.step4.dr) + ' cm</span></div>' + badge(r.step4.pass) + '</div>',
      '<div style="' + rowStyle + 'display:flex;justify-content:space-between;align-items:center;gap:8px;"><div><b>5. ตรวจสอบแรงเฉือน (Shear Check)</b><br/><span style="font-family:monospace;color:#334155;">V=' + Math.round(r.step5.V).toLocaleString() + ' kg/m ≤ V<sub>c</sub>=' + Math.round(r.step5.Vc).toLocaleString() + ' kg/m</span></div>' + badge(r.step5.pass) + '</div>',
      '<div style="' + rowStyle + 'display:flex;justify-content:space-between;align-items:center;gap:8px;"><div><b>6. เหล็กเสริมรับโมเมนต์หลัก (Main Steel)</b><br/><span style="font-family:monospace;color:#334155;">A<sub>s,req</sub>=' + f2(r.step6.As_req) + ' cm²/m → <b>DB' + r.step6.dia_mm + ' @ ' + r.step6.spacing_cm + ' cm</b> (A<sub>s,prov</sub>=' + f2(r.step6.As_prov) + ' cm²/m, ' + r.step6.mainCountW + ' เส้น/กว้าง W)</span></div>' + badge(r.step6.pass) + '</div>',
      '<div style="padding:8px 10px;display:flex;justify-content:space-between;align-items:center;gap:8px;"><div><b>7. เหล็กกันร้าว/อุณหภูมิ &amp; เหล็กขั้นบันได (Shrinkage/Temp &amp; Step Steel)</b><br/><span style="font-family:monospace;color:#334155;">ρ<sub>t</sub>=' + r.step7.rhoT + ', A<sub>st,req</sub>=' + f2(r.step7.Ast_req) + ' cm²/m → <b>' + (r.step7.tempDia_mm <= 9 ? 'RB' : 'DB') + r.step7.tempDia_mm + ' @ ' + r.step7.tempSpacing_cm + ' cm</b> (A<sub>st,prov</sub>=' + f2(r.step7.Ast_prov) + ')<br/>เหล็กซิกแซกขั้นบันได: @ ' + r.step7.zigzagSpacing_cm + ' cm • เหล็กมุมขั้น: <b>RB' + r.step7.cornerDia_mm + ' = ' + r.step7.cornerBarPcs + ' เส้น</b> (2×N<sub>t</sub>, ขอ 135°)</span></div>' + badge(r.step7.pass) + '</div>',
      '</div>',

      hcaHtml,

      '<div style="margin-top:8px;font-size:10px;color:#64748b;display:flex;justify-content:space-between;flex-wrap:wrap;gap:6px;">',
      '<span>สรุปผลรวม: ' + (r.allPass ? '<b style="color:#166534;">ผ่านทุกเกณฑ์ WSD วสท. 011007-19</b>' : '<b style="color:#b91c1c;">ไม่ผ่านบางเกณฑ์ — กรุณาปรับความหนา/เหล็กเสริม *</b>') + '</span>',
      '<span>ไม่กระทบยอด BOQ / ปร.4 / ปร.5 (0.00 diff) • NOT FOR ISSUE</span>',
      '</div></div>'
    ].join('');
  }

  global.StairWsdHca = {
    DEFAULT_PRICES: DEFAULT_PRICES,
    BAR_SIZES_MM: BAR_SIZES_MM,
    BAR_SPACINGS_CM: BAR_SPACINGS_CM,
    calculateStairWsd: calculateStairWsd,
    optimizeStairWsdHCA: optimizeStairWsdHCA,
    renderStairWsdReportHtml: renderStairWsdReportHtml
  };
  global.calculateStairWsd = calculateStairWsd;
  global.optimizeStairWsdHCA = optimizeStairWsdHCA;
  global.renderStairWsdReportHtml = renderStairWsdReportHtml;
})(typeof window !== 'undefined' ? window : globalThis);
