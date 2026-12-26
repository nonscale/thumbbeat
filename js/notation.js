/**
 * 정밀 원형 박자 분할 다이어그램 및 악보 음표 SVG 렌더러
 */

function polarToCartesian(cx, cy, r, angleDeg) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad)
  };
}

function describeSlice(cx, cy, r, startFraction, endFraction) {
  const startAngle = startFraction * 360;
  const endAngle = endFraction * 360;
  const sweep = endAngle - startAngle;
  if (sweep >= 359.99) {
    return `M ${cx} ${cy - r} A ${r} ${r} 0 1 1 ${cx - 0.01} ${cy - r} Z`;
  }
  const start = polarToCartesian(cx, cy, r, startAngle);
  const end = polarToCartesian(cx, cy, r, endAngle);
  const largeArc = sweep > 180 ? 1 : 0;
  return `M ${cx} ${cy} L ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${r} ${r} 0 ${largeArc} 1 ${end.x.toFixed(2)} ${end.y.toFixed(2)} Z`;
}

/**
 * 원형 분할 다이어그램 SVG 생성
 * @param {Object} pattern RHYTHM_PATTERNS 항목
 * @param {Object} options { size, interactive, activeSlice, showNeedle, needlePhase }
 */
export function createPieDiagramSVG(pattern, options = {}) {
  const size = options.size || 120;
  const cx = size / 2;
  const cy = size / 2;
  const r = size * 0.43;
  const activeSlice = options.activeSlice ?? -1;
  const showNeedle = Boolean(options.showNeedle);
  const needlePhase = options.needlePhase ?? 0;

  let slicesSvg = '';
  let dividersSvg = '';

  if (pattern.offsets.length === 1) {
    const fill = activeSlice === 0 ? 'var(--accent-cobalt)' : 'var(--ink-primary)';
    slicesSvg = `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}" class="pie-slice" data-slice="0" />`;
  } else {
    pattern.offsets.forEach((offset, idx) => {
      const end = offset + pattern.durations[idx];
      const isHit = activeSlice === idx;
      const fill = isHit ? 'var(--accent-cobalt)' : 'var(--ink-primary)';
      const d = describeSlice(cx, cy, r, offset, end);
      slicesSvg += `<path d="${d}" fill="${fill}" class="pie-slice" data-slice="${idx}" />`;

      const p = polarToCartesian(cx, cy, r + 0.5, offset * 360);
      dividersSvg += `<line x1="${cx}" y1="${cy}" x2="${p.x.toFixed(2)}" y2="${p.y.toFixed(2)}" stroke="var(--paper-bg)" stroke-width="${Math.max(2, size * 0.032).toFixed(1)}" stroke-linecap="butt" />`;
    });
  }

  let needleSvg = '';
  if (showNeedle) {
    const tip = polarToCartesian(cx, cy, r * 0.94, needlePhase * 360);
    needleSvg = `
      <line x1="${cx}" y1="${cy}" x2="${tip.x.toFixed(2)}" y2="${tip.y.toFixed(2)}"
            stroke="var(--accent-gold)" stroke-width="${Math.max(2.5, size * 0.032).toFixed(1)}"
            stroke-linecap="round" class="pie-needle" />
      <circle cx="${cx}" cy="${cy}" r="${(size * 0.055).toFixed(1)}" fill="var(--paper-bg)" stroke="var(--accent-gold)" stroke-width="2" />
    `;
  }

  return `
    <svg class="pie-svg" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" aria-hidden="true">
      <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="var(--line-muted)" stroke-width="1" />
      ${slicesSvg}
      ${dividersSvg}
      ${needleSvg}
    </svg>
  `;
}

/**
 * 악보 음표 SVG 생성 (고선명 벡터)
 */
