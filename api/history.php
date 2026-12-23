<?php
/**
 * The visitor's search history (stored in MySQL).
 *
 *   GET    api/history.php            list recent searches
 *   DELETE api/history.php?id=12      remove one search
 *   DELETE api/history.php            clear the whole history
 *
 * DELETE requests must carry the header "X-Requested-With: fetch" (the page adds it).
 */
declare(strict_types=1);

require __DIR__ . '/../includes/bootstrap.php';
require __DIR__ . '/../includes/db.php';

init_request(['GET', 'DELETE'], stateChanging: $_SERVER['REQUEST_METHOD'] === 'DELETE');

try {
    if ($_SERVER['REQUEST_METHOD'] === 'GET') {
        json_out(200, ['history' => recent_searches()]);
    }

    if (isset($_GET['id'])) {
        $id = filter_var($_GET['id'], FILTER_VALIDATE_INT);
        if (!$id || !delete_search($id)) {
            fail(404, 'That search was not found.');
        }
    } else {
        clear_searches();
    }
    json_out(200, ['history' => recent_searches()]);
} catch (PDOException $e) {
    error_log('[weather-outfit] history: ' . $e->getMessage());
    fail(503, 'The search history is unavailable right now.');
}
