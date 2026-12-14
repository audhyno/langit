// WMO weather codes → icon, sky palette and description, plus the icon set.

// [icon, sky group, Indonesian, English]
const CODES = {
  0:  ['clear',   'clear',  'Cerah',                         'Clear sky'],
  1:  ['clear',   'clear',  'Cerah',                         'Mainly clear'],
  2:  ['partly',  'partly', 'Berawan sebagian',              'Partly cloudy'],
  3:  ['cloudy',  'cloudy', 'Mendung',                       'Overcast'],
  45: ['fog',     'fog',    'Berkabut',                      'Fog'],
  48: ['fog',     'fog',    'Kabut beku',                    'Freezing fog'],
  51: ['drizzle', 'rain',   'Gerimis ringan',                'Light drizzle'],
  53: ['drizzle', 'rain',   'Gerimis',                       'Drizzle'],
  55: ['drizzle', 'rain',   'Gerimis lebat',                 'Dense drizzle'],
  56: ['drizzle', 'rain',   'Gerimis beku ringan',           'Light freezing drizzle'],
  57: ['drizzle', 'rain',   'Gerimis beku',                  'Freezing drizzle'],
  61: ['rain',    'rain',   'Hujan ringan',                  'Light rain'],
  63: ['rain',    'rain',   'Hujan sedang',                  'Moderate rain'],
  65: ['rain',    'rain',   'Hujan lebat',                   'Heavy rain'],
  66: ['rain',    'rain',   'Hujan beku ringan',             'Light freezing rain'],
  67: ['rain',    'rain',   'Hujan beku lebat',              'Heavy freezing rain'],
  71: ['snow',    'snow',   'Salju ringan',                  'Light snow'],
  73: ['snow',    'snow',   'Salju sedang',                  'Moderate snow'],
  75: ['snow',    'snow',   'Salju lebat',                   'Heavy snow'],
  77: ['snow',    'snow',   'Butiran salju',                 'Snow grains'],
  80: ['rain',    'rain',   'Hujan lokal ringan',            'Light showers'],
  81: ['rain',    'rain',   'Hujan lokal',                   'Rain showers'],
  82: ['rain',    'storm',  'Hujan lokal sangat deras',      'Violent showers'],
  85: ['snow',    'snow',   'Hujan salju ringan',            'Light snow showers'],
  86: ['snow',    'snow',   'Hujan salju lebat',             'Heavy snow showers'],
  95: ['thunder', 'storm',  'Badai petir',                   'Thunderstorm'],
  96: ['thunder', 'storm',  'Badai petir & hujan es ringan', 'Thunderstorm, light hail'],
  99: ['thunder', 'storm',  'Badai petir & hujan es lebat',  'Thunderstorm, heavy hail'],
};

const wmo = code => CODES[code] || CODES[3];

/* ---------- Icon set (64×64) ---------- */
const SUN = '#FFB938';
const MOON = '#F3E5BF';
const CLOUD = 'M19 48h28a11 11 0 0 0 1.5-21.9A15 15 0 0 0 19.6 29.4 9.4 9.4 0 0 0 19 48z';

function sun(cx = 32, cy = 32, r = 10.5) {
  let rays = '';
  for (let k = 0; k < 8; k++) {
    const a = (k * Math.PI) / 4, c = Math.cos(a), s = Math.sin(a);
    rays += `<line x1="${(cx + c * (r + 5)).toFixed(1)}" y1="${(cy + s * (r + 5)).toFixed(1)}" x2="${(cx + c * (r + 10)).toFixed(1)}" y2="${(cy + s * (r + 10)).toFixed(1)}"/>`;
  }
  return `<g class="wi-sun"><g stroke="${SUN}" stroke-width="3.2" stroke-linecap="round">${rays}</g><circle cx="${cx}" cy="${cy}" r="${r}" fill="${SUN}"/></g>`;
}
const moon = (tf = '') => `<path transform="${tf}" d="M42 12A20 20 0 1 0 52 44 16 16 0 0 1 42 12z" fill="${MOON}"/>`;
const cloud = (fill = '#fff', tf = '') =>
  `<path d="${CLOUD}" transform="${tf}" fill="${fill}" stroke="rgba(20,35,60,.10)" stroke-width="1.2"/>`;

const ICONS = {
  'clear-day': sun(32, 32, 11),
  'clear-night': moon('translate(-4 1)'),
  'partly-day': `<g transform="translate(-6 -8) scale(.78)">${sun()}</g>${cloud('#fff', 'translate(4 6)')}`,
  'partly-night': `<g transform="translate(-4 -6) scale(.66)">${moon()}</g>${cloud('#fff', 'translate(4 6)')}`,
  cloudy: `${cloud('#C7D2E0', 'translate(-8 -8) scale(.9)')}${cloud('#fff', 'translate(4 5)')}`,
  fog: `${cloud('#E3E8EF', 'translate(0 -8)')}<g stroke="#9AA7B8" stroke-width="3.2" stroke-linecap="round"><line x1="14" y1="49" x2="44" y2="49"/><line x1="22" y1="56" x2="52" y2="56"/></g>`,
  drizzle: `${cloud('#fff', 'translate(0 -8)')}<g fill="#4BA3FF"><circle cx="24" cy="49" r="2.3"/><circle cx="34" cy="55" r="2.3"/><circle cx="44" cy="49" r="2.3"/></g>`,
  rain: `${cloud('#fff', 'translate(0 -8)')}<g stroke="#4BA3FF" stroke-width="3.2" stroke-linecap="round"><line x1="25" y1="45" x2="21" y2="55"/><line x1="35" y1="45" x2="31" y2="58"/><line x1="45" y1="45" x2="41" y2="55"/></g>`,
  snow: `${cloud('#fff', 'translate(0 -8)')}<g fill="#8FC2FF"><circle cx="23" cy="49" r="2.8"/><circle cx="34" cy="56" r="2.8"/><circle cx="45" cy="49" r="2.8"/></g>`,
  thunder: `${cloud('#8E95AB', 'translate(0 -8)')}<path d="M35 38 26 52h7l-4 11 13-16h-7l4-9z" fill="#FFC83D"/>`,
};

function iconKey(code, isDay) {
  const i = wmo(code)[0];
  return i === 'clear' || i === 'partly' ? `${i}-${isDay ? 'day' : 'night'}` : i;
}

export const iconInner = (code, isDay) => ICONS[iconKey(code, isDay)];
export const icon = (code, isDay, cls = '') =>
  `<svg class="wi ${cls}" viewBox="0 0 64 64" aria-hidden="true">${iconInner(code, isDay)}</svg>`;
export const describe = (code, lang) => wmo(code)[lang === 'id' ? 2 : 3];
export const skyClass = (code, isDay) => `sky-${wmo(code)[1]}-${isDay ? 'day' : 'night'}`;

/** Background particle effect for the current conditions. */
export function fxType(code, isDay) {
  const s = wmo(code)[1];
  if (s === 'rain' || s === 'storm') return 'rain';
  if (s === 'snow') return 'snow';
  if (!isDay && (s === 'clear' || s === 'partly')) return 'stars';
  return '';
}
