import { t } from './i18n.js';
import * as api from './api.js';
import { icon, iconInner, describe, skyClass, fxType } from './weather.js';
import { hourlyChart, aqiGauge, aqiBars, aqiLevel, AQ, sunArc } from './charts.js';

/* ==========================================================================
   Helpers
   ========================================================================== */
const $ = (s, root = document) => root.querySelector(s);
const $$ = (s, root = document) => [...root.querySelectorAll(s)];
const clamp01 = v => Math.min(Math.max(v, 0), 1);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const store = {
  get(k, fallback) {
    try { const v = localStorage.getItem(`langit:${k}`); return v == null ? fallback : JSON.parse(v); } catch { return fallback; }
  },
  set(k, v) {
    try { localStorage.setItem(`langit:${k}`, JSON.stringify(v)); } catch { /* storage full or blocked */ }
  },
};

const DEFAULT_PLACE = { name: 'Jakarta', admin1: 'DKI Jakarta', country: 'Indonesia', cc: 'ID', lat: -6.2088, lon: 106.8456 };
const REFRESH_MS = 10 * 60 * 1000;
const MAX_FAVS = 8;

const state = {
  lang: store.get('lang', 'id'),
  units: store.get('units', 'metric'),
  theme: store.get('theme', 'auto'),
  aqScale: store.get('aqScale', 'us'),
  favs: store.get('favs', []),
  favNow: {},
  place: null,
  wx: null,
  aq: null,
  at: 0,
  seq: 0,
};

const T = (k, v) => t(state.lang, k, v);
const locale = () => (state.lang === 'id' ? 'id-ID' : 'en-GB');
const nf = (v, digits = 0) => new Intl.NumberFormat(locale(), { maximumFractionDigits: digits }).format(v);
const keyOf = p => `${(+p.lat).toFixed(2)},${(+p.lon).toFixed(2)}`;
const placeName = p => (p.mine ? T('myLocation') : p.name);

/* Unit conversion: the API always returns metric, we convert on render. */
const imperial = () => state.units === 'imperial';
const U = {
  temp: c => (imperial() ? (c * 9) / 5 + 32 : c),
  deg: c => `${Math.round(U.temp(c))}°`,
  wind: k => (imperial() ? k * 0.621371 : k),
  windU: () => (imperial() ? 'mph' : state.lang === 'id' ? 'km/j' : 'km/h'),
  precip: mm => (imperial() ? mm / 25.4 : mm),
  precipU: () => (imperial() ? 'in' : 'mm'),
  dist: m => (imperial() ? m / 1609.344 : m / 1000),
  distU: () => (imperial() ? 'mi' : 'km'),
};

/* Times from the API are local to the place ("2026-12-14T09:00"). */
const hhmm = iso => iso.slice(11, 16);
const minsOf = iso => +iso.slice(11, 13) * 60 + +iso.slice(14, 16);

function placeNow() {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: state.wx.timezone, year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    }).formatToParts(new Date());
    const p = Object.fromEntries(parts.map(x => [x.type, x.value]));
    return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
  } catch {
    return state.wx.current.time;
  }
}

/** Index of the current hour in an hourly time array. */
function hourIndex(times) {
  const now = placeNow();
  const k = times.findIndex(x => x > now);
  return k === -1 ? times.length - 1 : Math.max(0, k - 1);
}

function duration(mins) {
  const h = Math.floor(mins / 60), m = Math.round(mins % 60);
  return h ? T('hm', { h, m }) : T('m', { m });
}

/** Temperature (°C) → colour for the daily range bars. */
const TEMP_STOPS = [[-10, [138, 180, 255]], [0, [124, 196, 255]], [10, [95, 212, 196]], [18, [158, 227, 125]], [24, [255, 209, 102]], [30, [255, 159, 67]], [36, [239, 90, 90]]];
function tempColor(c) {
  if (c <= TEMP_STOPS[0][0]) return `rgb(${TEMP_STOPS[0][1]})`;
  for (let i = 1; i < TEMP_STOPS.length; i++) {
    const [t1, c1] = TEMP_STOPS[i];
    if (c <= t1) {
      const [t0, c0] = TEMP_STOPS[i - 1], f = (c - t0) / (t1 - t0);
      return `rgb(${c0.map((v, j) => Math.round(v + (c1[j] - v) * f))})`;
    }
  }
  return `rgb(${TEMP_STOPS.at(-1)[1]})`;
}

