<?php
/** Small cURL helper used by the weather proxy. */
declare(strict_types=1);

/**
 * GET a URL and decode the JSON answer.
 *
 * @throws RuntimeException when the service cannot be reached or answers badly
 */
function http_get_json(string $url): array
{
    // A free public API now and then drops a request, so a temporary failure
    // (timeout, connection error, HTTP 5xx) is tried one more time before giving up.
    for ($attempt = 1; ; $attempt++) {
        $ch = curl_init($url);
        curl_setopt_array($ch, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_TIMEOUT        => (int) config('http_timeout'),
            CURLOPT_CONNECTTIMEOUT => 4,
            CURLOPT_FOLLOWLOCATION => false,
            CURLOPT_PROTOCOLS      => CURLPROTO_HTTPS,    // only talk HTTPS
            CURLOPT_SSL_VERIFYPEER => true,
            CURLOPT_SSL_VERIFYHOST => 2,
            CURLOPT_USERAGENT      => 'WeatherOutfitPlanner/1.0 (university course project)',
            CURLOPT_HTTPHEADER     => ['Accept: application/json'],
        ]);

        $body   = curl_exec($ch);
        $status = (int) curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
        $temporary = $body === false || $status >= 500;

        if ($temporary && $attempt < 2) {
            continue;
        }
        if ($body === false) {
            throw new RuntimeException('Request failed: ' . curl_error($ch));
        }
        if ($status !== 200) {
            throw new RuntimeException("Weather service answered HTTP $status", $status);   // code = HTTP status
        }
        break;
    }
    try {
        $data = json_decode($body, true, 512, JSON_THROW_ON_ERROR);
    } catch (JsonException $e) {
        throw new RuntimeException('Weather service sent invalid JSON');
    }
    if (!is_array($data)) {
        throw new RuntimeException('Weather service sent an unexpected answer');
    }
    return $data;
}
