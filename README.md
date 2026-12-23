# Weather Outfit Planner

**CET214 Web Programming – Project 16**

A responsive weather information website that allows users to search for cities, view current weather conditions and a 5-day forecast, and receive smart suggestions on **what to wear, what to bring, and what to do** based on weather conditions.

Every search is saved in a MySQL database and displayed in a Recent Searches section.

## Features

| Area | What it does |
|---|---|
| Search | City search with client-side validation, quick-pick chips, and shareable links to exact locations (`?place=360630` or `?city=Cairo`). |
| Suggestions | Type-ahead city suggestions with debouncing, keyboard navigation, and screen-reader support. Selecting a suggestion opens the exact location. |
| My Location | Uses browser geolocation (HTTPS or localhost only). Coordinates are rounded to approximately 1 km and never stored exactly. |
| Weather | Displays current conditions, feels-like temperature, humidity, wind, rain chance, UV index, next 24 hours (every 3 hours), and a 5-day forecast. |
| Weather Icons | Dynamic SVG icons that change according to weather conditions and day/night. |
| Outfit Planner | Rule-based recommendations for what to Wear, Bring, and Do based on temperature, wind, rain, UV, and humidity. |
| Units | Switches instantly between °C and km/h or °F and mph without making another API request. Preferences are saved in `localStorage`. |
| PHP Proxy | The browser communicates with the PHP backend, which validates input and requests weather data from the external service. |
| Search History | Recent searches are stored in MySQL per visitor. Users can reopen, remove, or clear their search history. |
| Error Handling | Provides friendly messages for invalid input, unknown cities, service outages, network errors, and rate limits. |

## Technologies Used

### Front-End
- HTML5
- CSS3
- JavaScript (Fetch API, no JavaScript framework)
- Bootstrap 5.3
- Tailwind CSS

### Back-End
- PHP 8
- PDO
- cURL
- PHP Sessions

### Database
- MySQL / MariaDB

### External API
- Open-Meteo Geocoding API
- Open-Meteo Forecast API

Open-Meteo is free to use and does not require an API key.

## How to Run (XAMPP)

1. Install and open XAMPP.
2. Start Apache and MySQL from the XAMPP Control Panel.
3. Copy the project folder into:

   `C:\xampp\htdocs\weather-outfit-planner`

4. Open the following URL in your browser:

   `http://localhost/weather-outfit-planner/`

The database `weather_outfit` and its table are created automatically on the first search.

Alternatively, you can import `database/schema.sql` using phpMyAdmin.

If your MySQL username or password differs from the XAMPP defaults (`root` with an empty password), update the settings in `includes/config.php`.

An internet connection is required for weather data and external CSS resources loaded through CDNs.

## Project Structure

```text
weather-outfit-planner/
├── index.html
├── assets/
│   ├── css/
│   │   └── style.css
│   └── js/
│       ├── app.js
│       ├── outfit.js
│       └── icons.js
├── api/
│   ├── weather.php
│   ├── suggest.php
│   └── history.php
├── includes/
│   ├── config.php
│   ├── bootstrap.php
│   ├── db.php
│   ├── http.php
│   ├── places.php
│   └── weather_codes.php
├── database/
│   └── schema.sql
└── tests/
    ├── outfit.test.js
    ├── ui-checks.html
    └── render-preview.html
```

## API Endpoints

| Request | Description |
|---|---|
| `GET api/weather.php?city=Cairo` | Retrieves weather data for a city. |
| `GET api/weather.php?place_id=360630` | Retrieves weather data for an exact location. |
| `GET api/weather.php?lat=30.04&lon=31.23` | Retrieves weather data using coordinates. |
| `GET api/weather.php?history_id=12` | Retrieves weather data for a previous search. |
| `GET api/suggest.php?q=spr` | Returns up to 6 city suggestions. |
| `GET api/history.php` | Returns the visitor's recent search history. |
| `DELETE api/history.php?id=12` | Deletes one search record. |
| `DELETE api/history.php` | Clears the visitor's search history. |

API responses are returned in JSON format.

Errors use appropriate HTTP status codes, including:
- `403` – Forbidden
- `404` – Not Found
- `405` – Method Not Allowed
- `422` – Invalid Input
- `429` – Too Many Requests
- `500` – Internal Server Error
- `502` – External Weather Service Error

## Database

The application uses a MySQL table named `searches`.

Stored information includes:
- Visitor hash
- City
- Region
- Country
- Rounded latitude and longitude
- Temperature
- Weather condition
- Search timestamp

A unique key on `(visitor_hash, latitude, longitude)` prevents duplicate records for the same visitor and location.

Searching for the same location again moves the existing record to the top of the history.

## Security Features

Security was considered throughout the application:

- **SQL Injection Protection:** PDO prepared statements are used for database queries, with emulated prepares disabled.
- **XSS Protection:** Server-provided text is escaped before being inserted into the page.
- **Input Validation:** Client-side and server-side validation enforce the same city input rules.
- **Private Search History:** Each visitor's records are associated with a hash of their session ID.
- **CSRF Protection:** Delete requests require the `X-Requested-With: fetch` header.
- **Secure Session Cookies:** Session cookies use `HttpOnly` and `SameSite=Lax`.
- **Rate Limiting:** Weather searches are limited to 30 requests per minute per visitor, while suggestions have a separate limit of 90 requests per minute.
- **HTTPS Requests:** Outbound HTTP requests use HTTPS only, with timeouts and retry handling.
- **Error Handling:** PHP errors are logged instead of being displayed to users.
- **Directory Protection:** Sensitive application directories are protected through `.htaccess`.
- **Resilience:** Weather information remains available even if MySQL is temporarily unavailable, although search history becomes unavailable.

## Accessibility and Usability

The application includes:
- Visible labels for search inputs.
- Skip navigation link.
- ARIA live regions for status updates and results.
- Keyboard navigation and visible focus styles.
- Accessible weather icon labels.
- Support for `prefers-reduced-motion`.
- Responsive layouts for mobile, tablet, and desktop.
- Cancellation of outdated search responses when a newer search starts.

## Testing

The project includes automated and browser-based tests.

### Outfit Logic Tests

Run:

```bash
node tests/outfit.test.js
```

The test suite includes 12 checks for outfit and activity recommendation rules.

### UI Behaviour Tests

Open:

```text
http://localhost/weather-outfit-planner/tests/ui-checks.html
```

The UI test page includes 49 behaviour checks using a simulated server response.

Tests cover:
- Search validation.
- City searching.
- Type-ahead suggestions.
- Keyboard navigation.
- Stale response handling.
- Browser geolocation.
- Hourly weather display.
- Search history.
- Deleting and clearing history.
- Unit switching.
- Text escaping.
- Error handling.
- Race conditions between searches.

Every check should display `PASS`.

### Weather Preview

Example:

```text
http://localhost/weather-outfit-planner/tests/render-preview.html?kind=snow&temp=-6&day=0&unit=f
```

This page allows weather conditions to be previewed using simulated data.

## Credits

- **Weather Data:** [Open-Meteo](https://open-meteo.com/) – CC BY 4.0.
- **Weather Icon Shapes:** Adapted from Feather Icons – MIT License.

## Author

**Developer:** Hazem Hatem

**Project Type:** Individual Academic Project

**Course:** CET214 Web Programming

**Project:** Project 16 – Weather Outfit Planner

## AI Assistance

AI assistance (Claude) was used in selected parts of the development process. The developer reviewed, tested, and understood the implementation.

---

**Weather Outfit Planner – CET214 Web Programming, Project 16.**