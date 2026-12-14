// Open-Meteo clients. Free, no API key: https://open-meteo.com/
const FORECAST = 'https://api.open-meteo.com/v1/forecast';
const AIR = 'https://air-quality-api.open-meteo.com/v1/air-quality';
const GEO = 'https://geocoding-api.open-meteo.com/v1/search';

const CURRENT = [
  'temperature_2m', 'relative_humidity_2m', 'apparent_temperature', 'is_day', 'precipitation',
  'weather_code', 'cloud_cover', 'pressure_msl', 'wind_speed_10m', 'wind_direction_10m', 'wind_gusts_10m',
].join(',');
const HOURLY = [
  'temperature_2m', 'precipitation_probability', 'weather_code', 'is_day', 'uv_index', 'visibility', 'dew_point_2m',
].join(',');
const DAILY = [
  'weather_code', 'temperature_2m_max', 'temperature_2m_min', 'sunrise', 'sunset', 'daylight_duration',
  'uv_index_max', 'precipitation_sum', 'precipitation_probability_max', 'wind_speed_10m_max',
].join(',');

async function get(base, params, signal) {
  const res = await fetch(`${base}?${new URLSearchParams(params)}`, { signal });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || body.error) throw new Error(body.reason || `HTTP ${res.status}`);
  return body;
}

export function forecast(lat, lon) {
  return get(FORECAST, {
    latitude: lat, longitude: lon,
    current: CURRENT, hourly: HOURLY, daily: DAILY,
    timezone: 'auto', forecast_days: 7,
  });
}

export function air(lat, lon) {
  return get(AIR, {
    latitude: lat, longitude: lon,
    current: 'us_aqi,european_aqi,pm10,pm2_5,carbon_monoxide,nitrogen_dioxide,sulphur_dioxide,ozone',
    hourly: 'us_aqi,european_aqi',
    timezone: 'auto', forecast_days: 2,
  });
}

export async function search(name, lang, signal) {
  const r = await get(GEO, { name, count: 7, language: lang, format: 'json' }, signal);
  return (r.results || []).map(p => ({
    name: p.name,
    admin1: p.admin1 || '',
    country: p.country || '',
    cc: p.country_code || '',
    lat: +p.latitude.toFixed(4),
    lon: +p.longitude.toFixed(4),
  }));
}

/** Current temperature and condition for several places in one request. */
export async function currentMany(places) {
  const r = await get(FORECAST, {
    latitude: places.map(p => p.lat).join(','),
    longitude: places.map(p => p.lon).join(','),
    current: 'temperature_2m,weather_code,is_day',
    timezone: 'auto',
  });
  return Array.isArray(r) ? r : [r];
}
