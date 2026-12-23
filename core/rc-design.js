// =============================================================================
// core/rc-design.js — RC Plan Pro v10.65 Core Engineering & Design Engine
// Extracted (move-only) from RC_Plan_Pro_v10.65-mozvmd.html
// Includes: Seismic (มยผ. 1302 / 2564), Portal Wind, LOAD_COMBO_TABLE,
//   getLateralFrameDemand, evaluateBeamLoadCombos, evaluateColumnLoadCombos,
//   getDCColor, Member Rebar/Capacity, Load Takedown, Textbook Checks,
//   runEngineeringChecks (BM_COMBO, COMBO_SCOPE, eqResForCombo), BOQ, 1D Matrix
// Classic <script src="core/rc-design.js"> (compatible with file:// protocol)
// =============================================================================

function onSeismicZoneChange() {
  const z = document.getElementById('eq-zone')?.value || 'BKK_Z5';
  const presets = {
    BKK_Z1: { ss: 0.36, s1: 0.14, area: '2' },
    BKK_Z2: { ss: 0.35, s1: 0.15, area: '2' },
    BKK_Z3: { ss: 0.26, s1: 0.17, area: '2' },
    BKK_Z4: { ss: 0.29, s1: 0.16, area: '2' },
    BKK_Z5: { ss: 0.25, s1: 0.17, area: '2' },
    BKK_Z6: { ss: 0.27, s1: 0.15, area: '2' },
    BKK_Z7: { ss: 0.25, s1: 0.13, area: '2' },
    OUT_NORTH: { ss: 0.80, s1: 0.25, area: '3' },
    OUT_WEST:  { ss: 0.80, s1: 0.30, area: '3' },
    OUT_SOUTH: { ss: 0.20, s1: 0.12, area: '2' }
  };
  const pr = presets[z] || presets.BKK_Z5;
  if (document.getElementById('eq-ss')) document.getElementById('eq-ss').value = pr.ss;
  if (document.getElementById('eq-s1')) document.getElementById('eq-s1').value = pr.s1;
  if (document.getElementById('eq-area')) document.getElementById('eq-area').value = pr.area;
  saveLoadSettings();
}

function interpFa1302(ss, soil) {
  if (soil === 'A') return 0.8;
  if (soil === 'B') return 1.0;
  const pts = {
    C: [[0.25, 1.2], [0.50, 1.2], [0.75, 1.1], [1.00, 1.0], [1.25, 1.0]],
    D: [[0.25, 1.4], [0.50, 1.6], [0.75, 1.2], [1.00, 1.1], [1.25, 1.0]],
    E: [[0.25, 2.5], [0.50, 1.7], [0.75, 1.2], [1.00, 0.9], [1.25, 0.9]]
  }[soil] || [[0.25, 1.4], [0.50, 1.6], [0.75, 1.2], [1.00, 1.1], [1.25, 1.0]];
  if (ss <= pts[0][0]) return pts[0][1];
  if (ss >= pts[pts.length - 1][0]) return pts[pts.length - 1][1];
  for (let i = 0; i < pts.length - 1; i++) {
    const [x0, y0] = pts[i], [x1, y1] = pts[i + 1];
    if (ss >= x0 && ss <= x1) return y0 + ((ss - x0) / (x1 - x0)) * (y1 - y0);
  }
  return 1.4;
}

function interpFv1302(s1, soil) {
  if (soil === 'A') return 0.8;
  if (soil === 'B') return 1.0;
  const pts = {
    C: [[0.10, 1.7], [0.20, 1.6], [0.30, 1.5], [0.40, 1.4], [0.50, 1.3]],
    D: [[0.10, 1.8], [0.20, 2.4], [0.30, 2.0], [0.40, 1.6], [0.50, 1.5]],
    E: [[0.10, 2.8], [0.20, 3.5], [0.30, 3.2], [0.40, 2.4], [0.50, 2.4]]
  }[soil] || [[0.10, 1.8], [0.20, 2.4], [0.30, 2.0], [0.40, 1.6], [0.50, 1.5]];
  if (s1 <= pts[0][0]) return pts[0][1];
  if (s1 >= pts[pts.length - 1][0]) return pts[pts.length - 1][1];
  for (let i = 0; i < pts.length - 1; i++) {
    const [x0, y0] = pts[i], [x1, y1] = pts[i + 1];
    if (s1 >= x0 && s1 <= x1) return y0 + ((s1 - x0) / (x1 - x0)) * (y1 - y0);
  }
  return 1.8;
}

function getBkkSaStatic1302(zone, tSec) {
  // ตารางที่ 1.4-4 มยผ. 1302: Sa(0.1s), Sa(0.2s), Sa(1s), Sa(2s), Sa(3s), Sa(4s), Sa(5s), Sa(6s)
  const tbl = {
    BKK_Z1: [[0.1, 0.297], [0.2, 0.297], [1.0, 0.284], [2.0, 0.174], [3.0, 0.083], [4.0, 0.062], [5.0, 0.050], [6.0, 0.041]],
    BKK_Z2: [[0.1, 0.199], [0.2, 0.199], [1.0, 0.274], [2.0, 0.205], [3.0, 0.107], [4.0, 0.080], [5.0, 0.064], [6.0, 0.054]],
    BKK_Z3: [[0.1, 0.192], [0.2, 0.192], [1.0, 0.198], [2.0, 0.154], [3.0, 0.071], [4.0, 0.053], [5.0, 0.043], [6.0, 0.036]],
    BKK_Z4: [[0.1, 0.154], [0.2, 0.154], [1.0, 0.211], [2.0, 0.170], [3.0, 0.077], [4.0, 0.058], [5.0, 0.046], [6.0, 0.039]],
    BKK_Z5: [[0.1, 0.126], [0.2, 0.126], [1.0, 0.158], [2.0, 0.174], [3.0, 0.078], [4.0, 0.058], [5.0, 0.047], [6.0, 0.039]],
    BKK_Z6: [[0.1, 0.113], [0.2, 0.113], [1.0, 0.144], [2.0, 0.149], [3.0, 0.067], [4.0, 0.050], [5.0, 0.040], [6.0, 0.034]],
    BKK_Z7: [[0.1, 0.217], [0.2, 0.217], [1.0, 0.147], [2.0, 0.149], [3.0, 0.068], [4.0, 0.051], [5.0, 0.041], [6.0, 0.034]]
  };
  const pts = tbl[zone] || tbl.BKK_Z5;
  if (tSec <= pts[0][0]) return pts[0][1];
  if (tSec >= pts[pts.length - 1][0]) return pts[pts.length - 1][1];
  for (let i = 0; i < pts.length - 1; i++) {
    const [x0, y0] = pts[i], [x1, y1] = pts[i + 1];
    if (tSec >= x0 && tSec <= x1) return y0 + ((tSec - x0) / (x1 - x0)) * (y1 - y0);
  }
  return 0.158;
}

function calculateSeismic2564() {
  const totalW = gridX.reduce((a, b) => a + b, 0);
  const totalL = gridY.reduce((a, b) => a + b, 0);
  const roofFl = getRoofFloor();
  const numStories = Math.max(1, roofFl - 1);
  const getAvgFloorH = (fl, defH) => {
    const flCols = columns.filter(c => c.floor === fl);
    if (flCols.length === 0) return defH;
    return Math.max(0.8, flCols.reduce((s, c) => s + getColDims(c).h, 0) / flCols.length);
  };
  const storyH = {};
  const hCum = { 1: 0 };
  for (let s = 1; s < roofFl; s++) {
    const defH = Math.max(0.5, (LEVEL_Z[s + 1] ?? (LEVEL_Z[s] + 3.2)) - (LEVEL_Z[s] ?? 0));
    storyH[s] = getAvgFloorH(s, defH);
    hCum[s + 1] = hCum[s] + storyH[s];
  }
  // ความสูงอาคารรวมเหนือระดับฐาน (ชั้น 1) แบบไดนามิกครบทุกชั้น
  const H = Math.max(2.0, hCum[roofFl] || 3.2);

  const ss = Math.max(0.02, eqConfig.ss || 0.25);
  const s1 = Math.max(0.01, eqConfig.s1 || 0.10);
  const soil = eqConfig.soil || 'D';
  const Fa = interpFa1302(ss, soil);
  const Fv = interpFv1302(s1, soil);

  const isBkk = (eqConfig.zone || '').startsWith('BKK_');
  const Sms = Fa * ss;
  const Sm1 = Fv * s1;
  const Sds = (2 / 3) * Sms;
  const Sd1 = (2 / 3) * Sm1;

  const impMap = { I: 1.00, II: 1.00, III: 1.25, IV: 1.50 };
  const I = impMap[eqConfig.imp] || 1.00;
  const R = Math.max(1.5, eqConfig.r || 3.0);
  const Cd = R >= 8.0 ? 5.5 : (R >= 5.0 ? 4.5 : 2.5);

  // ตารางที่ 1.6-1 และ 1.6-2 (มยผ. 1302) / ตารางที่ ๑–๒ (กฎกระทรวงฯ 2564)
  const rankFromSds = Sds < 0.167 ? 0 : (Sds < 0.33 ? (eqConfig.imp === 'IV' ? 2 : 1) : (Sds < 0.50 ? (eqConfig.imp === 'IV' ? 3 : 2) : 3));
  const rankFromSd1 = Sd1 < 0.067 ? 0 : (Sd1 < 0.133 ? (eqConfig.imp === 'IV' ? 2 : 1) : (Sd1 < 0.20 ? (eqConfig.imp === 'IV' ? 3 : 2) : 3));
  const sdcCode = ['ก', 'ข', 'ค', 'ง'][Math.max(rankFromSds, rankFromSd1)] || 'ข';

  // สมการ 3.3-1 (มยผ. 1302): T = 0.02 * H (วิธี ก สำหรับอาคาร คสล.)
  const T = 0.02 * H;
  const Ts = Sd1 / Math.max(0.01, Sds);
  const Sa = isBkk
    ? getBkkSaStatic1302(eqConfig.zone, T)
    : (Sd1 <= Sds
        ? (T <= Ts ? Sds : Math.max(0.02, Sd1 / Math.max(0.1, T)))
        : (T <= 0.2 ? Sds : (T <= 1.0 ? Sds + ((T - 0.2) / 0.8) * (Sd1 - Sds) : Math.max(0.02, Sd1 / Math.max(0.1, T)))));
  const Cs = Math.max(0.01, Sa * (I / R));

  // น้ำหนักโครงสร้างประสิทธิผล W เหนือระดับฐาน (ชั้น 1) จาก Load Takedown จริงครบทุกชั้น (fl = 2 .. roofFl)
  const tdForEq = calculateLoadTakedown();
  let realWSum = 0;
  for (let fl = 2; fl <= roofFl; fl++) realWSum += (tdForEq.floorDeadTon[fl] || 0);
  const hasRealModelW = realWSum > 1.0;

  const bObj = calculateBOQ();
  const areaPlan = Math.max(1, totalW * totalL);
  const wFallback = Math.max(5.0, bObj.totalConc * 2.4 * 0.65 + areaPlan * 0.225 * numStories * 1.4);
  const rawWeights = {};
  let sumRawW = 0;
  for (let fl = 2; fl <= roofFl; fl++) {
    rawWeights[fl] = (fl === roofFl) ? 0.62 : 1.0;
    sumRawW += rawWeights[fl];
  }

  const wByFloor = {};
  let wEffTon = 0;
  for (let fl = 2; fl <= roofFl; fl++) {
    const wFl = hasRealModelW
      ? Math.max(0.5, tdForEq.floorDeadTon[fl] || 0)
      : wFallback * (rawWeights[fl] / Math.max(0.1, sumRawW));
    wByFloor[fl] = wFl;
    wEffTon += wFl;
  }
  const baseShearTon = Cs * wEffTon;

  // การกระจายแรงด้านข้างตามชั้น Fx = Cvx * V (มยผ. 1302 สมการ 3.4-1 / 3.4-2) แบบไดนามิกครบทุกชั้น
  const kExp = T <= 0.5 ? 1.0 : (T < 2.5 ? 1 + (T - 0.5) / 2 : 2.0);
  const floorSpecs = [];
  for (let fl = 2; fl <= roofFl; fl++) {
    floorSpecs.push({
      name: `${getFloorName(fl)} (+${hCum[fl].toFixed(2)} ม.)`,
      fl,
      h: hCum[fl],
      hs: storyH[fl - 1],
      w: wByFloor[fl]
    });
  }
  const denomWhk = floorSpecs.reduce((s, fl) => s + fl.w * Math.pow(fl.h, kExp), 0) || 1;
  const storyForces = floorSpecs.map(fl => {
    const cvx = (fl.w * Math.pow(fl.h, kExp)) / denomWhk;
    return { name: fl.name, fl: fl.fl, h: fl.h, hs: fl.hs, wTon: fl.w, cvx, fxTon: cvx * baseShearTon };
  });

  // ความแข็งเกร็งด้านข้าง แรงเฉือน Drift และเสถียรภาพ P-Delta แยกครบทุกช่วงชั้น (s = 1 .. roofFl - 1)
  const ecTonM2 = 15100 * Math.sqrt(getActiveFcKsc()) * 10; // ksc -> ton/m^2 (x10)
  const calcStoryK = (flIdx, defH) => {
    const flCols = columns.filter(c => c.floor === flIdx);
    if (flCols.length === 0) return Math.max(500, 12 * ecTonM2 * (0.70 * Math.pow(0.25, 4) / 12) / Math.pow(Math.max(0.8, defH), 3) * 4);
    return flCols.reduce((sumK, c) => {
      const { w: cwC, l: clC, h: chC } = getColDims(c);
      const igMin = 0.70 * (Math.max(cwC, clC) * Math.pow(Math.min(cwC, clC), 3)) / 12;
      return sumK + (12 * ecTonM2 * igMin) / Math.pow(Math.max(0.8, chC), 3);
    }, 0);
  };

  const storyMetrics = [];
  let deltaRoofM = 0;
  let thetaPDelta = 0;
  let maxStoryDriftPct = 0;
  const thetaMax = Math.min(0.25, 0.5 / Math.max(1.0, 1.0 * Cd));

  for (let s = 1; s < roofFl; s++) {
    const hs = storyH[s];
    const kTonM = calcStoryK(s, hs);
    const vTon = storyForces.filter(sf => sf.fl >= s + 1).reduce((sum, sf) => sum + sf.fxTon, 0);
    const pCumTon = storyForces.filter(sf => sf.fl >= s + 1).reduce((sum, sf) => sum + sf.wTon, 0);
    const deltaElM = vTon / Math.max(10, kTonM);
    const deltaDesignM = deltaElM * (Cd / I);
    const driftPct = (deltaDesignM / Math.max(0.5, hs)) * 100;
    const theta = (pCumTon * deltaDesignM * I) / Math.max(0.05, vTon * hs * Cd);

    deltaRoofM += deltaDesignM;
    if (theta > thetaPDelta) thetaPDelta = theta;
    if (driftPct > maxStoryDriftPct) maxStoryDriftPct = driftPct;

    storyMetrics.push({
      story: s,
      name: getFloorName(s),
      shortName: `ชั้น ${s}`,
      hs,
      kTonM,
      vTon,
      pCumTon,
      deltaElMm: deltaElM * 1000,
      deltaDesignMm: deltaDesignM * 1000,
      driftPct,
      theta
    });
  }
  const deltaRoofMm = deltaRoofM * 1000;
  const theta1 = storyMetrics[0]?.theta || 0;
  const theta2 = storyMetrics[1]?.theta || 0;
  const storyDrift1Pct = storyMetrics[0]?.driftPct || 0;
  const storyDrift2Pct = storyMetrics[1]?.driftPct || 0;
  const driftLimitPct = eqConfig.imp === 'IV' ? 1.0 : (eqConfig.imp === 'III' ? 1.5 : 2.0);

  // รายละเอียดการเสริมเหล็กในเสาเพื่อความเหนียว (กฎกระทรวง 2564 ข้อ 26 / รูปที่ 2 & มยผ. 1302 ข้อ 5.2):
  const sampleCol = columns.find(c => c.floor >= 1) || { w: 0.25, l: 0.25, h: 3.20, mainBar: '4-DB16', tieBar: 'RB6@0.15' };
  const cDet = computeColumnRebarDetail(sampleCol);
  const { w: cw, l: cl, h: ch } = getColDims(sampleCol);
  const dbMm = cDet.mDiaMm || 16;
  const dsMm = BAR_DIA_MM[cDet.tDia] || 6;
  const c2Mm = Math.min(cw, cl) * 1000;
  const cMaxMm = Math.max(cw, cl) * 1000;
  const soMaxMm = Math.min(8 * dbMm, 24 * dsMm, c2Mm / 2, 300);
  const loMinMm = Math.max((ch * 1000) / 6, cMaxMm, 500);
  const sUsedMm = (cDet.tSpace || 0.15) * 1000;

  // มยผ. 1302 สมการ 5.2-1: rho_s = 0.12 * f'c / fyh (MPa) สำหรับเสาเข็มอัดแรง
  const fcMpa = getActiveFcKsc() * 0.0980665;
  const fyhMpa = 240;
  const rhoSMin = (0.12 * fcMpa) / fyhMpa;

  // --- วิเคราะห์เพิ่มเติมตามคู่มือ 100 ขั้นตอน มยผ. 1301/1302-61 (CM/CR Torsion, Overturning, SCWB, Joint, Omega0=3, Path A vs Path B) ---
  const xsM = [0];
  for (let i = 0; i < gridX.length; i++) xsM.push(xsM[i] + gridX[i]);
  const ysM = [0];
  for (let j = 0; j < gridY.length; j++) ysM.push(ysM[j] + gridY[j]);

  // 1) Center of Mass (CM) จากพื้น/หลังคา & Center of Rigidity (CR) จากเสาชั้น 1
  let sumMass = 0, sumMx = 0, sumMy = 0;
  const massSlabs = slabs.filter(s => s.floor >= 1 && s.mode !== 'sog');
  if (massSlabs.length > 0) {
    massSlabs.forEach(s => {
      const wArea = (s.w || 3.5) * (s.h || 3.5) * (s.mode === 'roof' ? 0.12 : ((s.thick || 0.10) * 2.4 + 0.30));
      const cxS = (xsM[s.i] + xsM[s.i + 1]) / 2;
      const cyS = (ysM[s.j] + ysM[s.j + 1]) / 2;
      sumMass += wArea; sumMx += wArea * cxS; sumMy += wArea * cyS;
    });
  }
  const cmX = sumMass > 0 ? (sumMx / sumMass) : totalW / 2;
  const cmY = sumMass > 0 ? (sumMy / sumMass) : totalL / 2;

  const f1Cols = columns.filter(c => c.floor === 1);
  let sumKx = 0, sumKy = 0, sumKxY = 0, sumKyX = 0;
  if (f1Cols.length > 0) {
    f1Cols.forEach(c => {
      const { w: cwC, l: clC, h: chC } = getColDims(c);
      const kx = (clC * Math.pow(cwC, 3)) / Math.max(1, Math.pow(chC, 3));
      const ky = (cwC * Math.pow(clC, 3)) / Math.max(1, Math.pow(chC, 3));
      sumKx += kx; sumKy += ky;
      sumKxY += kx * ysM[c.j];
      sumKyX += ky * xsM[c.i];
    });
  }
  const crX = sumKy > 0 ? (sumKyX / sumKy) : totalW / 2;
  const crY = sumKx > 0 ? (sumKxY / sumKx) : totalL / 2;
  const eccX = Math.abs(cmX - crX);
  const eccY = Math.abs(cmY - crY);
  const eccXPct = totalW > 0 ? (eccX / totalW) * 100 : 0;
  const eccYPct = totalL > 0 ? (eccY / totalL) * 100 : 0;
  const hasTorsionRisk = (eccXPct >= 10 || eccYPct >= 10);

  // 2) โมเมนต์พลิกคว่ำที่ฐาน (Overturning Moment) & แรงดึงคานคอดิน (Tie Beam Tension: 0.10*Sds*Wu)
  const overturningTonM = storyForces.reduce((s, sf) => s + sf.fxTon * sf.h, 0);
  const nColsF1 = Math.max(4, f1Cols.length);
  const tieBeamTensionTon = 0.10 * Sds * (wEffTon / nColsF1) * 1.4;

  // 3) ตอม่อรับแรงเฉือนคูณตัวประกอบกำลังส่วนเกิน Omega_0 = 3.0
  const omega0 = 3.0;
  const vColBaseTon = baseShearTon / nColsF1;
  const vPedestalOmegaTon = vColBaseTon * omega0;

  // 4) กลไกเสาแข็ง-คานอ่อน (Strong-Column / Weak-Beam >= 1.2) & การโอบรัดข้อต่อ (b_beam >= 0.75 * b_col)
  const sampleBeam = beams.find(b => b.floor === 2) || beams.find(b => b.floor >= 2) || beams[0] || { size: '0.20x0.40', length: 3.5, topBar: '2-DB16', botBar: '3-DB16', stirrup: 'RB6@0.15' };
  const [bwSample, bdSample] = (sampleBeam.size || '0.20x0.40').split('x').map(Number);
  const bDetSample = computeBeamRebarDetail(sampleBeam);
  const mColCapTonM = Math.max(1.2, (cDet.phiPnSDM || 35) * (Math.min(cw, cl) * 0.24));
  const mBeamCapTonM = Math.max(1.0, (bDetSample.phiMnTop + bDetSample.phiMnBot) * 0.5);
  const scwbRatio = (2 * mColCapTonM) / Math.max(0.5, 2 * mBeamCapTonM);
  const okScwb = scwbRatio >= 1.20;
  const jointConfinementOk = (bwSample || 0.20) >= 0.75 * Math.min(cw, cl) - 0.005;

  // 5) ความแออัดเหล็กเสริมในเสา (Clear Spacing & Honeycomb Risk)
  const nBarsSide = Math.max(2, Math.ceil((cDet.mCount || 4) / 4) + 1);
  const clearSpacingCm = ((Math.min(cw, cl) * 100) - 2 * 3.5 - 2 * (dsMm / 10) - nBarsSide * (dbMm / 10)) / Math.max(1, nBarsSide - 1);
  const honeycombRisk = clearSpacingCm < 6.5;

  // 6) เปรียบเทียบทางเลือก Path A (ขยายเสาเป็น 30x30 ซม. / 8-DB16) vs Path B (คงเสา 25x25 ซม. / อัดเหล็ก 8-DB16)
  const driftRatioPct = (deltaRoofMm / (H * 1000)) * 100;
  const driftPathAMm = Math.max(6.0, deltaRoofMm * Math.pow(Math.min(cw, cl) / 0.30, 3));
  const driftPathBMm = Math.max(10.0, deltaRoofMm * Math.pow(Math.min(cw, cl) / 0.25, 3));
  const driftPathAPct = (driftPathAMm / (H * 1000)) * 100;
  const driftPathBPct = (driftPathBMm / (H * 1000)) * 100;
  const clearSpacePathACm = (30 - 7.0 - 1.8 - 3 * 1.6) / 2; // 8-DB16 ในเสา 30x30
  const clearSpacePathBCm = (25 - 7.0 - 1.8 - 3 * 1.6) / 2; // 8-DB16 ในเสา 25x25 (~5.7 ซม.)
  const biaxialPathA = Math.min(0.95, Math.max(0.35, (baseShearTon / Math.max(1, nColsF1)) * (hasTorsionRisk ? 0.55 : 0.42)));
  const biaxialPathB = Math.min(1.25, biaxialPathA * 1.33);

  return {
    enabled: !!eqConfig.enabled,
    zone: eqConfig.zone || 'BKK_Z5',
    area: eqConfig.area || '2',
    imp: eqConfig.imp || 'II',
    soil, isBkk, H, ss, s1, Fa, Fv, Sms, Sm1, Sds, Sd1,
    numStories, I, R, Cd, sdcCode, T, Ts, Sa, Cs, wEffTon, baseShearTon, kExp, storyForces, storyMetrics,
    deltaRoofMm, driftRatioPct, storyDrift1Pct, storyDrift2Pct, maxStoryDriftPct, driftLimitPct, theta1, theta2, thetaPDelta, thetaMax, rhoSMin,
    soMaxMm, loMinMm, sUsedMm, okSo: sUsedMm <= soMaxMm + 0.5,
    cmX, cmY, crX, crY, eccX, eccY, eccXPct, eccYPct, hasTorsionRisk,
    overturningTonM, tieBeamTensionTon, omega0, vColBaseTon, vPedestalOmegaTon,
    scwbRatio, okScwb, jointConfinementOk, clearSpacingCm, honeycombRisk,
    pathA: { size: '30×30 ซม.', bars: '8-DB16', driftMm: driftPathAMm, driftPct: driftPathAPct, clearCm: clearSpacePathACm, biaxial: biaxialPathA },
    pathB: { size: '25×25 ซม.', bars: '8-DB16', driftMm: driftPathBMm, driftPct: driftPathBPct, clearCm: clearSpacePathBCm, biaxial: biaxialPathB }
  };
}

