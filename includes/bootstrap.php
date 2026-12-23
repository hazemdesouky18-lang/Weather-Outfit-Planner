<?php
/**
 * Shared set-up for every API endpoint: JSON headers, error handling, sessions,
 * request checks and small response helpers.
 */
declare(strict_types=1);

mb_internal_encoding('UTF-8');
ini_set('display_errors', '0');   // never leak PHP errors to the browser; they go to the error log
error_reporting(E_ALL);

/** Read a value from config.php, e.g. config('db')['host'] or config('history_limit'). */
function config(string $key): mixed
{
    static $config = null;
    $config ??= require __DIR__ . '/config.php';
    return $config[$key];
}

/** Send a JSON response and stop. */
function json_out(int $status, array $payload): never
{
    http_response_code($status);
    echo json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

/** Send a JSON error ({"error": "..."}) and stop. */
function fail(int $status, string $message): never
{
    json_out($status, ['error' => $message]);
}

set_exception_handler(function (Throwable $e): void {
    error_log('[weather-outfit] ' . get_class($e) . ': ' . $e->getMessage());
    fail(500, 'Something went wrong on the server. Please try again.');
});

/**
 * Call once at the top of every endpoint.
 *
 * @param string[] $methods       allowed HTTP methods
 * @param bool     $limit         apply the per-visitor rate limit (use for outbound API calls)
 * @param bool     $stateChanging require the X-Requested-With header (basic CSRF protection)
 * @param string   $bucket        which rate-limit budget to use (see 'rate_limit' in config.php)
 */
function init_request(array $methods, bool $limit = false, bool $stateChanging = false, string $bucket = 'weather'): void
{
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    header('X-Content-Type-Options: nosniff');

    if (!in_array($_SERVER['REQUEST_METHOD'], $methods, true)) {
        header('Allow: ' . implode(', ', $methods));
        fail(405, 'Method not allowed.');
    }
    if ($stateChanging && ($_SERVER['HTTP_X_REQUESTED_WITH'] ?? '') !== 'fetch') {
        fail(403, 'Missing request header.');
    }

    // One cookie per visitor; it is what ties the search history to a person.
    session_set_cookie_params([
        'lifetime' => 60 * 60 * 24 * 30,
        'path'     => '/',
        'httponly' => true,
        'samesite' => 'Lax',
    ]);
    session_start();

    if ($limit) {
        [$max, $window] = config('rate_limit')[$bucket];
        $key  = "hits_$bucket";
        $now  = time();
        $hits = array_values(array_filter($_SESSION[$key] ?? [], fn(int $t): bool => $t > $now - $window));
        if (count($hits) >= $max) {
            header('Retry-After: ' . $window);
            session_write_close();
            fail(429, 'Too many searches. Please wait a moment and try again.');
        }
        $hits[] = $now;
        $_SESSION[$key] = $hits;
    }

    // Release the session lock now so slow outbound requests do not block other calls.
    session_write_close();
}

/** Hash of the visitor's session id; the raw id is never stored in the database. */
function visitor_hash(): string
{
    return hash('sha256', session_id());
}
