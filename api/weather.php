<?php
/**
 * Weather proxy.
 *
 *   GET api/weather.php?city=Cairo            search by city name (best match)
 *   GET api/weather.php?place_id=360630       one exact place chosen from the suggestions
 *   GET api/weather.php?lat=30.04&lon=31.23   the visitor's own location ("Use my location")
 *   GET api/weather.php?history_id=12         repeat one of this visitor's earlier searches
 *
 * The browser never talks to the weather service directly: this script validates the input,
 * calls Open-Meteo, trims the answer down to what the page needs, saves the search in MySQL
 * and returns everything as JSON.
 */
declare(strict_types=1);

require __DIR__ . '/../includes/bootstrap.php';
require __DIR__ . '/../includes/db.php';
require __DIR__ . '/../includes/http.php';
require __DIR__ . '/../includes/weather_codes.php';
require __DIR__ . '/../includes/places.php';

init_request(['GET'], limit: true);

/** Number from a decoded JSON array, or null when it is missing. */
function num(array $data, string $key): ?float
{
    return isset($data[$key]) && is_numeric($data[$key]) ? (float) $data[$key] : null;
}

const SERVICE_DOWN = 'The weather service is not reachable right now. Please try again in a moment.';

// ---------------------------------------------------------------- 1. which place?
try {
    if (isset($_GET['history_id'])) {
        $id    = filter_var($_GET['history_id'], FILTER_VALIDATE_INT);
        $place = $id ? find_search($id) : null;
        $place ?: fail(404, 'That search is no longer in your history.');

    } elseif (isset($_GET['place_id'])) {
        $id    = filter_var($_GET['place_id'], FILTER_VALIDATE_INT, ['options' => ['min_range' => 1, 'max_range' => 2147483647]]);
        $id ?: fail(422, 'That place is not valid.');
        $place = geocode_by_id($id);
        $place ?: fail(404, 'We could not find that place.');
        $place['id'] = $id;

    } elseif (isset($_GET['lat'], $_GET['lon'])) {
        $lat = filter_var($_GET['lat'], FILTER_VALIDATE_FLOAT);
        $lon = filter_var($_GET['lon'], FILTER_VALIDATE_FLOAT);
        if ($lat === false || $lon === false || abs($lat) > 90 || abs($lon) > 180) {
            fail(422, 'That location is not valid.');
        }
        // Rounded to 2 decimals (about 1 km): enough for the weather, and the exact spot is never stored.
        $place = ['name' => 'Your location', 'region' => null, 'country' => '',
                  'latitude' => round($lat, 2), 'longitude' => round($lon, 2)];

    } else {
        $city = clean_query((string) ($_GET['city'] ?? ''));
        if ($city === null) {
            fail(422, 'Please enter a city name (2 to 100 letters; spaces, apostrophes, commas, dots and hyphens are allowed).');
        }
        $place = geocode($city);
        $place ?: fail(404, "We couldn't find \"$city\". Check the spelling or try a larger nearby city.");
    }
} catch (RuntimeException $e) {
    error_log('[weather-outfit] geocoding: ' . $e->getMessage());
    fail(502, SERVICE_DOWN);
}

// ---------------------------------------------------------------- 2. the forecast
try {
    $raw = http_get_json(config('forecast_url') . '?' . http_build_query([
        'latitude'      => $place['latitude'],
        'longitude'     => $place['longitude'],
        'current'       => 'temperature_2m,apparent_temperature,relative_humidity_2m,is_day,precipitation,weather_code,wind_speed_10m',
        'hourly'        => 'temperature_2m,weather_code,precipitation_probability,is_day',
        'daily'         => 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,uv_index_max',
        'timezone'      => 'auto',
        'forecast_days' => 5,
        'forecast_hours' => 24,
    ]));
} catch (RuntimeException $e) {
    error_log('[weather-outfit] forecast: ' . $e->getMessage());
    fail(502, SERVICE_DOWN);
}

$cur = $raw['current'] ?? null;
if (!is_array($cur) || num($cur, 'temperature_2m') === null || !isset($cur['weather_code'])) {
    error_log('[weather-outfit] unexpected forecast shape');
    fail(502, 'The weather service sent an answer we could not understand.');
}

[$label, $kind] = describe_weather((int) $cur['weather_code']);

$current = [
    'temperature'      => num($cur, 'temperature_2m'),
    'feels_like'       => num($cur, 'apparent_temperature') ?? num($cur, 'temperature_2m'),
    'humidity'         => num($cur, 'relative_humidity_2m'),
    'wind_kmh'         => num($cur, 'wind_speed_10m') ?? 0.0,
    'precipitation_mm' => num($cur, 'precipitation') ?? 0.0,
    'is_day'           => (int) ($cur['is_day'] ?? 1) === 1,
    'label'            => $label,
    'kind'             => $kind,
];

$daily = [];
$d     = $raw['daily'] ?? [];
foreach (($d['time'] ?? []) as $i => $date) {
    [$dayLabel, $dayKind] = describe_weather((int) ($d['weather_code'][$i] ?? 0));
    $daily[] = [
        'date'        => (string) $date,
        'label'       => $dayLabel,
        'kind'        => $dayKind,
        'temp_max'    => isset($d['temperature_2m_max'][$i]) ? (float) $d['temperature_2m_max'][$i] : null,
        'temp_min'    => isset($d['temperature_2m_min'][$i]) ? (float) $d['temperature_2m_min'][$i] : null,
        'rain_chance' => isset($d['precipitation_probability_max'][$i]) ? (float) $d['precipitation_probability_max'][$i] : null,
        'uv_max'      => isset($d['uv_index_max'][$i]) ? (float) $d['uv_index_max'][$i] : null,
    ];
}

// The next 24 hours, one entry every 3 hours (the first entry is the current hour).
$hourly = [];
$h      = $raw['hourly'] ?? [];
foreach (($h['time'] ?? []) as $i => $time) {
    if ($i % 3 !== 0 || !isset($h['temperature_2m'][$i])) {
        continue;
    }
    [$hourLabel, $hourKind] = describe_weather((int) ($h['weather_code'][$i] ?? 0));
    $hourly[] = [
        'time'        => (string) $time,                 // local time at the place: "2026-12-03T15:00"
        'temperature' => (float) $h['temperature_2m'][$i],
        'label'       => $hourLabel,
        'kind'        => $hourKind,
        'rain_chance' => isset($h['precipitation_probability'][$i]) ? (float) $h['precipitation_probability'][$i] : null,
        'is_day'      => (int) ($h['is_day'][$i] ?? 1) === 1,
    ];
}

// ---------------------------------------------------------------- 3. remember it
// Saving is best effort: if MySQL is down the visitor still gets their weather.
$history      = [];
$historyError = false;
try {
    save_search($place, $current['temperature'], $label);
    $history = recent_searches();
} catch (Throwable $e) {
    error_log('[weather-outfit] history: ' . $e->getMessage());
    $historyError = true;
}

json_out(200, [
    // "id" (when known) is the geocoding id: the page uses it for a link that always opens this exact place
    'location' => $place + ['timezone' => (string) ($raw['timezone'] ?? 'UTC')],
    'current'  => $current,
    'hourly'   => $hourly,
    'daily'    => $daily,
    'history'  => $history,
    'history_error' => $historyError,
]);