// --- การวิเคราะห์แรงลมเบื้องต้นโดยวิธี Portal Method (ตำรา รศ.มนัส อนุศิริ บทที่ 1 หน้า 29-34) ---
function calculatePortalWindAnalysis() {
  const roofFl = getRoofFloor();
  const numStories = Math.max(1, roofFl - 1);
  const totalW = gridX.reduce((a, b) => a + b, 0);
  const totalL = gridY.reduce((a, b) => a + b, 0);
  const bNarrow = Math.min(totalW, totalL); // ด้านรับลม (ด้านแคบกว่า)
  const getAvgFloorH = (fl, defH) => {
    const flCols = columns.filter(c => c.floor === fl);
    if (flCols.length === 0) return defH;
    const sumH = flCols.reduce((s, c) => s + getColDims(c).h, 0);
    return Math.max(0.8, sumH / flCols.length);
  };
  const storyH = {};
  const elevZ = { 1: 0 };
  for (let s = 1; s < roofFl; s++) {
    const defH = Math.max(0.5, (LEVEL_Z[s + 1] ?? (LEVEL_Z[s] + 3.2)) - (LEVEL_Z[s] ?? 0));
    storyH[s] = getAvgFloorH(s, defH);
    elevZ[s + 1] = elevZ[s] + storyH[s];
  }
  const hTotal = elevZ[roofFl] || 3.2; // ความสูงอาคารรวมเหนือระดับฐาน (±0.00 ม.) ถึงหลังคา
  const aspectRatio = hTotal / Math.max(0.5, bNarrow);
  const qByHeight = (z) => z <= 10 ? 50 : (z <= 20 ? 80 : (z <= 40 ? 120 : 160)); // ตารางที่ 1.7 กฎกระทรวงฯ
  const windPressureKgM2 = qByHeight(hTotal);
  const nCols = (totalW <= totalL ? gridX.length : gridY.length) + 1;
  const nBays = Math.max(1, nCols - 1);

  // แบ่งความสูงรับลม (Tributary Height) แบบครึ่งช่วงชั้นบน-ล่าง ครบทุกชั้นจากหลังคาลงถึงฐาน (±0.00 ม.)
  const stories = [];
  for (let fl = roofFl; fl >= 1; fl--) {
    const isRoof = (fl === roofFl);
    const isBase = (fl === 1);
    const tribH = isRoof
      ? storyH[fl - 1] * 0.5
      : (isBase ? storyH[1] * 0.5 : (storyH[fl - 1] + storyH[fl]) * 0.5);
    const colH = isBase ? 0 : storyH[fl - 1];
    const zLbl = isBase ? '±0.00 ม.' : `+${elevZ[fl].toFixed(2)} ม.`;
    stories.push({
      fl,
      storyIdx: fl - 1,
      isBaseRow: isBase,
      name: `${getFloorName(fl)} (${zLbl})`,
      elevM: elevZ[fl],
      h: colH,
      tribH,
      qKgM2: qByHeight(elevZ[fl])
    });
  }

  let cumShearKg = 0;
  const storyShearKg = {};
  const colMIntByStory = {};
  const rows = stories.map(st => {
    const lateralForceKg = st.qKgM2 * bNarrow * st.tribH;
    cumShearKg += lateralForceKg;
    const vIntColKg = cumShearKg / nBays;
    const vExtColKg = vIntColKg * 0.5;
    const mIntColTonM = st.isBaseRow ? 0 : (vIntColKg * (st.h / 2)) / 1000;
    const mExtColTonM = mIntColTonM * 0.5;
    if (!st.isBaseRow) {
      storyShearKg[st.storyIdx] = cumShearKg;
      colMIntByStory[st.storyIdx] = mIntColTonM;
    }
    return {
      fl: st.fl,
      storyIdx: st.storyIdx,
      isBaseRow: st.isBaseRow,
      name: st.name,
      elevM: st.elevM,
      h: st.h,
      tribH: st.tribH,
      qKgM2: st.qKgM2,
      lateralForceKg,
      cumShearKg,
      vIntColKg,
      vExtColKg,
      mIntColTonM,
      mExtColTonM
    };
  });

  const beamMoments = [];
  for (let fl = roofFl; fl >= 1; fl--) {
    const mAbove = fl < roofFl ? (colMIntByStory[fl] || 0) : 0;
    const mBelow = fl > 1 ? (colMIntByStory[fl - 1] || 0) : 0;
    const bName = fl === roofFl ? `คานหลังคา (${getFloorName(fl)})` : (fl === 1 ? 'คานคอดิน (GB)' : `คาน${getFloorName(fl)}`);
    beamMoments.push({ fl, name: bName, mTonM: 0.5 * (mAbove + mBelow) });
  }

  return {
    bNarrow, hTotal, aspectRatio,
    isRequiredByCode: aspectRatio >= 1.5,
    windPressureKgM2, nCols, nBays, numStories, storyH, elevZ, storyShearKg,
    rows, beamMoments,
    baseShearTon: cumShearKg / 1000
  };
}

// --- ตาราง Load Combination (SDM ตามกฎกระทรวง 2566 & มยผ. 1301/1302-61 strength-level E | WSD ตาม ASD) ---
const LOAD_COMBO_TABLE = {
  SDM: [
    { id: '1.4D',          d: 1.4, l: 0.0, w: 0.0, e: 0.0 },
    { id: '1.4D+1.7L',     d: 1.4, l: 1.7, w: 0.0, e: 0.0 },
    { id: '1.2D+1.0L+1.6W',d: 1.2, l: 1.0, w: 1.6, e: 0.0 },
    { id: '0.9D+1.6W',     d: 0.9, l: 0.0, w: 1.6, e: 0.0 },
    { id: '1.2D+1.0L+1.0E',d: 1.2, l: 1.0, w: 0.0, e: 1.0 },
    { id: '0.9D+1.0E',     d: 0.9, l: 0.0, w: 0.0, e: 1.0 }
  ],
  WSD: [
    { id: '1.0D+1.0L',          d: 1.0, l: 1.0,  w: 0.0,  e: 0.0 },
    { id: '1.0D+0.75L+0.75W',   d: 1.0, l: 0.75, w: 0.75, e: 0.0 },
    { id: '0.6D+1.0W',          d: 0.6, l: 0.0,  w: 1.0,  e: 0.0 },
    { id: '1.0D+0.75L+0.525E',  d: 1.0, l: 0.75, w: 0.0,  e: 0.525 },
    { id: '0.6D+0.7E',          d: 0.6, l: 0.0,  w: 0.0,  e: 0.7 }
  ]
};

// คำนวณโมเมนต์ปลายคานและแรงเฉือนเสาต่อเฟรมจากลม (W) และแผ่นดินไหว (E) ด้วย Portal Method แยกทิศ x/y
function getLateralFrameDemand(eqResInput = null, portalInput = null) {
  const portal = portalInput || calculatePortalWindAnalysis();
  const eqRes = eqResInput || calculateSeismic2564();
  const windActive = !!portal.isRequiredByCode;
  const eqActive = !!eqRes.enabled;

  const nFramesX = Math.max(1, gridY.length + 1); // จำนวนเฟรมขนานแกน X
  const nFramesY = Math.max(1, gridX.length + 1); // จำนวนเฟรมขนานแกน Y
  const nBaysX = Math.max(1, gridX.length);
  const nBaysY = Math.max(1, gridY.length);

  const roofFl = getRoofFloor();
  const getAvgH = (fl, defH) => {
    const flCols = columns.filter(c => c.floor === fl);
    return flCols.length > 0 ? Math.max(0.8, flCols.reduce((s, c) => s + getColDims(c).h, 0) / flCols.length) : defH;
  };
  const storyH = {};
  for (let s = 1; s < roofFl; s++) {
    const defH = Math.max(0.5, (LEVEL_Z[s + 1] ?? (LEVEL_Z[s] + 3.2)) - (LEVEL_Z[s] ?? 0));
    storyH[s] = getAvgH(s, defH);
  }

  // แรงเฉือนสะสมรายชั้นจากแผ่นดินไหว (ตัน) สำหรับทุกช่วงชั้น s = 1 .. roofFl - 1
  const eqShearByStory = {};
  for (let s = 1; s < roofFl; s++) {
    if (!eqActive) { eqShearByStory[s] = 0; continue; }
    if (Array.isArray(eqRes.storyForces) && eqRes.storyForces.length > 0) {
      eqShearByStory[s] = eqRes.storyForces.filter(sf => sf.fl >= s + 1).reduce((sum, sf) => sum + (sf.fxTon || 0), 0);
    } else {
      eqShearByStory[s] = s === 1 ? (eqRes.baseShearTon || 0) : 0;
    }
  }

  // แรงเฉือนสะสมรายชั้นจากลม (ตัน) ปรับตามความกว้างหน้าปะทะจริงแต่ละทิศ: ลมทิศ X ปะทะด้าน totalL, ลมทิศ Y ปะทะด้าน totalW
  const totalW = gridX.reduce((a, b) => a + b, 0);
  const totalL = gridY.reduce((a, b) => a + b, 0);
  const bRef = Math.max(0.5, portal.bNarrow || Math.min(totalW, totalL));
  const scaleWindX = totalL / bRef;
  const scaleWindY = totalW / bRef;
  const windShearByStory = {};
  for (let s = 1; s < roofFl; s++) {
    if (!windActive) { windShearByStory[s] = 0; continue; }
    let rawKg = 0;
    if (portal.storyShearKg && typeof portal.storyShearKg[s] === 'number') {
      rawKg = portal.storyShearKg[s];
    } else if (Array.isArray(portal.rows)) {
      const matchedRow = portal.rows.find(r => r.fl === s + 1);
      if (matchedRow) rawKg = matchedRow.cumShearKg || 0;
      else {
        const revIdx = (roofFl - 1) - s;
        rawKg = portal.rows[revIdx]?.cumShearKg || 0;
      }
    }
    windShearByStory[s] = rawKg / 1000;
  }

  // Portal Method: แบ่งแรงเฉือนเท่ากันทุกเฟรมในทิศนั้น -> V_col = V_frame / nBays -> M_col = V_col * h / 2 -> M_beam = 0.5*(M_col,above + M_col,below)
  const calcDirDemand = (shearByStory, nFrames, nBays, scaleFactor = 1.0) => {
    const colM = {};
    const colShearKg = {};
    for (let s = 1; s < roofFl; s++) {
      const vColTon = (((shearByStory[s] || 0) * scaleFactor) / nFrames) / nBays;
      colShearKg[s] = vColTon * 1000;
      colM[s] = vColTon * (storyH[s] / 2);
    }
    const beamM = {};
    for (let fl = 1; fl <= roofFl; fl++) {
      beamM[fl] = 0.5 * ((colM[fl] || 0) + (colM[fl - 1] || 0));
    }
    return { beamM, colM, colShearKg };
  };

  return {
    windActive,
    eqActive,
    wind: {
      x: calcDirDemand(windShearByStory, nFramesX, nBaysX, scaleWindX),
      y: calcDirDemand(windShearByStory, nFramesY, nBaysY, scaleWindY)
    },
    eq: {
      x: calcDirDemand(eqShearByStory, nFramesX, nBaysX, 1.0),
      y: calcDirDemand(eqShearByStory, nFramesY, nBaysY, 1.0)
    }
  };
}

// ตรวจคานทุก Load Combination ที่ 3 ตำแหน่ง: เหล็กบนหัวเสา, เหล็กล่างหัวเสา (กลับทิศแรงด้านข้าง) และเหล็กล่างกลางช่วง
function evaluateBeamLoadCombos(b, bInfo, latDemand) {
  const combos = LOAD_COMBO_TABLE[designMethod] || LOAD_COMBO_TABLE.SDM;
  const L = b.length || 1;
  const dlT = (bInfo?.dlKgM || 0) / 1000;
  const llT = (bInfo?.llKgM || 0) / 1000;
  const mNegD = (dlT * L * L) / 10.0;
  const mNegL = (llT * L * L) / 10.0;
  const mPosD = (dlT * L * L) / 14.0;
  const mPosL = (llT * L * L) / 14.0;

  const isX = Math.abs((b.end?.i || 0) - (b.start?.i || 0)) >= Math.abs((b.end?.j || 0) - (b.start?.j || 0));
  const dirKey = isX ? 'x' : 'y';
  const fl = b.floor || 1;
  const mW = latDemand?.windActive ? (latDemand.wind[dirKey].beamM[fl] || 0) : 0;
  const mE = latDemand?.eqActive ? (latDemand.eq[dirKey].beamM[fl] || 0) : 0;

  const capTop = Math.max(0.05, bInfo?.phiMnTop || 1);
  const capBot = Math.max(0.05, bInfo?.phiMnBot || 1);

  let maxDC = 0;
  let govCombo = combos[0].id;
  let govLoc = 'หัวเสา-เหล็กบน';
  let govDemand = 0;
  let govCap = capTop;

  combos.forEach(c => {
    if (c.w > 0 && !latDemand?.windActive) return;
    if (c.e > 0 && !latDemand?.eqActive) return;

    const mLat = c.w * mW + c.e * mE;
    const mNegGrav = c.d * mNegD + c.l * mNegL;
    const mPosGrav = c.d * mPosD + c.l * mPosL;

    // 1) เหล็กบนหัวเสา (โมเมนต์ลบจากแนวดิ่ง + แรงด้านข้าง)
    const demTop = mNegGrav + mLat;
    const dcTop = demTop / capTop;
    if (dcTop > maxDC) { maxDC = dcTop; govCombo = c.id; govLoc = 'หัวเสา-เหล็กบน'; govDemand = demTop; govCap = capTop; }

    // 2) เหล็กล่างหัวเสา (โมเมนต์บวกเมื่อแรงด้านข้างกลับทิศชนะโมเมนต์ลบแนวดิ่ง)
    const demRev = Math.max(0, mLat - mNegGrav);
    const dcRev = demRev / capBot;
    if (dcRev > maxDC) { maxDC = dcRev; govCombo = c.id; govLoc = 'หัวเสา-เหล็กล่าง(กลับทิศ)'; govDemand = demRev; govCap = capBot; }

    // 3) เหล็กล่างกลางช่วงคาน (โมเมนต์บวกแนวดิ่ง)
    const dcMid = mPosGrav / capBot;
    if (dcMid > maxDC) { maxDC = dcMid; govCombo = c.id; govLoc = 'กลางช่วง-เหล็กล่าง'; govDemand = mPosGrav; govCap = capBot; }
  });

  return { maxDC, govCombo, govLoc, govDemand, govCap, mW, mE };
}

// ตรวจเสาทุก Load Combination ด้วย P-M Interaction (SDM: Piecewise-Linear P-M Envelope | WSD: fa/Fa + fb/Fb)
function evaluateColumnLoadCombos(c, pDLTon, pLLTon, latDemand) {
  const combos = LOAD_COMBO_TABLE[designMethod] || LOAD_COMBO_TABLE.SDM;
  const { w, l } = getColDims(c);
  const cDet = computeColumnRebarDetail(c);
  const fcKsc = getActiveFcKsc(), fyKsc = 4000;
  const asCm2 = (cDet.mCount || 4) * (BAR_AREA_CM2[cDet.mDia] || 2.011);
  const dPrimeCm = 4.5;
  const beta1 = fcKsc <= 280 ? 0.85 : Math.max(0.65, 0.85 - 0.05 * ((fcKsc - 280) / 70));
  const nRatio = Math.max(6, Math.round(2040000 / (15120 * Math.sqrt(fcKsc))));

  // คำนวณกำลัง P-M สำหรับแกนที่รับโมเมนต์ (hAxisCm = ความลึกในทิศดัด, bAxisCm = ความกว้างตั้งฉาก)
  const calcAxisPM = (P, M, bAxisCm, hAxisCm) => {
    const agCm2 = bAxisCm * hAxisCm;
    if (designMethod === 'WSD') {
      const faKsc = (P * 1000) / Math.max(1, agCm2);
      const FaKsc = (cDet.pAllowWSD * 1000) / Math.max(1, agCm2);
      const igCm4 = (bAxisCm * Math.pow(hAxisCm, 3)) / 12;
      const iTransCm4 = igCm4 + (2 * nRatio - 1) * asCm2 * Math.pow(Math.max(2, hAxisCm / 2 - dPrimeCm), 2);
      const fbKsc = (M * 100000 * (hAxisCm / 2)) / Math.max(1, iTransCm4);
      const FbKsc = 0.45 * fcKsc;
      return (faKsc / Math.max(1, FaKsc)) + (fbKsc / Math.max(1, FbKsc));
    }
    // SDM Piecewise-Linear P-M Envelope: (phiM0, 0) -> (phiMb, phiPb) -> (0, phiPn)
    const dEffCm = Math.max(10, hAxisCm - dPrimeCm);
    const cbCm = (6120 / (6120 + fyKsc)) * dEffCm;
    const abCm = beta1 * cbCm;
    const phiPn = Math.max(1, cDet.phiPnSDM || 1);
    const phiPb = Math.min(phiPn * 0.85, 0.65 * (0.85 * fcKsc * abCm * bAxisCm) / 1000);
    const mbTonM = (0.85 * fcKsc * abCm * bAxisCm * (hAxisCm / 2 - abCm / 2) + (asCm2 * 0.5) * fyKsc * (dEffCm - dPrimeCm)) / 100000;
    const phiMb = Math.max(0.2, 0.65 * mbTonM);
    const phiM0 = Math.max(0.15, (0.90 * (asCm2 * 0.5) * fyKsc * (dEffCm - dPrimeCm)) / 100000);

    if (M <= 1e-5) return P / phiPn;
    if (P / M <= phiPb / phiMb) {
      return Math.max(0, (phiPb * M - (phiMb - phiM0) * P) / Math.max(0.05, phiPb * phiM0));
    }
    return ((phiPn - phiPb) * M + phiMb * P) / Math.max(0.05, phiMb * phiPn);
  };

  const fl = c.floor || 0;
  const mWx = (fl >= 1 && latDemand?.windActive) ? (latDemand.wind.x.colM[fl] || 0) : 0;
  const mWy = (fl >= 1 && latDemand?.windActive) ? (latDemand.wind.y.colM[fl] || 0) : 0;
  const mEx = (fl >= 1 && latDemand?.eqActive) ? (latDemand.eq.x.colM[fl] || 0) : 0;
  const mEy = (fl >= 1 && latDemand?.eqActive) ? (latDemand.eq.y.colM[fl] || 0) : 0;

  let maxDC = 0;
  let govCombo = combos[0].id;
  let govDir = 'X';
  let govP = 0;
  let govM = 0;

  combos.forEach(cb => {
    if (cb.w > 0 && !latDemand?.windActive) return;
    if (cb.e > 0 && !latDemand?.eqActive) return;

    const P = Math.max(0, cb.d * pDLTon + cb.l * pLLTon);
    // ระยะเยื้องศูนย์ขั้นต่ำ e_min = max(1.5 ซม., 0.05*h) ตาม ACI 318
    const mMinX = P * Math.max(0.015, 0.05 * w);
    const mMinY = P * Math.max(0.015, 0.05 * l);
    const mLatX = Math.max(mMinX, cb.w * mWx + cb.e * mEx);
    const mLatY = Math.max(mMinY, cb.w * mWy + cb.e * mEy);

    const dcX = calcAxisPM(P, mLatX, l * 100, w * 100);
    if (dcX > maxDC) { maxDC = dcX; govCombo = cb.id; govDir = 'แกน X'; govP = P; govM = mLatX; }

    const dcY = calcAxisPM(P, mLatY, w * 100, l * 100);
    if (dcY > maxDC) { maxDC = dcY; govCombo = cb.id; govDir = 'แกน Y'; govP = P; govM = mLatY; }
  });

  return { maxDC, govCombo, govDir, govP, govM };
}

function getDCColor(dc, alpha = 1) {
  const val = Math.max(0, dc || 0);
  let r = 37, g = 99, b = 235;
  if (val <= 0.40) {
    const t = val / 0.40;
    r = Math.round(37 + t * (16 - 37));
    g = Math.round(99 + t * (185 - 99));
    b = Math.round(235 + t * (129 - 235));
  } else if (val <= 0.75) {
    const t = (val - 0.40) / 0.35;
    r = Math.round(16 + t * (234 - 16));
    g = Math.round(185 + t * (179 - 185));
    b = Math.round(129 + t * (8 - 129));
  } else if (val <= 1.00) {
    const t = (val - 0.75) / 0.25;
    r = Math.round(234 + t * (220 - 234));
    g = Math.round(179 + t * (38 - 179));
    b = Math.round(8 + t * (38 - 8));
  } else {
    r = 153; g = 27; b = 27;
  }
  return alpha < 1 ? `rgba(${r},${g},${b},${alpha})` : `rgb(${r},${g},${b})`;
}

function createBarAccumulator() {
  const bySize = {};
  const add = (dia, totalLenM) => {
    if (!dia || !BAR_UNIT_WEIGHT[dia] || totalLenM <= 0) return;
    if (!bySize[dia]) bySize[dia] = { lengthM: 0, weightKg: 0 };
    bySize[dia].lengthM += totalLenM;
    bySize[dia].weightKg += totalLenM * BAR_UNIT_WEIGHT[dia];
  };
  const totalKg = () => Object.values(bySize).reduce((sum, v) => sum + v.weightKg, 0);
  return { bySize, add, totalKg };
}

