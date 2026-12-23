<?php
// Central settings. Change the database credentials here if your MySQL setup is different
// (XAMPP default: user "root", empty password).
return [
    'db' => [
        'host'    => '127.0.0.1',
        'port'    => 3306,
        'name'    => 'weather_outfit',   // must match database/schema.sql
        'user'    => 'root',
        'pass'    => '',
        'charset' => 'utf8mb4',
    ],
    'history_limit' => 8,          // recent searches shown to the visitor
    // [max requests, per seconds] for each visitor. Typing suggestions get their own, larger budget.
    'rate_limit'    => ['weather' => [30, 60], 'suggest' => [90, 60]],
    'http_timeout'  => 6,          // seconds to wait for the weather service (per attempt)

    // Open-Meteo: free, no API key needed (https://open-meteo.com)
    'geocoding_url' => 'https://geocoding-api.open-meteo.com/v1/search',
    'geocoding_get_url' => 'https://geocoding-api.open-meteo.com/v1/get',   // one place by its id
    'forecast_url'  => 'https://api.open-meteo.com/v1/forecast',
];