export function createNoteNotationSVG(pattern, options = {}) {
  const width = options.width || 110;
  const height = options.height || 54;
  const count = pattern.offsets.length;
  const activeIdx = options.activeNote ?? -1;

  const headRx = 5.4;
  const headRy = 4.0;
  const headY = height - 10;
  const stemTopY = 12;
  const beamH = 4.2;
  const beamGap = 6.2;

  let xs = [];
  if (count === 1) {
    xs = [width / 2];
  } else {
    const pad = count === 4 ? 18 : 22;
    const span = width - pad * 2;
    xs = pattern.offsets.map((_, i) => pad + (span * i) / (count - 1));
  }

  const stemXs = xs.map((x) => x + headRx - 1.0);
  const noteColor = (i) => (i === activeIdx ? 'var(--accent-cobalt)' : 'var(--ink-primary)');

  let headsAndStems = '';
  xs.forEach((x, i) => {
    const c = noteColor(i);
    headsAndStems += `
      <ellipse cx="${x.toFixed(1)}" cy="${headY}" rx="${headRx}" ry="${headRy}"
               transform="rotate(-18 ${x.toFixed(1)} ${headY})" fill="${c}" />
      <rect x="${(stemXs[i] - 0.9).toFixed(1)}" y="${stemTopY}" width="1.9" height="${(headY - stemTopY).toFixed(1)}" fill="${c}" />
    `;
  });

  let beams = '';
  const firstStem = stemXs[0];
  const lastStem = stemXs[stemXs.length - 1];

  switch (pattern.noteType) {
    case 'quarter':
      break;
    case 'eighths':
      beams += `<rect x="${firstStem.toFixed(1)}" y="${stemTopY}" width="${(lastStem - firstStem + 1).toFixed(1)}" height="${beamH}" fill="var(--ink-primary)" />`;
      break;
    case 'sixteenths':
      beams += `<rect x="${firstStem.toFixed(1)}" y="${stemTopY}" width="${(lastStem - firstStem + 1).toFixed(1)}" height="${beamH}" fill="var(--ink-primary)" />`;
      beams += `<rect x="${firstStem.toFixed(1)}" y="${stemTopY + beamGap}" width="${(lastStem - firstStem + 1).toFixed(1)}" height="${beamH}" fill="var(--ink-primary)" />`;
      break;
    case 'dotted8_16':
      beams += `<rect x="${firstStem.toFixed(1)}" y="${stemTopY}" width="${(lastStem - firstStem + 1).toFixed(1)}" height="${beamH}" fill="var(--ink-primary)" />`;
      beams += `<rect x="${(lastStem - 12).toFixed(1)}" y="${stemTopY + beamGap}" width="13" height="${beamH}" fill="var(--ink-primary)" />`;
      beams += `<circle cx="${(xs[0] + headRx + 5.5).toFixed(1)}" cy="${headY - 1.5}" r="2.2" fill="${noteColor(0)}" />`;
      break;
    case 'sync_16_8_16':
      beams += `<rect x="${firstStem.toFixed(1)}" y="${stemTopY}" width="${(lastStem - firstStem + 1).toFixed(1)}" height="${beamH}" fill="var(--ink-primary)" />`;
      beams += `<rect x="${firstStem.toFixed(1)}" y="${stemTopY + beamGap}" width="11" height="${beamH}" fill="var(--ink-primary)" />`;
      beams += `<rect x="${(lastStem - 10).toFixed(1)}" y="${stemTopY + beamGap}" width="11" height="${beamH}" fill="var(--ink-primary)" />`;
      break;
    case 'eighth_two16':
      beams += `<rect x="${firstStem.toFixed(1)}" y="${stemTopY}" width="${(lastStem - firstStem + 1).toFixed(1)}" height="${beamH}" fill="var(--ink-primary)" />`;
      beams += `<rect x="${stemXs[1].toFixed(1)}" y="${stemTopY + beamGap}" width="${(lastStem - stemXs[1] + 1).toFixed(1)}" height="${beamH}" fill="var(--ink-primary)" />`;
      break;
    case 'two16_eighth':
      beams += `<rect x="${firstStem.toFixed(1)}" y="${stemTopY}" width="${(lastStem - firstStem + 1).toFixed(1)}" height="${beamH}" fill="var(--ink-primary)" />`;
      beams += `<rect x="${firstStem.toFixed(1)}" y="${stemTopY + beamGap}" width="${(stemXs[1] - firstStem + 1).toFixed(1)}" height="${beamH}" fill="var(--ink-primary)" />`;
      break;
    case 'triplet':
      beams += `<rect x="${firstStem.toFixed(1)}" y="${stemTopY + 5}" width="${(lastStem - firstStem + 1).toFixed(1)}" height="${beamH}" fill="var(--ink-primary)" />`;
      beams += `<text x="${(width / 2 + 2).toFixed(1)}" y="10" text-anchor="middle" font-size="11" font-weight="700" fill="var(--ink-primary)">3</text>`;
      // stem height adjusted visually via overlay
      break;
    default:
      break;
  }

  return `
    <svg class="note-svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" aria-hidden="true">
      ${headsAndStems}
      ${beams}
    </svg>
  `;
}