function analyzeFooting2566(f, totalLoadTon, puFactoredOverride = null) {
  const { w, l, d } = getFootingDims(f);
  const pCount = f.pileCount || 0;
  const pDiaMatch = (f.pileSize || 'I-0.22').match(/(\d+(\.\d+)?)/);
  const pileDimM = pDiaMatch ? parseFloat(pDiaMatch[1]) : 0.22;
  const pileLenM = f.pileLen || 21;

  const matchCol = (typeof f.i === 'number' && typeof f.j === 'number')
    ? columns.find(c => c.floor === 0 && c.i === f.i && c.j === f.j)
    : null;
  const colW = matchCol ? getColDims(matchCol).w : 0.25;
  const colL = matchCol ? getColDims(matchCol).l : 0.25;

  const pileEmbedM = pCount === 1
    ? ((typeof f.pileEmbed === 'number' && isFinite(f.pileEmbed)) ? Math.max(0.08, Math.min(Math.max(0.15, d - 0.15), f.pileEmbed)) : (d >= 0.55 ? 0.25 : 0.15))
    : (pCount > 0 ? ((typeof f.pileEmbed === 'number' && isFinite(f.pileEmbed)) ? Math.max(0.08, Math.min(Math.max(0.15, d - 0.15), f.pileEmbed)) : 0.10) : 0);
  const dEffM = pCount === 1
    ? Math.max(0.12, d - pileEmbedM - 0.015) // F1_CAGE: ตะแกรงวางบนหัวเข็มที่ฝัง pileEmbedM
    : Math.max(0.12, d - 0.085); // effective depth d (หัก covering 7.5ซม. + ครึ่งเส้นเหล็ก)
  const fcKsc = getActiveFcKsc();
  const puFactoredTon = (typeof puFactoredOverride === 'number' && puFactoredOverride > 0)
    ? puFactoredOverride
    : (totalLoadTon * 1.48);

  // แรงเฉือนทะลุ (Two-way Punching Shear: ACI 318-19 22.6.5.2) — จำกัดไม่ให้เกินขอบฐานราก w, l
  const critW = Math.min(w, colW + dEffM);
  const critL = Math.min(l, colL + dEffM);
  const b0M = 2 * (critW + critL);
  const phiVcPunchTon = (0.75 * 1.06 * Math.sqrt(fcKsc) * (b0M * 100) * (dEffM * 100)) / 1000;

  // แรงเฉือนแบบคาน (One-way Beam Shear: ACI 318-19 22.5.5.1)
  const phiVcBeamTon = (0.75 * 0.53 * Math.sqrt(fcKsc) * (Math.max(w, l) * 100) * (dEffM * 100)) / 1000;

  const checks = [];
  let capacityTon = 0;
  let recText = '';
  let groupEta = 1.0;
  let eccMomentTonM = 0;
  let vuPunchTon = 0;
  let vuBeamTon = 0;

  if (pCount > 0) {
    const offsets = getPileOffsets(f);
    let minSpacing = 99;
    for (let a = 0; a < offsets.length; a++) {
      for (let b = a + 1; b < offsets.length; b++) {
        const dist = Math.hypot(offsets[a][0] - offsets[b][0], offsets[a][1] - offsets[b][1]);
        if (dist < minSpacing) minSpacing = dist;
      }
    }

    // ประสิทธิภาพกลุ่มเข็ม (Converse-Labarre Formula)
    if (pCount >= 2 && minSpacing < 90) {
      const thetaDeg = (Math.atan(pileDimM / Math.max(0.2, minSpacing)) * 180) / Math.PI;
      const nRows = pCount === 2 ? 1 : 2;
      const mCols = Math.ceil(pCount / nRows);
      const rawEta = 1 - (thetaDeg / 90) * (((nRows - 1) * mCols + (mCols - 1) * nRows) / (nRows * mCols));
      groupEta = Math.max(0.75, Math.min(1.0, rawEta));
    }

    capacityTon = pCount * pileSafeLoad * groupEta;
    const reqPiles = Math.max(1, Math.ceil(totalLoadTon / Math.max(1, pileSafeLoad * groupEta)));
    recText = `เพิ่มเสาเข็มเป็น ≥ ${reqPiles} ต้น`;

    checks.push({
      rule: 'กฎกระทรวง 2566 ข้อ 22(1)',
      item: 'ความหนาฐานราก (เข็มรับแรงเสียดทาน ≥ 0.20 ม.)',
      req: '≥ 0.20 ม.',
      actual: `${d.toFixed(2)} ม.`,
      ok: d >= 0.20
    });

    let minEdgeClear = 99;
    offsets.forEach(([ox, oy]) => {
      const ex = (w / 2 - Math.abs(ox)) - pileDimM / 2;
      const ey = (l / 2 - Math.abs(oy)) - pileDimM / 2;
      minEdgeClear = Math.min(minEdgeClear, ex, ey);
    });
    const reqEdge = Math.max(0.15, pileDimM / 2);
    checks.push({
      rule: 'กฎกระทรวง 2566 ข้อ 22(2)',
      item: 'ระยะหุ้มขอบเสาเข็ม ≥ D/2 (และ ≥ 0.15 ม.)',
      req: `≥ ${reqEdge.toFixed(2)} ม.`,
      actual: `${Math.max(0, minEdgeClear).toFixed(2)} ม.`,
      ok: minEdgeClear >= reqEdge - 0.005
    });

    if (pCount >= 2) {
      const reqSpace = 3 * pileDimM;
      checks.push({
        rule: 'กฎกระทรวง 2566 ข้อ 21',
        item: 'ระยะห่างเสาเข็ม ≥ 3 เท่าขนาดเข็ม',
        req: `≥ ${reqSpace.toFixed(2)} ม.`,
        actual: `${minSpacing.toFixed(2)} ม.`,
        ok: minSpacing >= reqSpace - 0.01
      });
    }

    const loadPerPile = totalLoadTon / pCount;
    const effPileAllow = pileSafeLoad * groupEta;
    checks.push({
      rule: 'กฎกระทรวง 2566 ข้อ 24/8',
      item: `น้ำหนักลงเสาเข็มสูงสุด ≤ η·Pa (η=${groupEta.toFixed(2)})`,
      req: `≤ ${effPileAllow.toFixed(2)} ตัน`,
      actual: `${loadPerPile.toFixed(2)} ตัน`,
      ok: loadPerPile <= effPileAllow + 0.01
    });

    // กฎกระทรวง 2566 ข้อ 28: เข็มเยื้องศูนย์ 75 มม.
    eccMomentTonM = puFactoredTon * 0.075;
    checks.push({
      rule: 'กฎกระทรวง 2566 ข้อ 28',
      item: 'เข็มเยื้องศูนย์ 75 มม. (M_ecc รับด้วยคาน GB/ตอม่อ)',
      req: '≤ 1.10·Pa',
      actual: `M=${eccMomentTonM.toFixed(2)} ตัน-ม.`,
      ok: loadPerPile <= effPileAllow * 1.10 + 0.01
    });

    // แรงเฉือนทะลุและแรงเฉือนแบบคานจากแรงปฏิกิริยาเสาเข็มที่อยู่นอกหน้าตัดวิกฤต (แยกแกน X และ Y)
    const critPunchHalfX = Math.min(w / 2, (colW + dEffM) / 2);
    const critPunchHalfY = Math.min(l / 2, (colL + dEffM) / 2);
    const critBeamDistX = Math.min(w / 2, colW / 2 + dEffM);
    const critBeamDistY = Math.min(l / 2, colL / 2 + dEffM);
    const puPerPile = puFactoredTon / pCount;
    let vuBeamX = 0, vuBeamY = 0;
    offsets.forEach(([ox, oy]) => {
      if (Math.abs(ox) > critPunchHalfX || Math.abs(oy) > critPunchHalfY) vuPunchTon += puPerPile;
      if (Math.abs(ox) > critBeamDistX) vuBeamX += puPerPile;
      if (Math.abs(oy) > critBeamDistY) vuBeamY += puPerPile;
    });
    vuBeamTon = Math.max(vuBeamX, vuBeamY);
  } else {
    capacityTon = w * l * soilQa;
    const reqArea = totalLoadTon / Math.max(1, soilQa);
    const reqSide = Math.ceil(Math.sqrt(reqArea) * 20) / 20;
    recText = `ขยายฐานแผ่เป็น ≥ ${reqSide.toFixed(2)}x${reqSide.toFixed(2)} ม.`;

    checks.push({
      rule: 'กฎกระทรวง 2566 ข้อ 19',
      item: 'แรงกดดินใต้ฐานแผ่ ≤ qa',
      req: `≤ ${soilQa.toFixed(1)} ตัน/ม²`,
      actual: `${(totalLoadTon / (w * l)).toFixed(2)} ตัน/ม²`,
      ok: totalLoadTon <= capacityTon + 0.01
    });

    const qNet = puFactoredTon / (w * l);
    const punchArea = Math.min(w * l, critW * critL);
    vuPunchTon = Math.max(0, puFactoredTon - qNet * punchArea);
    const cantArm = Math.max(0, (Math.max(w, l) - Math.max(colW, colL)) / 2 - dEffM);
    vuBeamTon = qNet * Math.min(w, l) * cantArm;
  }

  checks.push({
    rule: 'ACI 318-19 ข้อ 22.6',
    item: 'แรงเฉือนทะลุรอบเสา Vu ≤ ØVc (Punching)',
    req: `≤ ${phiVcPunchTon.toFixed(1)} ตัน`,
    actual: `${vuPunchTon.toFixed(1)} ตัน`,
    ok: vuPunchTon <= phiVcPunchTon + 0.05
  });

  checks.push({
    rule: 'ACI 318-19 ข้อ 22.5',
    item: 'แรงเฉือนแบบคาน Vu ≤ ØVc (One-Way)',
    req: `≤ ${phiVcBeamTon.toFixed(1)} ตัน`,
    actual: `${vuBeamTon.toFixed(1)} ตัน`,
    ok: vuBeamTon <= phiVcBeamTon + 0.05
  });

  // ACI 318-11 / 318-08 Pile Cap Flexure & Single Pile Punching metrics (converted to MPa / kN / mm for clarity)
  const fcMpa = Math.max(12, fcKsc * 0.0980665);
  const fyMpa = 400; // SD40 (~392-400 MPa)
  const dMm = dEffM * 1000;
  const bCapMm = Math.max(w, l) * 1000;
  const beta1Aci = fcMpa <= 28 ? 0.85 : Math.max(0.65, 0.85 - 0.05 * ((fcMpa - 28) / 7));
  const rhoBalAci = ((0.85 * fcMpa) / fyMpa) * beta1Aci * (600 / (600 + fyMpa));
  const rhoMaxAci = 0.75 * rhoBalAci;
  const muKnM = Math.max(0.1, puFactoredTon * 9.80665 * Math.max(0.15, (Math.max(w, l) - Math.max(colW, colL)) / 4));
  const ruMpa = (muKnM * 1e6) / Math.max(1e5, bCapMm * dMm * dMm);
  const discRu = Math.max(0, 1 - (2 * ruMpa) / (0.85 * fcMpa));
  const rhoReqAci = ((0.85 * fcMpa) / fyMpa) * (1 - Math.sqrt(discRu));
  const rhoMinAci = Math.min(0.0018, 1.33 * Math.max(0.0005, rhoReqAci));

  // Column Punching 3 equations (ACI 318 Sec. 11.11.2.1)
  const betaCol = Math.max(0.25, Math.min(colW, colL) / Math.max(0.05, Math.max(colW, colL)));
  const b0ColMm = Math.max(200, b0M * 1000);
  const sqrtFcMpa = Math.sqrt(fcMpa);
  const vc1Mpa = 0.17 * (1 + 2 / betaCol) * sqrtFcMpa;
  const vc2Mpa = 0.083 * (2 + (40 * dMm) / b0ColMm) * sqrtFcMpa;
  const vc3Mpa = 0.33 * sqrtFcMpa;
  const phiVcColMpa = 0.75 * Math.min(vc1Mpa, vc2Mpa, vc3Mpa);

  // Single Pile Punching (ACI 318 Sec. 11.11 / Pile Cap sheet 2-3)
  const pileDiaMm = pileDimM * 1000;
  const alphaDeg = pCount === 1 ? 360 : (pCount === 2 ? 180 : (pCount === 3 ? 151.2 : 270));
  const b0PileMm = pCount > 0 ? (alphaDeg / 360) * (Math.PI * pileDiaMm + dMm) : 0;
  const apPileMm2 = b0PileMm * dMm;
  const puPileKn = pCount > 0 ? ((puFactoredTon / pCount) * 9.80665) : 0;
  const vuPileMpa = apPileMm2 > 0 ? ((puPileKn * 1000) / apPileMm2) : 0;
  const phiVcPileMpa = 0.75 * Math.min(0.17 * (1 + 2 / 1.0) * sqrtFcMpa, 0.083 * (2 + (40 * dMm) / Math.max(100, b0PileMm)) * sqrtFcMpa, 0.33 * sqrtFcMpa);
  const okPilePunch = pCount === 0 || vuPileMpa <= phiVcPileMpa + 0.05;

  if (pCount > 0 && !okPilePunch) {
    checks.push({
      rule: 'ACI 318 Sec. 11.11 (Single Pile)',
      item: 'แรงเฉือนทะลุรอบหัวเสาเข็ม vu,pile ≤ Øvc',
      req: `≤ ${phiVcPileMpa.toFixed(2)} MPa`,
      actual: `${vuPileMpa.toFixed(2)} MPa`,
      ok: false
    });
  }

  const dc = capacityTon > 0 ? (totalLoadTon / capacityTon) : 0;
  const allRulesOk = checks.every(ch => ch.ok);
  return {
    capacityTon, dc, isOver: dc > 1.001, allRulesOk, checks, recText,
    groupEta, pileLenM, eccMomentTonM, vuPunchTon, phiVcPunchTon, vuBeamTon, phiVcBeamTon,
    aciPileCap: {
      fcMpa, fyMpa, dMm, beta1Aci, rhoBalAci, rhoMaxAci, rhoReqAci, rhoMinAci,
      vc1Mpa, vc2Mpa, vc3Mpa, phiVcColMpa,
      alphaDeg, b0PileMm, apPileMm2, vuPileMpa, phiVcPileMpa, okPilePunch
    }
  };
}

function computeFootingRebarDetail(f) {
  const { w, l, d } = getFootingDims(f);
  const pCount = f.pileCount || 0;
  const covSide = 0.075; // ระยะหุ้มคอนกรีตด้านข้าง 7.5 ซม. (ตำรา รศ.มนัส บทที่ 6)
  const isOnePileCap = (pCount === 1);
  const isTwoPileCap = (pCount === 2);
  const isThreePileCap = (pCount === 3);
  const pileEmbedM = isOnePileCap
    ? ((typeof f.pileEmbed === 'number' && isFinite(f.pileEmbed)) ? Math.max(0.08, Math.min(Math.max(0.15, d - 0.15), f.pileEmbed)) : (d >= 0.55 ? 0.25 : 0.15))
    : (pCount > 0 ? ((typeof f.pileEmbed === 'number' && isFinite(f.pileEmbed)) ? Math.max(0.08, Math.min(Math.max(0.15, d - 0.15), f.pileEmbed)) : 0.10) : 0);
  const pileEmbedCm = Math.round(pileEmbedM * 100); // หัวเข็มฝังในฐานราก (F1 ตะกร้อ = 25 ซม., เข็มกลุ่ม = 10 ซม.)
  const covBot = isOnePileCap ? pileEmbedM : (pCount > 0 ? (pileEmbedM + covSide) : covSide);
  const botBar = f.botBar || 'DB12';
  const botDiaMm = BAR_DIA_MM[botBar] || 12;
  const hook = Math.max(0.15, (12 * botDiaMm) / 1000); // งอฉาก 90° มาตรฐาน 12db (ขั้นต่ำ 15 ซม.)
  const ldReqM = (0.06 * (BAR_AREA_CM2[botBar] || 1.131) * 4000) / Math.sqrt(getActiveFcKsc()) / 100;
  const botSpace = parseFloat(f.botSpace) || 0.20;
  const topBarSpec = f.topBar || 'none';
  const tieBarSpec = f.tieBar !== undefined ? (f.tieBar || 'none') : (isOnePileCap ? '5-DB12' : 'none');

  const clearW = Math.max(0.20, w - 2 * covSide);
  const clearL = Math.max(0.20, l - 2 * covSide);
  const clearH = Math.max(0.20, d - covBot - covSide);

  const shortSide = Math.min(w, l);
  const longSide = Math.max(w, l);
  const longIsY = (l >= w);
  const detailType = isTwoPileCap ? 'F2_BEAM' : (isThreePileCap ? 'F3_TRIANGLE' : (isOnePileCap ? 'F1_CAGE' : 'STANDARD_MESH'));

  const acc = createBarAccumulator();
  let countBotX = 0, cutLenBotX = 0, countBotY = 0, cutLenBotY = 0;
  let mainLongBar = botBar, distTransBar = botBar, botBarX = botBar, botBarY = botBar;
  let topLabel = '', tieLabel = '', vertCageCount = 0, vertCageDia = 'DB12';
  let tieRingsCount = 2, tieSpaceM = 0.10;
  let f1Basket = null, f2Beam = null, f3Tri = null;
  let botSummary = '', bandNote = '';

  if (isOnePileCap) {
    // F1: ฐานเข็มเดี่ยวแบบกรงตะกร้อ (Thai Standard F1 Basket-Cage: 4 งอขึ้น / 3 งอลง = 7 เส้น/ทิศ + รัดรอบ 5-DB12)
    const upperDepthM = Math.max(0.15, d - pileEmbedM);
    const legUp = Math.max(0.10, (d - covSide) - pileEmbedM);
    const legDown = Math.max(0.08, pileEmbedM - covSide);
    const tipHook = Math.min(0.10, Math.max(0.06, Math.ceil(Math.min(clearW, clearL) * 28.6) / 100));

    const totalX = (w <= 0.55 && l <= 0.55) ? 7 : Math.max(7, Math.floor(clearL / 0.06) + 1);
    const totalY = (w <= 0.55 && l <= 0.55) ? 7 : Math.max(7, Math.floor(clearW / 0.06) + 1);
    const nUpX = Math.ceil(totalX / 2), nDownX = Math.floor(totalX / 2);
    const nUpY = Math.ceil(totalY / 2), nDownY = Math.floor(totalY / 2);
    const nUp = nUpX, nDown = nDownX, totalPerDir = totalX;

    const cutLenUpX = clearW + 2 * legUp + 2 * tipHook;
    const cutLenDownX = clearW + 2 * legDown + 2 * tipHook;
    const cutLenUpY = clearL + 2 * legUp + 2 * tipHook;
    const cutLenDownY = clearL + 2 * legDown + 2 * tipHook;

    const totalLenUpM = nUpX * cutLenUpX + nUpY * cutLenUpY;
    const totalLenDownM = nDownX * cutLenDownX + nDownY * cutLenDownY;
    acc.add(botBar, totalLenUpM + totalLenDownM);

    // เหล็กรัดรอบตะกร้อ (default 5-DB12, closed stirrup with 135° hook = 2*(clearW+clearL) + 0.20)
    let ringCount = 5;
    let ringDia = 'DB12';
    if (tieBarSpec === 'none') {
      ringCount = 0;
    } else if (tieBarSpec && tieBarSpec.includes('-')) {
      const [tNumStr, restTie] = tieBarSpec.split('-');
      const tNum = parseInt(tNumStr, 10) || 5;
      const [tDia, tSpStr] = restTie.split('@');
      ringDia = BAR_UNIT_WEIGHT[tDia] ? tDia : 'DB12';
      if (tSpStr) {
        tieSpaceM = parseFloat(tSpStr) || 0.10;
        ringCount = Math.max(tNum, Math.floor((d - 0.15) / tieSpaceM) + 1);
      } else {
        ringCount = tNum;
        tieSpaceM = Math.max(0.06, (d - 2 * covSide) / Math.max(1, ringCount - 1));
      }
    }
    const ringPerim = 2 * (clearW + clearL) + 0.20;
    const totalLenRingM = ringCount * ringPerim;
    if (ringCount > 0) acc.add(ringDia, totalLenRingM);

    tieRingsCount = ringCount;
    countBotX = totalX;
    cutLenBotX = (nUpX * cutLenUpX + nDownX * cutLenDownX) / Math.max(1, totalX);
    countBotY = totalY;
    cutLenBotY = (nUpY * cutLenUpY + nDownY * cutLenDownY) / Math.max(1, totalY);
    botBarX = botBar; botBarY = botBar;

    f1Basket = {
      nUp, nDown, totalPerDir, nUpX, nDownX, nUpY, nDownY,
      barDia: botBar, pileEmbedM, upperDepthM, legUp, legDown, tipHook,
      cutLenUpX, cutLenDownX, cutLenUpY, cutLenDownY,
      ringCount, ringDia, ringPerim,
      totalLenUpM, totalLenDownM, totalLenRingM,
      clearSpacingCm: Number(((clearW * 100) / Math.max(1, totalPerDir - 1)).toFixed(1))
    };
    botSummary = `ตะกร้อ ${totalPerDir}-${botBar}# (${nUp}ขึ้น/${nDown}ลง)`;
    tieLabel = ringCount > 0 ? `รัดรอบ ${ringCount}-${ringDia}` : '';
    topLabel = '';
    bandNote = `ฐานเข็มเดี่ยว (F1 กรงตะกร้อ ฝังเข็ม ${pileEmbedCm} ซม.): ตะแกรง <b>${totalPerDir}-${botBar}#</b> สลับ <b>${nUp} งอขึ้น</b> (${cutLenUpX.toFixed(2)}ม.) / <b>${nDown} งอลง</b> (${cutLenDownX.toFixed(2)}ม.) + <b>รัดรอบ ${ringCount}-${ringDia}</b> (${ringPerim.toFixed(2)}ม./วง) | รวม ${(totalLenUpM + totalLenDownM + totalLenRingM).toFixed(2)} ม. (${acc.totalKg().toFixed(2)} กก.)`;
  } else if (isTwoPileCap) {
    // F2: คานลึก (Deep Beam) พาดระหว่างเข็ม 2 ต้น — เหล็กหลักล่าง + เหล็กบนยึดปลอก + ปลอกตั้งปิด 135° + เหล็กข้างคาน
    const clearLong = Math.max(clearW, clearL);
    const clearShort = Math.min(clearW, clearL);
    const mainDia = (botBar === 'DB12') ? 'DB16' : botBar;
    const mainCount = Math.max(4, Math.floor(clearShort / botSpace) + 1);
    const hookUp = Math.max(0.25, d - covBot - covSide);
    const mainCutLen = clearLong + 2 * hookUp;

    const topHangerDia = 'DB12';
    const topHangerCount = 0;
    const topHangerCutLen = 0;

    const stirrupDia = d >= 0.70 ? 'DB12' : 'RB9';
    const stirrupSpace = 0.15;
    const stirrupCount = Math.max(4, Math.floor(clearLong / stirrupSpace) + 1);
    const stirrupCutLen = 2 * (clearShort + clearH) + 0.20; // ปลอกปิดงอขอ 135°

    const hasSideBars = d >= 0.60;
    const sideBarDia = 'DB12';
    const sideBarsCount = hasSideBars ? 2 : 0; // ข้างละ 1 เส้น (Skin reinforcement)
    const sideBarCutLen = clearLong + 0.20;

    acc.add(mainDia, mainCount * mainCutLen);
    acc.add(stirrupDia, stirrupCount * stirrupCutLen);
    if (sideBarsCount > 0) acc.add(sideBarDia, sideBarsCount * sideBarCutLen);

    mainLongBar = mainDia;
    distTransBar = stirrupDia;
    if (longIsY) {
      countBotY = mainCount; cutLenBotY = mainCutLen; botBarY = mainDia;
      countBotX = stirrupCount; cutLenBotX = stirrupCutLen; botBarX = stirrupDia;
    } else {
      countBotX = mainCount; cutLenBotX = mainCutLen; botBarX = mainDia;
      countBotY = stirrupCount; cutLenBotY = stirrupCutLen; botBarY = stirrupDia;
    }
    topLabel = sideBarsCount ? `ข้าง ${sideBarsCount}-${sideBarDia}` : '';
    tieLabel = `ปลอกตั้ง ${stirrupDia}@${stirrupSpace.toFixed(2)} (${stirrupCount}วง)`;
    tieRingsCount = stirrupCount;
    tieSpaceM = stirrupSpace;
    f2Beam = {
      mainCount, mainDia, hookUp, mainCutLen,
      topHangerCount, topHangerDia, topHangerCutLen,
      stirrupDia, stirrupSpace, stirrupCount, stirrupCutLen,
      sideBarsCount, sideBarDia, sideBarCutLen, hasSideBars
    };
    botSummary = `ล่าง ${mainCount}-${mainDia} (คานลึก งอขึ้น ${(hookUp*100).toFixed(0)}ซม.)`;
    bandNote = `ฐานเข็ม 2 ต้น (F2 Deep Beam พาด${longIsY ? 'Y' : 'X'}): เหล็กหลักล่าง <b>${mainCount}-${mainDia}</b> + ปลอกตั้งปิด 135° <b>${stirrupDia}@${stirrupSpace.toFixed(2)}</b>${sideBarsCount ? ` + เหล็กข้าง <b>${sideBarsCount}-${sideBarDia}</b>` : ''}`;
  } else if (isThreePileCap) {
    // F3: ฐานเข็ม 3 ต้น (สามเหลี่ยมตัดมุม — ตะแกรงเต็มฐาน 3 ชั้น ซ้อนกันทำมุม 60° ตัดยาวไล่ระดับ + งอฉาก 90° ขึ้นรอบขอบฐาน)
    const layerDia = (botBar === 'DB12') ? 'DB16' : botBar;
    const layerSpace = botSpace;
    const triH = Math.max(0.60, clearL);
    const barsPerLayer = Math.max(4, Math.floor(triH / layerSpace) + 1);
    const hookUp = Math.max(hook, d - covBot - covSide); // งอฉากขึ้นเต็มความสูงหัก covering (เหมือนแบบหน้างาน)
    const maxFlatLen = Math.max(0.50, clearW * 0.88);
    const minFlatLen = Math.max(0.28, clearW * 0.30);

    let oneLayerTotalM = 0;
    for (let k = 0; k < barsPerLayer; k++) {
      const t = barsPerLayer > 1 ? (k / (barsPerLayer - 1)) : 0;
      const flatLen = maxFlatLen - t * (maxFlatLen - minFlatLen);
      oneLayerTotalM += (flatLen + 2 * hookUp);
    }
    const totalBars = 3 * barsPerLayer;
    const totalMeshLenM = 3 * oneLayerTotalM;
    const avgCutLen = totalMeshLenM / totalBars;
    const minCutLen = minFlatLen + 2 * hookUp;
    const maxCutLen = maxFlatLen + 2 * hookUp;
    acc.add(layerDia, totalMeshLenM);

    // เหล็กรัดรอบรูปสามเหลี่ยมตัดมุม (รัดขางอขึ้นรอบฐาน)
    const tDia = 'RB9';
    tieSpaceM = 0.15;
    tieRingsCount = Math.max(2, Math.floor((d - 0.15) / tieSpaceM) + 1);
    const triPerim = 2.65 * clearW + 0.25;
    acc.add(tDia, tieRingsCount * triPerim);

    mainLongBar = layerDia; distTransBar = layerDia;
    countBotX = totalBars; cutLenBotX = avgCutLen; botBarX = layerDia;
    countBotY = barsPerLayer; cutLenBotY = avgCutLen; botBarY = layerDia;
    tieLabel = `รัดรอบ ${tieRingsCount}-${tDia}@0.15`;
    f3Tri = {
      layers: 3, barsPerLayer, dia: layerDia, space: layerSpace,
      bandBars: barsPerLayer, bandDia: layerDia, bandLen: avgCutLen, totalBandBars: totalBars,
      minCutLen, maxCutLen, avgCutLen, hookUp, totalMeshLenM,
      tieDia: tDia, tieRingsCount, triPerim
    };
    botSummary = `ตะแกรง 3 ชั้น 3×(${barsPerLayer}-${layerDia}@${layerSpace.toFixed(2)})`;
    bandNote = `ฐานเข็ม 3 ต้น (F3 ตะแกรง 3 ชั้นทำมุม 60°): ปูเต็มฐาน 3 ชั้นๆ ละ <b>${barsPerLayer}-${layerDia}@${layerSpace.toFixed(2)}</b> (รวม ${totalBars} เส้น, ตัดไล่ระดับ ${minCutLen.toFixed(2)}–${maxCutLen.toFixed(2)} ม., งอขึ้น ${(hookUp*100).toFixed(0)} ซม.) + รัดรอบ ${tieRingsCount}-${tDia}@0.15`;
  } else {
    // ฐานแผ่ (F0) หรือฐานเข็ม 4 ต้นขึ้นไป (F4+): ตะแกรง 2 ทิศทางมาตรฐาน
    countBotX = Math.floor(clearL / botSpace) + 1;
    cutLenBotX = clearW + 2 * hook;
    countBotY = Math.floor(clearW / botSpace) + 1;
    cutLenBotY = clearL + 2 * hook;
    acc.add(botBarX, countBotX * cutLenBotX);
    acc.add(botBarY, countBotY * cutLenBotY);

    if (topBarSpec && topBarSpec !== 'none') {
      if (topBarSpec.includes('@')) {
        const [tDia, tSpStr] = topBarSpec.split('@');
        const tSp = parseFloat(tSpStr) || 0.20;
        const cntTopX = Math.floor(clearL / tSp) + 1;
        const cntTopY = Math.floor(clearW / tSp) + 1;
        acc.add(tDia, cntTopX * cutLenBotX + cntTopY * cutLenBotY);
        topLabel = `บน ${topBarSpec}`;
      } else if (topBarSpec.includes('-')) {
        const [vNumStr, vDia] = topBarSpec.split('-');
        vertCageCount = parseInt(vNumStr, 10) || 8;
        vertCageDia = vDia || 'DB12';
        acc.add(vertCageDia, vertCageCount * (clearH + 2 * hook));
        topLabel = `เหล็กยืน ${topBarSpec}`;
      }
    }
    if (tieBarSpec && tieBarSpec !== 'none' && tieBarSpec.includes('-')) {
      const [tNumStr, restTie] = tieBarSpec.split('-');
      const tNum = parseInt(tNumStr, 10) || 2;
      const [tDia, tSpStr] = restTie.split('@');
      tieSpaceM = tSpStr ? (parseFloat(tSpStr) || 0.10) : 0.10;
      tieRingsCount = tSpStr ? Math.max(tNum, Math.floor((d - 0.15) / tieSpaceM) + 1) : tNum;
      const perimLen = 2 * (clearW + clearL) + 0.25;
      acc.add(tDia, tieRingsCount * perimLen);
      tieLabel = `รัดรอบ ${tieBarSpec}`;
    }
    botSummary = `ล่าง ${botBar}@${botSpace.toFixed(2)}`;
  }

  const betaRect = longSide / Math.max(0.1, shortSide);
  const isRectFooting = betaRect > 1.05 && detailType === 'STANDARD_MESH';
  const totalShortBars = w <= l ? countBotX : countBotY;
  const bandCenterCount = isRectFooting
    ? Math.min(totalShortBars, Math.max(2, Math.round(totalShortBars * (2 / (betaRect + 1)))))
    : totalShortBars;
  const bandOuterCount = Math.max(0, totalShortBars - bandCenterCount);
  if (!bandNote) {
    bandNote = isRectFooting
      ? `ฐานผืนผ้า β=${betaRect.toFixed(2)}: แถบกลาง ${shortSide.toFixed(2)}ม. ใส่ ${bandCenterCount} เส้น (2/(β+1)=${Math.round((2/(betaRect+1))*100)}%) + ริม 2 ข้างรวม ${bandOuterCount} เส้น`
      : `ฐานจัตุรัส: กระจายเหล็กสม่ำเสมอทั้ง 2 ทิศทาง`;
  }

  const availLdM = (isTwoPileCap || isThreePileCap)
    ? Math.max(0.15, (longSide - 0.25) / 2 - covSide)
    : Math.max(0.15, (shortSide - 0.25) / 2 - covSide);
  const okLd = isOnePileCap ? true : (availLdM >= ldReqM - 0.02);

  const shortSpec = [botSummary, topLabel, tieLabel].filter(Boolean).join(' | ');
  return {
    detailType, isOnePileCap, isTwoPileCap, isThreePileCap, f1Basket, f2Beam, f3Tri,
    cov: covSide, covSide, covBot, pileEmbedM, pileEmbedCm, hook, ldReqM, availLdM, okLd,
    longIsY, mainLongBar, distTransBar, botBarX, botBarY,
    botBar: mainLongBar, botSpace, topBarSpec, tieBarSpec,
    countBotX, cutLenBotX, countBotY, cutLenBotY, vertCageCount, vertCageDia, tieRingsCount, tieSpaceM,
    isRectFooting, betaRect, bandCenterCount, bandOuterCount, bandNote,
    bySize: acc.bySize, totalWeightKg: acc.totalKg(), shortSpec
  };
}

