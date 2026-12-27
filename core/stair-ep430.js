// rc-plan-pro/core/stair-ep430.js (classic script, no ES modules)
(function (global) {
  'use strict';

  function ceilCount(spanMm, spacingMm) {
    var s = Math.max(1, Number(spacingMm) || 150);
    return Math.max(1, Math.ceil(Math.max(0, Number(spanMm) || 0) / s) + 1);
  }

  function buildStairEp430Spec(cfg) {
    var c = cfg || {};
    var widthMm = Number(c.widthMm) || 1200;
    var spanHorizMm = Number(c.spanHorizMm) || 4400;
    var riseMm = Number(c.riseMm) || 3200;
    var waistMm = Number(c.waistMm) || 150;
    var supportType = c.supportType || 'hinge'; // 'hinge' | 'continuous_slab' | 'landing_1' | 'landing_2'
    var mainSpacingMm = Number(c.mainSpacingMm) || 150;
    var distSpacingMm = Number(c.distSpacingMm) || 200;
    var barDiaMm = Number(c.barDiaMm) || 12;
    var hook12dMm = Math.round(12 * barDiaMm);
    var lapLdMm = Math.max(Number(c.lapLdMm) || Math.round(40 * barDiaMm), 450);

    var mainCount = ceilCount(widthMm, mainSpacingMm);
    var inclineMm = Math.hypot(spanHorizMm, riseMm);
    var distCount = ceilCount(inclineMm, distSpacingMm);
    var negZoneMm = Math.round(spanHorizMm * 0.25); // L/4

    var hasTopBothEnds = supportType === 'continuous_slab' || supportType === 'landing_2';
    var hasTopSingleEnd = supportType === 'landing_1';
    var needsReview = lapLdMm < 40 * barDiaMm || waistMm < 120;

    return {
      supportType: supportType,
      hookDefault: '135°',
      draftStamp: 'NOT FOR ISSUE',
      needsReview: needsReview,
      widthMm: widthMm,
      spanHorizMm: spanHorizMm,
      riseMm: riseMm,
      waistMm: waistMm,
      hook12dMm: hook12dMm,
      lapLdMm: lapLdMm,
      negZoneMm: negZoneMm,
      mainCount: mainCount,
      distCount: distCount,
      starterBars: {
        bottom: { count: mainCount, spacingMm: mainSpacingMm, lapMm: lapLdMm, role: 'เหล็กเดือยฝากล่าง' },
        top: {
          count: hasTopBothEnds || hasTopSingleEnd ? mainCount : 0,
          spacingMm: mainSpacingMm,
          lapMm: lapLdMm,
          ends: hasTopBothEnds ? 'both' : (hasTopSingleEnd ? 'one' : 'none'),
          role: 'เหล็กบนรับโมเมนต์ลบ / กันร้าว'
        }
      },
      bars: [
        { id: 1, layer: 'bottom', color: '#1d4ed8', label: 'เหล็กหลักล่าง (Main Bottom)', lengthMm: Math.round(inclineMm + hook12dMm * 2) },
        { id: 2, layer: 'top', color: '#dc2626', label: 'เหล็กบนหัวท้าย L/4 (Negative/Starter)', lengthMm: hasTopBothEnds || hasTopSingleEnd ? negZoneMm + lapLdMm : 0 },
        { id: 3, layer: 'dist', color: '#15803d', label: 'เหล็กกระจาย (Dist 135°)', lengthMm: widthMm }
      ]
    };
  }

  function renderStairEp430Svg(spec) {
    var s = spec || buildStairEp430Spec({});
    var w = 640, h = 260;
    var x0 = 70, y0 = 210, x1 = 550, y1 = 75;
    var note = s.needsReview ? ' * รอวิศวกรยืนยัน' : '';
    var topBarsSvg = '';

    if (s.starterBars.top.ends === 'both' || s.starterBars.top.ends === 'one') {
      topBarsSvg += '<line x1="' + (x0 - 20) + '" y1="' + (y0 - 28) + '" x2="' + (x0 + 115) + '" y2="' + (y0 - 66) + '" stroke="#dc2626" stroke-width="3" stroke-dasharray="6,3"/>';
    }
    if (s.starterBars.top.ends === 'both') {
      topBarsSvg += '<line x1="' + (x1 - 115) + '" y1="' + (y1 + 32) + '" x2="' + (x1 + 25) + '" y2="' + (y1 - 8) + '" stroke="#dc2626" stroke-width="3" stroke-dasharray="6,3"/>';
    }

    return [
      '<svg viewBox="0 0 ' + w + ' ' + h + '" width="100%" role="img" aria-label="EP.430 Stair Reinforcement">',
      '<rect x="0" y="0" width="' + w + '" height="' + h + '" fill="#ffffff"/>',
      '<text x="16" y="24" font-size="12" font-weight="700" fill="#0f172a">EP.430 Stair (' + s.supportType + ') • Hook ' + s.hookDefault + note + '</text>',
      '<text x="' + (w - 16) + '" y="24" text-anchor="end" font-size="11" font-weight="700" fill="#b91c1c">' + s.draftStamp + '</text>',
      '<polygon points="' + x0 + ',' + y0 + ' ' + x1 + ',' + y1 + ' ' + x1 + ',' + (y1 + 38) + ' ' + x0 + ',' + (y0 + 38) + '" fill="#e2e8f0" stroke="#334155" stroke-width="1.5"/>',
      '<line x1="' + (x0 + 10) + '" y1="' + (y0 + 28) + '" x2="' + (x1 - 10) + '" y2="' + (y1 + 28) + '" stroke="#1d4ed8" stroke-width="3"/>',
      topBarsSvg,
      '<text x="16" y="' + (h - 10) + '" font-size="10.5" fill="#334155">Main DB' + s.barDiaMm + ' @' + s.mainSpacingMm + ' (' + s.mainCount + ' bars) • 12d=' + s.hook12dMm + 'mm • Ld=' + s.lapLdMm + 'mm</text>',
      '</svg>'
    ].join('');
  }

  global.buildStairEp430Spec = buildStairEp430Spec;
  global.renderStairEp430Svg = renderStairEp430Svg;
})(window);
