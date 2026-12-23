<?php
/**
 * Finding places: validating what the visitor typed and asking Open-Meteo's geocoding service.
 * Shared by api/weather.php (search) and api/suggest.php (type-ahead suggestions).
 */
declare(strict_types=1);

/**
 * A cleaned-up city query, or null when it is not acceptable.
 * Letters (any language), spaces and . ' , - only; $min..$max characters.
 */
function clean_query(string $raw, int $min = 2, int $max = 100): ?string
{
    $q   = trim($raw);
    $len = mb_strlen($q);
    if ($len < $min || $len > $max) {
        return null;
    }
    return preg_match("/^[\\p{L}\\p{M}][\\p{L}\\p{M}\\s.'’,-]*$/u", $q) ? $q : null;
}

/** One geocoding hit -> the place array used everywhere else. */
function place_from_hit(array $hit, string $fallbackName = ''): ?array
{
    if (!isset($hit['latitude'], $hit['longitude'])) {
        return null;
    }
    return [
        'name'      => (string) ($hit['name'] ?? $fallbackName),
        'region'    => isset($hit['admin1']) ? (string) $hit['admin1'] : null,
        'country'   => (string) ($hit['country'] ?? ''),
        'latitude'  => round((float) $hit['latitude'], 5),
        'longitude' => round((float) $hit['longitude'], 5),
    ];
}

/** The best match for a city name, or null. */
function geocode(string $city): ?array
{
    return geocode_search($city, 1)[0] ?? null;
}

/**
 * Up to $count matches for a name, best first. Each has an "id" the page can use to ask for
 * exactly that place later (several cities share a name: Springfield, Cairo, ...).
 */
function geocode_search(string $name, int $count): array
{
    $url = config('geocoding_url') . '?' . http_build_query(
        ['name' => $name, 'count' => $count, 'language' => 'en', 'format' => 'json']
    );
    $places = [];
    foreach (http_get_json($url)['results'] ?? [] as $hit) {
        $place = is_array($hit) ? place_from_hit($hit, $name) : null;
        if ($place && isset($hit['id'])) {
            $places[] = $place + ['id' => (int) $hit['id']];
        }
    }
    return $places;
}

/** A place by its geocoding id (what the suggestion list sends), or null. */
function geocode_by_id(int $id): ?array
{
    try {
        $hit = http_get_json(config('geocoding_get_url') . '?' . http_build_query(['id' => $id, 'language' => 'en']));
    } catch (RuntimeException $e) {
        if (in_array($e->getCode(), [400, 404], true)) {   // Open-Meteo answers 400 for an unknown id
            return null;
        }
        throw $e;
    }
    return place_from_hit($hit);
}
