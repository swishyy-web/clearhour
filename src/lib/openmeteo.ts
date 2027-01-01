/** Keyless Open-Meteo clients. Everything runs in the visitor's browser. */
import riyadhSample from "@/data/riyadh-2026-07-20.json";

export interface Place {
  name: string;
  region: string;
  country: string;
  countryCode: string;
  latitude: number;
  longitude: number;
}

export interface HourRecord {
  /** Local time at the place, "YYYY-MM-DDTHH:00". */
  time: string;
  pm25: number;
  pm10: number | null;
  ozone: number | null;
  /** US AQI sub-indices calculated by Open-Meteo. */
  aqiPm10: number | null;
  aqiOzone: number | null;
  tempC: number;
  humidity: number;
  /** Wind at 10 m in km/h. Only used for wind chill, so an hour without it still counts. */
  windKmh?: number | null;
}

export interface Conditions {
  place: Place;
  mode: "live" | "replay" | "sample";
  /** Local hour at the place when loaded; null when replaying a past day. */
  nowIso: string | null;
  /** IANA time zone of the place, for calendar files. */
  timeZone?: string;
  hours: HourRecord[];
}

const GEO = "https://geocoding-api.open-meteo.com/v1/search";
const AIR = "https://air-quality-api.open-meteo.com/v1/air-quality";
const WEATHER = "https://api.open-meteo.com/v1/forecast";
const ARCHIVE = "https://archive-api.open-meteo.com/v1/archive";

const AIR_FIELDS = "pm2_5,pm10,ozone,us_aqi_pm10,us_aqi_ozone";
const WEATHER_FIELDS = "temperature_2m,relative_humidity_2m,wind_speed_10m";

/** CAMS global air quality starts in August 2022. */
export const REPLAY_MIN = "2022-09-01";

async function getJson(url: string, signal?: AbortSignal): Promise<unknown> {
  const timeout = AbortSignal.timeout(15000);
  const response = await fetch(url, {
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
  });
  if (!response.ok) {
    throw new Error(
      response.status === 429
        ? "The free data service is busy. Wait a minute and try again."
        : `The data service answered with an error (${response.status}).`,
    );
  }
  return response.json();
}

interface GeoResult {
  name: string;
  latitude: number;
  longitude: number;
  country?: string;
  country_code?: string;
  admin1?: string;
}

export async function searchPlaces(
  query: string,
  signal?: AbortSignal,
): Promise<Place[]> {
  const params = new URLSearchParams({ name: query, count: "6", language: "en" });
  const data = (await getJson(`${GEO}?${params}`, signal)) as {
    results?: GeoResult[];
  };
  return (data.results ?? []).map((r) => ({
    name: r.name,
    region: r.admin1 ?? "",
    country: r.country ?? "",
    countryCode: r.country_code ?? "",
    latitude: r.latitude,
    longitude: r.longitude,
  }));
}

type Series = (number | null)[];
export interface HourlyResponse {
  utc_offset_seconds: number;
  timezone?: string;
  hourly: { time: string[] } & Record<string, Series | string[]>;
}

const numberAt = (series: Series | string[] | undefined, i: number) => {
  const value = series?.[i];
  return typeof value === "number" && Number.isFinite(value) ? value : null;
};

/** Join air and weather by timestamp and drop hours missing a needed value. */
export function mergeHours(
  air: HourlyResponse,
  weather: HourlyResponse,
): HourRecord[] {
  const weatherIndex = new Map(weather.hourly.time.map((t, i) => [t, i]));
  const hours: HourRecord[] = [];
  air.hourly.time.forEach((time, i) => {
    const w = weatherIndex.get(time);
    if (w === undefined) return;
    const pm25 = numberAt(air.hourly.pm2_5, i);
    const tempC = numberAt(weather.hourly.temperature_2m, w);
    const humidity = numberAt(weather.hourly.relative_humidity_2m, w);
    if (pm25 === null || tempC === null || humidity === null) return;
    hours.push({
      time,
      pm25,
      pm10: numberAt(air.hourly.pm10, i),
      ozone: numberAt(air.hourly.ozone, i),
      aqiPm10: numberAt(air.hourly.us_aqi_pm10, i),
      aqiOzone: numberAt(air.hourly.us_aqi_ozone, i),
      tempC,
      humidity,
      windKmh: numberAt(weather.hourly.wind_speed_10m, w),
    });
  });
  return hours;
}

export function localHourIso(nowMs: number, utcOffsetSeconds: number): string {
  return `${new Date(nowMs + utcOffsetSeconds * 1000).toISOString().slice(0, 13)}:00`;
}

/** Repeat views within 20 minutes reuse the answer, to respect the free API. */
const cache = new Map<string, { at: number; data: Conditions }>();
const CACHE_MS = 20 * 60 * 1000;

export const RIYADH: Place = {
  name: "Riyadh",
  region: "Riyadh Region",
  country: "Saudi Arabia",
  countryCode: "SA",
  latitude: 24.68773,
  longitude: 46.72185,
};

/** Real Open-Meteo data saved on 30 Dec 2026, used only if the API is down. */
export function savedSample(): Conditions {
  return { place: RIYADH, mode: "sample", nowIso: null, hours: riyadhSample };
}

/** The air forecast covers four full days everywhere we checked; the fifth is cut short. */
export const FORECAST_DAYS = 4;

/** Live four-day forecast, or a past day when replayDate is given. */
export async function loadConditions(
  place: Place,
  replayDate: string | null,
  signal?: AbortSignal,
): Promise<Conditions> {
  const cacheKey = `${place.latitude},${place.longitude},${replayDate ?? "live"}`;
  const cached = cache.get(cacheKey);
  if (cached && Date.now() - cached.at < CACHE_MS) return cached.data;

  const base = {
    latitude: String(place.latitude),
    longitude: String(place.longitude),
    timezone: "auto",
  };
  const range: Record<string, string> = replayDate
    ? { start_date: replayDate, end_date: replayDate }
    : { forecast_days: String(FORECAST_DAYS) };

  const airParams = new URLSearchParams({ ...base, ...range, hourly: AIR_FIELDS });
  const weatherParams = new URLSearchParams({
    ...base,
    ...range,
    hourly: WEATHER_FIELDS,
  });
  const [air, weather] = (await Promise.all([
    getJson(`${AIR}?${airParams}`, signal),
    getJson(`${replayDate ? ARCHIVE : WEATHER}?${weatherParams}`, signal),
  ])) as [HourlyResponse, HourlyResponse];

  const hours = mergeHours(air, weather);
  if (hours.length < 12) {
    throw new Error("There is not enough air data for this place and day.");
  }
  const data: Conditions = {
    place,
    mode: replayDate ? "replay" : "live",
    nowIso: replayDate
      ? null
      : localHourIso(Date.now(), weather.utc_offset_seconds),
    timeZone: weather.timezone,
    hours,
  };
  cache.set(cacheKey, { at: Date.now(), data });
  return data;
}
