/**
 * RC Plan Pro — Steel Roof Framing Calculation Sheet (A4 Printable — EIT / AISC LRFD)
 * Classic global script (NO ES modules) — file:// & GitHub Pages compatible.
 * Driven directly by calculateRoofSteelModel() in core/roof-steel.js.
 * ZERO mutation to global calculateBOQ() / core/rc-design.js.
 */
(function initRoofSteelCalc(global) {
  'use strict';

  const rscalcState = {
    llKgM2: 30,       // Roof live load (kg/m², EIT 30-50)
    wlKgM2: 50,       // Basic wind pressure (kg/m²)
    ceilDlKgM2: 15,   // Ceiling + MEP dead load (kg/m²)
    fyKsc: 2400,      // SS400 yield strength (ksc)
    eKsc: 2040000     // Steel elastic modulus (ksc)
  };

  function _esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function _f(v, d = 2) {
    const n = Number(v);
    return Number.isFinite(n) ? n.toFixed(d) : '0.00';
  }

  function _badge(pass) {
    return pass
      ? '<span style="display:inline-block;padding:2px 7px;border-radius:4px;background:#dcfce7;color:#166534;font-weight:800;font-size:10.5px;border:1px solid #86efac;">PASS</span>'
      : '<span style="display:inline-block;padding:2px 7px;border-radius:4px;background:#fee2e2;color:#991b1b;font-weight:800;font-size:10.5px;border:1px solid #fca5a5;">FAIL</span>';
  }

  /**
   * Compute gross thin-walled geometric section properties (cm, cm², cm³, cm⁴)
   * for any C-channel or Rectangular/Square Box section in ROOF_STEEL_CATALOG.
   */
  function computeRoofSteelSectionProps(secCode, isDouble) {
    const cat = (typeof ROOF_STEEL_CATALOG !== 'undefined' && ROOF_STEEL_CATALOG[secCode])
      ? ROOF_STEEL_CATALOG[secCode]
      : { code: secCode || 'C100x50x20x2.3', shape: 'C', hMm: 100, bMm: 50, tMm: 2.3, kgPerM: 4.06 };

    const H = cat.hMm / 10; // cm
    const B = cat.bMm / 10; // cm
    const t = cat.tMm / 10; // cm
    const lip = (cat.shape === 'C') ? 2.0 : 0; // 20 mm standard lip

    let A = 0, Ix = 0, Iy = 0, Sx = 0, Sy = 0, Zx = 0, Zy = 0, Aw = 0;

    if (cat.shape === 'BOX') {
      const Hi = Math.max(0.2, H - 2 * t);
      const Bi = Math.max(0.2, B - 2 * t);
      A = H * B - Hi * Bi;
      Ix = (B * Math.pow(H, 3) - Bi * Math.pow(Hi, 3)) / 12;
      Iy = (H * Math.pow(B, 3) - Hi * Math.pow(Bi, 3)) / 12;
      Sx = Ix / (H * 0.5);
      Sy = Iy / (B * 0.5);
      Zx = (B * H * H - Bi * Hi * Hi) / 4;
      Zy = (H * B * B - Hi * Bi * Bi) / 4;
      Aw = 2 * H * t;
    } else {
      // Lipped C-channel (gross centerline approximation)
      const hw = Math.max(0.5, H - t);
      const bf = Math.max(0.5, B - t);
      const cl = Math.max(0, lip - t * 0.5);
      const AwWeb = hw * t;
      const AfFlange = bf * t;
      const AlLip = cl * t;
      A = AwWeb + 2 * AfFlange + 2 * AlLip;

      // Major axis Ix (about horizontal mid-height)
      const IxWeb = (t * Math.pow(hw, 3)) / 12;
      const IxFlange = 2 * (bf * Math.pow(t, 3) / 12 + AfFlange * Math.pow(hw * 0.5, 2));
      const yLip = Math.max(0, hw * 0.5 - cl * 0.5);
      const IxLip = 2 * (t * Math.pow(cl, 3) / 12 + AlLip * Math.pow(yLip, 2));
      Ix = IxWeb + IxFlange + IxLip;
      Sx = Ix / (H * 0.5);
      Zx = AwWeb * (hw * 0.25) + 2 * AfFlange * (hw * 0.5) + 2 * AlLip * yLip;

      // Minor axis Iy (centroid from web back)
      const xWeb = t * 0.5;
      const xFlange = B * 0.5;
      const xLip = B - t * 0.5;
      const xc = (AwWeb * xWeb + 2 * AfFlange * xFlange + 2 * AlLip * xLip) / Math.max(0.01, A);
      const IyWeb = (hw * Math.pow(t, 3)) / 12 + AwWeb * Math.pow(xWeb - xc, 2);
      const IyFlange = 2 * (t * Math.pow(bf, 3) / 12 + AfFlange * Math.pow(xFlange - xc, 2));
      const IyLip = 2 * (cl * Math.pow(t, 3) / 12 + AlLip * Math.pow(xLip - xc, 2));
      Iy = IyWeb + IyFlange + IyLip;
      Sy = Iy / Math.max(xc, B - xc);
      Zy = Sy * 1.15;
      Aw = H * t;

      if (isDouble) {
        // Twin back-to-back 2xC
        const IyDbl = 2 * (Iy + A * Math.pow(xc, 2));
        A *= 2;
        Ix *= 2;
        Sx *= 2;
        Zx *= 2;
        Aw *= 2;
        Iy = IyDbl;
        Sy = Iy / B;
        Zy = Sy * 1.12;
      }
    }

    const rx = Math.sqrt(Math.max(0.01, Ix / Math.max(0.01, A)));
    const ry = Math.sqrt(Math.max(0.01, Iy / Math.max(0.01, A)));

    return {
      code: isDouble ? `2×${cat.code}` : cat.code,
      shape: cat.shape,
      hCm: H,
      bCm: isDouble ? B * 2 : B,
      tCm: t,
      kgPerM: isDouble ? cat.kgPerM * 2 : cat.kgPerM,
      A, Ix, Iy, Sx, Sy, Zx, Zy, rx, ry, rMin: Math.min(rx, ry), Aw
    };
  }

  function _evalFlexureMember(name, secCode, isDouble, spanM, wuKgM, wsKgM, deflRatioLimit, fy, E) {
    const props = computeRoofSteelSectionProps(secCode, isDouble);
    const L = Math.max(0.5, spanM);
    const Lcm = L * 100;
    const MuKgCm = (wuKgM * L * L / 8) * 100;
    const VuKg = wuKgM * L * 0.5;
    const phiMnKgCm = 0.90 * fy * props.Zx;
    const phiVnKg = 0.90 * 0.60 * fy * props.Aw;
    const dcM = MuKgCm / Math.max(1, phiMnKgCm);
    const dcV = VuKg / Math.max(1, phiVnKg);

    // Serviceability deflection (cm)
    const wsKgCm = wsKgM / 100;
    const deltaCm = (5 * wsKgCm * Math.pow(Lcm, 4)) / (384 * E * Math.max(0.1, props.Ix));
    const deltaAllowCm = Lcm / deflRatioLimit;
    const dcDefl = deltaCm / Math.max(0.01, deltaAllowCm);
    const dcMax = Math.max(dcM, dcV, dcDefl);

    return {
      name,
      secCode: props.code,
      props,
      spanM: L,
      wuKgM,
      wsKgM,
      MuKgM: MuKgCm / 100,
      phiMnKgM: phiMnKgCm / 100,
      dcM,
      VuKg,
      phiVnKg,
      dcV,
      deltaMm: deltaCm * 10,
      deltaAllowMm: deltaAllowCm * 10,
      deflLimitLabel: `L/${deflRatioLimit}`,
      dcDefl,
      dcMax,
      pass: dcM <= 1.0 && dcV <= 1.0 && dcDefl <= 1.0
    };
  }

  /**
   * Run full 5-section EIT / AISC LRFD calculation synced with calculateRoofSteelModel()
   */
  function calculateRoofSteelDesign(overrides) {
    const model = (typeof calculateRoofSteelModel === 'function') ? calculateRoofSteelModel() : null;
    if (!model) return null;

    const cfg = model.config;
    const fp = model.footprint;
    const qto = model.qto;

    const fy = (overrides && overrides.fyKsc) || rscalcState.fyKsc || 2400;
    const E = (overrides && overrides.eKsc) || rscalcState.eKsc || 2040000;
    const fcKsc = (typeof getActiveFcKsc === 'function') ? (Number(getActiveFcKsc()) || 240) : 240;
    const ll = (overrides && overrides.llKgM2 != null) ? Number(overrides.llKgM2) : rscalcState.llKgM2;
    const wl = (overrides && overrides.wlKgM2 != null) ? Number(overrides.wlKgM2) : rscalcState.wlKgM2;
    const ceilDl = (overrides && overrides.ceilDlKgM2 != null) ? Number(overrides.ceilDlKgM2) : rscalcState.ceilDlKgM2;

    const covMeta = (typeof ROOF_COVERING_PRESETS !== 'undefined' && ROOF_COVERING_PRESETS[cfg.covering])
      ? ROOF_COVERING_PRESETS[cfg.covering]
      : { code: 'RF1', label: cfg.coveringLabel || 'RF1', weightKgM2: 6 };
    const coveringDl = Number(covMeta.weightKgM2) || 6;
    const steelSelfDl = Math.max(6, (qto.framingWeightKg || qto.grandWeightKg || 1200) / Math.max(10, model.areas.slopedAreaM2 || 100));
    const totalDl = coveringDl + steelSelfDl + ceilDl;

    // EIT LRFD Load Combinations (kg/m²)
    const qU1 = 1.4 * totalDl + 1.7 * ll;
    const qU2 = 0.75 * (1.4 * totalDl + 1.7 * ll + 1.7 * wl);
    const qGov = Math.max(qU1, qU2);
    const qGovLabel = qU1 >= qU2 ? '1.4DL + 1.7LL' : '0.75(1.4DL + 1.7LL + 1.7WL)';
    const qService = totalDl + ll;
    // Wind uplift combination (negative = net uplift kg/m²)
    const qUpliftNet = Math.max(0, 1.3 * wl - 0.9 * (coveringDl + steelSelfDl));

    const pitchRad = (cfg.pitchDeg || 25) * Math.PI / 180;
    const cosP = Math.cos(pitchRad);
    const sinP = Math.sin(pitchRad);

    // -------------------------------------------------------------------------
    // SECTION 2: PURLIN (แป) — Biaxial Bending + Shear + Deflection (L/180)
    // -------------------------------------------------------------------------
    const pProps = computeRoofSteelSectionProps(cfg.purlinSec, false);
    const Lp = Math.max(0.6, cfg.rafterSpacingM || 1.20);
    const tribP = Math.max(0.4, cfg.purlinSpacingM || 1.00);
    const wuP = qGov * tribP;
    const wsP = qService * tribP;
    const wuxP = wuP * cosP;
    const wuyP = wuP * sinP;
    const MuxP = (wuxP * Lp * Lp / 8) * 100; // kg-cm
    const MuyP = (wuyP * Lp * Lp / 8) * 100; // kg-cm
    const phiMnxP = 0.90 * fy * pProps.Zx;
    const phiMnyP = 0.90 * fy * pProps.Zy;
    const dcBiaxialP = (MuxP / Math.max(1, phiMnxP)) + (MuyP / Math.max(1, phiMnyP));
    const VuP = wuxP * Lp * 0.5;
    const phiVnP = 0.90 * 0.60 * fy * pProps.Aw;
    const dcVP = VuP / Math.max(1, phiVnP);
    const deltaPcm = (5 * (wsP * cosP / 100) * Math.pow(Lp * 100, 4)) / (384 * E * Math.max(0.1, pProps.Ix));
    const deltaAllowPcm = (Lp * 100) / 180;
    const dcDeflP = deltaPcm / Math.max(0.01, deltaAllowPcm);

    const purlin = {
      secCode: pProps.code,
      props: pProps,
      spanM: Lp,
      tribM: tribP,
      wuKgM: wuP,
      wuxKgM: wuxP,
      wuyKgM: wuyP,
      MuxKgM: MuxP / 100,
      MuyKgM: MuyP / 100,
      phiMnxKgM: phiMnxP / 100,
      phiMnyKgM: phiMnyP / 100,
      dcBiaxial: dcBiaxialP,
      VuKg: VuP,
      phiVnKg: phiVnP,
      dcV: dcVP,
      deltaMm: deltaPcm * 10,
      deltaAllowMm: deltaAllowPcm * 10,
      dcDefl: dcDeflP,
      pass: dcBiaxialP <= 1.0 && dcVP <= 1.0 && dcDeflP <= 1.0
    };

    // -------------------------------------------------------------------------
    // SECTION 3: RAFTER (จันทัน), RIDGE (อกไก่), HIP RAFTER (ตะเข้สัน)
    // -------------------------------------------------------------------------
    const shortSpan = Math.min(fp.widthX, fp.lengthZ);
    const halfSpan = shortSpan * 0.5;
    const rafterSpanM = (cfg.roofType === 'monopitch')
      ? Math.min(shortSpan / Math.max(0.4, cosP), 4.5)
      : Math.max(1.5, (halfSpan / Math.max(0.4, cosP)));
    const wuRafter = qGov * (cfg.rafterSpacingM || 1.20) * cosP;
    const wsRafter = qService * (cfg.rafterSpacingM || 1.20) * cosP;
    const rafter = _evalFlexureMember('เหล็กจันทัน (Rafter)', cfg.rafterSec, false, rafterSpanM, wuRafter, wsRafter, 240, fy, E);

    // Ridge beam span between king posts / grid bays (skip if roof has no ridge member, e.g. square hip)
    const hasRidgeMember = Array.isArray(model.members) && model.members.some(m => m.role === 'ridge');
    const ridgeGrid = (fp.widthX >= fp.lengthZ) ? fp.gridXPos : fp.gridZPos;
    let ridgeBaySpan = 4.0;
    if (Array.isArray(ridgeGrid) && ridgeGrid.length >= 2) {
      ridgeBaySpan = 0;
      for (let i = 0; i < ridgeGrid.length - 1; i++) {
        ridgeBaySpan = Math.max(ridgeBaySpan, ridgeGrid[i + 1] - ridgeGrid[i]);
      }
    }
    const ridgeTrib = halfSpan;
    const wuRidge = qGov * ridgeTrib;
    const wsRidge = qService * ridgeTrib;
    const ridge = hasRidgeMember
      ? _evalFlexureMember('เหล็กอกไก่ (Ridge)', cfg.ridgeSec, !!cfg.ridgeDoubleC, ridgeBaySpan, wuRidge, wsRidge, 240, fy, E)
      : null;

    let hip = null;
    if (cfg.roofType === 'hip') {
      const hipHoriz = Math.hypot(halfSpan, halfSpan);
      const hipSpan = Math.hypot(hipHoriz, model.elevations.riseM || 2.0);
      const wuHip = qGov * (halfSpan * 0.55);
      const wsHip = qService * (halfSpan * 0.55);
      hip = _evalFlexureMember('เหล็กตะเข้สัน (Hip Rafter)', cfg.hipSec, false, hipSpan, wuHip, wsHip, 240, fy, E);
    }

    // Attach dcRatio & status aliases on flexure members
    [rafter, ridge, hip].forEach(m => {
      if (!m) return;
      m.dcRatio = m.dcMax;
      m.status = m.pass ? 'PASS' : 'FAIL';
    });
    purlin.dcRatio = Math.max(purlin.dcBiaxial, purlin.dcV, purlin.dcDefl);
    purlin.status = purlin.pass ? 'PASS' : 'FAIL';

    // -------------------------------------------------------------------------
    // SECTION 4: KING POST (ดั้งรับแรงอัด) & TIE BEAM (ขื่อรับแรงดึง)
    // -------------------------------------------------------------------------
    const kProps = computeRoofSteelSectionProps(cfg.kingPostSec, false);
    const kpLenM = Math.max(0.6, model.elevations.riseM || 2.5);
    const KL = 1.0 * kpLenM * 100; // cm (pinned-pinned K = 1.0)
    const slenderness = KL / Math.max(0.1, kProps.rMin);
    const Fe = (Math.PI * Math.PI * E) / Math.max(1, slenderness * slenderness);
    const Fcr = (slenderness <= 4.71 * Math.sqrt(E / fy))
      ? Math.pow(0.658, fy / Fe) * fy
      : 0.877 * Fe;
    const phiPnComp = 0.90 * Fcr * kProps.A;
    const PuKingPost = wuRidge * ridgeBaySpan; // reaction from ridge beam onto king post
    const dcComp = PuKingPost / Math.max(1, phiPnComp);

    const TuTie = PuKingPost / Math.max(0.35, 2 * Math.tan(pitchRad));
    const phiPnTens = 0.90 * fy * kProps.A;
    const dcTens = TuTie / Math.max(1, phiPnTens);

    const kingPostTie = {
      enabled: !!cfg.createKingPostTie,
      secCode: kProps.code,
      props: kProps,
      lenM: kpLenM,
      klOverR: slenderness,
      Fe,
      Fcr,
      PuKg: PuKingPost,
      phiPnCompKg: phiPnComp,
      dcComp,
      passComp: slenderness <= 200 && dcComp <= 1.0,
      TuKg: TuTie,
      phiPnTensKg: phiPnTens,
      dcTens,
      passTens: dcTens <= 1.0,
      dcRatio: Math.max(dcComp, dcTens),
      status: (slenderness <= 200 && dcComp <= 1.0 && dcTens <= 1.0) ? 'PASS' : 'FAIL'
    };

    // -------------------------------------------------------------------------
    // SECTION 5: COLUMN-HEAD BASE PLATE, 4×J-BOLT Ø12 & FILLET WELD
    // -------------------------------------------------------------------------
    const totalCols = Math.max(4, qto.totalPlates || 16);
    const tribColArea = (model.areas.planAreaM2 || 120) / totalCols;
    // Peak column axial gravity load from roof (with 1.25 interior tributary factor)
    const PuColKg = qGov * tribColArea * 1.25;
    const VuColKg = (wl * 1.7 * 0.75) * tribColArea * sinP;
    const TuUpliftColKg = qUpliftNet * tribColArea * 1.15;

    // Representative smallest top-floor column (most critical for bearing stress)
    const colBCm = 20, colHCm = 20;
    const plateMode = cfg.plateSizeMode || 'inset';
    const plateThickMm = cfg.plateThickMm || 9;
    const pDims = (typeof computeBasePlateDims === 'function')
      ? computeBasePlateDims(colBCm / 100, colHCm / 100, plateMode)
      : { plateWM: plateMode === 'full' ? 0.20 : 0.15, plateDM: plateMode === 'full' ? 0.20 : 0.15 };
    const BpCm = pDims.plateWM * 100;
    const NpCm = pDims.plateDM * 100;
    const A1 = BpCm * NpCm;
    const A2 = colBCm * colHCm;
    const sqrtA2A1 = Math.min(2.0, Math.sqrt(Math.max(1.0, A2 / Math.max(1, A1))));
    const phiFpnKsc = 0.65 * 0.85 * fcKsc * sqrtA2A1;
    const fpuKsc = PuColKg / Math.max(1, A1);
    const dcBearing = fpuKsc / Math.max(1, phiFpnKsc);

    // Cantilever plate bending (assuming steel ring/rafter contact width ~7.5 cm)
    const dContact = Math.min(NpCm * 0.6, Math.max(5.0, (rafter.props.hCm || 10) * 0.8));
    const bContact = Math.min(BpCm * 0.6, Math.max(5.0, (rafter.props.bCm || 5) * 0.8));
    const lCantCm = Math.max(1.5, (NpCm - 0.95 * dContact) * 0.5, (BpCm - 0.80 * bContact) * 0.5);
    const tReqCm = lCantCm * Math.sqrt((2 * PuColKg) / Math.max(1, 0.90 * fy * BpCm * NpCm));
    const tReqMm = tReqCm * 10;
    const dcPlateT = tReqMm / Math.max(1, plateThickMm);

    // 4 x J-Bolt Ø12 mm (SR24 Fu = 3,850 ksc, Ab = 1.131 cm²)
    const nBolts = 4;
    const AbBolt = 1.131; // cm²
    const phiRntBolt = 0.75 * 0.75 * 3850 * AbBolt; // AISC J3.6 tension per bolt (kg)
    const phiRnvBolt = 0.75 * 0.45 * 3850 * AbBolt; // shear per bolt (kg)
    const TuPerBolt = TuUpliftColKg / nBolts;
    const VuPerBolt = VuColKg / nBolts;
    const dcBoltT = TuPerBolt / Math.max(1, phiRntBolt);
    const dcBoltV = VuPerBolt / Math.max(1, phiRnvBolt);

    // Fillet Weld (E60XX Fexx = 4,200 ksc, leg w = 4 mm = 0.4 cm, perimeter Lw = 2*(b+h) ~ 24 cm)
    const weldLegMm = 4;
    const weldLenCm = Math.max(16, 2 * ((rafter.props.bCm || 5) + (rafter.props.hCm || 10)));
    const phiRwKg = 0.75 * 0.60 * 4200 * (0.707 * (weldLegMm / 10)) * weldLenCm;
    const RwDemandKg = Math.hypot(VuColKg, TuUpliftColKg);
    const dcWeld = RwDemandKg / Math.max(1, phiRwKg);

    const connection = {
      plateMode,
      colSizeLabel: `${colBCm * 10}×${colHCm * 10} มม.`,
      plateSizeLabel: `${Math.round(BpCm * 10)}×${Math.round(NpCm * 10)}×${plateThickMm} มม.`,
      plateThickMm,
      PuColKg,
      VuColKg,
      TuUpliftColKg,
      A1, A2, sqrtA2A1,
      fpuKsc,
      phiFpnKsc,
      dcBearing,
      lCantCm,
      tReqMm,
      dcPlateT,
      passPlate: dcBearing <= 1.0 && dcPlateT <= 1.0,
      nBolts,
      TuPerBolt,
      phiRntBolt,
      dcBoltT,
      VuPerBolt,
      phiRnvBolt,
      dcBoltV,
      embedMm: 300,
      passBolt: dcBoltT <= 1.0 && dcBoltV <= 1.0,
      weldLegMm,
      weldLenCm,
      RwDemandKg,
      phiRwKg,
      dcWeld,
      passWeld: dcWeld <= 1.0,
      dcRatio: Math.max(dcBearing, dcPlateT, dcBoltT, dcBoltV, dcWeld),
      status: (dcBearing <= 1.0 && dcPlateT <= 1.0 && dcBoltT <= 1.0 && dcBoltV <= 1.0 && dcWeld <= 1.0) ? 'PASS' : 'FAIL'
    };

    const allPass = purlin.pass && rafter.pass && (!ridge || ridge.pass) && (!hip || hip.pass) &&
      (!kingPostTie.enabled || (kingPostTie.passComp && kingPostTie.passTens)) &&
      connection.passPlate && connection.passBolt && connection.passWeld;

    return {
      model,
      criteria: {
        steelGrade: 'SS400 (มอก. 1227)',
        fy, E, fcKsc,
        coveringLabel: covMeta.label,
        coveringDl,
        steelSelfDl,
        ceilDl,
        totalDl,
        ll, wl,
        qU1, qU2, qGov, qGovLabel, qService, qUpliftNet
      },
      purlin,
      rafter,
      ridge,
      hip,
      kingPostTie,
      connection,
      allPass,
      status: allPass ? 'PASS' : 'FAIL'
    };
  }

  /**
   * Render clean A4 printable HTML report (5 standard sections)
   */
  function renderRoofSteelCalcA4Html(calc) {
    if (!calc) return '<div style="padding:24px;color:#b91c1c;">ไม่พบข้อมูลโครงหลังคาเหล็ก</div>';
    const cr = calc.criteria;
    const cfg = calc.model.config;
    const elev = calc.model.elevations;
    const p = calc.purlin;
    const rf = calc.rafter;
    const rg = calc.ridge;
    const hp = calc.hip;
    const kp = calc.kingPostTie;
    const cn = calc.connection;

    const projEl = document.getElementById('proj-name') || document.getElementById('project-name');
    const projName = (projEl && projEl.value && projEl.value.trim()) ? projEl.value.trim() : 'อาคารพักอาศัย คสล.';
    const roofTypeTh = cfg.roofType === 'hip' ? 'ทรงปั้นหยา (Hip)' : cfg.roofType === 'monopitch' ? 'ทรงหมาแหงน (Monopitch)' : 'ทรงจั่ว (Gable)';
    const verStr = (typeof getSerializableProjectData === 'function' && getSerializableProjectData().version) ? `v${getSerializableProjectData().version}` : 'v10.99';

    const flexList = [rf].concat(rg ? [rg] : []).concat(hp ? [hp] : []);
    const flexRows = flexList.map((m) => `
      <tr>
        <td style="padding:6px 8px;border:1px solid #cbd5e1;font-weight:700;">${_esc(m.name)}</td>
        <td style="padding:6px 8px;border:1px solid #cbd5e1;font-family:monospace;color:#1d4ed8;">${_esc(m.secCode)}</td>
        <td style="padding:6px 8px;border:1px solid #cbd5e1;text-align:right;font-family:monospace;">${_f(m.spanM, 2)}</td>
        <td style="padding:6px 8px;border:1px solid #cbd5e1;text-align:right;font-family:monospace;">${_f(m.MuKgM, 1)} / ${_f(m.phiMnKgM, 1)}</td>
        <td style="padding:6px 8px;border:1px solid #cbd5e1;text-align:right;font-family:monospace;">${_f(m.VuKg, 0)} / ${_f(m.phiVnKg, 0)}</td>
        <td style="padding:6px 8px;border:1px solid #cbd5e1;text-align:right;font-family:monospace;">${_f(m.deltaMm, 1)} / ${_f(m.deltaAllowMm, 1)}</td>
        <td style="padding:6px 8px;border:1px solid #cbd5e1;text-align:right;font-family:monospace;font-weight:800;">${_f(m.dcMax, 2)}</td>
        <td style="padding:6px 8px;border:1px solid #cbd5e1;text-align:center;">${_badge(m.pass)}</td>
      </tr>`).join('');

    return `
    <div id="rcalc-a4-sheet" style="max-width:820px;margin:0 auto;background:#ffffff;color:#0f172a;padding:24px 28px;border-radius:10px;border:1px solid #cbd5e1;font-family:'Sarabun','Noto Sans Thai','Segoe UI',sans-serif;font-size:12.5px;line-height:1.5;">
      <!-- Header -->
      <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;border-bottom:2.5px solid #0f172a;padding-bottom:10px;margin-bottom:14px;flex-wrap:wrap;">
        <div>
          <div style="font-size:17px;font-weight:900;color:#0f172a;">รายการคำนวณโครงหลังคาเหล็ก (STEEL ROOF CALCULATION SHEET)</div>
          <div style="font-size:12px;color:#334155;margin-top:2px;">โครงการ: <b>${_esc(projName)}</b> • ทรงหลังคา: <b>${_esc(roofTypeTh)}</b> (ความชัน ${cfg.pitchDeg}° / ชายคา ${_f(cfg.overhangM, 2)} ม.)</div>
          <div style="font-size:11px;color:#64748b;">มาตรฐานอ้างอิง: วสท. / AISC LRFD • ระดับอะเส +${_f(elev.ringBeamEl, 2)} ม. • ระดับอกไก่ +${_f(elev.ridgeEl, 2)} ม. • RC Plan Pro ${_esc(verStr)}</div>
        </div>
        <div style="text-align:right;">
          <div style="display:inline-block;padding:3px 10px;border-radius:5px;background:#fef2f2;color:#b91c1c;border:1.5px solid #dc2626;font-weight:900;font-size:11px;">NOT FOR ISSUE</div>
          <div style="margin-top:4px;font-size:11px;font-weight:700;">ผลตรวจรวม: ${_badge(calc.allPass)}</div>
        </div>
      </div>

      <!-- Section 1: Design Criteria -->
      <h3 style="margin:12px 0 6px;font-size:13.5px;font-weight:900;color:#1e3a8a;border-left:4px solid #1d4ed8;padding-left:8px;">1. เกณฑ์การออกแบบและน้ำหนักบรรทุก (Design Criteria &amp; Loads)</h3>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:10px;margin-bottom:10px;">
        <div style="background:#f8fafc;border:1px solid #cbd5e1;border-radius:6px;padding:8px 10px;">
          <div style="font-weight:800;color:#0f172a;margin-bottom:4px;">คุณสมบัติวัสดุ (Materials)</div>
          <div>• เหล็กรูปพรรณ: <b>${_esc(cr.steelGrade)}</b></div>
          <div>• F<sub>y</sub> = <b>${cr.fy.toLocaleString()} ksc</b>, E = <b>2.04 × 10<sup>6</sup> ksc</b></div>
          <div>• คอนกรีตหัวเสา: f'<sub>c</sub> = <b>${cr.fcKsc} ksc</b> (SDM / LRFD)</div>
          <div>• φ<sub>b</sub> = 0.90, φ<sub>v</sub> = 0.90, φ<sub>c</sub> = 0.90, φ<sub>bearing</sub> = 0.65</div>
        </div>
        <div style="background:#f8fafc;border:1px solid #cbd5e1;border-radius:6px;padding:8px 10px;">
          <div style="font-weight:800;color:#0f172a;margin-bottom:4px;">น้ำหนักบรรทุก (Loads — kg/m²)</div>
          <div>• DL วัสดุมุง (${_esc(cfg.covering)}): <b>${_f(cr.coveringDl, 1)}</b> + เหล็กเอง <b>${_f(cr.steelSelfDl, 1)}</b> + ฝ้า/ระบบ <b>${_f(cr.ceilDl, 1)}</b> = <b>${_f(cr.totalDl, 1)} kg/m²</b></div>
          <div>• LL หลังคา: <b>${_f(cr.ll, 1)} kg/m²</b> • WL แรงลมพื้นฐาน: <b>${_f(cr.wl, 1)} kg/m²</b></div>
          <div>• U<sub>1</sub> = 1.4DL + 1.7LL = <b>${_f(cr.qU1, 1)} kg/m²</b></div>
          <div>• U<sub>2</sub> = 0.75(1.4DL + 1.7LL + 1.7WL) = <b>${_f(cr.qU2, 1)} kg/m²</b> → ควบคุม: <b>${_f(cr.qGov, 1)} kg/m²</b></div>
        </div>
      </div>

      <!-- Section 2: Purlin (Biaxial Bending) -->
      <h3 style="margin:14px 0 6px;font-size:13.5px;font-weight:900;color:#1e3a8a;border-left:4px solid #1d4ed8;padding-left:8px;">2. การออกแบบเหล็กแป (Purlin — Biaxial Bending &amp; Deflection)</h3>
      <div style="background:#f8fafc;border:1px solid #cbd5e1;border-radius:6px;padding:8px 10px;margin-bottom:10px;">
        <div>หน้าตัด: <b style="color:#1d4ed8;font-family:monospace;">${_esc(p.secCode)}</b> (Z<sub>x</sub> = ${_f(p.props.Zx, 2)} cm³, Z<sub>y</sub> = ${_f(p.props.Zy, 2)} cm³, I<sub>x</sub> = ${_f(p.props.Ix, 2)} cm⁴) • ช่วงพาด L = <b>${_f(p.spanM, 2)} ม.</b> • ระยะแอดแป = <b>${_f(p.tribM, 2)} ม.</b></div>
        <div>• แตกแรงตามความชัน ${cfg.pitchDeg}°: w<sub>ux</sub> = w<sub>u</sub>cosθ = <b>${_f(p.wuxKgM, 1)} kg/m</b>, w<sub>uy</sub> = w<sub>u</sub>sinθ = <b>${_f(p.wuyKgM, 1)} kg/m</b></div>
        <div>• โมเมนต์ 2 แกน: M<sub>ux</sub> = <b>${_f(p.MuxKgM, 1)}</b> / φM<sub>nx</sub> = <b>${_f(p.phiMnxKgM, 1)} kg·m</b> • M<sub>uy</sub> = <b>${_f(p.MuyKgM, 1)}</b> / φM<sub>ny</sub> = <b>${_f(p.phiMnyKgM, 1)} kg·m</b></div>
        <div style="margin-top:3px;">• เช็กแรงดัด 2 แกน (M<sub>ux</sub>/φM<sub>nx</sub> + M<sub>uy</sub>/φM<sub>ny</sub>): <b>D/C = ${_f(p.dcBiaxial, 2)}</b> • เช็กเฉือน V<sub>u</sub>/φV<sub>n</sub> = <b>${_f(p.dcV, 2)}</b> • แอ่นตัว Δ = <b>${_f(p.deltaMm, 2)} มม.</b> ≤ L/180 (<b>${_f(p.deltaAllowMm, 1)} มม.</b>) → ${_badge(p.pass)}</div>
      </div>

      <!-- Section 3: Rafter, Ridge & Hip -->
      <h3 style="margin:14px 0 6px;font-size:13.5px;font-weight:900;color:#1e3a8a;border-left:4px solid #1d4ed8;padding-left:8px;">3. การออกแบบจันทัน / อกไก่ / ตะเข้สัน (Rafter, Ridge &amp; Hip Rafter)</h3>
      <div style="overflow-x:auto;margin-bottom:10px;">
        <table style="width:100%;border-collapse:collapse;font-size:11.5px;">
          <thead>
            <tr style="background:#e2e8f0;color:#0f172a;">
              <th style="padding:6px 8px;border:1px solid #cbd5e1;text-align:left;">ชิ้นส่วน</th>
              <th style="padding:6px 8px;border:1px solid #cbd5e1;text-align:left;">หน้าตัด</th>
              <th style="padding:6px 8px;border:1px solid #cbd5e1;text-align:right;">ช่วง L (ม.)</th>
              <th style="padding:6px 8px;border:1px solid #cbd5e1;text-align:right;">M<sub>u</sub> / φM<sub>n</sub> (kg·m)</th>
              <th style="padding:6px 8px;border:1px solid #cbd5e1;text-align:right;">V<sub>u</sub> / φV<sub>n</sub> (kg)</th>
              <th style="padding:6px 8px;border:1px solid #cbd5e1;text-align:right;">Δ / L/240 (มม.)</th>
              <th style="padding:6px 8px;border:1px solid #cbd5e1;text-align:right;">D/C</th>
              <th style="padding:6px 8px;border:1px solid #cbd5e1;text-align:center;">ผล</th>
            </tr>
          </thead>
          <tbody>${flexRows}</tbody>
        </table>
      </div>

      <!-- Section 4: King Post & Tie -->
      <h3 style="margin:14px 0 6px;font-size:13.5px;font-weight:900;color:#1e3a8a;border-left:4px solid #1d4ed8;padding-left:8px;">4. การออกแบบเหล็กดั้งและขื่อ (King Post &amp; Tie Beam)</h3>
      <div style="background:#f8fafc;border:1px solid #cbd5e1;border-radius:6px;padding:8px 10px;margin-bottom:10px;">
        <div>หน้าตัด: <b style="color:#1d4ed8;font-family:monospace;">${_esc(kp.secCode)}</b> (A<sub>g</sub> = ${_f(kp.props.A, 2)} cm², r<sub>min</sub> = ${_f(kp.props.rMin, 2)} cm) • ความสูงดั้ง L = <b>${_f(kp.lenM, 2)} ม.</b></div>
        <div>• <b>เหล็กดั้งรับแรงอัด (Compression):</b> KL/r = <b>${_f(kp.klOverR, 1)}</b> (≤ 200), F<sub>cr</sub> = <b>${_f(kp.Fcr, 0)} ksc</b>, P<sub>u</sub> = <b>${_f(kp.PuKg, 0)} kg</b> ≤ φ<sub>c</sub>P<sub>n</sub> = <b>${_f(kp.phiPnCompKg, 0)} kg</b> → D/C = <b>${_f(kp.dcComp, 2)}</b> ${_badge(kp.passComp)}</div>
        <div>• <b>เหล็กขื่อรับแรงดึง (Tension):</b> T<sub>u</sub> = <b>${_f(kp.TuKg, 0)} kg</b> ≤ φ<sub>t</sub>P<sub>n</sub> = <b>${_f(kp.phiPnTensKg, 0)} kg</b> → D/C = <b>${_f(kp.dcTens, 2)}</b> ${_badge(kp.passTens)}</div>
      </div>

      <!-- Section 5: Base Plate, J-Bolt & Fillet Weld -->
      <h3 style="margin:14px 0 6px;font-size:13.5px;font-weight:900;color:#1e3a8a;border-left:4px solid #1d4ed8;padding-left:8px;">5. การออกแบบจุดต่อหัวเสา (Base Plate, J-Bolt &amp; Fillet Weld)</h3>
      <div style="background:#f8fafc;border:1px solid #cbd5e1;border-radius:6px;padding:8px 10px;margin-bottom:10px;">
        <div>โหมดเพลทที่เลือก: <b>${cn.plateMode === 'inset' ? 'เล็กกว่าหน้าเสา (Inset + Non-Shrink Grout 25 มม.)' : 'เท่าขนาดหน้าเสา (Full b × h)'}</b> • เสาอ้างอิง: <b>${_esc(cn.colSizeLabel)}</b> → เพลท: <b style="color:#1d4ed8;font-family:monospace;">PL ${_esc(cn.plateSizeLabel)}</b></div>
        <div>• <b>แรงกดคอนกรีตหัวเสา (Bearing Stress):</b> P<sub>u</sub> = <b>${_f(cn.PuColKg, 0)} kg</b>, √(A<sub>2</sub>/A<sub>1</sub>) = <b>${_f(cn.sqrtA2A1, 2)}</b> → f<sub>pu</sub> = <b>${_f(cn.fpuKsc, 1)} ksc</b> ≤ φ<sub>c</sub>·0.85f'<sub>c</sub>√(A<sub>2</sub>/A<sub>1</sub>) = <b>${_f(cn.phiFpnKsc, 1)} ksc</b> (D/C = <b>${_f(cn.dcBearing, 2)}</b>)</div>
        <div>• <b>ความหนาเพลทขั้นต่ำ:</b> t<sub>req</sub> = l√(2P<sub>u</sub> / φ<sub>b</sub>F<sub>y</sub>BN) = <b>${_f(cn.tReqMm, 2)} มม.</b> ≤ t<sub>prov</sub> = <b>${cn.plateThickMm} มม.</b> (D/C = <b>${_f(cn.dcPlateT, 2)}</b>) → ${_badge(cn.passPlate)}</div>
        <div>• <b>J-Bolt 4 ตัว (Ø12 มม., ฝัง 300 มม.):</b> แรงถอนจากลม T<sub>u</sub>/ตัว = <b>${_f(cn.TuPerBolt, 0)} kg</b> ≤ φR<sub>nt</sub> = <b>${_f(cn.phiRntBolt, 0)} kg</b> • เฉือน V<sub>u</sub>/ตัว = <b>${_f(cn.VuPerBolt, 0)} kg</b> ≤ φR<sub>nv</sub> = <b>${_f(cn.phiRnvBolt, 0)} kg</b> → ${_badge(cn.passBolt)}</div>
        <div>• <b>แนวเชื่อม Fillet Weld (E60XX, ขาเชื่อม ${cn.weldLegMm} มม., รอบรูป ${_f(cn.weldLenCm, 0)} ซม.):</b> R<sub>u</sub> = <b>${_f(cn.RwDemandKg, 0)} kg</b> ≤ φR<sub>w</sub> = <b>${_f(cn.phiRwKg, 0)} kg</b> (D/C = <b>${_f(cn.dcWeld, 2)}</b>) → ${_badge(cn.passWeld)}</div>
      </div>

      <!-- Engineering Disclaimer -->
      <div style="background:#fffbeb;border:1px solid #f59e0b;border-radius:6px;padding:8px 10px;font-size:11px;color:#78350f;">
        <b>หมายเหตุ:</b> รายการคำนวณเบื้องต้น (Preliminary) อิงหน้าตัดรวม (Gross Section) ยังไม่รวมการโก่งเดาะเฉพาะที่ของเหล็กรูปพรรณขึ้นรูปเย็น (Cold-Formed AISI S100) — รอวิศวกรตรวจสอบและลงนามก่อนใช้งานจริง
      </div>
    </div>`;
  }

  // ===========================================================================
  // MODAL CONTROLLER (#rcalc-modal)
  // ===========================================================================
  function rscalcRender() {
    const body = document.getElementById('rscalc-body');
    if (!body) return;
    const llEl = document.getElementById('rscalc-ll');
    const wlEl = document.getElementById('rscalc-wl');
    const dlEl = document.getElementById('rscalc-ceil');
    if (llEl) rscalcState.llKgM2 = Math.max(10, Math.min(200, Number(llEl.value) || 30));
    if (wlEl) rscalcState.wlKgM2 = Math.max(10, Math.min(300, Number(wlEl.value) || 50));
    if (dlEl) rscalcState.ceilDlKgM2 = Math.max(0, Math.min(100, Number(dlEl.value) || 15));

    const calc = calculateRoofSteelDesign();
    body.innerHTML = renderRoofSteelCalcA4Html(calc);
    return calc;
  }

  function openRoofSteelCalcModal() {
    if (typeof closeRoofSteelModal === 'function') {
      const rsModal = document.getElementById('rs-modal');
      if (rsModal && !rsModal.classList.contains('hidden')) closeRoofSteelModal();
    }
    const modal = document.getElementById('rcalc-modal');
    if (!modal) return;
    modal.classList.remove('hidden');
    const llEl = document.getElementById('rscalc-ll');
    const wlEl = document.getElementById('rscalc-wl');
    const dlEl = document.getElementById('rscalc-ceil');
    if (llEl) llEl.value = rscalcState.llKgM2;
    if (wlEl) wlEl.value = rscalcState.wlKgM2;
    if (dlEl) dlEl.value = rscalcState.ceilDlKgM2;
    rscalcRender();
  }

  function closeRoofSteelCalcModal() {
    const modal = document.getElementById('rcalc-modal');
    if (modal) modal.classList.add('hidden');
  }

  function rscalcJumpToEditRoof() {
    closeRoofSteelCalcModal();
    if (typeof openRoofSteelModal === 'function') openRoofSteelModal();
  }

  function rscalcPrintA4() {
    const calc = calculateRoofSteelDesign();
    const html = renderRoofSteelCalcA4Html(calc);
    const w = window.open('', '_blank', 'width=920,height=1050');
    if (!w) return false;
    w.document.open();
    w.document.write(`<!DOCTYPE html><html lang="th"><head><meta charset="utf-8"/><title>รายการคำนวณโครงหลังคาเหล็ก (A4)</title><style>@page{size:A4 portrait;margin:12mm;}body{margin:0;background:#fff;}</style></head><body>${html}<script>window.onload=function(){setTimeout(function(){window.print();},250);};<\/script></body></html>`);
    w.document.close();
    return true;
  }

  // Expose classic globals
  global.rscalcState = rscalcState;
  global.computeRoofSteelSectionProps = computeRoofSteelSectionProps;
  global.calculateRoofSteelDesign = calculateRoofSteelDesign;
  global.renderRoofSteelCalcA4Html = renderRoofSteelCalcA4Html;
  global.openRoofSteelCalcModal = openRoofSteelCalcModal;
  global.closeRoofSteelCalcModal = closeRoofSteelCalcModal;
  global.rscalcRender = rscalcRender;
  global.rscalcJumpToEditRoof = rscalcJumpToEditRoof;
  global.rscalcPrintA4 = rscalcPrintA4;
})(window);