// --- คำนวณระยะพัฒนาแรงดึง (ld) และระยะต่อทาบ Class A/B (ACI 318 Sec. 25.5.2 / เดิม 12.15 & วสท. 1008-38/011008-21) ---
function calcTensionDevAndLapM(diaMm, fcKsc = getActiveFcKsc(), fyKsc = 4000, spliceClass = colSpliceClass) {
  const dbMm = Math.max(6, diaMm || 16);
  const dbCm = dbMm / 10;
  const fc = Math.max(100, fcKsc || 240);
  const fy = Math.max(2400, fyKsc || 4000);
  const isLarge = dbMm >= 20;
  const kDenom = isLarge ? 5.31 : 6.64; // DB20+ ใช้ 5.31, DB16 ลงไปใช้ 6.64 (psi_s = 0.8)
  const ldCm = (fy / (kDenom * Math.sqrt(fc))) * dbCm;
  const ldM = Math.max(0.30, ldCm / 100);
  const factor = spliceClass === 'A' ? 1.0 : 1.3;
  const lapCm = Math.max(30, ldCm * factor);
  const lapM = lapCm / 100;
  const lapRatioDb = Math.round(((lapM * 1000) / dbMm) * 10) / 10;
  const recLapM = Math.ceil(lapM * 20) / 20;
  const classLabel = spliceClass === 'A' ? 'Class A (1.0ld)' : 'Class B (1.3ld)';
  return { dbMm, dbCm, fc, fy, kDenom, ldCm, ldM, factor, lapCm, lapM, lapRatioDb, recLapM, classLabel, spliceClass };
}

function getSmartColBarRecommendation(w, l, mCount, mDia, availSpliceZone) {
  const mDiaMm = BAR_DIA_MM[mDia] || 16;
  const asCm2 = mCount * (BAR_AREA_CM2[mDia] || 2.011);
  const agCm2 = (w * 100) * (l * 100);
  const minAsReq = Math.max(asCm2, 0.01 * agCm2);

  const candidateDias = ['DB20', 'DB16', 'DB12'].filter(d => (BAR_DIA_MM[d] || 0) < mDiaMm);
  for (const candDia of candidateDias) {
    const candMm = BAR_DIA_MM[candDia];
    const candInfo = calcTensionDevAndLapM(candMm, getActiveFcKsc(), 4000, colSpliceClass);
    const candLap = candInfo.lapM;
    if (candLap <= availSpliceZone + 0.001) {
      const aspectCol = Math.max(w, l) / Math.max(0.05, Math.min(w, l));
      let reqCount = Math.max(4, Math.ceil(minAsReq / BAR_AREA_CM2[candDia]));
      if (aspectCol >= 1.35) {
        // เสาแบน (เช่น 0.20x0.30, 0.20x0.40): วางเหล็กเรียง 2 แถวฝั่งยาว (6, 8, 10 เส้น)
        if (reqCount % 2 !== 0) reqCount += 1;
      } else {
        // เสาจัตุรัส: จัดเหล็กสมมาตร 4 ด้าน (4, 8, 12 เส้น) หรือเสริมกลางด้าน (6 เส้น)
        if (reqCount > 4 && reqCount < 6) reqCount = 6;
        else if (reqCount > 6 && reqCount < 8) reqCount = 8;
        else if (reqCount % 2 !== 0) reqCount += 1;
      }
      const newAs = reqCount * BAR_AREA_CM2[candDia];
      const newRho = agCm2 > 0 ? (newAs / agCm2) * 100 : 0;
      if (newRho <= 8.0 && reqCount <= 12) {
        return {
          canUseSmallerBar: true,
          recSpec: `${reqCount}-${candDia}`,
          recLap: candLap,
          recAs: newAs,
          recRho: newRho,
          text: `เปลี่ยนจาก ${mCount}-${mDia} เป็น <b>${reqCount}-${candDia}</b> (As=${newAs.toFixed(2)} ตร.ซม., %As=${newRho.toFixed(2)}%, ระยะทาบ ${candInfo.classLabel} เหลือ <b>${candLap.toFixed(2)} ม.</b>)`
        };
      }
    }
  }

  const minLapDB12 = calcTensionDevAndLapM(12, getActiveFcKsc(), 4000, colSpliceClass).lapM;
  if (availSpliceZone < minLapDB12) {
    return {
      canUseSmallerBar: false,
      recSpec: null,
      text: `ช่วงเสาสั้นเกินกว่าระยะทาบขั้นต่ำ DB12 (${minLapDB12.toFixed(2)} ม.) → <b>ลากเหล็กยาวต่อเนื่องไม่ต้องทาบ</b> หรือใช้<b>ข้อต่อเชิงกล (Mechanical Coupler)</b>`
    };
  }
  return {
    canUseSmallerBar: false,
    recSpec: null,
    text: `หน้าตัดเสา (${w.toFixed(2)}x${l.toFixed(2)} ม.) แคบเกินไปสำหรับเสริมเหล็กเส้นเล็กหลายเส้น → <b>ขยายหน้าตัดเสา</b> หรือใช้<b>ข้อต่อเชิงกล (Mechanical Coupler)</b>`
  };
}

function computeColumnRebarDetail(c) {
  const { w, l, h } = getColDims(c);
  const cov = 0.03;
  const isPedestal = (c.floor === 0);
  const mainSpec = c.mainBar || '4-DB16';
  const tieSpec = c.tieBar || 'RB6@0.15';

  const [mCountStr, mDia] = mainSpec.split('-');
  const mCount = parseInt(mCountStr, 10) || 4;
  const mDiaMm = BAR_DIA_MM[mDia] || 16;

  const fcKsc = getActiveFcKsc(), fyKsc = 4000;
  const lapInfo = calcTensionDevAndLapM(mDiaMm, fcKsc, fyKsc, colSpliceClass);
  const ldM = lapInfo.ldM;
  const lapLen13Ld = lapInfo.lapM;

  let footEmbed = 0;
  let botCriticalF1 = 0;
  let protrudeAboveF1 = 0;
  let availSpliceZone = 0;
  let cutLenMain = 0;

  const isNonSway = (frameSwayMode === 'nonsway');
  if (isPedestal) {
    // เสาตอม่อ (ชั้น 0): คิดเหล็กหนวดกุ้ง/เหล็กแกนลากยาวต่อเนื่องจากก้นฐานราก ทะลุคานคอดิน ขึ้นไปทาบช่วงกลางเสาชั้น 1
    const matchFooting = (typeof c.i === 'number' && typeof c.j === 'number')
      ? footings.find(f => f.i === c.i && f.j === c.j)
      : null;
    const footD = matchFooting ? getFootingDims(matchFooting).d : 0.30;
    const hook90M = Math.max(0.20, (12 * mDiaMm) / 1000); // งอฉาก 90° มาตรฐาน 12db (ขั้นต่ำ 20 ซม.)
    footEmbed = Math.max(0.20, footD - 0.075) + hook90M;

    const matchColF1 = (typeof c.i === 'number' && typeof c.j === 'number')
      ? columns.find(col => col.floor === 1 && col.i === c.i && col.j === c.j)
      : null;
    const hF1 = matchColF1 ? getColDims(matchColF1).h : (DEFAULT_COL_H[1] || 3.20);
    const maxDimF1 = matchColF1 ? Math.max(getColDims(matchColF1).w, getColDims(matchColF1).l) : Math.max(w, l);
    // หักความลึกคานชั้น 2 ที่หัวเสาชั้น 1 เพื่อหาความสูงสุทธิ (Clear Height lu) ของเสาชั้น 1
    let maxTopBeamF1 = 0;
    if (typeof c.i === 'number' && typeof c.j === 'number') {
      beams.filter(b => b.floor === 2 && ((b.start.i === c.i && b.start.j === c.j) || (b.end.i === c.i && b.end.j === c.j)))
        .forEach(b => { const [, bd] = b.size.split('x').map(Number); if (bd > maxTopBeamF1) maxTopBeamF1 = bd; });
    }
    const luF1 = Math.max(0.30, hF1 - maxTopBeamF1);
    botCriticalF1 = isNonSway
      ? Math.max(0.30, luF1 / 8, maxDimF1)
      : Math.max(0.45, luF1 / 6, maxDimF1);

    protrudeAboveF1 = botCriticalF1 + lapLen13Ld; // โผล่พ้นระดับ ±0.00 ม. ขึ้นไปในเสาชั้น 1
    cutLenMain = footEmbed + h + protrudeAboveF1;
    availSpliceZone = Math.max(0.10, luF1 - 2 * botCriticalF1);
  } else {
    // หักความลึกคานที่หัวเสาเพื่อหาความสูงสุทธิเสา lu ก่อนคำนวณเขตวิกฤตและช่วงทาบเหล็ก
    let maxTopBeam = 0;
    if (typeof c.i === 'number' && typeof c.j === 'number') {
      beams.filter(b => b.floor === c.floor + 1 && ((b.start.i === c.i && b.start.j === c.j) || (b.end.i === c.i && b.end.j === c.j)))
        .forEach(b => { const [, bd] = b.size.split('x').map(Number); if (bd > maxTopBeam) maxTopBeam = bd; });
    }
    const luCol = Math.max(0.30, h - maxTopBeam);
    const endCritical = isNonSway
      ? Math.max(0.30, luCol / 8, Math.max(w, l))
      : Math.max(0.45, luCol / 6, Math.max(w, l));
    availSpliceZone = Math.max(0.10, luCol - 2 * endCritical);
    cutLenMain = h + lapLen13Ld;
  }

  const isLapTooLong = lapLen13Ld > availSpliceZone;
  const spliceRec = getSmartColBarRecommendation(w, l, mCount, mDia, availSpliceZone);

  const [tDia, tSpaceStr] = tieSpec.split('@');
  const tSpace = parseFloat(tSpaceStr) || 0.15;
  const tieCount = Math.floor(h / tSpace) + 1;
  const coreW = Math.max(0.08, w - 2 * cov);
  const coreL = Math.max(0.08, l - 2 * cov);
  const hookTie = 0.15;
  const cutLenTie = 2 * (coreW + coreL) + hookTie;

  const acc = createBarAccumulator();
  acc.add(mDia, mCount * cutLenMain);
  acc.add(tDia, tieCount * cutLenTie);

  const asCm2 = mCount * (BAR_AREA_CM2[mDia] || 2.011);
  const agCm2 = (w * 100) * (l * 100);
  const rhoPct = agCm2 > 0 ? (asCm2 / agCm2) * 100 : 0;

  const phiPnSDM = (0.65 * 0.80 * (0.85 * fcKsc * (agCm2 - asCm2) + fyKsc * asCm2)) / 1000;
  const pAllowWSD = (0.85 * (0.25 * fcKsc * agCm2 + 0.40 * fyKsc * asCm2)) / 1000;
  const phiPnTon = (designMethod === 'WSD') ? pAllowWSD : phiPnSDM;

  return {
    isPedestal, mainSpec, tieSpec, mCount, mDia, mDiaMm, tieCount, tDia, tSpace,
    ldM, lapLen13Ld, lapInfo, spliceClassLabel: lapInfo.classLabel, footEmbed, botCriticalF1, protrudeAboveF1,
    availSpliceZone, isLapTooLong, spliceRec,
    cutLenMain, cutLenTie, rhoPct, phiPnTon, phiPnSDM, pAllowWSD,
    bySize: acc.bySize, totalWeightKg: acc.totalKg(),
    shortSpec: `${mainSpec} + ${tieSpec}`
  };
}

function computeBeamRebarDetail(b) {
  const [bw, bd] = b.size.split('x').map(Number);
  const len = b.length || 0;
  const cov = 0.03;

  const topSpec = b.topBar || '2-DB16';
  const botSpec = b.botBar || '3-DB16';
  const stirrupSpec = b.stirrup || 'RB6@0.15';
  const extraSpec = b.extraBar || 'none';

  const parseBar = (str, defN, defD) => {
    const [nStr, d] = (str || '').split('-');
    return { n: parseInt(nStr, 10) || defN, dia: d || defD };
  };
  const top = parseBar(topSpec, 2, 'DB16');
  const bot = parseBar(botSpec, 3, 'DB16');

  const hookEnd = 0.25;
  const acc = createBarAccumulator();
  acc.add(top.dia, top.n * (len + 2 * hookEnd));
  acc.add(bot.dia, bot.n * (len + 2 * hookEnd));

  let extraAreaCm2 = 0;
  if (extraSpec && extraSpec !== 'none' && extraSpec.includes('-')) {
    const ex = parseBar(extraSpec, 1, 'DB16');
    const extraLenPerBar = (0.25 * len + 0.15) * 2 + (0.50 * len);
    acc.add(ex.dia, ex.n * extraLenPerBar);
    extraAreaCm2 = ex.n * (BAR_AREA_CM2[ex.dia] || 2.011);
  }

  const [sDia, sSpaceStr] = stirrupSpec.split('@');
  const sSpace = parseFloat(sSpaceStr) || 0.15;
  const stirrupCount = Math.floor(len / sSpace) + 1;
  const coreW = Math.max(0.08, bw - 2 * cov);
  const coreD = Math.max(0.10, bd - 2 * cov);
  const cutLenStirrup = 2 * (coreW + coreD) + 0.15;
  acc.add(sDia, stirrupCount * cutLenStirrup);

  const dEffCm = Math.max(10, (bd - 0.045) * 100);
  const bCm = bw * 100;
  const fcKsc = getActiveFcKsc(), fyKsc = 4000;
  // ตำรา รศ.มนัส บทที่ 8 หน้า 223: beta1 = 0.85 เมื่อ fc' <= 280 ksc และลดลง 0.05 ทุก 70 ksc (ไม่ต่ำกว่า 0.65)
  const getBeta1 = (fc) => fc <= 280 ? 0.85 : Math.max(0.65, 0.85 - 0.05 * ((fc - 280) / 70));

  const calcSectionCap = (asRawCm2, fcOverride = fcKsc) => {
    const b1 = getBeta1(fcOverride);
    const rBal = ((0.85 * fcOverride) / fyKsc) * b1 * (6120 / (6120 + fyKsc));
    const aMax = 0.75 * rBal * bCm * dEffCm;
    const isOverReinforced = asRawCm2 > aMax;
    const asEffCm2 = Math.min(asRawCm2, aMax);
    const aCm = (asEffCm2 * fyKsc) / (0.85 * fcOverride * bCm);
    const isCompressionBlockDeep = aCm > 0.90 * dEffCm;
    const leverArmCm = Math.max(0.55 * dEffCm, dEffCm - aCm / 2);
    const sdmTonM = (0.90 * asEffCm2 * fyKsc * leverArmCm) / 100000;
    // WSD (รศ.มนัส บทที่ 2): fs = 1,700 ksc, fc = 0.45*fc', n = round(2.04e6 / (15120*sqrt(fc')))
    const fcAllow = 0.45 * fcOverride;
    const nRatio = Math.max(6, Math.round(2040000 / (15120 * Math.sqrt(fcOverride))));
    const kWsd = 1 / (1 + 1700 / (nRatio * fcAllow));
    const jWsd = 1 - kWsd / 3;
    const wsdTonM = Math.min(asRawCm2 * 1700 * jWsd * dEffCm, 0.5 * fcAllow * kWsd * jWsd * bCm * dEffCm * dEffCm) / 100000;
    const capTonM = (designMethod === 'WSD') ? wsdTonM : sdmTonM;
    return { asRawCm2, aCm, beta1: b1, isOverReinforced, isCompressionBlockDeep, sdmTonM, wsdTonM, capTonM };
  };

  // เหล็กบนรับโมเมนต์ลบหัวเสา (รวมเหล็กเสริมพิเศษหัวเสา), เหล็กล่างรับโมเมนต์บวกกลางคาน
  const asTopCm2 = top.n * (BAR_AREA_CM2[top.dia] || 2.011) + extraAreaCm2;
  const asBotCm2 = bot.n * (BAR_AREA_CM2[bot.dia] || 2.011);
  const topCap = calcSectionCap(asTopCm2);
  const botCap = calcSectionCap(asBotCm2);

  const phiMnTop = topCap.capTonM;
  const phiMnBot = botCap.capTonM;
  const phiMnTonM = Math.min(phiMnTop, phiMnBot);
  const isOverReinforced = topCap.isOverReinforced || botCap.isOverReinforced || topCap.isCompressionBlockDeep || botCap.isCompressionBlockDeep;

  const shortSpec = `บน ${topSpec} | ล่าง ${botSpec} | ปลอก ${stirrupSpec}`;
  return {
    topSpec, botSpec, stirrupSpec, extraSpec,
    top, bot, sDia, sSpace, stirrupCount,
    phiMnTop, phiMnBot, phiMnTonM,
    phiMnSDM: Math.min(topCap.sdmTonM, botCap.sdmTonM),
    mrWSD: Math.min(topCap.wsdTonM, botCap.wsdTonM),
    isOverReinforced, topCap, botCap,
    bySize: acc.bySize, totalWeightKg: acc.totalKg(), shortSpec
  };
}

