<?php
/**
 * Database access (PDO + prepared statements) for the "recent searches" feature.
 * Every query is scoped to the current visitor, so nobody can see or delete another person's history.
 */
declare(strict_types=1);

function pdo_connect(bool $withDatabase): PDO
{
    $c   = config('db');
    $dsn = "mysql:host={$c['host']};port={$c['port']};charset={$c['charset']}"
         . ($withDatabase ? ";dbname={$c['name']}" : '');

    return new PDO($dsn, $c['user'], $c['pass'], [
        PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES   => false,   // real prepared statements
    ]);
}

/** Run database/schema.sql (creates the database and the table when they are missing). */
function install_schema(): void
{
    $sql = file_get_contents(__DIR__ . '/../database/schema.sql');
    $sql = preg_replace('/^\s*--.*$/m', '', $sql);          // drop comment lines
    $pdo = pdo_connect(false);
    foreach (array_filter(array_map('trim', explode(';', $sql))) as $statement) {
        $pdo->exec($statement);
    }
}

/** The shared connection. Creates the database/table on first use so setup is one step. */
function db(): PDO
{
    static $pdo = null;
    if ($pdo) {
        return $pdo;
    }
    try {
        $pdo = pdo_connect(true);
    } catch (PDOException $e) {
        if ((int) $e->getCode() !== 1049) {                  // 1049 = unknown database
            throw $e;
        }
        install_schema();
        $pdo = pdo_connect(true);
    }
    if (!$pdo->query("SHOW TABLES LIKE 'searches'")->fetchColumn()) {
        install_schema();
    }
    return $pdo;
}

/** Remember a search. Searching the same place again just moves it to the top. */
function save_search(array $place, float $tempC, string $condition): void
{
    $sql = 'INSERT INTO searches
                (visitor_hash, city, region, country, latitude, longitude, temperature_c, condition_label)
            VALUES (:h, :city, :region, :country, :lat, :lon, :temp, :cond)
            ON DUPLICATE KEY UPDATE
                city = :city2, region = :region2, country = :country2,
                temperature_c = :temp2, condition_label = :cond2, searched_at = CURRENT_TIMESTAMP';
    db()->prepare($sql)->execute([
        'h' => visitor_hash(), 'city' => $place['name'], 'region' => $place['region'],
        'country' => $place['country'], 'lat' => $place['latitude'], 'lon' => $place['longitude'],
        'temp' => $tempC, 'cond' => $condition,
        'city2' => $place['name'], 'region2' => $place['region'], 'country2' => $place['country'],
        'temp2' => $tempC, 'cond2' => $condition,
    ]);
}

/** The visitor's most recent searches, newest first. */
function recent_searches(): array
{
    $stmt = db()->prepare(
        'SELECT id, city, region, country, temperature_c, condition_label,
                UNIX_TIMESTAMP(searched_at) AS searched_at
           FROM searches
          WHERE visitor_hash = :h
          ORDER BY searched_at DESC, id DESC
          LIMIT :n'
    );
    $stmt->bindValue(':h', visitor_hash());
    $stmt->bindValue(':n', (int) config('history_limit'), PDO::PARAM_INT);
    $stmt->execute();

    return array_map(static fn(array $r): array => [
        'id'              => (int) $r['id'],
        'city'            => $r['city'],
        'region'          => $r['region'],
        'country'         => $r['country'],
        'temperature_c'   => (float) $r['temperature_c'],
        'condition_label' => $r['condition_label'],
        'searched_at'     => (int) $r['searched_at'],
    ], $stmt->fetchAll());
}

/** One saved search of this visitor (used to repeat a search exactly), or null. */
function find_search(int $id): ?array
{
    $stmt = db()->prepare(
        'SELECT city AS name, region, country, latitude, longitude
           FROM searches WHERE id = :id AND visitor_hash = :h'
    );
    $stmt->execute(['id' => $id, 'h' => visitor_hash()]);
    $row = $stmt->fetch();
    return $row ? ['name' => $row['name'], 'region' => $row['region'], 'country' => $row['country'],
                   'latitude' => (float) $row['latitude'], 'longitude' => (float) $row['longitude']] : null;
}

function delete_search(int $id): bool
{
    $stmt = db()->prepare('DELETE FROM searches WHERE id = :id AND visitor_hash = :h');
    $stmt->execute(['id' => $id, 'h' => visitor_hash()]);
    return $stmt->rowCount() > 0;
}

function clear_searches(): int
{
    $stmt = db()->prepare('DELETE FROM searches WHERE visitor_hash = :h');
    $stmt->execute(['h' => visitor_hash()]);
    return $stmt->rowCount();
}