/* ---------- UI icons (24×24 line icons) ---------- */
const sv = (d, cls = '') =>
  `<svg class="ui ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const SUN_D = '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M4.6 4.6 6 6M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4"/>';
const UI = {
  star: sv('<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>'),
  share: sv('<path d="M12 15V3.5M7.5 8 12 3.5 16.5 8"/><path d="M5 12v6.5A2.5 2.5 0 0 0 7.5 21h9a2.5 2.5 0 0 0 2.5-2.5V12"/>'),
  refresh: sv('<path d="M20 11.5a8 8 0 1 0-2.4 5.7"/><path d="M20 4.5v7h-7"/>'),
  x: sv('<path d="M6 6l12 12M18 6 6 18"/>'),
  chev: sv('<path d="m6 9 6 6 6-6"/>', 'chev'),
  drop: sv('<path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z"/>'),
  wind: sv('<path d="M3 8h11a3 3 0 1 0-3-3M3 12h15a3 3 0 1 1-3 3M3 16h7"/>'),
  sun: sv(SUN_D),
  umbrella: sv('<path d="M12 3a9 9 0 0 1 9 9H3a9 9 0 0 1 9-9zM12 12v6.5a2 2 0 0 0 4 0"/>'),
  rain: sv('<path d="M7 15h10a4 4 0 0 0 .4-7.98A6 6 0 0 0 6.1 8 3.5 3.5 0 0 0 7 15z"/><path d="m8 18.5-1 2M12 18l-1 3M16 18.5l-1 2"/>'),
  gauge: sv('<path d="M3.5 17a9 9 0 1 1 17 0"/><path d="m12 14 4-4"/>'),
  eye: sv('<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>'),
  cloud: sv('<path d="M7 18.5h10a4.5 4.5 0 0 0 .5-8.97A6.5 6.5 0 0 0 5.2 11 3.8 3.8 0 0 0 7 18.5z"/>'),
  clock: sv('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),
  cal: sv('<rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/>'),
  leaf: sv('<path d="M5 19.5C5 10.5 11 5 20 4.5c0 9-5.5 15-14.5 15"/><path d="M5 19.5c3-4 6-6.5 9.5-8"/>'),
  pulse: sv('<path d="M3 12h4l2.5-6 5 12 2.5-6h4"/>'),
  sunrise: sv('<path d="M3 18h18M7 18a5 5 0 0 1 10 0M12 3.5V9M9 6l3-2.5L15 6"/>'),
  themeAuto: sv('<circle cx="12" cy="12" r="8.5"/><path d="M12 3.5a8.5 8.5 0 0 1 0 17z" fill="currentColor"/>'),
  themeLight: sv(SUN_D),
  themeDark: sv('<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>'),
};
const DROP_S = '<svg class="ui-s" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z" fill="currentColor"/></svg>';

/* ==========================================================================
   Rendering
   ========================================================================== */
function render() {
  if (!state.wx) return;
  applySky();
  renderHero();
  renderSun();
  renderHighlights();
  renderHourly();
  renderDaily();
  renderAir();
  renderFavs();
  document.title = `${Math.round(U.temp(state.wx.current.temperature_2m))}° ${placeName(state.place)} — Langit`;
}

function applyStatic() {
  document.documentElement.lang = state.lang;
  $$('[data-i18n]').forEach(el => { el.textContent = T(el.dataset.i18n); });
  $$('[data-i18n-ph]').forEach(el => { el.placeholder = T(el.dataset.i18nPh); });
  $$('[data-i18n-label]').forEach(el => el.setAttribute('aria-label', T(el.dataset.i18nLabel)));
  $$('[data-i18n-title]').forEach(el => {
    el.title = T(el.dataset.i18nTitle);
    el.setAttribute('aria-label', el.title);
  });
  $('#units').textContent = imperial() ? '°F' : '°C';
  $('#lang').textContent = state.lang.toUpperCase();
  $('#favs').setAttribute('aria-label', T('favs'));
  applyTheme();
}

function applyTheme() {
  const sysDark = matchMedia('(prefers-color-scheme: dark)').matches;
  const dark = state.theme === 'dark' || (state.theme === 'auto' && sysDark);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  const btn = $('#theme');
  btn.innerHTML = UI[`theme${state.theme[0].toUpperCase()}${state.theme.slice(1)}`];
  btn.title = T('theme', { v: T('themeNames')[state.theme] });
  btn.setAttribute('aria-label', btn.title);
}

let currentFx = null;
function applySky() {
  const { weather_code: code, is_day: isDay } = state.wx.current;
  const body = document.body;
  [...body.classList].filter(c => c.startsWith('sky-')).forEach(c => body.classList.remove(c));
  body.classList.add(skyClass(code, isDay));

  const type = fxType(code, isDay);
  if (type === currentFx) return;
  currentFx = type;
  const fx = $('.fx');
  fx.className = `fx ${type}`;
  if (!type) { fx.innerHTML = ''; return; }
  const n = type === 'stars' ? 90 : type === 'rain' ? 80 : 55;
  let html = '';
  for (let i = 0; i < n; i++) {
    const left = (Math.random() * 115 - 5).toFixed(1);
    if (type === 'stars') {
      html += `<span style="left:${left}%;top:${(Math.random() * 65).toFixed(1)}%;animation-duration:${(2 + Math.random() * 4).toFixed(2)}s;animation-delay:${(-Math.random() * 4).toFixed(2)}s"></span>`;
    } else if (type === 'rain') {
      html += `<span style="left:${left}%;opacity:${(0.25 + Math.random() * 0.6).toFixed(2)};animation-duration:${(0.55 + Math.random() * 0.45).toFixed(2)}s;animation-delay:${(-Math.random()).toFixed(2)}s"></span>`;
    } else {
      const s = (2 + Math.random() * 4).toFixed(1);
      html += `<span style="left:${left}%;width:${s}px;height:${s}px;opacity:${(0.5 + Math.random() * 0.5).toFixed(2)};animation-duration:${(7 + Math.random() * 9).toFixed(2)}s;animation-delay:${(-Math.random() * 16).toFixed(2)}s"></span>`;
    }
  }
  fx.innerHTML = html;
}

function eyebrowText() {
  let clock = '';
  try {
    clock = new Intl.DateTimeFormat(locale(), { timeZone: state.wx.timezone, weekday: 'long', hour: '2-digit', minute: '2-digit' }).format(new Date());
  } catch { /* unknown time zone */ }
  const mins = Math.floor((Date.now() - state.at) / 60000);
  const ago = mins < 1 ? T('justNow') : T('minAgo', { n: mins });
  return `${clock} · ${T('updated', { t: ago })}`;
}

function renderHero() {
  const { current: c, daily: d } = state.wx, p = state.place;
  const fav = isFav(p);
  const sub = p.mine ? state.wx.timezone.replace(/_/g, ' ') : [p.admin1, p.country].filter(Boolean).join(', ');
  $('#hero').innerHTML = `
    <div class="hero-top">
      <div>
        <p class="eyebrow"><span class="live-dot"></span><span id="eyebrow">${eyebrowText()}</span></p>
        <h1 class="place">${esc(placeName(p))}</h1>
        <p class="place-sub">${esc(sub)}</p>
      </div>
      <div class="hero-actions">
        <button class="icon-btn" data-act="refresh" title="${T('refresh')}" aria-label="${T('refresh')}">${UI.refresh}</button>
        <button class="icon-btn" data-act="share" title="${T('share')}" aria-label="${T('share')}">${UI.share}</button>
        <button class="icon-btn fav-btn" data-act="fav" aria-pressed="${fav}" title="${T(fav ? 'removeFav' : 'addFav')}" aria-label="${T(fav ? 'removeFav' : 'addFav')}">${UI.star}</button>
      </div>
    </div>
    <div class="hero-main">
      <p class="hero-temp" aria-label="${U.deg(c.temperature_2m)}">
        <span class="t-num">${Math.round(U.temp(c.temperature_2m))}</span><span class="t-deg">°${imperial() ? 'F' : 'C'}</span>
      </p>
      ${icon(c.weather_code, c.is_day, 'wi-xl')}
    </div>
    <div class="hero-foot">
      <div>
        <p class="cond">${describe(c.weather_code, state.lang)}</p>
        <p class="meta">${T('feels', { v: U.deg(c.apparent_temperature) })}<span class="sep"></span>${T('hiLo', { hi: U.deg(d.temperature_2m_max[0]), lo: U.deg(d.temperature_2m_min[0]) })}</p>
      </div>
      <p class="summary">${T('summary', {
        desc: describe(d.weather_code[0], state.lang).toLowerCase(),
        lo: U.deg(d.temperature_2m_min[0]),
        hi: U.deg(d.temperature_2m_max[0]),
        pop: d.precipitation_probability_max[0] ?? 0,
      })}</p>
    </div>`;
}

function renderSun() {
  const d = state.wx.daily;
  const rise = d.sunrise[0], set = d.sunset[0];
  const now = minsOf(placeNow()), r = minsOf(rise), s = minsOf(set);
  const p = (now - r) / Math.max(s - r, 1);
  let label, value;
  if (p < 0) { label = T('untilRise'); value = duration(r - now); }
  else if (p <= 1) { label = T('left'); value = duration(s - now); }
  else { label = T('tomorrowRise'); value = d.sunrise[1] ? hhmm(d.sunrise[1]) : '–'; }

  $('#sun').innerHTML = `
    <h2 class="card-title">${UI.sunrise}${T('sun')}</h2>
    <div class="sun-body">
      ${sunArc(p, hhmm(rise), hhmm(set))}
      <div class="sun-stats">
        <div class="stat"><span>${T('sunrise')}</span><b>${hhmm(rise)}</b></div>
        <div class="stat"><span>${T('sunset')}</span><b>${hhmm(set)}</b></div>
        <div class="stat"><span>${T('dayLen')}</span><b>${duration(d.daylight_duration[0] / 60)}</b></div>
        <div class="stat"><span>${label}</span><b>${value}</b></div>
      </div>
    </div>`;
}

function compassSVG(deg) {
  const ticks = [0, 90, 180, 270].map(a => `<line class="c-tick" x1="28" y1="5" x2="28" y2="8.5" transform="rotate(${a} 28 28)"/>`).join('');
  return `<svg class="compass" viewBox="0 0 56 56" aria-hidden="true">
    <circle class="c-ring" cx="28" cy="28" r="24"/>${ticks}
    <text class="c-n" x="28" y="17" text-anchor="middle">${T('north')}</text>
    <g transform="rotate(${(deg + 180) % 360} 28 28)"><path class="c-arrow" d="M28 14l6.5 20-6.5-4.5-6.5 4.5z"/></g>
  </svg>`;
}

function renderHighlights() {
  const { current: c, hourly: h, daily: d } = state.wx;
  const i = hourIndex(h.time);
  const hum = c.relative_humidity_2m;
  const uv = h.uv_index[i] ?? 0;
  const pop = h.precipitation_probability[i] ?? 0;
  const visM = h.visibility[i] ?? 0, visKm = visM / 1000, visV = U.dist(visM);
  const press = c.pressure_msl;
  const cl = c.cloud_cover;
  const dir = T('dirs')[Math.round(c.wind_direction_10m / 45) % 8];

  const tiles = [
    { ic: 'drop', label: T('humidity'), val: nf(hum), unit: '%', meter: hum / 100,
      cap: `${T('humL')[hum < 30 ? 0 : hum <= 60 ? 1 : hum <= 80 ? 2 : 3]} · ${T('dew', { v: U.deg(h.dew_point_2m[i]) })}` },
    { ic: 'wind', label: T('wind'), val: nf(U.wind(c.wind_speed_10m)), unit: U.windU(), compass: c.wind_direction_10m,
      cap: T('windFrom', { d: dir, g: `${nf(U.wind(c.wind_gusts_10m))} ${U.windU()}` }) },
    { ic: 'sun', label: T('uv'), val: nf(uv, uv < 10 ? 1 : 0), unit: '', uv: clamp01(uv / 11),
      cap: `${T('uvL')[uv < 3 ? 0 : uv < 6 ? 1 : uv < 8 ? 2 : uv < 11 ? 3 : 4]} · ${T('uvMax', { v: nf(d.uv_index_max[0] ?? 0, 1) })}` },
    { ic: 'umbrella', label: T('pop'), val: nf(pop), unit: '%', meter: pop / 100,
      cap: T('popCap', { v: d.precipitation_probability_max[0] ?? 0 }) },
    { ic: 'rain', label: T('precip'), val: nf(U.precip(c.precipitation), imperial() ? 2 : 1), unit: U.precipU(),
      meter: clamp01((d.precipitation_sum[0] ?? 0) / 30),
      cap: T('precipCap', { v: `${nf(U.precip(d.precipitation_sum[0] ?? 0), imperial() ? 2 : 1)} ${U.precipU()}` }) },
    { ic: 'gauge', label: T('pressure'),
      val: imperial() ? nf(press * 0.02953, 2) : nf(Math.round(press)), unit: imperial() ? 'inHg' : 'hPa',
      meter: clamp01((press - 980) / 65), cap: T('pL')[press < 1009 ? 0 : press <= 1022 ? 1 : 2] },
    { ic: 'eye', label: T('vis'), val: nf(visV, visV < 10 ? 1 : 0), unit: U.distU(), meter: clamp01(visKm / 20),
      cap: T('visL')[visKm < 2 ? 0 : visKm < 5 ? 1 : visKm < 10 ? 2 : 3] },
    { ic: 'cloud', label: T('clouds'), val: nf(cl), unit: '%', meter: cl / 100,
      cap: T('cloudL')[cl < 20 ? 0 : cl < 70 ? 1 : 2] },
  ];

  $('#highlights').innerHTML = `
    <h2 class="card-title">${UI.pulse}${T('highlights')}</h2>
    <div class="tiles">${tiles.map(x => `
      <article class="tile">
        <header class="tile-head">${UI[x.ic]}<span>${x.label}</span></header>
        <div class="tile-row">
          <p class="tile-val">${x.val}${x.unit ? `<small>${x.unit}</small>` : ''}</p>
          ${x.compass != null ? compassSVG(x.compass) : ''}
        </div>
        ${x.meter != null ? `<div class="meter"><span style="width:${(clamp01(x.meter) * 100).toFixed(1)}%"></span></div>` : ''}
        ${x.uv != null ? `<div class="meter meter-uv"><i style="left:${(x.uv * 100).toFixed(1)}%"></i></div>` : ''}
        <p class="tile-cap">${x.cap}</p>
      </article>`).join('')}
    </div>`;
}

function renderHourly() {
  const h = state.wx.hourly;
  const i0 = hourIndex(h.time);
  const cols = [];
  for (let k = 0; k < 25 && i0 + k < h.time.length; k++) {
    const i = i0 + k, pop = h.precipitation_probability[i] ?? 0;
    cols.push({
      label: k === 0 ? T('now') : `${h.time[i].slice(11, 13)}:00`,
      temp: U.temp(h.temperature_2m[i]),
      tempLabel: U.deg(h.temperature_2m[i]),
      pop,
      popLabel: `${pop}%`,
      icon: iconInner(h.weather_code[i], h.is_day[i]),
    });
  }
  $('#hourly').innerHTML = `
    <div class="card-head">
      <h2 class="card-title">${UI.clock}${T('hourly')}</h2>
      <span class="legend"><i class="lg-t"></i>${T('temp')}<i class="lg-p"></i>${T('pop')}</span>
    </div>
    <div class="h-scroll" tabindex="0" aria-label="${T('hourly')}">${hourlyChart(cols)}</div>`;
}

function renderDaily() {
  const { daily: d, current: c } = state.wx;
  const lo = Math.min(...d.temperature_2m_min), hi = Math.max(...d.temperature_2m_max), span = Math.max(hi - lo, 1);
  const wd = new Intl.DateTimeFormat(locale(), { weekday: 'short' });
  const dm = new Intl.DateTimeFormat(locale(), { day: 'numeric', month: 'short' });
  const open = new Set($$('#daily details[open]').map(el => el.dataset.day));

  const rows = d.time.map((day, i) => {
    const date = new Date(`${day}T12:00:00`);
    const mn = d.temperature_2m_min[i], mx = d.temperature_2m_max[i];
    const left = ((mn - lo) / span) * 100, width = Math.max(((mx - mn) / span) * 100, 4);
    const pop = d.precipitation_probability_max[i] ?? 0;
    const dot = i === 0 ? `<b class="d-now" style="left:${(clamp01((c.temperature_2m - lo) / span) * 100).toFixed(1)}%"></b>` : '';
    return `<li><details class="day" data-day="${day}"${open.has(day) ? ' open' : ''}>
      <summary>
        <span class="d-name"><b>${i === 0 ? T('today') : wd.format(date)}</b><small>${dm.format(date)}</small></span>
        <span class="d-ic">${icon(d.weather_code[i], 1)}</span>
        <span class="d-pop${pop < 20 ? ' dim' : ''}">${DROP_S}${pop}%</span>
        <span class="d-lo">${U.deg(mn)}</span>
        <span class="d-bar"><i style="left:${left.toFixed(1)}%;width:${width.toFixed(1)}%;background:linear-gradient(90deg,${tempColor(mn)},${tempColor(mx)})"></i>${dot}</span>
        <span class="d-hi">${U.deg(mx)}</span>
        ${UI.chev}
      </summary>
      <div class="d-more">
        <p class="d-desc">${describe(d.weather_code[i], state.lang)}</p>
        <dl>
          <div><dt>${T('sunrise')}</dt><dd>${hhmm(d.sunrise[i])}</dd></div>
          <div><dt>${T('sunset')}</dt><dd>${hhmm(d.sunset[i])}</dd></div>
          <div><dt>${T('uvMaxL')}</dt><dd>${nf(d.uv_index_max[i] ?? 0, 1)}</dd></div>
          <div><dt>${T('windMax')}</dt><dd>${nf(U.wind(d.wind_speed_10m_max[i]))} ${U.windU()}</dd></div>
          <div><dt>${T('rainSum')}</dt><dd>${nf(U.precip(d.precipitation_sum[i] ?? 0), imperial() ? 2 : 1)} ${U.precipU()}</dd></div>
        </dl>
      </div>
    </details></li>`;
  }).join('');

  $('#daily').innerHTML = `<h2 class="card-title">${UI.cal}${T('daily')}</h2><ul class="days">${rows}</ul>`;
}

const POLLUTANTS = [
  // [label, field, WHO 2021 guideline in µg/m³]
  ['PM2.5', 'pm2_5', 15],
  ['PM10', 'pm10', 45],
  ['O₃', 'ozone', 100],
  ['NO₂', 'nitrogen_dioxide', 25],
  ['SO₂', 'sulphur_dioxide', 40],
  ['CO', 'carbon_monoxide', 4000],
];

function renderAir() {
  const sc = state.aqScale;
  const head = `
    <div class="card-head">
      <h2 class="card-title">${UI.leaf}${T('air')}</h2>
      <div class="seg" role="group" aria-label="${T('air')}">
        <button data-act="aq" data-v="us" aria-pressed="${sc === 'us'}">US AQI</button>
        <button data-act="aq" data-v="eu" aria-pressed="${sc === 'eu'}">EU AQI</button>
      </div>
    </div>`;

  const a = state.aq?.current;
  const v = a ? (sc === 'us' ? a.us_aqi : a.european_aqi) : null;
  if (v == null) {
    $('#air').innerHTML = `${head}<p class="empty">${T('aqNA')}</p>`;
    return;
  }

  const lvl = aqiLevel(v, sc);
  const color = AQ[sc].colors[lvl];
  const pols = POLLUTANTS.filter(([, f]) => a[f] != null).map(([label, f, who]) => {
    const val = a[f], ratio = val / who;
    return `<div class="pol">
      <div class="pol-top"><span class="pol-name">${label}</span><span class="pol-val">${nf(val, val < 10 ? 1 : 0)} <small>µg/m³</small></span></div>
      <div class="meter${ratio > 1 ? ' over' : ''}"><span style="width:${(clamp01(ratio / 2) * 100).toFixed(1)}%"></span><i style="left:50%"></i></div>
      <p class="pol-cap">${ratio > 1 ? T('who', { v: nf(ratio, 1) }) : T('whoOk')}</p>
    </div>`;
  }).join('');

  const ah = state.aq.hourly;
  const series = ah ? (sc === 'us' ? ah.us_aqi : ah.european_aqi) : [];
  const start = ah ? hourIndex(ah.time) : 0;
  const next = series.slice(start, start + 24).filter(x => x != null);

  $('#air').innerHTML = `${head}
    <div class="aq-main">
      <div class="aq-gauge">
        ${aqiGauge(v, sc)}
        <div class="aq-num"><b>${Math.round(v)}</b><span>${sc === 'us' ? 'US AQI' : 'EU AQI'}</span></div>
      </div>
      <div>
        <p class="aq-cat" style="--c:${color}"><i></i>${T(sc === 'us' ? 'usCat' : 'euCat')[lvl]}</p>
        <p class="aq-adv">${T('advice')[lvl]}</p>
      </div>
    </div>
    <div class="pols">${pols}</div>
    ${next.length > 1 ? `<div class="aq-trend">
      <p class="mini-label">${T('next24')}</p>
      ${aqiBars(next, sc)}
      <div class="aq-axis"><span>${T('now')}</span><span>+12h</span><span>+24h</span></div>
    </div>` : ''}`;
}

function renderFavs() {
  const el = $('#favs');
  if (!state.favs.length) { el.hidden = true; el.innerHTML = ''; return; }
  el.hidden = false;
  const active = state.place && keyOf(state.place);
  el.innerHTML = `<span class="favs-label">${UI.star}${T('favs')}</span>` + state.favs.map((f, i) => {
    const now = state.favNow[keyOf(f)];
    return `<div class="chip${keyOf(f) === active ? ' active' : ''}">
      <button class="chip-main" data-act="goFav" data-i="${i}">
        ${now ? `<span class="chip-ic">${icon(now.code, now.isDay)}</span>` : ''}
        <span>${esc(placeName(f))}</span>${now ? `<b>${U.deg(now.temp)}</b>` : ''}
      </button>
      <button class="chip-x" data-act="rmFav" data-i="${i}" title="${T('removeFav')}" aria-label="${T('removeFav')}: ${esc(placeName(f))}">${UI.x}</button>
    </div>`;
  }).join('');
}

function renderError() {
  $('#hero').innerHTML = `<div class="err">${UI.cloud}<p>${T('loadErr')}</p><button class="btn" data-act="retry">${T('retry')}</button></div>`;
  ['#sun', '#highlights', '#hourly', '#daily', '#air'].forEach(s => { $(s).innerHTML = ''; });
}

/* ==========================================================================
   Data loading
   ========================================================================== */
async function load(place, { silent = false } = {}) {
  const seq = ++state.seq;
  const samePlace = state.place && keyOf(state.place) === keyOf(place);
  state.place = place;
  store.set('place', place);
  syncURL();

  if (!samePlace) {
    const cache = store.get('cache', null);
    if (cache && keyOf(cache.place) === keyOf(place)) {
      Object.assign(state, { wx: cache.wx, aq: cache.aq, at: cache.at });
      render();
    } else {
      state.wx = state.aq = null;
      document.body.classList.add('is-loading');
    }
  }
  if (!silent) document.body.classList.toggle('is-loading', !state.wx);

  try {
    const [wx, aq] = await Promise.allSettled([api.forecast(place.lat, place.lon), api.air(place.lat, place.lon)]);
    if (seq !== state.seq) return;
    if (wx.status !== 'fulfilled') throw wx.reason;
    state.wx = wx.value;
    state.aq = aq.status === 'fulfilled' ? aq.value : null;
    state.at = Date.now();
    store.set('cache', { place, wx: state.wx, aq: state.aq, at: state.at });
    render();
    refreshFavs();
  } catch (err) {
    if (seq !== state.seq) return;
    console.error(err);
    if (state.wx) toast(T('offline'));
    else renderError();
  } finally {
    if (seq === state.seq) document.body.classList.remove('is-loading');
  }
}

async function refreshFavs() {
  if (!state.favs.length) return;
  try {
    const res = await api.currentMany(state.favs);
    res.forEach((r, i) => {
      if (state.favs[i] && r.current) {
        state.favNow[keyOf(state.favs[i])] = { temp: r.current.temperature_2m, code: r.current.weather_code, isDay: r.current.is_day };
      }
    });
    renderFavs();
  } catch { /* chips still work without temperatures */ }
}

function syncURL() {
  const p = state.place, u = new URL(location.href);
  u.search = '';
  u.searchParams.set('lat', p.lat);
  u.searchParams.set('lon', p.lon);
  if (p.mine) u.searchParams.set('here', '1');
  else {
    u.searchParams.set('name', p.name);
    if (p.admin1) u.searchParams.set('region', p.admin1);
    if (p.country) u.searchParams.set('country', p.country);
  }
  history.replaceState(null, '', u);
}

function placeFromURL() {
  const q = new URLSearchParams(location.search);
  const lat = parseFloat(q.get('lat')), lon = parseFloat(q.get('lon'));
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
  if (q.get('here')) return { name: '', mine: true, lat, lon };
  return {
    name: q.get('name') || `${lat.toFixed(2)}, ${lon.toFixed(2)}`,
    admin1: q.get('region') || '', country: q.get('country') || '', lat, lon,
  };
}

/* ==========================================================================
   Favourites, share, toast
   ========================================================================== */
const isFav = p => state.favs.some(f => keyOf(f) === keyOf(p));

function toggleFav() {
  const p = state.place, name = placeName(p);
  if (isFav(p)) {
    state.favs = state.favs.filter(f => keyOf(f) !== keyOf(p));
    toast(T('favRemoved', { n: name }));
  } else {
    if (state.favs.length >= MAX_FAVS) { toast(T('favFull')); return; }
    state.favs.push({ ...p });
    toast(T('favAdded', { n: name }));
  }
  store.set('favs', state.favs);
  renderHero();
  renderFavs();
  refreshFavs();
}

async function share() {
  const url = location.href;
  if (navigator.share) {
    try { await navigator.share({ title: `${placeName(state.place)} — Langit`, url }); } catch { /* cancelled */ }
    return;
  }
  try { await navigator.clipboard.writeText(url); toast(T('copied')); } catch { toast(url); }
}

let toastTimer;
function toast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2800);
}

/* ==========================================================================
   Search (combobox with keyboard support)
   ========================================================================== */
function bindSearch() {
  const input = $('#q'), list = $('#results'), form = $('.search');
  let timer, ctrl, items = [], active = -1;

  const close = () => { list.hidden = true; input.setAttribute('aria-expanded', 'false'); input.removeAttribute('aria-activedescendant'); active = -1; };
  const open = () => { list.hidden = false; input.setAttribute('aria-expanded', 'true'); };

  const paint = () => {
    if (!items.length) {
      list.innerHTML = `<li class="empty" role="presentation">${T('noResults')}</li>`;
    } else {
      list.innerHTML = items.map((p, i) => `
        <li role="option" id="opt-${i}" data-i="${i}" aria-selected="${i === active}">
          <span class="cc">${esc(p.cc || '··')}</span>
          <span><b>${esc(p.name)}</b><small>${esc([p.admin1, p.country].filter(Boolean).join(', '))}</small></span>
        </li>`).join('');
    }
    if (active >= 0) input.setAttribute('aria-activedescendant', `opt-${active}`);
    else input.removeAttribute('aria-activedescendant');
    open();
  };

  const choose = i => {
    const p = items[i];
    if (!p) return;
    close();
    input.value = '';
    input.blur();
    load(p);
  };

  input.addEventListener('input', () => {
    clearTimeout(timer);
    const v = input.value.trim();
    if (v.length < 2) { ctrl?.abort(); close(); return; }
    timer = setTimeout(async () => {
      ctrl?.abort();
      ctrl = new AbortController();
      try {
        items = await api.search(v, state.lang, ctrl.signal);
        active = items.length ? 0 : -1;
        paint();
      } catch (e) {
        if (e.name !== 'AbortError') toast(T('searchErr'));
      }
    }, 220);
  });

  input.addEventListener('keydown', e => {
    if (list.hidden || !items.length) { if (e.key === 'Escape') { input.value = ''; close(); } return; }
    if (e.key === 'ArrowDown') { e.preventDefault(); active = (active + 1) % items.length; paint(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); active = (active - 1 + items.length) % items.length; paint(); }
    else if (e.key === 'Escape') { close(); }
  });

  form.addEventListener('submit', e => {
    e.preventDefault();
    if (!list.hidden && items.length) choose(Math.max(active, 0));
  });

  list.addEventListener('mousedown', e => {
    const li = e.target.closest('li[data-i]');
    if (li) { e.preventDefault(); choose(+li.dataset.i); }
  });

  input.addEventListener('blur', () => setTimeout(close, 120));
  input.addEventListener('focus', () => { if (input.value.trim().length >= 2 && items.length) paint(); });

  document.addEventListener('keydown', e => {
    if (e.key === '/' && !/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName)) {
      e.preventDefault();
      input.focus();
    }
  });
}

/* ==========================================================================
   Controls
   ========================================================================== */
function locate() {
  if (!navigator.geolocation) { toast(T('geoNo')); return; }
  const btn = $('#locate');
  btn.classList.add('busy');
  navigator.geolocation.getCurrentPosition(
    pos => {
      btn.classList.remove('busy');
      // Rounded to ~1 km: precise enough for weather, kinder to privacy.
      load({ name: '', mine: true, lat: +pos.coords.latitude.toFixed(2), lon: +pos.coords.longitude.toFixed(2) });
    },
    err => {
      btn.classList.remove('busy');
      toast(err.code === 1 ? T('geoDenied') : T('geoFail'));
    },
    { timeout: 10000, maximumAge: 10 * 60 * 1000 },
  );
}

function bindControls() {
  $('#locate').addEventListener('click', locate);

  $('#units').addEventListener('click', () => {
    state.units = imperial() ? 'metric' : 'imperial';
    store.set('units', state.units);
    applyStatic();
    render();
  });

  $('#lang').addEventListener('click', () => {
    state.lang = state.lang === 'id' ? 'en' : 'id';
    store.set('lang', state.lang);
    applyStatic();
    render();
  });

  $('#theme').addEventListener('click', () => {
    const order = ['auto', 'light', 'dark'];
    state.theme = order[(order.indexOf(state.theme) + 1) % order.length];
    store.set('theme', state.theme);
    applyTheme();
    toast($('#theme').title);
  });

  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
    if (state.theme === 'auto') applyTheme();
  });

  document.addEventListener('click', e => {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    const act = b.dataset.act;
    if (act === 'refresh') {
      b.classList.add('busy');
      load(state.place, { silent: true }).finally(() => b.classList.remove('busy'));
    } else if (act === 'share') share();
    else if (act === 'fav') toggleFav();
    else if (act === 'retry') load(state.place);
    else if (act === 'aq') {
      state.aqScale = b.dataset.v;
      store.set('aqScale', state.aqScale);
      renderAir();
    } else if (act === 'goFav') {
      const f = state.favs[+b.dataset.i];
      if (f) load(f);
    } else if (act === 'rmFav') {
      state.favs.splice(+b.dataset.i, 1);
      store.set('favs', state.favs);
      renderFavs();
      if (state.wx) renderHero();
    }
  });
}

/* Keep the clock, sun position and data fresh. */
function tick() {
  if (!state.wx || document.hidden) return;
  const eb = $('#eyebrow');
  if (eb) eb.textContent = eyebrowText();
  renderSun();
  if (Date.now() - state.at > REFRESH_MS) load(state.place, { silent: true });
}

/* ==========================================================================
   Boot
   ========================================================================== */
function init() {
  applyStatic();
  bindSearch();
  bindControls();
  load(placeFromURL() || store.get('place', null) || DEFAULT_PLACE);
  setInterval(tick, 30 * 1000);
  document.addEventListener('visibilitychange', tick);

  const isLocal = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
  if ('serviceWorker' in navigator && !isLocal) navigator.serviceWorker.register('sw.js').catch(() => {});
}

init();