function computeSlabRebarDetail(s) {
  if (s.mode === 'roof' || s.tag === 'RF') {
    return { mainSpec: '-', tempSpec: '-', bySize: {}, totalWeightKg: 0, shortSpec: 'หลังคาเหล็ก', minDiaMm: 10 };
  }
  const { effectiveMode, shortAxis } = analyzeSlabBehavior(s);
  const mainSpec = s.mainBar || 'DB10@0.20';
  const tempSpec = s.tempBar || 'RB9@0.20';

  const parseMesh = (str, defD, defS) => {
    const [d, spStr] = (str || '').split('@');
    return { dia: d || defD, sp: parseFloat(spStr) || defS };
  };
  const main = parseMesh(mainSpec, 'DB10', 0.20);
  const temp = parseMesh(tempSpec, 'RB9', 0.20);

  const mainSpan = shortAxis === 'x' ? s.w : s.h;
  const distSpan = shortAxis === 'x' ? s.h : s.w;

  const acc = createBarAccumulator();
  if (effectiveMode === 'precast') {
    // พื้นสำเร็จรูป + Topping: คิดทั้งเหล็กหลัก (mainBar) และเหล็กกันร้าว/ยึดรั้ง (tempBar) ในชั้น Topping เพื่อความแม่นยำ BOQ
    const cntMain = Math.floor(distSpan / main.sp) + 1;
    const cntTemp = Math.floor(mainSpan / temp.sp) + 1;
    acc.add(main.dia, cntMain * (mainSpan + 0.25));
    acc.add(temp.dia, cntTemp * (distSpan + 0.25));
  } else if (effectiveMode === '2way') {
    const cntMainX = Math.floor(s.h / main.sp) + 1;
    const cntMainY = Math.floor(s.w / main.sp) + 1;
    acc.add(main.dia, cntMainX * (s.w + 0.35) + cntMainY * (s.h + 0.35));
  } else {
    const cntMain = Math.floor(distSpan / main.sp) + 1;
    const cntTemp = Math.floor(mainSpan / temp.sp) + 1;
    acc.add(main.dia, cntMain * (mainSpan + 0.35));
    acc.add(temp.dia, cntTemp * (distSpan + 0.25));
  }

  const minDiaMm = Math.min(BAR_DIA_MM[main.dia] || 10, BAR_DIA_MM[temp.dia] || 9);
  const shortSpec = effectiveMode === 'precast'
    ? `Topping ${mainSpec} + ${tempSpec}`
    : (effectiveMode === '2way' ? `หลัก ${mainSpec} (2ทิศ)` : `หลัก ${mainSpec} | กันร้าว ${tempSpec}`);

  return {
    mainSpec, tempSpec, main, temp, minDiaMm,
    bySize: acc.bySize, totalWeightKg: acc.totalKg(), shortSpec
  };
}

// --- คำนวณการถ่ายน้ำหนัก (Load Takedown), Line Load W (kg/m) บนคานแต่ละตัว และ D/C Ratio ---
function calculateLoadTakedown() {
  const nX = gridX.length + 1;
  const nY = gridY.length + 1;

  const floorNodeKg = {};
  const floorNodeDLKg = {};
  const floorNodeLLKg = {};
  const beamLoadKgM = new Map();
  const beamDLKgM = new Map();
  const beamLLKgM = new Map();

  const addNodeLoad = (fl, i, j, dl, ll) => {
    floorNodeDLKg[fl][i][j] += dl;
    floorNodeLLKg[fl][i][j] += ll;
    floorNodeKg[fl][i][j] += (dl + ll);
  };

  // 1. ตั้งต้นน้ำหนักตัวคาน + ผนังบนคาน (เฉพาะตอน showBeamOW เปิดอยู่) และถ่ายลงหัวเสาเพียงครั้งเดียวที่นี่
  const maxFl = getRoofFloor();
  for (let fl = 0; fl <= maxFl; fl++) {
    floorNodeKg[fl] = Array.from({ length: nX }, () => Array(nY).fill(0));
    floorNodeDLKg[fl] = Array.from({ length: nX }, () => Array(nY).fill(0));
    floorNodeLLKg[fl] = Array.from({ length: nX }, () => Array(nY).fill(0));
  }

  beams.forEach(b => {
    const [bw, bd] = b.size.split('x').map(Number);
    const len = b.length || 0;
    const ownKgM = showBeamOW ? (bw * bd * 2400) : 0;
    const wallKgM = b.floor < maxFl ? loadWall : 0;
    const dlOwnWall = ownKgM + wallKgM;
    beamDLKgM.set(b, dlOwnWall);
    beamLLKgM.set(b, 0);
    beamLoadKgM.set(b, dlOwnWall);

    // ถ่ายน้ำหนักตัวคาน + ผนังลงจุดรองรับปลายคานทั้ง 2 ด้าน (เป็น Dead Load 100%)
    const halfSelfWallKg = (dlOwnWall * len) * 0.5;
    addNodeLoad(b.floor, b.start.i, b.start.j, halfSelfWallKg, 0);
    addNodeLoad(b.floor, b.end.i, b.end.j, halfSelfWallKg, 0);
  });

  // 2. กระจายน้ำหนักจากพื้นลงคานตามสัดส่วนช่วงทับซ้อน (Span Overlap) กรณีคานแบ่งย่อยหลายท่อนในแนวกริด
  const addToEdgeOrCorners = (fl, i0, j0, i1, j1, dlKg, llKg) => {
    const loadKg = dlKg + llKg;
    const segLen = Math.max(1, Math.abs(i1 - i0) + Math.abs(j1 - j0));
    const matchingBeams = beams.filter(b => {
      if (b.floor !== fl) return false;
      if (j0 === j1 && b.start.j === j0 && b.end.j === j0) {
        const minI = Math.min(b.start.i, b.end.i);
        const maxI = Math.max(b.start.i, b.end.i);
        return Math.min(maxI, Math.max(i0, i1)) > Math.max(minI, Math.min(i0, i1));
      }
      if (i0 === i1 && b.start.i === i0 && b.end.i === i0) {
        const minJ = Math.min(b.start.j, b.end.j);
        const maxJ = Math.max(b.start.j, b.end.j);
        return Math.min(maxJ, Math.max(j0, j1)) > Math.max(minJ, Math.min(j0, j1));
      }
      return false;
    });

    if (matchingBeams.length > 0) {
      let totalOverlapUnits = 0;
      const overlaps = matchingBeams.map(b => {
        const ov = (j0 === j1)
          ? (Math.min(Math.max(b.start.i, b.end.i), Math.max(i0, i1)) - Math.max(Math.min(b.start.i, b.end.i), Math.min(i0, i1)))
          : (Math.min(Math.max(b.start.j, b.end.j), Math.max(j0, j1)) - Math.max(Math.min(b.start.j, b.end.j), Math.min(j0, j1)));
        totalOverlapUnits += Math.max(0, ov);
        return { b, ov: Math.max(0, ov) };
      });
      const denomUnits = Math.max(segLen, totalOverlapUnits);
      let assignedShareSum = 0;
      overlaps.forEach(({ b, ov }) => {
        if (ov <= 0) return;
        const share = ov / denomUnits;
        assignedShareSum += share;
        const bLen = Math.max(0.5, b.length || 1);
        const shareDL = dlKg * share;
        const shareLL = llKg * share;
        const shareTotal = loadKg * share;
        beamDLKgM.set(b, (beamDLKgM.get(b) || 0) + shareDL / bLen);
        beamLLKgM.set(b, (beamLLKgM.get(b) || 0) + shareLL / bLen);
        beamLoadKgM.set(b, (beamLoadKgM.get(b) || 0) + shareTotal / bLen);
        addNodeLoad(fl, b.start.i, b.start.j, shareDL * 0.5, shareLL * 0.5);
        addNodeLoad(fl, b.end.i, b.end.j, shareDL * 0.5, shareLL * 0.5);
      });
      // หากมีส่วนขอบพื้นบางช่วงที่ไม่มีคานรองรับ (assignedShareSum < 1) ให้ถ่ายน้ำหนักส่วนที่เหลือลงเสาหัว-ท้ายขอบพื้นโดยตรง ไม่ให้โหลดหาย
      const remShare = Math.max(0, 1 - assignedShareSum);
      if (remShare > 1e-6) {
        addNodeLoad(fl, i0, j0, dlKg * remShare * 0.5, llKg * remShare * 0.5);
        addNodeLoad(fl, i1, j1, dlKg * remShare * 0.5, llKg * remShare * 0.5);
      }
    } else {
      addNodeLoad(fl, i0, j0, dlKg * 0.5, llKg * 0.5);
      addNodeLoad(fl, i1, j1, dlKg * 0.5, llKg * 0.5);
    }
  };

  slabs.forEach(s => {
    const fl = s.floor;
    if (fl < 1 || fl > maxFl) return;
    const area = s.w * s.h;
    let totalDLKg = 0;
    let totalLLKg = 0;

    if (s.mode === 'roof' || s.tag === 'RF') {
      totalDLKg = area * 50;
      totalLLKg = area * 30;
    } else if (s.mode === 'sog' || s.tag === 'GS') {
      totalDLKg = 0;
      totalLLKg = 0;
    } else {
      totalDLKg = area * ((s.thick || 0.10) * 2400 + loadSDL);
      totalLLKg = area * loadLL;
    }

    if (totalDLKg + totalLLKg <= 0) return;

    const { effectiveMode, shortAxis } = analyzeSlabBehavior(s);
    if (effectiveMode === '1way' || effectiveMode === 'precast') {
      if (shortAxis === 'x') {
        addToEdgeOrCorners(fl, s.i, s.j, s.i, s.j + 1, totalDLKg * 0.5, totalLLKg * 0.5);
        addToEdgeOrCorners(fl, s.i + 1, s.j, s.i + 1, s.j + 1, totalDLKg * 0.5, totalLLKg * 0.5);
      } else {
        addToEdgeOrCorners(fl, s.i, s.j, s.i + 1, s.j, totalDLKg * 0.5, totalLLKg * 0.5);
        addToEdgeOrCorners(fl, s.i, s.j + 1, s.i + 1, s.j + 1, totalDLKg * 0.5, totalLLKg * 0.5);
      }
    } else {
      const lx = Math.min(s.w, s.h);
      const ly = Math.max(s.w, s.h);
      const shortShare = (lx * lx * 0.25) / area;
      const longShare = 0.5 - shortShare;

      const shareXEdge = s.w <= s.h ? longShare : shortShare;
      const shareYEdge = s.w <= s.h ? shortShare : longShare;

      addToEdgeOrCorners(fl, s.i, s.j, s.i, s.j + 1, totalDLKg * shareXEdge, totalLLKg * shareXEdge);
      addToEdgeOrCorners(fl, s.i + 1, s.j, s.i + 1, s.j + 1, totalDLKg * shareXEdge, totalLLKg * shareXEdge);
      addToEdgeOrCorners(fl, s.i, s.j, s.i + 1, s.j, totalDLKg * shareYEdge, totalLLKg * shareYEdge);
      addToEdgeOrCorners(fl, s.i, s.j + 1, s.i + 1, s.j + 1, totalDLKg * shareYEdge, totalLLKg * shareYEdge);
    }
  });

  stairs.forEach(st => {
    const m = getStairMetrics(st);
    const stairDLKg = (m.stairConcVol + m.lbVol) * 2400 + (m.bayWidth * m.runTotal) * loadSDL;
    const stairLLKg = (m.bayWidth * m.runTotal) * Math.max(300, loadLL);
    addNodeLoad(st.floor, st.i, st.j, stairDLKg * 0.25, stairLLKg * 0.25);
    addNodeLoad(st.floor, st.i + 1, st.j, stairDLKg * 0.25, stairLLKg * 0.25);
    addNodeLoad(st.floor, st.i, st.j + 1, stairDLKg * 0.25, stairLLKg * 0.25);
    addNodeLoad(st.floor, st.i + 1, st.j + 1, stairDLKg * 0.25, stairLLKg * 0.25);
  });

  // 3. ถ่ายแรงปฏิกิริยาจากคานซอย (Secondary Beams) ลงคานหลัก / เสา ตามลำดับ Topological Sort (v10.59)
  const primaryBeamPointLoads = new Map();
  const secBeamTopoByFloor = {};
  if (typeof analyzeSecondaryBeamTopology === 'function' && secondaryBeams.length > 0) {
    for (let fl = 1; fl <= maxFl; fl++) {
      if (!secondaryBeams.some(sb => sb.floor === fl)) continue;
      const topo = analyzeSecondaryBeamTopology(fl);
      secBeamTopoByFloor[fl] = topo;
      topo.colPointLoads.forEach(pl => {
        addNodeLoad(fl, pl.i, pl.j, pl.dlKg, pl.llKg);
      });
      topo.primaryPointLoads.forEach(pl => {
        const b = pl.beam;
        if (!primaryBeamPointLoads.has(b)) primaryBeamPointLoads.set(b, []);
        primaryBeamPointLoads.get(b).push(pl);
        const bLen = Math.max(0.5, b.length || 1);
        // คง UDL ไว้บริสุทธิ์ (ไม่เกลี่ย Point Load เป็น UDL เพื่อให้ 1D Matrix Solver คำนวณแรงจุดจริง)
        // ถ่ายแรงปฏิกิริยาลงเสาหัว-ท้ายคานหลักตามกฎคานงัด (Lever Rule)
        const t = Math.max(0, Math.min(1, pl.t));
        addNodeLoad(fl, b.start.i, b.start.j, pl.dlKg * (1 - t), pl.llKg * (1 - t));
        addNodeLoad(fl, b.end.i, b.end.j, pl.dlKg * t, pl.llKg * t);
      });
    }
  }

  // (น้ำหนักตัวคานและผนังถูกถ่ายลงจุดรองรับเรียบร้อยแล้วด้านบน ไม่นับซ้ำ)

  const colAxialTon = {};
  const colAxialDLTon = {};
  const colAxialLLTon = {};
  const colDCMap = {};
  const cumNodeKg = Array.from({ length: nX }, () => Array(nY).fill(0));
  const cumNodeDLKg = Array.from({ length: nX }, () => Array(nY).fill(0));
  const cumNodeLLKg = Array.from({ length: nX }, () => Array(nY).fill(0));

  for (let fl = maxFl; fl >= 0; fl--) {
    for (let i = 0; i < nX; i++) {
      for (let j = 0; j < nY; j++) {
        cumNodeKg[i][j] += floorNodeKg[fl][i][j];
        cumNodeDLKg[i][j] += floorNodeDLKg[fl][i][j];
        cumNodeLLKg[i][j] += floorNodeLLKg[fl][i][j];
      }
    }
    if (fl < maxFl) {
      columns.filter(c => c.floor === fl).forEach(c => {
        const { w, l, h } = getColDims(c);
        const colSelfKg = w * l * h * 2400;
        cumNodeKg[c.i][c.j] += colSelfKg;
        cumNodeDLKg[c.i][c.j] += colSelfKg;
        const pServTon = cumNodeKg[c.i][c.j] / 1000;
        const puExactTon = (1.4 * cumNodeDLKg[c.i][c.j] + 1.7 * cumNodeLLKg[c.i][c.j]) / 1000;
        const puTon = designMethod === 'WSD' ? pServTon : puExactTon;
        colAxialTon[`${fl}_${c.i}_${c.j}`] = pServTon;
        colAxialDLTon[`${fl}_${c.i}_${c.j}`] = cumNodeDLKg[c.i][c.j] / 1000;
        colAxialLLTon[`${fl}_${c.i}_${c.j}`] = cumNodeLLKg[c.i][c.j] / 1000;
        const cDet = computeColumnRebarDetail(c);
        colDCMap[`${fl}_${c.i}_${c.j}`] = cDet.phiPnTon > 0 ? (puTon / cDet.phiPnTon) : 0;
      });
    }
  }

  const beamDCMap = new Map();
  beams.forEach(b => {
    const dlKgM = beamDLKgM.get(b) || 0;
    const llKgM = beamLLKgM.get(b) || 0;
    const wServKgM = dlKgM + llKgM;
    const wuKgM = 1.4 * dlKgM + 1.7 * llKgM; // กฎกระทรวงฯ พ.ศ. 2566 (SDM)
    const designWKgM = designMethod === 'WSD' ? wServKgM : wuKgM;
    const activeWKgM = loadCombo === 'ULS' ? wuKgM : wServKgM;
    const L = b.length || 1;
    let muNegTonM = ((designWKgM / 1000) * L * L) / 10.0;
    let muPosTonM = ((designWKgM / 1000) * L * L) / 14.0;
    let vuMaxTon = ((designWKgM / 1000) * L) / 2.0;
    const bPts = primaryBeamPointLoads.get(b) || [];
    if (bPts.length > 0 && typeof solveContinuousBeam1D === 'function') {
      const designPts = bPts.map(pl => ({
        x: Math.max(0, Math.min(L, (pl.t || 0) * L)),
        P: designMethod === 'WSD' ? (pl.dlKg + pl.llKg) : (1.4 * pl.dlKg + 1.7 * pl.llKg),
        label: pl.fromTag || 'SB'
      }));
      const solSimple = solveContinuousBeam1D([{ L, q: designWKgM, EI: 1e6, present: true, pts: designPts }], [true, true], [0, 0]);
      const sr = solSimple.spanResults[0];
      if (sr) {
        muPosTonM = Math.max(muPosTonM, sr.mPosMax / 1000);
        vuMaxTon = Math.max(vuMaxTon, sr.vMaxAbs / 1000);
      }
      // บวก Fixed-End Moment จาก Point Load สำหรับโมเมนต์ลบหัวเสา (อนุรักษ์นิยม)
      let femNegKgM = 0;
      designPts.forEach(p => {
        const a = p.x, bb = L - a;
        femNegKgM += Math.max((p.P * a * bb * bb) / (L * L), (p.P * a * a * bb) / (L * L));
      });
      muNegTonM = muNegTonM + femNegKgM / 1000;
    }
    const muMaxTonM = Math.max(muNegTonM, muPosTonM);

    // ระยะแอ่นตัวใช้งาน (mm) delta = 5 * w_sls * L^4 / (384 * Ec * Ig)
    const [bw, bd] = b.size.split('x').map(Number);
    const ecKgCm2 = 15100 * Math.sqrt(getActiveFcKsc());
    const igCm4 = ((bw * 100) * Math.pow(bd * 100, 3)) / 12;
    const wKgCm = wServKgM / 100;
    const lCm = L * 100;
    const deltaMm = ((2.5 * wKgCm * Math.pow(lCm, 4)) / (384 * ecKgCm2 * igCm4)) * 10; // คานต่อเนื่อง 2.5/384

    const bDet = computeBeamRebarDetail(b);
    const dcNeg = bDet.phiMnTop > 0 ? (muNegTonM / bDet.phiMnTop) : 0;
    const dcPos = bDet.phiMnBot > 0 ? (muPosTonM / bDet.phiMnBot) : 0;
    const dc = Math.max(dcNeg, dcPos);
    beamDCMap.set(b, {
      dc,
      dcNeg,
      dcPos,
      dlKgM,
      llKgM,
      wServKgM,
      wuKgM,
      activeWKgM,
      muNegTonM,
      muPosTonM,
      muMaxTonM,
      vuMaxTon,
      deltaMm,
      phiMnTop: bDet.phiMnTop,
      phiMnBot: bDet.phiMnBot,
      phiMnTonM: bDet.phiMnTonM
    });
  });

  const footingChecks = footings.map(f => {
    const { w, l, d } = getFootingDims(f);
    const footingSelfKg = w * l * d * 2400;
    const loadAtTopTon = cumNodeKg[f.i][f.j] / 1000;
    const totalLoadTon = (cumNodeKg[f.i][f.j] + footingSelfKg) / 1000;
    const puFootingExactTon = (1.4 * (cumNodeDLKg[f.i][f.j] + footingSelfKg) + 1.7 * cumNodeLLKg[f.i][f.j]) / 1000;
    const check2566 = analyzeFooting2566(f, totalLoadTon, puFootingExactTon);

    return {
      footing: f,
      loadAtTopTon,
      totalLoadTon,
      puFactoredTon: puFootingExactTon,
      capacityTon: check2566.capacityTon,
      ratio: check2566.dc,
      isOver: check2566.isOver,
      allRulesOk: check2566.allRulesOk,
      checks2566: check2566.checks,
      recText: check2566.recText,
      groupEta: check2566.groupEta,
      pileLenM: check2566.pileLenM,
      eccMomentTonM: check2566.eccMomentTonM,
      vuPunchTon: check2566.vuPunchTon,
      phiVcPunchTon: check2566.phiVcPunchTon,
      vuBeamTon: check2566.vuBeamTon,
      phiVcBeamTon: check2566.phiVcBeamTon,
      analysis: check2566
    };
  });

  const floorDeadTon = {};
  for (let fl = 0; fl <= maxFl; fl++) {
    let sumDL = 0;
    for (let i = 0; i < nX; i++) for (let j = 0; j < nY; j++) sumDL += floorNodeDLKg[fl][i][j];
    floorDeadTon[fl] = sumDL / 1000;
  }
  columns.forEach(c => {
    const { w, l, h } = getColDims(c);
    const colHalfTon = (w * l * h * 2400) / 2000;
    if (c.floor >= 0 && c.floor <= maxFl) floorDeadTon[c.floor] += colHalfTon;
    if (c.floor + 1 <= maxFl) floorDeadTon[c.floor + 1] += colHalfTon;
  });
  beams.forEach(b => {
    if (b.floor >= 1 && b.floor < maxFl && loadWall > 0) {
      const wallHalfTon = (loadWall * (b.length || 0)) / 2000;
      floorDeadTon[b.floor] = Math.max(0, floorDeadTon[b.floor] - wallHalfTon);
      floorDeadTon[b.floor + 1] += wallHalfTon;
    }
  });
  return { colAxialTon, colAxialDLTon, colAxialLLTon, colDCMap, beamDCMap, footingChecks, cumNodeKg, floorDeadTon, primaryBeamPointLoads, secBeamTopoByFloor };
}

