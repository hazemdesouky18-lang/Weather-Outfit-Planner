-- Weather Outfit Planner: database schema.
-- Import this file in phpMyAdmin, or do nothing: the app creates it automatically on first use.

CREATE DATABASE IF NOT EXISTS weather_outfit
    CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

USE weather_outfit;

-- One row per place a visitor searched for. Searching the same place again
-- updates the row (UNIQUE KEY below) instead of adding a duplicate.
CREATE TABLE IF NOT EXISTS searches (
    id              INT UNSIGNED  NOT NULL AUTO_INCREMENT,
    visitor_hash    CHAR(64)      NOT NULL,                 -- SHA-256 of the visitor's session id
    city            VARCHAR(100)  NOT NULL,
    region          VARCHAR(100)  NULL,
    country         VARCHAR(100)  NOT NULL DEFAULT '',
    latitude        DECIMAL(8,5)  NOT NULL,
    longitude       DECIMAL(8,5)  NOT NULL,
    temperature_c   DECIMAL(4,1)  NOT NULL,                 -- temperature at the time of the search
    condition_label VARCHAR(60)   NOT NULL,                 -- e.g. "Light rain"
    searched_at     TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_visitor_place (visitor_hash, latitude, longitude),
    KEY idx_visitor_time (visitor_hash, searched_at)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci;
