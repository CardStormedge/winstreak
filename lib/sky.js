// Turn an Open-Meteo weather code into the sky WinStreak paints.
// Codes: https://open-meteo.com/en/docs (WMO weather interpretation codes)
export function skyKind(code, cloud = 0) {
  const c = Number(code);
  if ([95, 96, 99].includes(c)) return 'storm';
  if ((c >= 71 && c <= 77) || c === 85 || c === 86) return 'snow';
  if ((c >= 51 && c <= 67) || (c >= 80 && c <= 82)) return 'rain';
  if (c === 45 || c === 48) return 'fog';
  if (c === 3 || cloud >= 85) return 'cloudy';
  if (c === 1 || c === 2 || cloud >= 25) return 'partly';
  return 'clear';
}

const LABEL = {
  clear: 'Clear', partly: 'Partly cloudy', cloudy: 'Cloudy', fog: 'Foggy',
  rain: 'Rain', storm: 'Storms', snow: 'Snow',
};
export const skyLabel = (kind) => LABEL[kind] || 'Clear';

// Build the reply from Open-Meteo's "current" block.
export function skyReply(place, cur = {}) {
  const kind = skyKind(cur.weather_code, cur.cloud_cover);
  return {
    city: place.city || '',
    region: place.region || '',
    temp: cur.temperature_2m == null ? null : Math.round(cur.temperature_2m),
    kind,
    label: skyLabel(kind),
    isDay: cur.is_day == null ? null : cur.is_day === 1,
    cloud: cur.cloud_cover ?? null,
    wind: cur.wind_speed_10m == null ? null : Math.round(cur.wind_speed_10m),
  };
}
