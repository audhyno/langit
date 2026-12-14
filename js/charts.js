// Hand-rolled SVG charts: no chart library needed.

const r1 = n => Math.round(n * 10) / 10;
const clamp01 = v => Math.min(Math.max(v, 0), 1);

/** Catmull-Rom spline through the points, as cubic Bézier path data. */
function smooth(p) {
  let d = `M${p[0][0]},${p[0][1]}`;
  for (let i = 0; i < p.length - 1; i++) {
    const p0 = p[i - 1] || p[i], p1 = p[i], p2 = p[i + 1], p3 = p[i + 2] || p2;
    const c1x = r1(p1[0] + (p2[0] - p0[0]) / 6), c1y = r1(p1[1] + (p2[1] - p0[1]) / 6);
    const c2x = r1(p2[0] - (p3[0] - p1[0]) / 6), c2y = r1(p2[1] - (p3[1] - p1[1]) / 6);
    d += ` C${c1x},${c1y} ${c2x},${c2y} ${p2[0]},${p2[1]}`;
  }
  return d;
}

/**
 * Hourly chart: hour, icon, temperature curve and rain-chance bars per column.
 * cols: [{ label, temp, tempLabel, pop, popLabel, icon }]
 */
export function hourlyChart(cols) {
  const W = 64, H = 214, n = cols.length, width = n * W;
  const temps = cols.map(c => c.temp);
  const lo = Math.min(...temps), hi = Math.max(...temps), span = Math.max(hi - lo, 1);
  const pts = cols.map((c, i) => [i * W + W / 2, r1(130 - ((c.temp - lo) / span) * 44)]);
  const line = smooth(pts);
  const area = `${line} L${pts[n - 1][0]},160 L${pts[0][0]},160 Z`;

  const body = cols.map((c, i) => {
    const x = i * W + W / 2, y = pts[i][1], bh = r1(Math.max(3, (c.pop / 100) * 26)), hiPop = c.pop >= 50;
    return `<g class="h-col${i === 0 ? ' is-now' : ''}">
      <rect class="h-bg" x="${i * W + 3}" y="2" width="${W - 6}" height="${H - 4}" rx="14"/>
      <text class="h-hour" x="${x}" y="22" text-anchor="middle">${c.label}</text>
      <svg x="${x - 15}" y="30" width="30" height="30" viewBox="0 0 64 64">${c.icon}</svg>
      <text class="h-temp" x="${x}" y="${r1(y - 12)}" text-anchor="middle">${c.tempLabel}</text>
      <rect class="h-bar${hiPop ? ' hi' : ''}" x="${x - 8}" y="${r1(194 - bh)}" width="16" height="${bh}" rx="4"/>
      <text class="h-pop${hiPop ? ' hi' : ''}" x="${x}" y="${H - 4}" text-anchor="middle">${c.popLabel}</text>
    </g>`;
  }).join('');

  const dots = pts.map(([x, y]) => `<circle class="h-dot" cx="${x}" cy="${y}" r="3.5"/>`).join('');

  return `<svg class="h-chart" width="${width}" height="${H}" viewBox="0 0 ${width} ${H}" role="img">
    <defs>
      <linearGradient id="hArea" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#ff9f43" stop-opacity=".32"/>
        <stop offset="1" stop-color="#ff9f43" stop-opacity="0"/>
      </linearGradient>
    </defs>
    ${body}
    <path d="${area}" fill="url(#hArea)"/>
    <path class="h-line" d="${line}"/>
    ${dots}
  </svg>`;
}

/* ---------- Air quality ---------- */
export const AQ = {
  us: { bp: [0, 50, 100, 150, 200, 300, 500], colors: ['#34c77b', '#f2c94c', '#f2994a', '#eb5757', '#9b51e0', '#8a2b3e'] },
  eu: { bp: [0, 20, 40, 60, 80, 100, 150], colors: ['#3fc9c0', '#52b788', '#e9c46a', '#ef6461', '#b0174a', '#6a1b9a'] },
};