function getActiveColK() {
  return colKLocked ? 1.0 : Math.max(0.4, Math.min(3.0, parseFloat(colKFactor) || 1.0));
}

function analyzeColumnSlenderness(c) {
  const { w, l, h } = getColDims(c);
  const minDim = Math.min(w, l);
  const r = 0.30 * minDim;
  const k = getActiveColK();

  const topBeams = beams.filter(b => b.floor === c.floor + 1 &&
    ((b.start.i === c.i && b.start.j === c.j) || (b.end.i === c.i && b.end.j === c.j)));
  let maxBeamDepth = 0;
  topBeams.forEach(b => {
    const [, bd] = b.size.split('x').map(Number);
    if (bd > maxBeamDepth) maxBeamDepth = bd;
  });

  const lu = Math.max(0.30, h - maxBeamDepth);
  const slenderness = (k * lu) / Math.max(r, 0.01);
  const limit = frameSwayMode === 'sway' ? 22 : 40;
  const isSlender = slenderness > limit;
  const recMinSize = Math.ceil(((k * lu) / (0.30 * limit)) * 20) / 20;

  return { minDim, r, k, lu, slenderness, limit, isSlender, recMinSize };
}


// --- ตารางที่ 3.3 สัมประสิทธิ์โมเมนต์แผ่นพื้นสองทาง Case 1-5 (ตำรา รศ.มนัส อนุศิริ บทที่ 3 หน้า 86-87) ---
const TWO_WAY_COEFF_TABLE = {
  1: { name: 'กรณีที่ 1: พื้นภายในต่อเนื่องทั้ง 4 ด้าน', m_vals: [1.0, 0.9, 0.8, 0.7, 0.6, 0.5],
       negContS: [0.033, 0.040, 0.048, 0.055, 0.063, 0.083], negDiscS: [0, 0, 0, 0, 0, 0], posS: [0.025, 0.030, 0.036, 0.041, 0.047, 0.062],
       negContL: 0.033, negDiscL: 0, posL: 0.025 },
  2: { name: 'กรณีที่ 2: ไม่ต่อเนื่องด้านเดียว (ต่อเนื่อง 3 ด้าน)', m_vals: [1.0, 0.9, 0.8, 0.7, 0.6, 0.5],
       negContS: [0.041, 0.048, 0.055, 0.062, 0.069, 0.085], negDiscS: [0.021, 0.024, 0.027, 0.031, 0.035, 0.042], posS: [0.031, 0.036, 0.041, 0.047, 0.052, 0.064],
       negContL: 0.041, negDiscL: 0.021, posL: 0.031 },
  3: { name: 'กรณีที่ 3: ไม่ต่อเนื่องสองด้าน (ต่อเนื่อง 2 ด้าน)', m_vals: [1.0, 0.9, 0.8, 0.7, 0.6, 0.5],
       negContS: [0.049, 0.057, 0.064, 0.071, 0.078, 0.090], negDiscS: [0.025, 0.028, 0.032, 0.036, 0.039, 0.045], posS: [0.037, 0.043, 0.048, 0.054, 0.059, 0.068],
       negContL: 0.049, negDiscL: 0.025, posL: 0.037 },
  4: { name: 'กรณีที่ 4: ไม่ต่อเนื่องสามด้าน (ต่อเนื่อง 1 ด้าน)', m_vals: [1.0, 0.9, 0.8, 0.7, 0.6, 0.5],
       negContS: [0.058, 0.066, 0.074, 0.082, 0.090, 0.098], negDiscS: [0.029, 0.033, 0.037, 0.041, 0.045, 0.049], posS: [0.044, 0.050, 0.056, 0.062, 0.068, 0.074],
       negContL: 0.058, negDiscL: 0.029, posL: 0.044 },
  5: { name: 'กรณีที่ 5: ไม่ต่อเนื่องทั้งสี่ด้าน (Isolated)', m_vals: [1.0, 0.9, 0.8, 0.7, 0.6, 0.5],
       negContS: [0, 0, 0, 0, 0, 0], negDiscS: [0.030, 0.038, 0.043, 0.047, 0.053, 0.055], posS: [0.050, 0.057, 0.064, 0.072, 0.080, 0.083],
       negContL: 0, negDiscL: 0.033, posL: 0.050 }
};

function analyzeSlabTextbook(s) {
  const { lx, ly, ratio, shortAxis, effectiveMode } = analyzeSlabBehavior(s);
  const m = Math.max(0.5, Math.min(1.0, lx / Math.max(0.1, ly)));
  const tCm = (s.thick || 0.10) * 100;
  const dCm = Math.max(5, tCm - 2.5);
  const dlKgM2 = (s.thick || 0.10) * 2400 + loadSDL;
  const wServ = dlKgM2 + loadLL;
  const wUlt = 1.4 * dlKgM2 + 1.7 * loadLL;
  const wDesign = designMethod === 'WSD' ? wServ : wUlt;

  // ตรวจความต่อเนื่องของแผ่นพื้นข้างเคียงทั้ง 4 ด้าน (ซ้าย ขวา บน ล่าง)
  const hasLeft = slabs.some(o => o.floor === s.floor && o.i === s.i - 1 && o.j === s.j && o.mode !== 'roof');
  const hasRight = slabs.some(o => o.floor === s.floor && o.i === s.i + 1 && o.j === s.j && o.mode !== 'roof');
  const hasTop = slabs.some(o => o.floor === s.floor && o.i === s.i && o.j === s.j - 1 && o.mode !== 'roof');
  const hasBot = slabs.some(o => o.floor === s.floor && o.i === s.i && o.j === s.j + 1 && o.mode !== 'roof');
  const contCount = [hasLeft, hasRight, hasTop, hasBot].filter(Boolean).length;
  const caseNo = contCount === 4 ? 1 : (contCount === 3 ? 2 : (contCount === 2 ? 3 : (contCount === 1 ? 4 : 5)));

  if (effectiveMode === 'sog' || s.tag === 'GS') {
    // บทที่ 3.2: พื้นวางบนดิน Subgrade Drag As = F*L*W / (2*fs)
    const F = 1.5;
    const fsAllow = designMethod === 'WSD' ? 1700 : 3600;
    const asDragCm2 = (F * ly * ((s.thick || 0.10) * 2400)) / (2 * fsAllow);
    return {
      modeLabel: 'Slab on Ground (Subgrade Drag)',
      caseNo: 0, caseName: 'พื้นวางบนดิน (แยกอิสระจากคานคอดิน)',
      m, wDesign, mNegS: 0, mPosS: 0, mNegL: 0, mPosL: 0,
      asReqShort: asDragCm2, asReqLong: asDragCm2,
      tMinCm: 7.5, okThick: tCm >= 7.5
    };
  }

  if (effectiveMode === '1way' || effectiveMode === 'precast') {
    // บทที่ 3.3: แผ่นพื้นทางเดียว One-Way Slab
    const divNeg = contCount >= 2 ? 10 : (contCount === 1 ? 9 : 24);
    const divPos = contCount >= 2 ? 14 : (contCount === 1 ? 11 : 8);
    const mPosS = (wDesign * lx * lx) / divPos;
    const mNegS = (wDesign * lx * lx) / divNeg;
    const denom = designMethod === 'WSD' ? (1700 * 0.879 * (dCm / 100)) : (0.90 * 4000 * 0.90 * (dCm / 100));
    const asReqShort = Math.max(0.0018 * 100 * tCm, Math.max(mPosS, mNegS) / denom);
    const asReqLong = 0.0018 * 100 * tCm; // Temperature steel SD40 = 0.0018 bt
    const tMinCm = (lx * 100) / (contCount >= 2 ? 28 : (contCount === 1 ? 24 : 20));
    return {
      modeLabel: effectiveMode === 'precast' ? 'พื้นสำเร็จรูป + Topping' : 'พื้นทางเดียว (One-Way Slab)',
      caseNo: 0, caseName: `ต่อเนื่อง ${contCount} ด้าน (m = ${m.toFixed(2)} < 0.50)`,
      m, wDesign, mNegS, mPosS, mNegL: 0, mPosL: 0,
      asReqShort, asReqLong,
      tMinCm, okThick: effectiveMode === 'precast' ? true : (tCm >= tMinCm - 0.2)
    };
  }

  // บทที่ 3.4: แผ่นพื้นสองทาง Two-Way Slab (ตารางที่ 3.3)
  const tbl = TWO_WAY_COEFF_TABLE[caseNo];
  const idx = Math.min(5, Math.max(0, Math.round((1.0 - m) / 0.1)));
  const cNegS = Math.max(tbl.negContS[idx], tbl.negDiscS[idx]);
  const cPosS = tbl.posS[idx];
  const cNegL = Math.max(tbl.negContL, tbl.negDiscL);
  const cPosL = tbl.posL;

  const mNegS = cNegS * wDesign * lx * lx;
  const mPosS = cPosS * wDesign * lx * lx;
  const mNegL = cNegL * wDesign * lx * lx;
  const mPosL = cPosL * wDesign * lx * lx;

  const denomS = designMethod === 'WSD' ? (1700 * 0.879 * (dCm / 100)) : (0.90 * 4000 * 0.90 * (dCm / 100));
  const denomL = designMethod === 'WSD' ? (1700 * 0.879 * (Math.max(4, dCm - 1.0) / 100)) : (0.90 * 4000 * 0.90 * (Math.max(4, dCm - 1.0) / 100));
  const asMin = 0.0018 * 100 * tCm;
  const asReqShort = Math.max(asMin, Math.max(mNegS, mPosS) / denomS);
  const asReqLong = Math.max(asMin, Math.max(mNegL, mPosL) / denomL);
  const tMinCm = Math.max(8.0, ((2 * lx + 2 * ly) * 100) / 180);

  return {
    modeLabel: 'พื้นสองทาง (Two-Way Slab — ตารางที่ 3.3)',
    caseNo, caseName: tbl.name,
    m, wDesign, mNegS, mPosS, mNegL, mPosL,
    asReqShort, asReqLong,
    tMinCm, okThick: tCm >= tMinCm - 0.2
  };
}

// --- การตรวจสอบหน่วยแรงยึดเหนี่ยว (Bond Stress บทที่ 2.6), ระยะเหล็กปลอก (บทที่ 2.5) และ Under-RC (บทที่ 8.3) ---
function analyzeBeamTextbookChecks(b, bInfo) {
  const [bw, bd] = b.size.split('x').map(Number);
  const bCm = bw * 100;
  const dCm = Math.max(10, (bd - 0.045) * 100);
  const bDet = computeBeamRebarDetail(b);
  const fcKsc = getActiveFcKsc(), fyKsc = 4000;

  // 1. Bond Stress (บทที่ 2.6 หน้า 54-55): mu = V / (Sigma_o * j * d)
  const diaBotCm = (BAR_DIA_MM[bDet.bot.dia] || 16) / 10;
  const sigmaOCm = bDet.bot.n * Math.PI * diaBotCm;
  const vMaxKg = (bInfo ? bInfo.vuMaxTon : 1.5) * 1000;
  const muActual = vMaxKg / Math.max(1, sigmaOCm * 0.879 * dCm);
  const muAllow = Math.min(35, (3.23 * Math.sqrt(fcKsc)) / Math.max(0.6, diaBotCm));
  const okBond = muActual <= muAllow;

  // 2. Shear & Stirrup Spacing (บทที่ 2.5 หน้า 52-53): Vc = 0.29*sqrt(fc')*b*d, S = fv*Av*d / V'
  const vcKg = 0.29 * Math.sqrt(fcKsc) * bCm * dCm;
  const vPrimeKg = Math.max(0, vMaxKg - vcKg);
  const avCm2 = 2 * (BAR_AREA_CM2[bDet.sDia] || 0.283);
  const fvKsc = designMethod === 'WSD' ? 1200 : (0.85 * 2400);
  const sReqCm = vPrimeKg > 0 ? Math.min(dCm / 2, (fvKsc * avCm2 * dCm) / vPrimeKg) : (dCm / 2);
  const sUsedCm = bDet.sSpace * 100;
  const okShear = sUsedCm <= sReqCm + 0.5;

  // 3. Under-Reinforced Check (บทที่ 8.3 หน้า 224-225): rho < rho_b
  const asBotCm2 = bDet.bot.n * (BAR_AREA_CM2[bDet.bot.dia] || 2.011);
  const rhoActual = asBotCm2 / (bCm * dCm);
  const beta1 = 0.85;
  const rhoBal = ((0.85 * fcKsc) / fyKsc) * beta1 * (6120 / (6120 + fyKsc));
  const rhoMax = 0.75 * rhoBal;
  const okDuctile = (rhoActual <= rhoMax) && !bDet.isOverReinforced;

  return { muActual, muAllow, okBond, vcKg, vPrimeKg, sReqCm, sUsedCm, okShear, rhoActual, rhoBal, rhoMax, okDuctile };
}

// --- การคำนวณผนังกันดิน Cantilever Retaining Wall (บทที่ 7 ตัวอย่างที่ 7.1 หน้า 211-217) ---
function calculateRetainingWall() {
  const H = rwConfig.h || 2.50;
  const B = rwConfig.b || 1.70;
  const tWall = rwConfig.t || 0.20;
  const tBase = Math.max(0.20, Math.round(H * 0.10 * 20) / 20);
  const hStem = Math.max(0.5, H - tBase);
  const toe = Math.max(0.25, Math.round(B * 0.18 * 20) / 20);
  const heel = Math.max(0.40, B - toe - tWall);

  const gamma = rwConfig.gamma || 1800;
  const phiRad = ((rwConfig.phi || 20) * Math.PI) / 180;
  const qSurcharge = rwConfig.q || 400;
  const ka = Math.pow(Math.tan(Math.PI / 4 - phiRad / 2), 2);
  const fCoeff = 0.50; // Dry clay / compact soil (ตารางที่ 7.1)

  // แรงดันดินด้านข้างที่ฐานฐานราก (ความลึก H)
  const pSoilBase = ka * gamma * H;
  const pSurBase = ka * qSurcharge;
  const fSoilH = 0.5 * pSoilBase * H;
  const fSurH = pSurBase * H;
  const sumFH = fSoilH + fSurH;

  // โมเมนต์พลิกคว่ำรอบปลายเท้า (Overturning Moment about Toe)
  const mOverturn = fSoilH * (H / 3) + fSurH * (H / 2);

  // น้ำหนักแนวดิ่งและโมเมนต์ต้านทาน (Resisting Moment about Toe)
  const w1Stem = 2400 * tWall * hStem;
  const w2Base = 2400 * tBase * B;
  const w3Soil = gamma * heel * hStem;
  const w4Sur = qSurcharge * heel;
  const sumFV = w1Stem + w2Base + w3Soil + w4Sur;

  const mResist = w1Stem * (toe + tWall / 2) +
                  w2Base * (B / 2) +
                  (w3Soil + w4Sur) * (toe + tWall + heel / 2);

  const fsOverturn = mOverturn > 0 ? (mResist / mOverturn) : 99;
  const frictionForce = sumFV * fCoeff;
  const fsSliding = sumFH > 0 ? (frictionForce / sumFH) : 99;

  // แรงดันดินใต้ฐานราก (Soil Bearing Pressure)
  const xRes = (mResist - mOverturn) / Math.max(1, sumFV);
  const ecc = Math.abs(B / 2 - xRes);
  let qMaxKgM2 = 0, qMinKgM2 = 0;
  if (ecc <= B / 6) {
    qMaxKgM2 = (sumFV / B) * (1 + (6 * ecc) / B);
    qMinKgM2 = (sumFV / B) * (1 - (6 * ecc) / B);
  } else {
    qMaxKgM2 = (2 * sumFV) / (3 * xRes);
    qMinKgM2 = 0;
  }

  // ออกแบบเหล็กเสริมผนังกันดิน (Stem at depth hStem)
  const pSoilStem = ka * gamma * hStem;
  const mStemKgM = 0.5 * pSoilStem * hStem * (hStem / 3) + pSurBase * hStem * (hStem / 2);
  const dStemCm = Math.max(10, tWall * 100 - 3.75);
  const denom = designMethod === 'WSD' ? (1700 * 0.879 * (dStemCm / 100)) : (0.90 * 4000 * 0.90 * (dStemCm / 100));
  const asStemCm2 = Math.max(0.0020 * 100 * (tWall * 100), mStemKgM / denom);

  return {
    H, B, tWall, tBase, hStem, toe, heel, gamma, phi: rwConfig.phi, qSurcharge, ka,
    sumFH, sumFV, mOverturn, mResist, fsOverturn, frictionForce, fsSliding,
    qMaxTonM2: qMaxKgM2 / 1000, qMinTonM2: qMinKgM2 / 1000,
    mStemKgM, asStemCm2,
    okOverturn: fsOverturn >= 2.0,
    okSliding: fsSliding >= 1.5,
    okBearing: (qMaxKgM2 / 1000) <= soilQa
  };
}

function analyzeSlabBehavior(s) {
  const lx = Math.min(s.w, s.h);
  const ly = Math.max(s.w, s.h);
  const ratio = ly / Math.max(lx, 0.01);
  const shortAxis = (s.customDir === 'x' || s.customDir === 'y')
    ? s.customDir
    : (s.w <= s.h ? 'x' : 'y');

  let effectiveMode = s.mode;
  if (s.mode === 'auto') {
    effectiveMode = ratio >= 2.0 ? '1way' : '2way';
  }
  return { lx, ly, ratio, shortAxis, effectiveMode };
}

function getStairMetrics(st) {
  const fl = st.floor || 1;
  const zBot = LEVEL_Z[fl] ?? 0;
  const zTop = LEVEL_Z[fl + 1] ?? (zBot + 3.2);
  const floorH = Math.max(0.5, zTop - zBot);
  const zMid = (zBot + zTop) / 2;

  const bayW = gridX[st.i];
  const bayH = gridY[st.j];
  const isNS = (st.dir === 'N' || st.dir === 'S');
  const bayWidth = isNS ? bayW : bayH;
  const runTotal = isNS ? bayH : bayW;

  const soffitType = st.soffitType || 'flat';
  const riserCm = st.riserCm || 17.5;
  const treadCm = st.treadCm || 25.0;
  const landingW = st.landingW || 1.10;
  const landingD = st.landingD || 0.15;

  const rawSteps = Math.max(4, Math.round((floorH * 100) / riserCm));
  const stepsPerFlight = Math.ceil(rawSteps / 2);
  const numSteps = stepsPerFlight * 2;
  const actualRiserM = floorH / numSteps;
  const actualRiserCm = actualRiserM * 100;
  const stepH = actualRiserM;
  const treadsPerFlight = Math.max(1, stepsPerFlight - 1);
  const treadM = treadCm / 100;

  const reqRunLen = treadsPerFlight * treadM;
  const totalReqLen = reqRunLen + landingW;
  const runLen = Math.min(reqRunLen, Math.max(0.6, runTotal - Math.min(landingW, runTotal * 0.45)));
  const effectiveLandingW = Math.min(landingW, runTotal * 0.55);

  const flightWidth = Math.max(0.70, (bayWidth - 0.12) / 2);
  const slopeLen = Math.hypot(reqRunLen, floorH / 2 - stepH);
  const cosTheta = reqRunLen / slopeLen;

  const waist = st.waist || 0.15;
  const waistVert = waist / cosTheta;
  const landingDEff = soffitType === 'flat' ? Math.max(landingD, stepH + waistVert) : landingD;

  const [lbW, lbD] = (st.lbSize || '0.20x0.35').split('x').map(Number);
  const hasSC1 = st.hasSC1 !== false;
  const [scW, scL] = (st.sc1Size || '0.20x0.20').split('x').map(v => parseFloat(v) || 0.20);
  const sc1Vol = hasSC1 ? (2 * scW * scL * floorH) : 0; // เสารับชานพัก SC1 จำนวน 2 ต้น วิ่งผ่านเต็มความสูงชั้น (zBot → zTop)

  const waistVol = 2 * (flightWidth * slopeLen * waist);
  const stepsVol = 2 * (flightWidth * reqRunLen * (actualRiserM / 2));
  const landingVol = bayWidth * landingW * landingDEff;
  const lbVol = bayWidth * lbW * lbD;
  const stairConcVol = waistVol + stepsVol + landingVol;

  const stairLL = Math.max(300, loadLL);
  const wWaist = (waist * 2400) / cosTheta;
  const wSteps = (actualRiserM / 2) * 2400;
  const wFlightArea = wWaist + wSteps + loadSDL + stairLL;
  const wLandingArea = (landingDEff * 2400) + loadSDL + stairLL;
  const wLbOwn = lbW * lbD * 2400;

  const wFromFlights = (wFlightArea * (2 * flightWidth) * (reqRunLen / 2)) / bayWidth;
  const wFromLanding = wLandingArea * (landingW / 2);
  const wLandingBeam = Math.round(wLbOwn + wFromFlights + wFromLanding);

  return {
    floorH, zBot, zTop, zMid, isNS, bayWidth, runTotal, soffitType,
    numSteps, stepsPerFlight, treadsPerFlight, actualRiserCm, treadCm, treadM, stepH,
    reqRunLen, totalReqLen, runLen, landingW, effectiveLandingW, landingD, landingDEff,
    flightWidth, waist, waistVert, lbW, lbD,
    hasSC1, scW, scL, sc1Vol,
    waistVol, stepsVol, landingVol, lbVol, stairConcVol, wLandingBeam
  };
}

