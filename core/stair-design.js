// =============================================================================
// core/stair-design.js — Phase 7 (v10.80): Stair Design, 3D Stair + X-Ray & A4 KaTeX Report
// Classic global script (NO ES modules). Compatible with file:// & GitHub Pages.
// NEVER mutates calculateBOQ() / ปร.4 / ปร.5 totals (0.00 diff).
// Default stirrup/tie hook angle: 135° ("ขอ 135°").
// Bar/tie counts use Math.ceil(span / spacing) + 1.
// =============================================================================
(function initStairDesignModule() {
  'use strict';

  const stState = {
    type: 'uturn',            // 'straight' | 'uturn' | 'lshape' | 'cantilever'
    landingSupport: 'beam',   // 'beam' | 'cantilever'
    supportType: 'hinge',     // EP.430: 'hinge' | 'continuous_slab' | 'landing_1' | 'landing_2'
    widthM: 1.20,
    heightM: 3.20,
    waistM: 0.15,
    riserTargetM: 0.18,
    treadM: 0.28,
    landingLenM: 1.20,
    sdlKnM2: 1.50,
    llKnM2: 3.00,
    fcKsc: 240,
    fyKsc: 4000,
    floor: 1,
    originI: 0,
    originJ: 0,
    rotationDeg: 0,           // 0 | 90 | 180 | 270
    showInPlan: true,
    showIn3D: true,
    xray: true,
    activeTab: 'calc',        // 'calc' | 'svg' | 'ep430' | 'a4'
    lastSpec: null,
    lastEp430Spec: null
  };

  function _stEsc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function _stSafeNum(v, fallback, minVal) {
    const n = Number(v);
    if (!Number.isFinite(n)) return fallback;
    return minVal != null ? Math.max(minVal, n) : n;
  }

  // KaTeX online render with clean offline-safe HTML fallback for file://
  function _stMath(tex, htmlFallback, displayMode = false) {
    try {
      if (typeof window !== 'undefined' && window.katex && typeof window.katex.renderToString === 'function') {
        return window.katex.renderToString(tex, {
          throwOnError: false,
          displayMode: !!displayMode
        });
      }
    } catch (_) {}
    return displayMode
      ? `<div class="st-math-fallback my-1 px-2.5 py-1.5 rounded bg-slate-100 border border-slate-200 font-serif text-[13px] text-slate-900 overflow-x-auto">${htmlFallback}</div>`
      : `<span class="st-math-fallback font-serif text-slate-900 px-0.5">${htmlFallback}</span>`;
  }

  function calculateStairSpec(raw = stState) {
    const type = ['straight', 'uturn', 'lshape', 'cantilever'].includes(raw.type) ? raw.type : 'uturn';
    const landingSupport = raw.landingSupport === 'cantilever' ? 'cantilever' : 'beam';
    const W = _stSafeNum(raw.widthM, 1.20, 0.60);
    const H = _stSafeNum(raw.heightM, 3.20, 1.20);
    const t = _stSafeNum(raw.waistM, 0.15, 0.08);
    const rTarget = _stSafeNum(raw.riserTargetM, 0.18, 0.12);
    const T = _stSafeNum(raw.treadM, 0.28, 0.18);
    const Ll = _stSafeNum(raw.landingLenM, 1.20, 0.60);
    const sdl = _stSafeNum(raw.sdlKnM2, 1.50, 0);
    const ll = _stSafeNum(raw.llKnM2, 3.00, 0);
    const fcKsc = _stSafeNum(raw.fcKsc, 240, 150);
    const fyKsc = _stSafeNum(raw.fyKsc, 4000, 2400);

    const nRisers = Math.max(2, Math.round(H / rTarget));
    const R = H / nRisers;
    const rMm = R * 1000;
    const tMm = T * 1000;
    const comfortMm = 2 * rMm + tMm;

    const risersF1 = (type === 'straight' || type === 'cantilever') ? nRisers : Math.ceil(nRisers / 2);
    const risersF2 = (type === 'straight' || type === 'cantilever') ? 0 : (nRisers - risersF1);
    const treadsF1 = Math.max(1, risersF1 - 1);
    const treadsF2 = risersF2 > 0 ? Math.max(1, risersF2 - 1) : 0;
    const runF1 = treadsF1 * T;
    const runF2 = treadsF2 * T;
    const landingElevM = (type === 'straight' || type === 'cantilever') ? H : (risersF1 * R);

    // Effective span L (m)
    let spanL = runF1 + Ll;
    if (type === 'straight') spanL = runF1 + Math.min(Ll, 0.90);
    if (type === 'cantilever') spanL = W;
    spanL = Math.max(0.80, spanL);

    // ACI 318 Table 7.3.1.1 / min thickness
    const isCant = (type === 'cantilever' || landingSupport === 'cantilever');
    const hMinDiv = isCant ? 10 : 20;
    const hMinM = spanL / hMinDiv;
    const coverM = 0.025;
    const mainDiaMm = 12;
    const dM = Math.max(0.05, t - coverM - (mainDiaMm / 2000));

    // Slope & horizontal-projection loads (kN/m²)
    const hyp = Math.hypot(R, T);
    const cosTheta = T / hyp;
    const wWaist = (24.0 * t) / cosTheta;
    const wStep = 24.0 * (R / 2);
    const wD = wWaist + wStep + sdl;
    const wU = 1.4 * wD + 1.7 * ll; // SDM (EIT / กฎกระทรวง)

    // Design moment per meter width (kN·m/m)
    const muKnM = isCant ? (wU * spanL * spanL / 2) : (wU * spanL * spanL / 8);
    const vuKn = isCant ? (wU * spanL) : (wU * spanL / 2);

    // Flexural steel area (mm²/m) — simplified rectangular block
    const fcMpa = fcKsc * 0.0980665;
    const fyMpa = fyKsc * 0.0980665;
    const phi = 0.90;
    const jdM = 0.88 * dM;
    const asReqMm2 = (muKnM * 1e6) / (phi * fyMpa * jdM * 1000);
    const asMinMm2 = (fyMpa >= 400 ? 0.0018 : 0.0020) * 1000 * (t * 1000);
    const asDesignMm2 = Math.max(asReqMm2, asMinMm2);

    // Bar spacing & count guard: ceil(span / spacing) + 1
    const ab12 = Math.PI * mainDiaMm * mainDiaMm / 4; // ~113.1 mm²
    const mainSpaceM = Math.max(0.10, Math.min(0.20, Math.floor(((ab12 * 1000) / Math.max(1, asDesignMm2)) / 25) * 25 / 1000));
    const nMainBars = Math.ceil(W / mainSpaceM) + 1;
    const distDiaMm = 9;
    const distSpaceM = 0.20;
    const nDistBars = Math.ceil(runF1 / distSpaceM) + 1;
    const nLandingTies = landingSupport === 'cantilever' ? (Math.ceil(Ll / 0.15) + 1) : (Math.ceil(Ll / 0.20) + 1);

    // Regulatory & engineering checks (Thai Ministerial Reg. 2566 & ACI 318)
    const checks = [
      {
        id: 'ST-WIDTH',
        label: 'ความกว้างบันได (กฎกระทรวงฯ 2566)',
        value: `${W.toFixed(2)} ม. (เกณฑ์ ≥ 0.90 ม.)`,
        status: W >= 0.90 ? 'OK' : 'FAIL',
        note: W < 0.90 ? '* ต่ำกว่าเกณฑ์ขั้นต่ำ 0.90 ม. สำหรับที่พักอาศัย' : ''
      },
      {
        id: 'ST-RISER',
        label: 'ลูกตั้ง R (กฎกระทรวงฯ 2566)',
        value: `${rMm.toFixed(0)} มม. (${nRisers} ขั้น, เกณฑ์ ≤ 200 มม.)`,
        status: rMm <= 200 ? 'OK' : 'FAIL',
        note: rMm > 200 ? '* ควรเพิ่มจำนวนขั้นเพื่อลดลูกตั้ง' : ''
      },
      {
        id: 'ST-TREAD',
        label: 'ลูกนอน T (กฎกระทรวงฯ 2566)',
        value: `${tMm.toFixed(0)} มม. (เกณฑ์ ≥ 220 มม.)`,
        status: tMm >= 220 ? 'OK' : 'FAIL',
        note: tMm < 220 ? '* ควรขยายลูกนอน ≥ 220 มม.' : ''
      },
      {
        id: 'ST-2RT',
        label: 'สัดส่วนเดินสบาย (2R + T)',
        value: `${comfortMm.toFixed(0)} มม. (ช่วงแนะนำ 600–650 มม.)`,
        status: (comfortMm >= 600 && comfortMm <= 650) ? 'OK' : 'WARN',
        note: (comfortMm < 600 || comfortMm > 650) ? '* ปรับค่า R หรือ T ให้เดินสบายขึ้น' : ''
      },
      {
        id: 'ST-HMIN',
        label: `ความหนาขั้นต่ำ h_min = L/${hMinDiv} (ACI 318)`,
        value: `t = ${(t * 1000).toFixed(0)} มม. ≥ h_min = ${(hMinM * 1000).toFixed(0)} มม.`,
        status: t >= hMinM ? 'OK' : 'FAIL',
        note: t < hMinM ? '* ความหนา waist slab ต่ำกว่าเกณฑ์ ACI 318' : ''
      },
      {
        id: 'ST-HOOK',
        label: 'เหล็กปลอก/เหล็กยึดชานพัก',
        value: `ขอ 135° มาตรฐาน (RB${distDiaMm}@${Math.round(distSpaceM * 100)} ซม.)`,
        status: 'OK',
        note: landingSupport === 'cantilever' ? '* ชานพักยื่น: ตรวจสอบแรงดึง/บิดคานรับชานพักเพิ่มเติม' : ''
      }
    ];

    const hasIssue = checks.some(c => c.status !== 'OK');
    return {
      type, landingSupport,
      W, H, t, R, T, Ll, sdl, ll, fcKsc, fyKsc,
      nRisers, risersF1, risersF2, treadsF1, treadsF2,
      runF1, runF2, landingElevM,
      spanL, isCant, hMinDiv, hMinM, dM, coverM,
      cosTheta, thetaDeg: Math.acos(Math.max(-1, Math.min(1, cosTheta))) * 180 / Math.PI,
      wWaist, wStep, wD, wU, muKnM, vuKn,
      asReqMm2, asMinMm2, asDesignMm2,
      mainDiaMm, mainSpaceM, nMainBars,
      distDiaMm, distSpaceM, nDistBars, nLandingTies,
      rotationDeg: stState.rotationDeg,
      floor: stState.floor,
      checks,
      hasIssue
    };
  }

  // Isometric SVG preview + section inside #st-modal
  function renderStairPreviewSvg(spec, xray = true) {
    const W = 520, H = 260;
    const concFill = xray ? 'rgba(148,163,184,0.18)' : 'rgba(100,116,139,0.55)';
    const concStroke = xray ? '#334155' : '#0f172a';
    const scale = Math.min(155 / Math.max(1.5, spec.runF1 + spec.Ll), 130 / Math.max(1.5, spec.landingElevM));
    const x0 = 56, y0 = 200;
    const runPx = spec.runF1 * scale;
    const risePx = spec.landingElevM * scale;
    const llPx = spec.Ll * scale;
    const tPx = Math.max(8, spec.t * scale);

    // Build stepped profile
    const pts = [`${x0},${y0}`];
    const nSteps = Math.max(1, spec.treadsF1);
    const sx = runPx / nSteps;
    const sy = risePx / Math.max(1, spec.risersF1);
    for (let i = 0; i < nSteps; i++) {
      pts.push(`${(x0 + i * sx).toFixed(1)},${(y0 - (i + 1) * sy).toFixed(1)}`);
      pts.push(`${(x0 + (i + 1) * sx).toFixed(1)},${(y0 - (i + 1) * sy).toFixed(1)}`);
    }
    const topX = x0 + runPx;
    const topY = y0 - risePx;
    pts.push(`${(topX + llPx).toFixed(1)},${topY.toFixed(1)}`);
    pts.push(`${(topX + llPx).toFixed(1)},${(topY + tPx).toFixed(1)}`);
    pts.push(`${topX.toFixed(1)},${(topY + tPx).toFixed(1)}`);
    pts.push(`${x0.toFixed(1)},${(y0 + tPx).toFixed(1)}`);

    const rebarLine = `<polyline points="${(x0 + 6).toFixed(1)},${(y0 + tPx - 4).toFixed(1)} ${(topX + 2).toFixed(1)},${(topY + tPx - 4).toFixed(1)} ${(topX + llPx - 6).toFixed(1)},${(topY + tPx - 4).toFixed(1)}" fill="none" stroke="#dc2626" stroke-width="2.2" stroke-linecap="round"/>`;
    const topTie = `<polyline points="${(topX - 28).toFixed(1)},${(topY + 6).toFixed(1)} ${(topX + llPx - 6).toFixed(1)},${(topY + 6).toFixed(1)} ${(topX + llPx - 6).toFixed(1)},${(topY + tPx - 4).toFixed(1)}" fill="none" stroke="#2563eb" stroke-width="1.8" stroke-dasharray="${spec.landingSupport === 'cantilever' ? 'none' : '4,2'}"/>`;

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="100%" style="max-width:${W}px;display:block;margin:0 auto;background:#ffffff;border-radius:8px;">
      <rect x="0" y="0" width="${W}" height="${H}" fill="#ffffff"/>
      <rect x="4" y="4" width="${W - 8}" height="${H - 8}" fill="none" stroke="#0f172a" stroke-width="1.4" rx="4"/>
      <text x="16" y="24" font-family="system-ui, sans-serif" font-size="12" font-weight="800" fill="#0f172a">รูปตัดบันได ST1 (${_stEsc(spec.type.toUpperCase())}) • ${xray ? 'X-Ray โปร่งใส' : 'คอนกรีตทึบ'} • หมุน ${spec.rotationDeg}°</text>
      <text x="16" y="40" font-family="ui-monospace, Menlo, monospace" font-size="9.5" fill="#475569">R=${(spec.R * 1000).toFixed(0)} มม. (${spec.nRisers} ขั้น) | T=${(spec.T * 1000).toFixed(0)} มม. | t=${(spec.t * 1000).toFixed(0)} มม. | เหล็กหลัก ${spec.nMainBars}-DB${spec.mainDiaMm} | ปลอกขอ 135°</text>
      <polygon points="${pts.join(' ')}" fill="${concFill}" stroke="${concStroke}" stroke-width="1.6"/>
      ${rebarLine}
      ${topTie}
      <text x="${(x0 + runPx / 2).toFixed(1)}" y="${(y0 + tPx + 18).toFixed(1)}" text-anchor="middle" font-family="ui-monospace, Menlo, monospace" font-size="9.5" font-weight="700" fill="#0f172a">L_run = ${spec.runF1.toFixed(2)} ม.</text>
      <text x="${(topX + llPx / 2).toFixed(1)}" y="${(topY - 8).toFixed(1)}" text-anchor="middle" font-family="ui-monospace, Menlo, monospace" font-size="9.5" font-weight="700" fill="#1d4ed8">L_l = ${spec.Ll.toFixed(2)} ม.</text>
      <line x1="20" y1="${H - 28}" x2="${W - 20}" y2="${H - 28}" stroke="#e2e8f0" stroke-width="1"/>
      <text x="${W / 2}" y="${H - 12}" text-anchor="middle" font-family="ui-monospace, Menlo, monospace" font-size="9.2" font-weight="800" fill="#b91c1c">NOT FOR ISSUE — แบบช่วยออกแบบ ห้ามใช้ก่อสร้างจนกว่าวิศวกรจะลงนาม *</text>
    </svg>`;
  }

  // A4 Printable Calculation Sheet (KaTeX + Offline-safe HTML Math fallback)
  function stBuildA4ReportHtml(spec) {
    const eqHmin = _stMath(
      `h_{\\min} = \\frac{L}{${spec.hMinDiv}} = \\frac{${spec.spanL.toFixed(2)}}{${spec.hMinDiv}} = ${spec.hMinM.toFixed(3)}\\text{ m}`,
      `<i>h</i><sub>min</sub> = <i>L</i> / ${spec.hMinDiv} = ${spec.spanL.toFixed(2)} / ${spec.hMinDiv} = <b>${spec.hMinM.toFixed(3)} m</b>`,
      true
    );
    const eqD = _stMath(
      `d = t - c - \\frac{d_b}{2} = ${spec.t.toFixed(3)} - ${spec.coverM.toFixed(3)} - \\frac{${(spec.mainDiaMm / 1000).toFixed(3)}}{2} = ${spec.dM.toFixed(3)}\\text{ m}`,
      `<i>d</i> = <i>t</i> − <i>c</i> − <i>d<sub>b</sub></i>/2 = ${spec.t.toFixed(3)} − ${spec.coverM.toFixed(3)} − ${(spec.mainDiaMm / 2000).toFixed(3)} = <b>${spec.dM.toFixed(3)} m</b>`,
      true
    );
    const eqWwaist = _stMath(
      `w_{\\text{waist}} = \\frac{24 \\cdot t}{\\cos\\theta} = \\frac{24 \\times ${spec.t.toFixed(2)}}{${spec.cosTheta.toFixed(3)}} = ${spec.wWaist.toFixed(2)}\\text{ kN/m}^2`,
      `<i>w</i><sub>waist</sub> = (24 · <i>t</i>) / cos(θ) = (24 × ${spec.t.toFixed(2)}) / ${spec.cosTheta.toFixed(3)} = <b>${spec.wWaist.toFixed(2)} kN/m²</b>`,
      true
    );
    const eqWstep = _stMath(
      `w_{\\text{step}} = 24 \\cdot \\frac{R}{2} = 24 \\times \\frac{${spec.R.toFixed(3)}}{2} = ${spec.wStep.toFixed(2)}\\text{ kN/m}^2`,
      `<i>w</i><sub>step</sub> = 24 · (<i>R</i> / 2) = 24 × ${(spec.R / 2).toFixed(3)} = <b>${spec.wStep.toFixed(2)} kN/m²</b>`,
      true
    );
    const eqWu = _stMath(
      `w_u = 1.4(w_{\\text{waist}}+w_{\\text{step}}+SDL) + 1.7LL = ${spec.wU.toFixed(2)}\\text{ kN/m}^2`,
      `<i>w<sub>u</sub></i> = 1.4(${spec.wWaist.toFixed(2)} + ${spec.wStep.toFixed(2)} + ${spec.sdl.toFixed(2)}) + 1.7(${spec.ll.toFixed(2)}) = <b>${spec.wU.toFixed(2)} kN/m²</b>`,
      true
    );
    const eqMu = _stMath(
      `M_u = \\frac{w_u L^2}{${spec.isCant ? '2' : '8'}} = \\frac{${spec.wU.toFixed(2)} \\times ${spec.spanL.toFixed(2)}^2}{${spec.isCant ? '2' : '8'}} = ${spec.muKnM.toFixed(2)}\\text{ kN}\\cdot\\text{m/m}`,
      `<i>M<sub>u</sub></i> = <i>w<sub>u</sub>L</i>² / ${spec.isCant ? '2' : '8'} = (${spec.wU.toFixed(2)} × ${spec.spanL.toFixed(2)}²) / ${spec.isCant ? '2' : '8'} = <b>${spec.muKnM.toFixed(2)} kN·m/m</b>`,
      true
    );

    const katexOnline = (typeof window !== 'undefined' && window.katex && typeof window.katex.renderToString === 'function');
    return `
      <div class="bg-white text-slate-900 rounded-lg border border-slate-300 p-3 sm:p-5 space-y-3 text-xs max-w-[794px] mx-auto shadow-sm" style="box-sizing:border-box;">
        <div class="flex items-start justify-between gap-2 border-b-2 border-slate-900 pb-2 flex-wrap">
          <div>
            <div class="font-black text-sm">รายการคำนวณบันได คสล. (A4 Calculation Sheet — ST1)</div>
            <div class="text-[10.5px] text-slate-600 font-mono">กฎกระทรวงฯ พ.ศ. 2566 &amp; ACI 318 • f'c=${spec.fcKsc} ksc, fy=${spec.fyKsc} ksc • ${katexOnline ? 'KaTeX' : 'Offline HTML Math Fallback'}</div>
          </div>
          <span class="px-2 py-0.5 rounded border border-rose-500 bg-rose-50 text-rose-700 font-mono font-black text-[10px]">NOT FOR ISSUE *</span>
        </div>
        <div class="space-y-1">
          <div class="font-bold text-slate-800">1. เรขาคณิต &amp; ความหนาขั้นต่ำ (Geometry &amp; Minimum Thickness)</div>
          <div>ชนิดบันได: <b>${_stEsc(spec.type)}</b> | ชานพัก: <b>${spec.landingSupport === 'cantilever' ? 'ยื่น (Cantilever)*' : 'มีคานรับ (Beam-supported)'}</b> | กว้าง W = <b>${spec.W.toFixed(2)} ม.</b> | สูง H = <b>${spec.H.toFixed(2)} ม.</b> (${spec.nRisers} ขั้น, R = ${(spec.R * 1000).toFixed(0)} มม., T = ${(spec.T * 1000).toFixed(0)} มม.)</div>
          ${eqHmin}
          ${eqD}
        </div>
        <div class="space-y-1">
          <div class="font-bold text-slate-800">2. น้ำหนักบรรทุกฉายในแนวราบ (Horizontal-Projection Loads)</div>
          ${eqWwaist}
          ${eqWstep}
          ${eqWu}
        </div>
        <div class="space-y-1">
          <div class="font-bold text-slate-800">3. โมเมนต์ดัด &amp; เหล็กเสริม (Flexure &amp; Reinforcement — ขอ 135°)</div>
          ${eqMu}
          <div class="font-mono text-[11px] bg-slate-50 border border-slate-200 rounded p-2">
            As,req = ${spec.asReqMm2.toFixed(0)} mm²/m | As,min = ${spec.asMinMm2.toFixed(0)} mm²/m → ใช้เหล็กหลัก <b>DB${spec.mainDiaMm}@${Math.round(spec.mainSpaceM * 100)} ซม.</b> (${spec.nMainBars} เส้น, ceil(W/s)+1)<br/>
            เหล็กกันร้าว/ปลอกยึดชานพัก: <b>RB${spec.distDiaMm}@${Math.round(spec.distSpaceM * 100)} ซม.</b> (${spec.nDistBars} เส้น/ช่วง, ปลอกชานพัก ${spec.nLandingTies} วง) — <b>ขอ 135°</b> *
          </div>
        </div>
        <div class="text-[10px] text-rose-700 font-bold border-t border-slate-200 pt-1.5">
          * หมายเหตุ: ไม่มีการปรับแก้ยอด calculateBOQ() / ปร.4 / ปร.5 (0.00 diff) — รายการคำนวณนี้เป็นฉบับร่างสำหรับวิศวกรตรวจสอบและลงนาม
        </div>
      </div>`;
  }

  // Build 3D stair boxes & interior rebar segments (connects floor fl to fl+1)
  function getStair3DGeometry(spec = stState.lastSpec || calculateStairSpec(stState)) {
    const fl = Math.max(1, Number(stState.floor) || 1);
    const zBase = (typeof LEVEL_Z !== 'undefined' && Number.isFinite(LEVEL_Z[fl])) ? LEVEL_Z[fl] : 0;
    const zTop = (typeof LEVEL_Z !== 'undefined' && Number.isFinite(LEVEL_Z[fl + 1])) ? LEVEL_Z[fl + 1] : (zBase + spec.H);
    const x0 = (typeof gridX !== 'undefined' && Array.isArray(gridX) && stState.originI > 0)
      ? gridX.slice(0, stState.originI).reduce((a, b) => a + b, 0) : 0;
    const y0 = (typeof gridY !== 'undefined' && Array.isArray(gridY) && stState.originJ > 0)
      ? gridY.slice(0, stState.originJ).reduce((a, b) => a + b, 0) : 0;
    const rad = ((stState.rotationDeg || 0) * Math.PI) / 180;
    const rotPt = (lx, ly) => ({
      x: x0 + lx * Math.cos(rad) - ly * Math.sin(rad),
      y: y0 + lx * Math.sin(rad) + ly * Math.cos(rad)
    });
    return { fl, zBase, zTop, x0, y0, rad, rotPt, spec, opacity: stState.xray ? 0.18 : 0.65, depthWrite: !stState.xray };
  }

  // Draw connected 3D stair flights & landings into main 3D canvas renderer
  function drawStairIn3D(ctx, project, isDark3D, isXRay3D) {
    if (!stState.showIn3D) return;
    const spec = stState.lastSpec || calculateStairSpec(stState);
    const g = getStair3DGeometry(spec);
    const useXRay = isXRay3D || stState.xray;
    const concFill = useXRay ? 'rgba(148,163,184,0.18)' : (isDark3D ? 'rgba(148,163,184,0.58)' : 'rgba(100,116,139,0.45)');
    const concStroke = useXRay ? 'rgba(56,189,248,0.65)' : (isDark3D ? '#cbd5e1' : '#334155');
    const stepH = (g.zTop - g.zBase) / Math.max(2, spec.nRisers);
    const sx = spec.runF1 / Math.max(1, spec.treadsF1);

    ctx.save();
    const drawQuad = (pts3D, fill, stroke, lw = 1.0) => {
      const p2 = pts3D.map(pt => project(pt.x, pt.y, pt.z));
      ctx.fillStyle = fill;
      ctx.strokeStyle = stroke;
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.moveTo(p2[0].x, p2[0].y);
      for (let i = 1; i < p2.length; i++) ctx.lineTo(p2[i].x, p2[i].y);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    };

    // Flight 1 (connects zBase -> zMid/zTop)
    const f1TopZ = g.zBase + spec.risersF1 * stepH;
    const a0 = g.rotPt(0, 0), a1 = g.rotPt(spec.runF1, 0), a2 = g.rotPt(spec.runF1, spec.W), a3 = g.rotPt(0, spec.W);
    drawQuad(
      [{ ...a0, z: g.zBase }, { ...a1, z: f1TopZ }, { ...a2, z: f1TopZ }, { ...a3, z: g.zBase }],
      concFill, concStroke, useXRay ? 1.0 : 1.3
    );

    // Landing slab connecting Flight 1 & Flight 2
    const l0 = g.rotPt(spec.runF1, 0);
    const l1 = g.rotPt(spec.runF1 + spec.Ll, 0);
    const lW = (spec.type === 'uturn') ? (spec.W * 2 + 0.10) : spec.W;
    const l2 = g.rotPt(spec.runF1 + spec.Ll, lW);
    const l3 = g.rotPt(spec.runF1, lW);
    drawQuad(
      [{ ...l0, z: f1TopZ }, { ...l1, z: f1TopZ }, { ...l2, z: f1TopZ }, { ...l3, z: f1TopZ }],
      concFill, concStroke, 1.2
    );

    // Flight 2 (for U-turn & L-shape, connecting landing -> upper floor zTop)
    if (spec.risersF2 > 0) {
      const b0 = spec.type === 'lshape' ? g.rotPt(spec.runF1, spec.W) : g.rotPt(spec.runF1, spec.W + 0.10);
      const b1 = spec.type === 'lshape' ? g.rotPt(spec.runF1 + spec.W, spec.W) : g.rotPt(spec.runF1, lW);
      const b2 = spec.type === 'lshape' ? g.rotPt(spec.runF1 + spec.W, spec.W + spec.runF2) : g.rotPt(0, lW);
      const b3 = spec.type === 'lshape' ? g.rotPt(spec.runF1, spec.W + spec.runF2) : g.rotPt(0, spec.W + 0.10);
      drawQuad(
        [{ ...b0, z: f1TopZ }, { ...b1, z: f1TopZ }, { ...b2, z: g.zTop }, { ...b3, z: g.zTop }],
        concFill, concStroke, 1.2
      );
      if (useXRay) {
        ctx.strokeStyle = '#ef4444';
        ctx.lineWidth = 1.6;
        const rA = project((b0.x + b1.x) / 2, (b0.y + b1.y) / 2, f1TopZ - 0.04);
        const rB = project((b2.x + b3.x) / 2, (b2.y + b3.y) / 2, g.zTop - 0.04);
        ctx.beginPath(); ctx.moveTo(rA.x, rA.y); ctx.lineTo(rB.x, rB.y); ctx.stroke();
      }
    }

    // Interior X-Ray rebar lines for Flight 1 (EP.430 main bottom + starter + top L/4 negative-moment bars)
    if (useXRay) {
      const ep = (typeof buildStairEp430Spec === 'function')
        ? buildStairEp430Spec({
            widthMm: spec.W * 1000,
            spanHorizMm: (spec.runF1 + spec.Ll) * 1000,
            riseMm: (f1TopZ - g.zBase) * 1000,
            waistMm: spec.t * 1000,
            supportType: stState.supportType,
            mainSpacingMm: Math.round(spec.mainSpaceM * 1000),
            distSpacingMm: Math.round(spec.distSpaceM * 1000),
            barDiaMm: spec.mainDiaMm
          })
        : null;
      // Main bottom bars (blue) + bottom starter lap extension
      ctx.strokeStyle = '#1d4ed8';
      ctx.lineWidth = 1.7;
      for (let i = 0; i <= 2; i++) {
        const yOff = 0.12 + (i * (spec.W - 0.24)) / 2;
        const r0 = project(g.rotPt(-0.20, yOff).x, g.rotPt(-0.20, yOff).y, g.zBase - 0.03);
        const r1 = project(g.rotPt(spec.runF1 + spec.Ll * 0.85, yOff).x, g.rotPt(spec.runF1 + spec.Ll * 0.85, yOff).y, f1TopZ - 0.03);
        ctx.beginPath(); ctx.moveTo(r0.x, r0.y); ctx.lineTo(r1.x, r1.y); ctx.stroke();
      }
      // Top L/4 negative-moment / starter bars (red dashed) per EP.430 supportType
      const topEnds = ep ? ep.starterBars.top.ends : 'none';
      if (topEnds === 'one' || topEnds === 'both') {
        ctx.save();
        ctx.strokeStyle = '#dc2626';
        ctx.lineWidth = 1.9;
        ctx.setLineDash([5, 3]);
        const yMid = spec.W * 0.5;
        const zL4 = g.zBase + (f1TopZ - g.zBase) * 0.25;
        const pStartA = project(g.rotPt(-0.25, yMid).x, g.rotPt(-0.25, yMid).y, g.zBase + 0.03);
        const pStartB = project(g.rotPt(spec.runF1 * 0.25, yMid).x, g.rotPt(spec.runF1 * 0.25, yMid).y, zL4 + 0.03);
        ctx.beginPath(); ctx.moveTo(pStartA.x, pStartA.y); ctx.lineTo(pStartB.x, pStartB.y); ctx.stroke();
        if (topEnds === 'both') {
          const zTopL4 = f1TopZ - (f1TopZ - g.zBase) * 0.25;
          const pEndA = project(g.rotPt(spec.runF1 * 0.75, yMid).x, g.rotPt(spec.runF1 * 0.75, yMid).y, zTopL4 + 0.03);
          const pEndB = project(g.rotPt(spec.runF1 + spec.Ll * 0.45, yMid).x, g.rotPt(spec.runF1 + spec.Ll * 0.45, yMid).y, f1TopZ + 0.03);
          ctx.beginPath(); ctx.moveTo(pEndA.x, pEndA.y); ctx.lineTo(pEndB.x, pEndB.y); ctx.stroke();
        }
        ctx.restore();
      }
      // Step ticks
      ctx.strokeStyle = 'rgba(248,250,252,0.35)';
      ctx.lineWidth = 0.8;
      for (let s = 1; s < Math.min(spec.treadsF1, 12); s++) {
        const lx = s * sx;
        const lz = g.zBase + s * stepH;
        const pL = project(g.rotPt(lx, 0).x, g.rotPt(lx, 0).y, lz);
        const pR = project(g.rotPt(lx, spec.W).x, g.rotPt(lx, spec.W).y, lz);
        ctx.beginPath(); ctx.moveTo(pL.x, pL.y); ctx.lineTo(pR.x, pR.y); ctx.stroke();
      }
    }
    ctx.restore();
  }

  // Draw rotated 2D stair symbol in plan view (0 / 90 / 180 / 270 deg)
  function drawStairIn2DPlan(ctx, xs, ys, scale, isBW) {
    if (!stState.showInPlan) return;
    if (!Array.isArray(xs) || !Array.isArray(ys) || xs.length === 0 || ys.length === 0) return;
    const spec = stState.lastSpec || calculateStairSpec(stState);
    const ox = xs[Math.min(stState.originI, xs.length - 1)];
    const oy = ys[Math.min(stState.originJ, ys.length - 1)];
    const wPx = spec.W * scale;
    const runPx = spec.runF1 * scale;
    const llPx = spec.Ll * scale;

    ctx.save();
    ctx.translate(ox, oy);
    ctx.rotate((stState.rotationDeg * Math.PI) / 180);
    ctx.fillStyle = isBW ? 'rgba(241,245,249,0.75)' : 'rgba(224,242,254,0.65)';
    ctx.strokeStyle = isBW ? '#0f172a' : '#0284c7';
    ctx.lineWidth = 1.4;
    ctx.fillRect(0, 0, runPx + llPx, wPx);
    ctx.strokeRect(0, 0, runPx + llPx, wPx);

    const nDraw = Math.min(12, Math.max(1, spec.treadsF1));
    ctx.lineWidth = 0.8;
    for (let i = 1; i <= nDraw; i++) {
      const tx = (runPx * i) / nDraw;
      ctx.beginPath(); ctx.moveTo(tx, 0); ctx.lineTo(tx, wPx); ctx.stroke();
    }
    ctx.fillStyle = isBW ? '#0f172a' : '#0369a1';
    ctx.font = 'bold 9.5px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`ST1 UP (${stState.rotationDeg}°)`, runPx * 0.5, wPx * 0.5 + 3);
    ctx.restore();
  }

  function stSyncFromInputs() {
    const g = (id) => document.getElementById(id);
    if (g('st-type')) stState.type = g('st-type').value;
    if (g('st-landing-sup')) stState.landingSupport = g('st-landing-sup').value;
    if (g('st-support-type')) stState.supportType = g('st-support-type').value;
    if (g('st-w')) stState.widthM = _stSafeNum(g('st-w').value, stState.widthM, 0.60);
    if (g('st-h')) stState.heightM = _stSafeNum(g('st-h').value, stState.heightM, 1.20);
    if (g('st-t')) stState.waistM = _stSafeNum(g('st-t').value, stState.waistM, 0.08);
    if (g('st-r')) stState.riserTargetM = _stSafeNum(g('st-r').value, stState.riserTargetM, 0.12);
    if (g('st-tread')) stState.treadM = _stSafeNum(g('st-tread').value, stState.treadM, 0.18);
    if (g('st-ll')) stState.landingLenM = _stSafeNum(g('st-ll').value, stState.landingLenM, 0.60);
    if (g('st-sdl')) stState.sdlKnM2 = _stSafeNum(g('st-sdl').value, stState.sdlKnM2, 0);
    if (g('st-lload')) stState.llKnM2 = _stSafeNum(g('st-lload').value, stState.llKnM2, 0);
    if (g('st-fc')) stState.fcKsc = _stSafeNum(g('st-fc').value, stState.fcKsc, 150);
    if (g('st-fy')) stState.fyKsc = _stSafeNum(g('st-fy').value, stState.fyKsc, 2400);
    if (g('st-chk-xray')) stState.xray = !!g('st-chk-xray').checked;
    if (g('st-chk-plan')) stState.showInPlan = !!g('st-chk-plan').checked;
    if (g('st-chk-3d')) stState.showIn3D = !!g('st-chk-3d').checked;
    stRenderModal();
    if (typeof draw === 'function') draw();
  }

  function stCycleRotation() {
    stState.rotationDeg = (stState.rotationDeg + 90) % 360;
    const lbl = document.getElementById('st-rot-label');
    if (lbl) lbl.innerText = `${stState.rotationDeg}°`;
    stRenderModal();
    if (typeof draw === 'function') draw();
  }

  function stSetTab(tab) {
    stState.activeTab = ['calc', 'svg', 'ep430', 'a4', 'wsd'].includes(tab) ? tab : 'calc';
    ['calc', 'svg', 'ep430', 'a4', 'wsd'].forEach(k => {
      const btn = document.getElementById(`st-tab-${k}`);
      const pane = document.getElementById(`st-pane-${k}`);
      if (btn) {
        btn.className = (k === stState.activeTab)
          ? 'px-2.5 py-1 rounded-md bg-sky-500 text-slate-950 font-black text-xs transition'
          : 'px-2.5 py-1 rounded-md bg-slate-800 text-slate-300 hover:text-white font-bold text-xs transition';
      }
      if (pane) pane.classList.toggle('hidden', k !== stState.activeTab);
    });
    stRenderModal();
  }

  function stGetWsdInput(spec) {
    const g = (id) => document.getElementById(id);
    const grade = g('st-wsd-grade') ? g('st-wsd-grade').value : 'SD30';
    const sup = g('st-wsd-sup') ? g('st-wsd-sup').value : 'simple';
    const diaMm = g('st-wsd-dia') ? _stSafeNum(g('st-wsd-dia').value, 12, 12) : 12;
    const spCm = g('st-wsd-sp') ? _stSafeNum(g('st-wsd-sp').value, 15, 7.5) : 15;
    const dlOther = g('st-wsd-dl') ? _stSafeNum(g('st-wsd-dl').value, 100, 0) : 100;
    const cc = g('st-wsd-cc') ? _stSafeNum(g('st-wsd-cc').value, 2431, 500) : 2431;
    const csRaw = g('st-wsd-cs') ? String(g('st-wsd-cs').value || '').trim() : '';
    const cf = g('st-wsd-cf') ? _stSafeNum(g('st-wsd-cf').value, 770, 100) : 770;
    const prices = {
      concretePerM3: cc,
      formworkPerM2: cf
    };
    if (csRaw !== '' && Number.isFinite(Number(csRaw)) && Number(csRaw) > 0) {
      const csVal = Number(csRaw);
      prices.steelPerKg = { 9: csVal, 10: csVal, 12: csVal, 16: csVal, 20: csVal, 25: csVal, 28: csVal };
    }
    const flightH = spec.type === 'uturn' ? spec.H / 2 : spec.H;
    const flightL = Math.max(0.8, spec.runF1 || 3.0);
    const nr = Math.max(2, Math.round(flightH / Math.max(0.12, spec.R || 0.175)));
    return {
      fcPrime: spec.fcKsc || 240,
      steelGrade: grade,
      H_m: flightH,
      L_m: flightL,
      landing_m: spec.Ll || 1.0,
      W_m: spec.W || 1.2,
      Nr: nr,
      S_cm: Math.max(8, (spec.t || 0.15) * 100),
      cover_cm: 2.5,
      DL_other: dlOther,
      LL: Math.round((spec.llKnM2 || 3.0) * 100),
      supportCondition: sup,
      dia_mm: diaMm,
      spacing_cm: spCm,
      tempDia_mm: 9,
      tempSpacing_cm: 20,
      cornerDia_mm: 9,
      prices
    };
  }

  function stRunHcaOptimizer() {
    if (typeof optimizeStairWsdHCA !== 'function') return;
    const spec = stState.lastSpec || calculateStairSpec(stState);
    const inp = stGetWsdInput(spec);
    stState.lastHcaResult = optimizeStairWsdHCA(inp, { maxSteps: 3000 });
    stSetTab('wsd');
  }

  function stRenderModal() {
    const spec = calculateStairSpec(stState);
    stState.lastSpec = spec;
    const rotLbl = document.getElementById('st-rot-label');
    if (rotLbl) rotLbl.innerText = `${stState.rotationDeg}°`;

    const ep430Spec = (typeof buildStairEp430Spec === 'function')
      ? buildStairEp430Spec({
          widthMm: Math.round(spec.W * 1000),
          spanHorizMm: Math.round((spec.runF1 + spec.Ll) * 1000),
          riseMm: Math.round(spec.H * 1000),
          waistMm: Math.round(spec.t * 1000),
          supportType: stState.supportType,
          mainSpacingMm: Math.round(spec.mainSpaceM * 1000),
          distSpacingMm: Math.round(spec.distSpaceM * 1000),
          barDiaMm: spec.mainDiaMm
        })
      : null;
    stState.lastEp430Spec = ep430Spec;

    const calcWrap = document.getElementById('st-checks-wrap');
    if (calcWrap) {
      const badgeCls = (s) => s === 'OK'
        ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
        : (s === 'WARN' ? 'bg-amber-500/20 text-amber-300 border-amber-500/40' : 'bg-rose-500/20 text-rose-300 border-rose-500/40');
      calcWrap.innerHTML = `
        <div class="grid grid-cols-2 sm:grid-cols-4 gap-1.5 mb-2 text-[10.5px] font-mono">
          <div class="bg-slate-800 border border-slate-700 rounded-lg p-1.5"><div class="text-slate-400">h_min</div><div class="font-black text-sky-300">${(spec.hMinM * 1000).toFixed(0)} มม.</div></div>
          <div class="bg-slate-800 border border-slate-700 rounded-lg p-1.5"><div class="text-slate-400">d (effective)</div><div class="font-black text-emerald-300">${(spec.dM * 1000).toFixed(0)} มม.</div></div>
          <div class="bg-slate-800 border border-slate-700 rounded-lg p-1.5"><div class="text-slate-400">w_u (แนวนอน)</div><div class="font-black text-amber-300">${spec.wU.toFixed(2)} kN/m²</div></div>
          <div class="bg-slate-800 border border-slate-700 rounded-lg p-1.5"><div class="text-slate-400">M_u</div><div class="font-black text-rose-300">${spec.muKnM.toFixed(2)} kN·m/m</div></div>
        </div>
        <div class="space-y-1.5">
          ${spec.checks.map(c => `
            <div class="flex items-start justify-between gap-2 bg-slate-800/80 border border-slate-700 rounded-lg px-2.5 py-1.5 text-[11px]">
              <div class="min-w-0">
                <div class="font-bold text-slate-100">${_stEsc(c.label)}</div>
                <div class="font-mono text-[10px] text-slate-300">${_stEsc(c.value)}</div>
                ${c.note ? `<div class="text-[10px] text-amber-300 font-semibold">${_stEsc(c.note)}</div>` : ''}
              </div>
              <span class="px-1.5 py-0.5 rounded border font-mono font-bold text-[9.5px] shrink-0 ${badgeCls(c.status)}">${c.status}</span>
            </div>`).join('')}
        </div>`;
    }

    const svgWrap = document.getElementById('st-svg-wrap');
    if (svgWrap) svgWrap.innerHTML = renderStairPreviewSvg(spec, stState.xray);

    const epWrap = document.getElementById('st-ep430-wrap');
    if (epWrap && ep430Spec && typeof renderStairEp430Svg === 'function') {
      const topEndsTxt = ep430Spec.starterBars.top.ends === 'both'
        ? 'ทั้ง 2 ด้าน (L/4 หัว-ท้าย)'
        : (ep430Spec.starterBars.top.ends === 'one' ? '1 ด้าน (L/4)' : 'ไม่มีเหล็กบนฝาก (Hinge)');
      epWrap.innerHTML = `
        <div class="bg-white rounded-xl p-2 shadow-lg overflow-x-auto border border-slate-700/60">
          ${renderStairEp430Svg(ep430Spec)}
        </div>
        <div class="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
          <div class="bg-slate-900 border border-slate-700 rounded-lg p-2.5 space-y-0.5">
            <div class="font-black text-sky-300">🔩 เหล็กเดือยฝากล่าง (Starter Bottom)</div>
            <div class="font-mono text-slate-200">${ep430Spec.starterBars.bottom.count} เส้น (DB${ep430Spec.barDiaMm}@${ep430Spec.mainSpacingMm} มม.)</div>
            <div class="font-mono text-slate-400">Ld = ${ep430Spec.lapLdMm} มม. • 12d = ${ep430Spec.hook12dMm} มม. • ขอ ${ep430Spec.hookDefault}</div>
          </div>
          <div class="bg-slate-900 border border-slate-700 rounded-lg p-2.5 space-y-0.5">
            <div class="font-black text-rose-300">↗ เหล็กบน L/4 (Negative / Starter Top)</div>
            <div class="font-mono text-slate-200">${topEndsTxt} • ${ep430Spec.starterBars.top.count} เส้น</div>
            <div class="font-mono text-slate-400">ระยะ L/4 = ${ep430Spec.negZoneMm} มม. • ${ep430Spec.draftStamp}${ep430Spec.needsReview ? ' * รอวิศวกรยืนยัน' : ' *'}</div>
          </div>
        </div>`;
    }

    const a4Wrap = document.getElementById('st-a4-wrap');
    if (a4Wrap) a4Wrap.innerHTML = stBuildA4ReportHtml(spec);

    const wsdWrap = document.getElementById('st-wsd-wrap');
    if (wsdWrap && typeof calculateStairWsd === 'function' && typeof renderStairWsdReportHtml === 'function') {
      const wsdInp = stGetWsdInput(spec);
      const wsdRes = calculateStairWsd(wsdInp);
      stState.lastWsdResult = wsdRes;
      wsdWrap.innerHTML = renderStairWsdReportHtml(wsdRes, stState.lastHcaResult || null);
    }
  }

  function openStairModal() {
    const modal = document.getElementById('st-modal');
    if (!modal) return;
    modal.classList.remove('hidden');
    stRenderModal();
  }

  function closeStairModal() {
    const modal = document.getElementById('st-modal');
    if (modal) modal.classList.add('hidden');
  }

  function stPrintA4Report() {
    stSetTab('a4');
    if (typeof window !== 'undefined' && typeof window.print === 'function') {
      window.print();
    }
  }

  // Expose classic global API
  window.stState = stState;
  window.calculateStairSpec = calculateStairSpec;
  window.renderStairPreviewSvg = renderStairPreviewSvg;
  window.stBuildA4ReportHtml = stBuildA4ReportHtml;
  window.getStair3DGeometry = getStair3DGeometry;
  window.drawStairIn3D = drawStairIn3D;
  window.drawStairIn2DPlan = drawStairIn2DPlan;
  window.stSyncFromInputs = stSyncFromInputs;
  window.stCycleRotation = stCycleRotation;
  window.stSetTab = stSetTab;
  window.stRenderModal = stRenderModal;
  window.openStairModal = openStairModal;
  window.closeStairModal = closeStairModal;
  window.stPrintA4Report = stPrintA4Report;
  window.stGetWsdInput = stGetWsdInput;
  window.stRunHcaOptimizer = stRunHcaOptimizer;
})();