export function aqiLevel(v, scale) {
  const bp = AQ[scale].bp;
  for (let i = 1; i < bp.length - 1; i++) if (v <= bp[i]) return i - 1;
  return 5;
}

function arcPt(t, cx = 100, cy = 100, r = 80) {
  const a = Math.PI * (1 - t);
  return [r1(cx + r * Math.cos(a)), r1(cy - r * Math.sin(a))];
}

/** Semicircle gauge with six equal-width category bands. */
export function aqiGauge(v, scale) {
  const { bp, colors } = AQ[scale], gap = 0.008;
  let segs = '';
  for (let i = 0; i < 6; i++) {
    const [x1, y1] = arcPt(i / 6 + (i ? gap : 0));
    const [x2, y2] = arcPt((i + 1) / 6 - (i < 5 ? gap : 0));
    segs += `<path class="gauge-seg" d="M${x1} ${y1}A80 80 0 0 1 ${x2} ${y2}" stroke="${colors[i]}"/>`;
  }
  const lvl = aqiLevel(v, scale);
  const frac = clamp01((v - bp[lvl]) / (bp[lvl + 1] - bp[lvl]));
  const [mx, my] = arcPt((lvl + frac) / 6);
  return `<svg viewBox="0 0 200 112" aria-hidden="true">${segs}<circle class="gauge-mark" cx="${mx}" cy="${my}" r="9"/></svg>`;
}

/** Small bar strip of hourly AQI values, coloured by category. */
export function aqiBars(vals, scale) {
  const W = 10, H = 44;
  const cap = Math.max(...vals, AQ[scale].bp[2]);
  const bars = vals.map((v, i) => {
    const h = r1(Math.max(3, (v / cap) * H));
    return `<rect x="${i * W + 1.5}" y="${r1(H - h)}" width="${W - 3}" height="${h}" rx="2.5" fill="${AQ[scale].colors[aqiLevel(v, scale)]}"><title>${Math.round(v)}</title></rect>`;
  }).join('');
  return `<svg class="aq-bars" viewBox="0 0 ${vals.length * W} ${H}" preserveAspectRatio="none" aria-hidden="true">${bars}</svg>`;
}

/* ---------- Sun path ---------- */
/** p = progress of the day: 0 at sunrise, 1 at sunset (may be outside 0..1). */
export function sunArc(p, riseLabel, setLabel) {
  const up = p >= 0 && p <= 1, t = clamp01(p);
  const a = Math.PI * (1 - t);
  const x = r1(150 + 120 * Math.cos(a)), y = r1(104 - 84 * Math.sin(a));
  const arc = 'M30 104A120 84 0 0 1 270 104';
  return `<svg class="sun-arc" viewBox="0 0 300 130" aria-hidden="true">
    <defs>
      <linearGradient id="sunGrad" x1="0" x2="1"><stop offset="0" stop-color="#FFB938" stop-opacity=".35"/><stop offset="1" stop-color="#FF8A3D"/></linearGradient>
      <linearGradient id="sunFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFB938" stop-opacity=".28"/><stop offset="1" stop-color="#FFB938" stop-opacity="0"/></linearGradient>
    </defs>
    ${up ? `<path class="arc-fill" d="M30 104A120 84 0 0 1 ${x} ${y}L${x} 104Z"/>` : ''}
    <path class="arc-track" d="${arc}" pathLength="100"/>
    ${up ? `<path class="arc-done" d="${arc}" pathLength="100" stroke-dasharray="${r1(t * 100)} 100"/>` : ''}
    <line class="horizon" x1="8" y1="104" x2="292" y2="104"/>
    ${up ? `<circle class="sun-glow" cx="${x}" cy="${y}" r="17"/>` : ''}
    <circle class="sun-dot${up ? '' : ' off'}" cx="${x}" cy="${y}" r="9"/>
    <text class="sun-lbl" x="30" y="124" text-anchor="middle">${riseLabel}</text>
    <text class="sun-lbl" x="270" y="124" text-anchor="middle">${setLabel}</text>
  </svg>`;
}