function analyzeStairTextbook(st) {
  const m = getStairMetrics(st);
  const fcKsc = getActiveFcKsc();
  const fyKsc = 4000;
  const fsWsd = 1700;
  const fcWsd = 0.45 * fcKsc;
  const nRatio = Math.max(6, Math.round(2040000 / (15120 * Math.sqrt(fcKsc))));
  const kWsd = 1 / (1 + fsWsd / (nRatio * fcWsd));
  const jWsd = 1 - kWsd / 3;
  const rWsd = 0.5 * fcWsd * kWsd * jWsd;

  // ช่วงพาดสุทธิแนวนอน L_eff (ช่วงวิ่ง L1 + ชานพัก L2)
  const L1 = m.reqRunLen;
  const L2 = m.landingW;
  const Lspan = L1 + L2;
  const slopeLen = Math.hypot(m.reqRunLen, m.floorH / 2 - m.stepH);
  const cosTheta = Math.max(0.5, m.reqRunLen / Math.max(0.1, slopeLen));
  const thetaDeg = (Math.acos(cosTheta) * 180) / Math.PI;
  const isStepped = m.soffitType === 'stepped';

  // 4.3 น้ำหนักบรรทุกบนแนวเอียง (แยกสูตรท้องเรียบ vs ท้องพับผ้า ตามตำรา รศ.มนัส บทที่ 4.3)
  const wWaistKgM2 = isStepped
    ? (2400 * m.waist * (1 + m.actualRiserCm / Math.max(15, m.treadCm)))
    : ((m.waist * 2400) / cosTheta);
  const wStepsKgM2 = isStepped ? 0 : (((m.actualRiserCm / 100) / 2) * 2400);
  const wFinishKgM2 = loadSDL;
  const wDLFlight = wWaistKgM2 + wStepsKgM2 + wFinishKgM2;
  const wLLStair = Math.max(300, loadLL); // กฎกระทรวงฯ บันได >= 300 kg/m²
  const wServFlight = wDLFlight + wLLStair;
  const wUltFlight = 1.4 * wDLFlight + 1.7 * wLLStair;
  const wDesign = designMethod === 'WSD' ? wServFlight : wUltFlight;

  // น้ำหนักบรรทุกบนชานพัก (โซน L2)
  const wDLLanding = m.landingDEff * 2400 + wFinishKgM2;
  const wServLanding = wDLLanding + wLLStair;
  const wUltLanding = 1.4 * wDLLanding + 1.7 * wLLStair;
  const wDesignLand = designMethod === 'WSD' ? wServLanding : wUltLanding;

  // วิเคราะห์คาน 2 โซน (Flight w1 ยาว L1 + Landing w2 ยาว L2) เพื่อหา Reaction RA, RB และ M_max จริง (บทที่ 4.3)
  const rbKgM = ((wDesign * L1 * (L1 / 2)) + (wDesignLand * L2 * (L1 + L2 / 2))) / Math.max(0.5, Lspan);
  const raKgM = (wDesign * L1 + wDesignLand * L2) - rbKgM;
  const xZeroShear = Math.min(L1, Math.max(0, raKgM / Math.max(1, wDesign)));
  const mSimpleExact = raKgM * xZeroShear - 0.5 * wDesign * xZeroShear * xZeroShear;

  // ความหนาขั้นต่ำควบคุมการแอ่นตัว (บทที่ 4.3: t_min = L/20 ถึง L/24, ไม่น้อยกว่า 12 ซม.)
  const tMinCm = Math.max(12.0, (Lspan * 100) / 22);
  const tUsedCm = m.waist * 100;
  const okThick = tUsedCm >= tMinCm - 0.2;
  const dCm = Math.max(8.0, tUsedCm - 2.0 - 0.6); // covering 2.0 ซม. + ครึ่งเส้น DB12

  // โมเมนต์ออกแบบ (แถบกว้าง b = 100 ซม.): บันไดยึดปลายกับคานชานพัก/พื้น M+ = 0.8*M_simple (หรือ wL^2/10), M- = wL^2/12
  const mPosKgM = Math.max(0.80 * mSimpleExact, (wDesign * Lspan * Lspan) / 10.0);
  const mNegKgM = (wDesign * Lspan * Lspan) / 12.0;
  const mMaxKgM = Math.max(mPosKgM, mNegKgM);

  // เช็คความลึก d สำหรับโมเมนต์ (WSD: d_req = sqrt(M/(R*b)), SDM: Ru)
  const dReqCm = designMethod === 'WSD'
    ? Math.sqrt((mMaxKgM * 100) / Math.max(1, rWsd * 100))
    : Math.sqrt((mMaxKgM * 100) / Math.max(1, 0.90 * 0.18 * fcKsc * 100));
  const okDepth = dCm >= dReqCm - 0.1;

  // คำนวณพื้นที่เหล็กเสริมหลัก (As_main) และเหล็กกันร้าว (As_temp)
  const denom = designMethod === 'WSD' ? (fsWsd * jWsd * (dCm / 100)) : (0.90 * fyKsc * 0.90 * (dCm / 100));
  const asMinCm2 = 0.0018 * 100 * tUsedCm; // SD40
  const asMainReq = Math.max(asMinCm2, mPosKgM / denom);
  const asNegReq = Math.max(asMinCm2, mNegKgM / denom);
  const asTempReq = 0.0020 * 100 * tUsedCm; // SR24

  // จัดระยะเรียงเหล็กอัตโนมัติ (DB12 หลัก, RB9 กันร้าว)
  const mainSpCm = Math.max(10, Math.min(20, Math.floor((1.131 * 100) / Math.max(0.5, asMainReq) / 2.5) * 2.5));
  const tempSpCm = Math.max(15, Math.min(25, Math.floor((0.636 * 100) / Math.max(0.5, asTempReq) / 2.5) * 2.5));
  const asMainProv = (1.131 * 100) / mainSpCm;

  // ตรวจสอบแรงเฉือน (Shear Check: v = V / (b*d) <= v_c)
  const vMaxKg = Math.max(raKgM, rbKgM);
  const vActKsc = vMaxKg / (100 * dCm);
  const vAllowKsc = designMethod === 'WSD' ? (0.29 * Math.sqrt(fcKsc)) : (0.75 * 0.53 * Math.sqrt(fcKsc));
  const okShear = vActKsc <= vAllowKsc;

  const comfort2RT = 2 * m.actualRiserCm + m.treadCm;
  const okComfort = comfort2RT >= 58 && comfort2RT <= 65 && m.actualRiserCm <= 20 && m.treadCm >= 22;

  return {
    m, L1, L2, Lspan, cosTheta, thetaDeg, isStepped,
    wWaistKgM2, wStepsKgM2, wFinishKgM2, wDLFlight, wLLStair, wServFlight, wUltFlight, wDesign,
    wDLLanding, wDesignLand, raKgM, rbKgM, xZeroShear, mSimpleExact,
    tMinCm, tUsedCm, okThick, dCm, dReqCm, okDepth,
    mPosKgM, mNegKgM, mMaxKgM,
    asMinCm2, asMainReq, asNegReq, asTempReq,
    mainBarSpec: `DB12 @ ${(mainSpCm / 100).toFixed(2)} ม.`,
    tempBarSpec: `RB9 @ ${(tempSpCm / 100).toFixed(2)} ม.`,
    asMainProv, vMaxKg, vActKsc, vAllowKsc, okShear,
    comfort2RT, okComfort
  };
}

function analyzeColumnTextbookCh5(c, pServTon) {
  const { w, l, h } = getColDims(c);
  const bCm = Math.min(w, l) * 100;
  const hCm = Math.max(w, l) * 100;
  const agCm2 = bCm * hCm;
  const cDet = computeColumnRebarDetail(c);
  const sl = analyzeColumnSlenderness(c);
  const fcKsc = getActiveFcKsc();
  const fyKsc = 4000;

  // 5.1 ตรวจสอบระยะเรียงเหล็กปลอกเดี่ยว: s_max = min(16*db, 48*ds, b_min)
  const dbCm = (cDet.mDiaMm || 16) / 10;
  const dsCm = (BAR_DIA_MM[cDet.tDia] || 6) / 10;
  const sMaxTieCm = Math.min(16 * dbCm, 48 * dsCm, bCm);
  const sUsedTieCm = (cDet.tSpace || 0.15) * 100;
  const okTieSpacing = sUsedTieCm <= sMaxTieCm + 0.1;

  // 5.3 ตัวคูณลดกำลังเสายาว R (WSD บทที่ 5.3) และกำลังวิกฤตออยเลอร์ Pc (SDM)
  const kLuOverR = sl.slenderness;
  const isLongWsd = (sl.lu / Math.max(0.1, sl.minDim)) > 10 || kLuOverR > 34;
  const rFactorWsd = isLongWsd ? Math.max(0.45, Math.min(1.0, 1.07 - 0.008 * kLuOverR)) : 1.0;

  const ecKsc = 15120 * Math.sqrt(fcKsc);
  const igCm4 = (hCm * Math.pow(bCm, 3)) / 12;
  const eiEff = 0.40 * ecKsc * igCm4;
  const pcEulerTon = (Math.PI * Math.PI * eiEff) / Math.pow(Math.max(50, (sl.k || 1.0) * sl.lu * 100), 2) / 1000;
  const puTon = designMethod === 'WSD' ? pServTon : (pServTon * 1.48);
  const deltaMagnify = sl.isSlender ? Math.max(1.0, 1.0 / Math.max(0.15, 1 - puTon / Math.max(1, 0.75 * pcEulerTon))) : 1.0;

  const capEffTon = designMethod === 'WSD' ? (cDet.pAllowWSD * rFactorWsd) : cDet.phiPnSDM;
  const dcEff = capEffTon > 0 ? (puTon / capEffTon) : 0;

  return {
    bCm, hCm, agCm2, sMaxTieCm, sUsedTieCm, okTieSpacing,
    kLuOverR, isLongWsd, rFactorWsd, pcEulerTon, deltaMagnify,
    puTon, capEffTon, dcEff
  };
}

function runEngineeringChecks() {
  const box = document.getElementById('eng-warnings');
  const items = [];
  const addCheck = (severity, code, text) => items.push({ severity, code, text });
  const takedown = calculateLoadTakedown();

  takedown.footingChecks.forEach(fc => {
    const f = fc.footing;
    const gridPos = `${getGridLabelX(f.i)}${getGridLabelY(f.j)}`;
    if (fc.isOver) {
      const modeTxt = (f.pileCount || 0) > 0 ? `เสาเข็ม ${f.pileCount} ต้น` : `ฐานแผ่ ${f.w.toFixed(2)}x${f.l.toFixed(2)}ม.`;
      addCheck('FAIL', 'FTG_CAP', `ฐานราก <b>${f.tag}</b> (กริด ${gridPos}, ${modeTxt}): รับน้ำหนัก <b>${fc.totalLoadTon.toFixed(1)} ตัน</b> เกินกำลัง <b>${fc.capacityTon.toFixed(1)} ตัน</b> (${Math.round(fc.ratio * 100)}%) → แนะนำ<b>${fc.recText}</b>`);
    }
    fc.checks2566.filter(ch => !ch.ok).forEach(ch => {
      addCheck('FAIL', 'FTG_CODE', `ฐานราก <b>${f.tag}</b> (กริด ${gridPos}) ไม่ผ่าน <b>${ch.rule}</b> (${ch.item}: ได้ ${ch.actual} ต้องมี ${ch.req})`);
    });
    if ((f.pileCount || 0) >= 2 && (!f.topBar || f.topBar === 'none')) {
      addCheck('REVIEW', 'FTG_TOPMESH', `ฐานเข็ม <b>${f.tag}</b> (กริด ${gridPos}, ${f.pileCount} ต้น): ควรเสริม<b>เหล็กตะแกรงบน (Top Mesh)</b> เพื่อรับโมเมนต์ลบ`);
    }
    if ((f.pileCount || 0) >= 1 && (!f.tieBar || f.tieBar === 'none')) {
      addCheck('REVIEW', 'FTG_TIE', `ฐานเข็ม <b>${f.tag}</b> (กริด ${gridPos}): ควรใส่<b>เหล็กรัดรอบข้างฐาน (เช่น 2-RB9)</b> ป้องกันการระเบิดหัวเข็ม`);
    }
  });

  const eqResForCombo = calculateSeismic2564();
  const portalForCombo = calculatePortalWindAnalysis();
  const latDemand = getLateralFrameDemand(eqResForCombo, portalForCombo);

  columns.forEach(c => {
    const sl = analyzeColumnSlenderness(c);
    const cDet = computeColumnRebarDetail(c);
    const gridPos = `${getGridLabelX(c.i)}${getGridLabelY(c.j)}`;
    const flName = c.floor === 0 ? 'ตอม่อ' : `ชั้น ${c.floor}`;
    const colKey = `${c.floor}_${c.i}_${c.j}`;
    const dc = takedown.colDCMap[colKey] || 0;
    const pDL = takedown.colAxialDLTon[colKey] || 0;
    const pLL = takedown.colAxialLLTon[colKey] || 0;
    const colComboRes = evaluateColumnLoadCombos(c, pDL, pLL, latDemand);

    if (dc > 1.0) {
      addCheck('FAIL', 'COL_AXIAL', `เสา <b>${c.tag}</b> (${flName} กริด ${gridPos}): กำลังอัด <b>D/C = ${dc.toFixed(2)} (&gt; 1.00)</b> เกินกำลังหน้าตัด กรุณาขยายหน้าตัดหรือเพิ่มเหล็กแกน`);
    } else if (colComboRes.maxDC > 1.0) {
      addCheck('FAIL', 'COL_PM_COMBO', `เสา <b>${c.tag}</b> (${flName} กริด ${gridPos}, ${c.size}): ไม่ผ่าน P–M Load Combo <b>${colComboRes.govCombo}</b> (${colComboRes.govDir}) — <b>D/C = ${colComboRes.maxDC.toFixed(2)}</b> (P=${colComboRes.govP.toFixed(1)}t, M=${colComboRes.govM.toFixed(2)} t-m)`);
    }
    if (sl.isSlender) {
      addCheck('REVIEW', 'COL_SLENDER', `เสา <b>${c.tag}</b> (${flName} กริด ${gridPos}): ค่า <b>kLu/r = ${sl.slenderness.toFixed(1)} (&gt; ${sl.limit})</b> เป็น<b>เสายาว</b> แนะนำขยายหน้าตัด ≥ <b>${sl.recMinSize.toFixed(2)} ม.</b>`);
    }
    if (cDet.isLapTooLong) {
      const locDesc = cDet.isPedestal ? 'เหล็กตอม่อลากขึ้นทาบเสาชั้น 1' : 'ทาบช่วงกลางเสา';
      addCheck('REVIEW', 'COL_LAP', `เสา <b>${c.tag}</b> (${flName} กริด ${gridPos} — ${locDesc}): ระยะทาบ <b>${cDet.spliceClassLabel} = ${cDet.lapLen13Ld.toFixed(2)} ม.</b> ยาวเกินช่วงทาบได้ (${cDet.availSpliceZone.toFixed(2)} ม.) → ${cDet.spliceRec.text}`);
    }
    if (cDet.rhoPct < 1.0) {
      addCheck('FAIL', 'COL_RHO_MIN', `เสา <b>${c.tag}</b> (${flName} กริด ${gridPos}): อัตราส่วนเหล็ก <b>${cDet.rhoPct.toFixed(2)}% (&lt; 1%)</b> ต่ำกว่าเกณฑ์ขั้นต่ำ`);
    } else if (cDet.rhoPct > 8.0) {
      addCheck('FAIL', 'COL_RHO_MAX', `เสา <b>${c.tag}</b> (${flName} กริด ${gridPos}): อัตราส่วนเหล็ก <b>${cDet.rhoPct.toFixed(2)}% (&gt; 8%)</b> หนาแน่นเกินไป`);
    }
  });

  columns.filter(c => c.floor >= 1).forEach(c => {
    const hasSupport = columns.some(below => below.floor === c.floor - 1 && below.i === c.i && below.j === c.j);
    if (!hasSupport) {
      addCheck('FAIL', 'COL_SUPPORT', `เสาชั้น ${c.floor} ที่กริด <b>${getGridLabelX(c.i)}${getGridLabelY(c.j)}</b> ไม่มีเสาชั้นล่างรับตรงตำแหน่ง`);
    }
  });

  beams.forEach(b => {
    const [, bd] = b.size.split('x').map(Number);
    const bInfo = takedown.beamDCMap.get(b);
    const tb = analyzeBeamTextbookChecks(b, bInfo);
    const comboRes = bInfo ? evaluateBeamLoadCombos(b, bInfo, latDemand) : null;
    if (bInfo && bInfo.dc > 1.0) {
      addCheck('FAIL', 'BM_FLEX', `คาน <b>${b.tag}</b> ชั้น ${b.floor} (${b.size}): โมเมนต์ดัดแนวดิ่ง <b>D/C = ${bInfo.dc.toFixed(2)} (&gt; 1.00)</b> กรุณาเพิ่มเหล็กเสริมหรือความลึกคาน`);
    } else if (comboRes && comboRes.maxDC > 1.0) {
      addCheck('FAIL', 'BM_COMBO', `คาน <b>${b.tag}</b> ชั้น ${b.floor} (${b.size}): ไม่ผ่าน Load Combo <b>${comboRes.govCombo}</b> ที่ <b>${comboRes.govLoc}</b> (<b>D/C = ${comboRes.maxDC.toFixed(2)}</b>, M=${comboRes.govDemand.toFixed(2)} / Cap=${comboRes.govCap.toFixed(2)} t-m)`);
    }
    if (!tb.okBond) {
      addCheck('FAIL', 'BM_BOND', `คาน <b>${b.tag}</b> ชั้น ${b.floor}: หน่วยแรงยึดเหนี่ยว <b>μ = ${tb.muActual.toFixed(1)} ksc (&gt; ${tb.muAllow.toFixed(1)} ksc)</b> ควรเพิ่มจำนวนเส้นเหล็กเพื่อเพิ่มเส้นรอบรูป Σo (บทที่ 2.6)`);
    }
    if (!tb.okShear) {
      addCheck('FAIL', 'BM_SHEAR', `คาน <b>${b.tag}</b> ชั้น ${b.floor}: ระยะเหล็กปลอก <b>@${tb.sUsedCm.toFixed(0)} ซม.</b> ห่างเกินเกณฑ์ (ต้องการ <b>≤ @${tb.sReqCm.toFixed(0)} ซม.</b> — บทที่ 2.5)`);
    }
    if (!tb.okDuctile) {
      addCheck('FAIL', 'BM_OVER_RC', `คาน <b>${b.tag}</b> ชั้น ${b.floor}: ปริมาณเหล็กเสริม <b>ρ = ${(tb.rhoActual*100).toFixed(2)}% &gt; ρ_max</b> เสี่ยงวิบัติแบบ Over-Reinforced (บทที่ 8.3)`);
    }
    if (b.length > 0 && bd < b.length / 18) {
      addCheck('REVIEW', 'BM_DEPTH', `คาน <b>${b.tag}</b> ชั้น ${b.floor} ยาว ${b.length.toFixed(2)} ม. ลึก ${(bd * 100).toFixed(0)} ซม. ค่อนข้างตื้น (แนะนำ ≥ ${Math.ceil((b.length / 16) * 100)} ซม.)`);
    }
  });

  slabs.forEach(s => {
    if (s.mode === 'roof') return;
    const { lx, ly, ratio, effectiveMode } = analyzeSlabBehavior(s);
    const sDet = computeSlabRebarDetail(s);
    const bayName = `${getGridLabelX(s.i)}-${getGridLabelX(s.i + 1)}/${getGridLabelY(s.j)}-${getGridLabelY(s.j + 1)}`;

    if (sDet.minDiaMm < 8) {
      addCheck('FAIL', 'SLAB_DIA', `พื้น <b>${s.tag}</b> ชั้น ${s.floor} (${bayName}): ใช้เหล็ก <b>Ø${sDet.minDiaMm} มม.</b> เล็กกว่าเกณฑ์ (ต้องใช้เหล็กหลักและกันร้าว <b>≥ Ø8 มม.</b>)`);
    }
    if (s.mode === '2way' && ratio >= 2.0) {
      addCheck('REVIEW', 'SLAB_MODE', `พื้น <b>${s.tag}</b> ชั้น ${s.floor} (${bayName}): Ly/Lx = <b>${ratio.toFixed(2)} (≥ 2)</b> ควรออกแบบเป็น <b>1-Way</b>`);
    } else if (s.mode === '1way' && ratio < 2.0) {
      addCheck('REVIEW', 'SLAB_MODE', `พื้น <b>${s.tag}</b> ชั้น ${s.floor} (${bayName}): Ly/Lx = <b>${ratio.toFixed(2)} (&lt; 2)</b> ควรออกแบบเป็น <b>2-Way</b>`);
    }
    if (effectiveMode === 'precast' && lx > 4.5) {
      addCheck('REVIEW', 'SLAB_SPAN', `พื้นสำเร็จรูป <b>${s.tag}</b> ช่วงสั้น Lx = ${lx.toFixed(2)} ม. ยาวเกินระยะมาตรฐาน (≤ 4.50 ม.)`);
    } else if (effectiveMode !== 'precast' && effectiveMode !== 'sog') {
      const minThick = effectiveMode === '1way' ? lx / 25 : lx / 35;
      if (s.thick < minThick - 0.005) {
        addCheck('REVIEW', 'SLAB_THICK', `พื้น <b>${s.tag}</b> (${effectiveMode === '1way' ? '1-Way' : '2-Way'}) หนา ${(s.thick * 100).toFixed(0)} ซม. อาจบางเกินไปสำหรับ Lx = ${lx.toFixed(2)} ม.`);
      }
    }
  });

  stairs.forEach((st, idx) => {
    const m = getStairMetrics(st);
    const bay = `${getGridLabelX(st.i)}-${getGridLabelX(st.i + 1)}/${getGridLabelY(st.j)}-${getGridLabelY(st.j + 1)}`;
    if (m.actualRiserCm > 19.5) {
      addCheck('FAIL', 'STAIR_RISER', `บันไดชุดที่ ${idx + 1} (${bay}): ลูกตั้งสูง <b>${m.actualRiserCm.toFixed(1)} ซม.</b> ชันเกินกฎหมายอาคาร (≤ 19-20 ซม.)`);
    }
    if (m.runTotal < m.totalReqLen - 0.05) {
      addCheck('FAIL', 'STAIR_RUN', `บันไดชุดที่ ${idx + 1} (${bay}): ความยาวช่อง (${m.runTotal.toFixed(2)} ม.) สั้นกว่าระยะวิ่ง+ชานพัก (${m.totalReqLen.toFixed(2)} ม.)`);
    }
  });

  const gInfoDpt = DPT_1101_GRADES[concreteGradeDPT] || DPT_1101_GRADES['ค4'];
  const eqRes = eqResForCombo;
  const isHighDuctility = eqRes.R >= 8.0 || eqRes.sdcCode === 'ง';
  const isModDuctility = eqRes.R >= 5.0 || eqRes.sdcCode === 'ค' || isHighDuctility;

  if (eqRes.enabled && columns.some(c => c.floor >= 1)) {
    // ตรวจสอบความสอดคล้องของระบบโครงสร้าง (R) กับประเภทการออกแบบต้านทานแผ่นดินไหว (SDC) ตาม มยผ. 1302
    if (eqRes.R < 5.0 && (eqRes.sdcCode === 'ค' || eqRes.sdcCode === 'ง')) {
      addCheck('FAIL', 'EQ_R_SDC', `ระบบโครงสร้างไม่สอดคล้องกับ SDC (มยผ. 1302): พื้นที่ <b>SDC ${eqRes.sdcCode}</b> ไม่อนุญาตให้ใช้โครงต้านแรงแบบธรรมดา (<b>R=${eqRes.R.toFixed(1)}</b>) ต้องเปลี่ยนเป็นโครงเหนียวปานกลาง (R=5) หรือเหนียวพิเศษ (R=8)`);
    } else if (eqRes.R < 8.0 && eqRes.sdcCode === 'ง') {
      addCheck('FAIL', 'EQ_R_SDC', `ระบบโครงสร้างไม่สอดคล้องกับ SDC (มยผ. 1302): พื้นที่ <b>SDC ง</b> บังคับใช้โครงเหนียวพิเศษ (<b>R=8.0</b>) ค่าปัจจุบัน R=${eqRes.R.toFixed(1)} ไม่ผ่านเกณฑ์`);
    }
    if (eqRes.maxStoryDriftPct > eqRes.driftLimitPct) {
      addCheck('FAIL', 'EQ_DRIFT', `การเคลื่อนตัวสัมพัทธ์ระหว่างชั้น (Story Drift): <b>${eqRes.maxStoryDriftPct.toFixed(2)}% (&gt; เกณฑ์ ${eqRes.driftLimitPct.toFixed(1)}%)</b> (Shear-Building Lower-Bound) แนะนำขยายหน้าตัดเสาเพิ่มความแข็งเกร็ง`);
    }
    if (eqRes.thetaPDelta > eqRes.thetaMax) {
      const pDeltaListTxt = (eqRes.storyMetrics || []).map(sm => `${sm.shortName}=${sm.theta.toFixed(3)}`).join(', ');
      addCheck('FAIL', 'EQ_PDELTA', `เสถียรภาพ P-Delta (มยผ. 1302 สมการ 3.8-1): ค่าสูงสุด <b>θ = ${eqRes.thetaPDelta.toFixed(3)} (&gt; θmax = ${eqRes.thetaMax.toFixed(3)})</b> (${pDeltaListTxt}) เสี่ยงเสียเสถียรภาพด้านข้าง ต้องเพิ่มความแข็งเกร็งโครงสร้าง`);
    } else if (eqRes.thetaPDelta > 0.10) {
      addCheck('REVIEW', 'EQ_PDELTA', `เสถียรภาพ P-Delta (มยผ. 1302 สมการ 3.8-1): ค่าสูงสุด <b>θ = ${eqRes.thetaPDelta.toFixed(3)} (&gt; 0.10, θmax=${eqRes.thetaMax.toFixed(3)})</b> ต้องนำผลขยายโมเมนต์ P-Delta (1/(1−θ)) มาคิดในการออกแบบ`);
    }
  }
  if (eqRes.enabled && !eqRes.okSo && columns.some(c => c.floor >= 1)) {
    addCheck(isModDuctility ? 'FAIL' : 'REVIEW', 'EQ_TIE_SO', `แผ่นดินไหว (SDC ${eqRes.sdcCode}, R=${eqRes.R.toFixed(1)}): ระยะปลอกเสา <b>@${eqRes.sUsedMm.toFixed(0)} มม.</b> ห่างเกินเขตปลอกถี่ <b>so ≤ ${eqRes.soMaxMm.toFixed(0)} มม.</b> (ยาว lo ≥ ${eqRes.loMinMm.toFixed(0)} มม. หัว-ท้ายเสา)`);
  }
  if (eqRes.enabled && eqRes.hasTorsionRisk) {
    addCheck('REVIEW', 'EQ_TORSION', `ความไม่สม่ำเสมอเชิงผัง (CM vs CR): ผังอาคารเยื้องศูนย์ <b>ex=${eqRes.eccXPct.toFixed(1)}%, ey=${eqRes.eccYPct.toFixed(1)}% (&ge; 10%)</b> ควรตรวจสอบแรงบิด (Torsion) ที่เสามุม`);
  }
  if (eqRes.enabled && !eqRes.okScwb && columns.some(c => c.floor >= 1) && beams.length > 0) {
    addCheck(isHighDuctility ? 'FAIL' : 'REVIEW', 'EQ_SCWB', `กลไกเสาแข็ง–คานอ่อน (SCWB — SDC ${eqRes.sdcCode}, R=${eqRes.R.toFixed(1)}): อัตราส่วน <b>ΣMnc/ΣMnb = ${eqRes.scwbRatio.toFixed(2)} (&lt; 1.20)</b> ${isHighDuctility ? 'บังคับสำหรับโครงเหนียวพิเศษ' : 'ข้อแนะนำเพื่อลดความเสี่ยงชั้นอ่อน (Soft Story)'}`);
  }
  if (eqRes.enabled && eqRes.honeycombRisk && columns.some(c => c.floor >= 1)) {
    addCheck('REVIEW', 'EQ_CONGESTION', `ความแออัดเหล็กเสา (Honeycomb Risk): ระยะช่องว่างสุทธิเหลือ <b>${eqRes.clearSpacingCm.toFixed(1)} ซม. (&lt; 6.5 ซม.)</b> เสี่ยงเทคอนกรีตเป็นโพรงรังผึ้ง`);
  }
  if (typeof analyzeSecondaryBeamTopology === 'function') {
    const maxFlChk = getRoofFloor();
    for (let fl = 1; fl <= maxFlChk; fl++) {
      const topo = analyzeSecondaryBeamTopology(fl);
      topo.results.forEach(r => {
        if (r.supportType === 'UNSTABLE') {
          addCheck('FAIL', 'SB_UNSTABLE', `คานซอย <b>${r.sb.tag}</b> ชั้น ${fl}: <b>ไม่มีจุดรองรับ (0 Supports)</b> — กรุณาลากให้ชนหรือตัดกับเสา/คานหลัก`);
        } else if (r.isCycle) {
          addCheck('FAIL', 'SB_CYCLE', `คานซอย <b>${r.sb.tag}</b> ชั้น ${fl}: <b>พบลูปถ่ายแรงวน (Circular Dependency)</b> — คานซอยฝากกันเองโดยไม่ลงคานหลัก/เสา`);
        } else if (r.supportType === 'CONTINUOUS' && r.supports.length >= 3) {
          addCheck('REVIEW', 'SB_CONTINUOUS', `คานซอย <b>${r.sb.tag}</b> ชั้น ${fl} (${r.levelLabel}): พาดข้ามจุดรองรับภายในรวม <b>${r.supports.length} จุด</b> (คานต่อเนื่อง ${r.supports.length - 1} ช่วง) — อย่าลืมเสริม<b>เหล็กบนรับ M-</b> เหนือคานหลักที่พาดผ่าน`);
        }
      });
      topo.stepBeamWarnings.forEach(w => {
        addCheck('REVIEW', 'STEP_BEAM', w);
      });
    }
  }
  if ((beams.length > 0 || columns.length > 0) && (latDemand.windActive || latDemand.eqActive)) {
    const activeLatTxt = [latDemand.eqActive ? 'แผ่นดินไหว (E)' : '', latDemand.windActive ? 'ลม (W)' : ''].filter(Boolean).join(' + ');
    addCheck('REVIEW', 'COMBO_SCOPE', `ขอบเขต Load Combo (${designMethod}): รวมแรงด้านข้าง <b>${activeLatTxt}</b> เข้าทั้งคานและเสา (Uniaxial P–M Interaction แยกแกน X/Y) ด้วยวิธี Portal Method (แบ่งแรงเท่ากันทุกเฟรม)`);
  }

  const rebarRuleNote = `<div class="bg-blue-50 border border-blue-200 rounded-lg p-2 text-blue-900 leading-snug">📌 <b>เกณฑ์ มยผ. 1101-64 (${gInfoDpt.label}: f'c=${gInfoDpt.cylKsc} ksc) &amp; กฎกระทรวงฯ 2566:</b> ระยะหุ้มฐานราก <b>75 มม.</b> | ตอม่อ/คานคอดินสัมผัสดิน <b>40–50 มม.</b> | เสา <b>35 มม.</b> | คาน <b>30 มม.</b> | พื้น <b>20 มม.</b> (ตารางที่ 13)</div>`;

  const failItems = items.filter(it => it.severity === 'FAIL');
  const reviewItems = items.filter(it => it.severity === 'REVIEW');

  let statusBanner = '';
  if (failItems.length > 0) {
    statusBanner = `<div class="bg-rose-50 border-2 border-rose-400 rounded-lg p-2 text-rose-900 font-bold leading-snug">🔴 FAIL — ต้องปรับแบบ (${failItems.length} จุดวิกฤต${reviewItems.length > 0 ? `, ${reviewItems.length} ข้อควรทบทวน` : ''})</div>`;
  } else if (reviewItems.length > 0) {
    statusBanner = `<div class="bg-amber-50 border-2 border-amber-400 rounded-lg p-2 text-amber-950 font-bold leading-snug">🟡 REVIEW — Simplified Model (${reviewItems.length} ข้อควรทบทวนก่อนออกก่อสร้าง)</div>`;
  } else {
    statusBanner = `<div class="bg-emerald-50 border-2 border-emerald-400 rounded-lg p-2 text-emerald-900 font-bold leading-snug">🟢 PASS — Preliminary Check<div class="text-[10px] font-normal text-emerald-800 mt-0.5">✓ ผ่านการตรวจสอบเบื้องต้นตามโมเดลที่กำหนด (Simplified: Mu ≈ wL²/10, wL²/14, Vu ≈ wL/2 | Drift = Shear-Building Lower-Bound)</div></div>`;
  }

  const failHtml = failItems.map(it => `<div class="bg-rose-50 border border-rose-300 rounded-lg p-2 text-rose-900 leading-snug">🔴 <span class="font-mono text-[9.5px] bg-rose-200/80 px-1 rounded mr-1">${it.code}</span>${it.text}</div>`).join('');
  const reviewHtml = reviewItems.map(it => `<div class="bg-amber-50 border border-amber-300 rounded-lg p-2 text-amber-900 leading-snug">🟡 <span class="font-mono text-[9.5px] bg-amber-200/80 px-1 rounded mr-1">${it.code}</span>${it.text}</div>`).join('');
  box.innerHTML = statusBanner + failHtml + reviewHtml + rebarRuleNote;
}

