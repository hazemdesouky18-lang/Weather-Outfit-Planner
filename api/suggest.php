<?php
/**
 * City suggestions while the visitor types.
 *
 *   GET api/suggest.php?q=spring  ->  { "suggestions": [ { id, name, region, country }, ... ] }
 *
 * A query that is too short or contains odd characters simply gives an empty list (not an error),
 * because the page calls this on every pause in typing. The "id" lets the page then ask for
 * exactly that place with api/weather.php?place_id=...
 */
declare(strict_types=1);

require __DIR__ . '/../includes/bootstrap.php';
require __DIR__ . '/../includes/http.php';
require __DIR__ . '/../includes/places.php';

init_request(['GET'], limit: true, bucket: 'suggest');

$q = clean_query((string) ($_GET['q'] ?? ''), min: 2, max: 60);
if ($q === null) {
    json_out(200, ['suggestions' => []]);
}

try {
    $suggestions = array_map(
        static fn(array $p): array => [
            'id'      => $p['id'],
            'name'    => $p['name'],
            'region'  => $p['region'],
            'country' => $p['country'],
        ],
        geocode_search($q, 6)
    );
} catch (RuntimeException $e) {
    error_log('[weather-outfit] suggest: ' . $e->getMessage());
    json_out(200, ['suggestions' => []]);     // suggestions are a nicety; never show an error for them
}

json_out(200, ['suggestions' => $suggestions]);