function calculateBOQ() {
  let totalFootings = footings.length;
  let totalPiles = 0;
  let totalPedestals = 0;
  let totalColF1 = 0, totalColF2 = 0;
  let totalBeamLen = 0;
  let totalSlabCount = 0, totalRoofCount = 0, totalStairCount = stairs.length;

  let concFooting = 0, concColumn = 0, concBeam = 0, concSlab = 0, concStair = 0;
  let rebarFooting = 0, rebarCol = 0, rebarBeam = 0, rebarSlab = 0, rebarStair = 0;
  const totalRebarBySize = {};

  const mergeBars = (bySize) => {
    Object.entries(bySize).forEach(([dia, info]) => {
      if (!totalRebarBySize[dia]) totalRebarBySize[dia] = { lengthM: 0, weightKg: 0 };
      totalRebarBySize[dia].lengthM += info.lengthM;
      totalRebarBySize[dia].weightKg += info.weightKg;
    });
  };

  footings.forEach(f => {
    const { w, l, d } = getFootingDims(f);
    concFooting += w * l * d;
    totalPiles += (f.pileCount || 0);
    const det = computeFootingRebarDetail(f);
    rebarFooting += det.totalWeightKg;
    mergeBars(det.bySize);
  });

  columns.forEach(c => {
    const { w, l, h } = getColDims(c);
    concColumn += w * l * h;
    if (c.floor === 0) totalPedestals++;
    else if (c.floor === 1) totalColF1++;
    else if (c.floor >= 2) totalColF2++;

    const det = computeColumnRebarDetail(c);
    rebarCol += det.totalWeightKg;
    mergeBars(det.bySize);
  });

  beams.forEach(b => {
    const [bw, bd] = b.size.split('x').map(Number);
    const len = b.length || 0;
    totalBeamLen += len;
    concBeam += bw * bd * len;

    const det = computeBeamRebarDetail(b);
    rebarBeam += det.totalWeightKg;
    mergeBars(det.bySize);
  });

  secondaryBeams.forEach(sb => {
    const bw = sb.w || 0.15, bd = sb.d || 0.35, len = sb.length || Math.hypot((sb.x2||0)-(sb.x1||0), (sb.y2||0)-(sb.y1||0));
    totalBeamLen += len;
    concBeam += bw * bd * len;
    const det = computeBeamRebarDetail({ size: `${bw.toFixed(2)}x${bd.toFixed(2)}`, length: len, topBar: sb.topBar, botBar: sb.botBar, stirrup: sb.stirrup, extraBar: sb.extraBar || 'none' });
    rebarBeam += det.totalWeightKg;
    mergeBars(det.bySize);
  });

  slabs.forEach(s => {
    const area = s.w * s.h;
    if (s.mode === 'roof' || s.tag === 'RF') {
      totalRoofCount++;
    } else {
      totalSlabCount++;
      concSlab += area * (s.thick || 0);
      const det = computeSlabRebarDetail(s);
      rebarSlab += det.totalWeightKg;
      mergeBars(det.bySize);
    }
  });

  stairs.forEach(st => {
    const m = getStairMetrics(st);
    totalBeamLen += m.bayWidth;
    concBeam += m.lbVol;
    concStair += m.stairConcVol;
    if (m.hasSC1) {
      concColumn += m.sc1Vol;
      const scDet = computeColumnRebarDetail({ floor: st.floor || 1, w: m.scW, l: m.scL, h: m.floorH, mainBar: '4-DB12', tieBar: 'RB6@0.15' });
      rebarCol += 2 * scDet.totalWeightKg;
      Object.entries(scDet.bySize).forEach(([dia, info]) => {
        mergeBars({ [dia]: { lengthM: 2 * info.lengthM, weightKg: 2 * info.weightKg } });
      });
    }
    const lbDet = computeBeamRebarDetail({ size: `${m.lbW}x${m.lbD}`, length: m.bayWidth, topBar: '2-DB16', botBar: '2-DB16', stirrup: 'RB6@0.15', extraBar: 'none' });
    const stairBarLen = (m.stairConcVol * REBAR_RATIO.stair) / BAR_UNIT_WEIGHT.DB12;
    rebarBeam += lbDet.totalWeightKg;
    rebarStair += stairBarLen * BAR_UNIT_WEIGHT.DB12;
    mergeBars(lbDet.bySize);
    mergeBars({ DB12: { lengthM: stairBarLen, weightKg: stairBarLen * BAR_UNIT_WEIGHT.DB12 } });
  });

  const takedown = calculateLoadTakedown();
  const hangerBoq = (typeof calculateHangerBarBOQ === 'function')
    ? calculateHangerBarBOQ(takedown)
    : { totalNodes: 0, totalStirrups: 0, totalLenM: 0, totalWeightKg: 0, bySize: {}, details: [] };
  const rebarHanger = hangerBoq.totalWeightKg || 0;
  if (rebarHanger > 0) {
    rebarBeam += rebarHanger;
    mergeBars(hangerBoq.bySize);
  }

  let maxFootingLoad = 0;
  let maxDC = 0;
  takedown.footingChecks.forEach(fc => {
    if (fc.totalLoadTon > maxFootingLoad) maxFootingLoad = fc.totalLoadTon;
    if (fc.ratio > maxDC) maxDC = fc.ratio;
  });
  Object.values(takedown.colDCMap).forEach(dc => { if (dc > maxDC) maxDC = dc; });
  takedown.beamDCMap.forEach(info => { if (info.dc > maxDC) maxDC = info.dc; });

  const totalConc = concFooting + concColumn + concBeam + concSlab + concStair;
  const rebarTotal = rebarFooting + rebarCol + rebarBeam + rebarSlab + rebarStair;
  return {
    totalFootings, totalPiles, totalPedestals, totalColF1, totalColF2,
    totalBeamLen, totalSlabCount, totalRoofCount, totalStairCount, maxFootingLoad, maxDC,
    concFooting, concColumn, concBeam, concSlab, concStair, totalConc,
    rebarFooting, rebarCol, rebarBeam, rebarSlab, rebarStair, rebarHanger, hangerBoq, rebarTotal, totalRebarBySize
  };
}

// --- 1D Euler-Bernoulli Continuous Beam Stiffness Matrix Solver (รองรับช่วงไม่เท่ากัน, คานยื่น, UDL, Point Load) ---
function solveContinuousBeam1D(spans, supports, pointLoads) {
  const nSpans = spans.length;
  const nNodes = nSpans + 1;
  const reactions = Array(nNodes).fill(0);
  const spanResults = Array(nSpans).fill(null);

  // หาช่วงคานที่ต่อเนื่องกัน (contiguous runs of present spans)
  let k = 0;
  while (k < nSpans) {
    if (!spans[k] || !spans[k].present) { k++; continue; }
    const s0 = k;
    while (k < nSpans && spans[k] && spans[k].present) k++;
    const s1 = k; // exclusive
    const mSpans = s1 - s0;
    const mNodes = mSpans + 1;
    const ndof = 2 * mNodes;

    const K = Array.from({ length: ndof }, () => Array(ndof).fill(0));
    const F = Array(ndof).fill(0);

    for (let e = 0; e < mSpans; e++) {
      const sp = spans[s0 + e];
      const L = Math.max(0.1, sp.L);
      const q = sp.q || 0;
      const EI = Math.max(1e3, sp.EI || 1e6);
      const c = EI / (L * L * L);
      const ke = [
        [12 * c, 6 * c * L, -12 * c, 6 * c * L],
        [6 * c * L, 4 * c * L * L, -6 * c * L, 2 * c * L * L],
        [-12 * c, -6 * c * L, 12 * c, -6 * c * L],
        [6 * c * L, 2 * c * L * L, -6 * c * L, 4 * c * L * L]
      ];
      const fe = [-q * L / 2, -q * L * L / 12, -q * L / 2, q * L * L / 12];
      const spanPts = Array.isArray(sp.pts) ? sp.pts : [];
      for (const pl of spanPts) {
        const P = pl.P || 0;
        const a = Math.max(0, Math.min(L, pl.x || 0));
        const b = L - a;
        if (Math.abs(P) < 1e-9) continue;
        fe[0] -= (P * b * b * (3 * a + b)) / (L * L * L);
        fe[1] -= (P * a * b * b) / (L * L);
        fe[2] -= (P * a * a * (a + 3 * b)) / (L * L * L);
        fe[3] += (P * a * a * b) / (L * L);
      }
      const dofs = [2 * e, 2 * e + 1, 2 * e + 2, 2 * e + 3];
      for (let a = 0; a < 4; a++) {
        F[dofs[a]] += fe[a];
        for (let b = 0; b < 4; b++) K[dofs[a]][dofs[b]] += ke[a][b];
      }
    }

    for (let i = 0; i < mNodes; i++) {
      F[2 * i] -= (pointLoads[s0 + i] || 0);
    }

    // ตรวจสอบจำนวนจุดรองรับในท่อนคานนี้เพื่อความเสถียร
    const localSup = [];
    for (let i = 0; i < mNodes; i++) localSup.push(!!supports[s0 + i]);
    const supCount = localSup.filter(Boolean).length;
    const fixedRot = Array(mNodes).fill(false);
    if (supCount === 0) {
      // ไม่มีเสารองรับเลย -> สมมติพาดบนคานหลักที่ปลายทั้งสองข้าง
      localSup[0] = true;
      localSup[mNodes - 1] = true;
    } else if (supCount === 1) {
      // มีเสาเดียว (คานยื่นเดี่ยว) -> ยึดแน่น (Fixed) ที่เสานั้น
      const idx1 = localSup.indexOf(true);
      fixedRot[idx1] = true;
    }

    const free = [];
    for (let i = 0; i < mNodes; i++) {
      if (!localSup[i]) free.push(2 * i);
      if (!fixedRot[i]) free.push(2 * i + 1);
    }

    const u = Array(ndof).fill(0);
    const nf = free.length;
    if (nf > 0) {
      const A = Array.from({ length: nf }, (_, r) => {
        const row = Array(nf + 1);
        for (let c = 0; c < nf; c++) row[c] = K[free[r]][free[c]];
        row[nf] = F[free[r]];
        return row;
      });
      // Gaussian elimination with partial pivoting
      for (let col = 0; col < nf; col++) {
        let piv = col;
        for (let r = col + 1; r < nf; r++) {
          if (Math.abs(A[r][col]) > Math.abs(A[piv][col])) piv = r;
        }
        if (Math.abs(A[piv][col]) < 1e-12) continue;
        if (piv !== col) { const tmp = A[col]; A[col] = A[piv]; A[piv] = tmp; }
        for (let r = col + 1; r < nf; r++) {
          const fac = A[r][col] / A[col][col];
          for (let c = col; c <= nf; c++) A[r][c] -= fac * A[col][c];
        }
      }
      const uf = Array(nf).fill(0);
      for (let r = nf - 1; r >= 0; r--) {
        if (Math.abs(A[r][r]) < 1e-12) continue;
        let sum = A[r][nf];
        for (let c = r + 1; c < nf; c++) sum -= A[r][c] * uf[c];
        uf[r] = sum / A[r][r];
      }
      for (let idx = 0; idx < nf; idx++) u[free[idx]] = uf[idx];
    }

    for (let i = 0; i < mNodes; i++) {
      if (localSup[i]) {
        let rVal = -F[2 * i];
        for (let c = 0; c < ndof; c++) rVal += K[2 * i][c] * u[c];
        reactions[s0 + i] += rVal;
      }
    }

    for (let e = 0; e < mSpans; e++) {
      const sp = spans[s0 + e];
      const L = Math.max(0.1, sp.L);
      const q = sp.q || 0;
      const EI = Math.max(1e3, sp.EI || 1e6);
      const c = EI / (L * L * L);
      const ke = [
        [12 * c, 6 * c * L, -12 * c, 6 * c * L],
        [6 * c * L, 4 * c * L * L, -6 * c * L, 2 * c * L * L],
        [-12 * c, -6 * c * L, 12 * c, -6 * c * L],
        [6 * c * L, 2 * c * L * L, -6 * c * L, 4 * c * L * L]
      ];
      const fe = [-q * L / 2, -q * L * L / 12, -q * L / 2, q * L * L / 12];
      const spanPts = (Array.isArray(sp.pts) ? sp.pts : [])
        .map(pl => ({ x: Math.max(0, Math.min(L, pl.x || 0)), P: pl.P || 0, label: pl.label || '' }))
        .filter(pl => Math.abs(pl.P) >= 1e-9)
        .sort((p1, p2) => p1.x - p2.x);
      for (const pl of spanPts) {
        const a = pl.x, b = L - a, P = pl.P;
        fe[0] -= (P * b * b * (3 * a + b)) / (L * L * L);
        fe[1] -= (P * a * b * b) / (L * L);
        fe[2] -= (P * a * a * (a + 3 * b)) / (L * L * L);
        fe[3] += (P * a * a * b) / (L * L);
      }
      const ue = [u[2 * e], u[2 * e + 1], u[2 * e + 2], u[2 * e + 3]];
      const pe = [0, 0, 0, 0];
      for (let a = 0; a < 4; a++) {
        let s = -fe[a];
        for (let b = 0; b < 4; b++) s += ke[a][b] * ue[b];
        pe[a] = s;
      }
      const vL = pe[0];
      const mL = -pe[1]; // sagging positive
      const evalVRight = (xm) => {
        let v = vL - q * xm;
        for (const pl of spanPts) if (xm >= pl.x - 1e-9) v -= pl.P;
        return v;
      };
      const evalVLeft = (xm) => {
        let v = vL - q * xm;
        for (const pl of spanPts) if (xm > pl.x + 1e-9) v -= pl.P;
        return v;
      };
      const evalM = (xm) => {
        let m = mL + vL * xm - 0.5 * q * xm * xm;
        for (const pl of spanPts) if (xm > pl.x) m -= pl.P * (xm - pl.x);
        return m;
      };
      const vR = evalVRight(L);
      const mR = evalM(L);
      let xExt = null, mExt = null;
      let mPosMax = Math.max(mL, mR), mNegMin = Math.min(mL, mR);
      let vMaxAbs = Math.max(Math.abs(vL), Math.abs(vR));
      const candXs = [0, ...spanPts.map(p => p.x), L];
      for (let ci = 0; ci < candXs.length; ci++) {
        const cx = candXs[ci];
        const mc = evalM(cx);
        if (mc > mPosMax) mPosMax = mc;
        if (mc < mNegMin) mNegMin = mc;
        vMaxAbs = Math.max(vMaxAbs, Math.abs(evalVLeft(cx)), Math.abs(evalVRight(cx)));
        if (cx > 0.01 * L && cx < 0.99 * L && (mExt === null || mc > mExt)) {
          xExt = cx; mExt = mc;
        }
        if (ci < candXs.length - 1 && Math.abs(q) > 1e-6) {
          const xA = cx, xB = candXs[ci + 1];
          const vA = evalVRight(xA);
          const x0 = xA + vA / q;
          if (x0 > xA + 1e-4 && x0 < xB - 1e-4) {
            const m0 = evalM(x0);
            if (m0 > mPosMax) mPosMax = m0;
            if (m0 < mNegMin) mNegMin = m0;
            if (x0 > 0.01 * L && x0 < 0.99 * L && (mExt === null || m0 > mExt)) {
              xExt = x0; mExt = m0;
            }
          }
        }
      }
      spanResults[s0 + e] = { vL, vR, mL, mR, xExt, mExt, mPosMax, mNegMin, vMaxAbs, q, L, pts: spanPts };
    }
  }
  return { reactions, spanResults };
}
