/**
 * Weather Outfit Planner: page logic.
 *
 *   form / chips / history click  ->  search()  ->  fetch api/weather.php (PHP proxy)
 *                                                 ->  render weather card, outfit card, forecast, history
 *
 * Everything that comes from the server is escaped (esc) before it goes into the page.
 * Tailwind classes use the "tw-" prefix (see index.html); layout/grid/forms use Bootstrap.
 */
(() => {
  'use strict';

  const API = { weather: 'api/weather.php', history: 'api/history.php', suggest: 'api/suggest.php' };
  // same rule as the server: letters in any language, spaces and . ' , -
  const CITY_PATTERN = /^[\p{L}\p{M}][\p{L}\p{M}\s.'’,-]*$/u;

  const $ = (selector) => document.querySelector(selector);
  const el = {
    form: $('#search-form'), input: $('#city-input'), feedback: $('#city-feedback'), submit: $('#search-btn'),
    status: $('#status'), live: $('#live-region'),
    results: $('#results'), forecastSection: $('#forecast-section'), forecast: $('#forecast'),
    historyList: $('#history-list'), historyClear: $('#history-clear'),
    suggestList: $('#suggest-list'), locate: $('#locate-btn'),
  };

  let geoRequest = 0;   // counts searches/GPS requests so a slow GPS answer cannot overwrite a newer search

  const state = {
    unit: localStorage.getItem('unit') === 'f' ? 'f' : 'c',   // 'c' = °C & km/h, 'f' = °F & mph
    data: null,         // last weather answer from the server
    history: [],        // last history list from the server
    controller: null,   // AbortController of the search in flight
  };

  // ------------------------------------------------------------------ helpers
  const esc = (value) => String(value ?? '').replace(/[&<>"']/g,
    (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

  const hasNum = (v) => typeof v === 'number' && Number.isFinite(v);
  const tempNumber = (c) => (hasNum(c) ? Math.round(state.unit === 'f' ? c * 9 / 5 + 32 : c) : '–');
  const tempText = (c) => `${tempNumber(c)}°`;
  const unitLetter = () => (state.unit === 'f' ? 'F' : 'C');
  const windText = (kmh) => (!hasNum(kmh) ? '–' : state.unit === 'f' ? `${Math.round(kmh * 0.621371)} mph` : `${Math.round(kmh)} km/h`);

  function uvText(uv) {
    if (!hasNum(uv)) return '–';
    const level = uv < 3 ? 'Low' : uv < 6 ? 'Moderate' : uv < 8 ? 'High' : uv < 11 ? 'Very high' : 'Extreme';
    return `${Math.round(uv)} · ${level}`;
  }

  function relativeTime(epochSeconds) {
    const diff = Math.max(0, Math.round(Date.now() / 1000 - epochSeconds));
    if (diff < 60) return 'just now';
    if (diff < 3600) return `${Math.round(diff / 60)} min ago`;
    if (diff < 86400) return `${Math.round(diff / 3600)} h ago`;
    if (diff < 7 * 86400) return `${Math.round(diff / 86400)} d ago`;
    return new Date(epochSeconds * 1000).toLocaleDateString('en', { day: 'numeric', month: 'short' });
  }

  function dayLabel(dateString, index) {
    const date = new Date(`${dateString}T12:00:00Z`);
    const dm = new Intl.DateTimeFormat('en', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(date);
    const wd = index === 0 ? 'Today' : new Intl.DateTimeFormat('en', { weekday: 'short', timeZone: 'UTC' }).format(date);
    return { weekday: wd, date: dm };
  }

  function todayText(timeZone) {
    try {
      return new Intl.DateTimeFormat('en', { weekday: 'long', day: 'numeric', month: 'long', timeZone }).format(new Date());
    } catch {
      return '';
    }
  }

  // Card colour per weather kind. Full class names are written out so Tailwind can see them.
  const THEMES = {
    clear:   { card: 'tw-bg-amber-50 tw-border-amber-200',    icon: 'tw-text-amber-600' },
    night:   { card: 'tw-bg-indigo-50 tw-border-indigo-200',  icon: 'tw-text-indigo-600' },
    partly:  { card: 'tw-bg-sky-50 tw-border-sky-200',        icon: 'tw-text-sky-700' },
    cloudy:  { card: 'tw-bg-slate-100 tw-border-slate-300',   icon: 'tw-text-slate-600' },
    fog:     { card: 'tw-bg-zinc-100 tw-border-zinc-300',     icon: 'tw-text-zinc-600' },
    drizzle: { card: 'tw-bg-cyan-50 tw-border-cyan-200',      icon: 'tw-text-cyan-700' },
    rain:    { card: 'tw-bg-blue-50 tw-border-blue-200',      icon: 'tw-text-blue-700' },
    snow:    { card: 'tw-bg-slate-50 tw-border-blue-200',     icon: 'tw-text-blue-500' },
    storm:   { card: 'tw-bg-violet-50 tw-border-violet-200',  icon: 'tw-text-violet-700' },
  };
  const themeFor = (kind, isDay = true) => THEMES[(!isDay && (kind === 'clear' || kind === 'partly')) ? 'night' : kind] || THEMES.cloudy;

  // Suggestion badge colours: wear = green, bring = blue, do = amber.
  const BADGE_BASE = 'tw-inline-flex tw-items-center tw-rounded-md tw-px-2.5 tw-py-1 tw-text-sm tw-font-medium tw-ring-1 tw-ring-inset';
  const BADGE_TONES = {
    wear: 'tw-bg-emerald-50 tw-text-emerald-900 tw-ring-emerald-200',
    bring: 'tw-bg-sky-50 tw-text-sky-900 tw-ring-sky-200',
    do: 'tw-bg-amber-50 tw-text-amber-900 tw-ring-amber-200',
  };

  // ------------------------------------------------------------------ rendering
  function renderStat(label, value) {
    return `<div class="tw-rounded-lg tw-bg-white/70 tw-px-3 tw-py-2.5">
      <dt class="tw-text-xs tw-font-medium tw-uppercase tw-tracking-wide tw-text-slate-500">${label}</dt>
      <dd class="num tw-mt-0.5 tw-text-base tw-font-semibold tw-text-slate-900">${esc(value)}</dd>
    </div>`;
  }

  function renderCurrent(data) {
    const { location: loc, current: cur, daily } = data;
    const theme = themeFor(cur.kind, cur.is_day);
    const place = [loc.region, loc.country].filter(Boolean).join(', ');
    const today = daily[0] || {};

    return `<article class="tw-rounded-2xl tw-border tw-p-5 sm:tw-p-6 ${theme.card}" aria-labelledby="place-title">
      <div class="tw-flex tw-items-start tw-justify-between tw-gap-4">
        <div class="tw-min-w-0">
          <h2 id="place-title" class="tw-text-2xl tw-font-semibold tw-text-slate-900">${esc(loc.name)}</h2>
          <p class="tw-text-sm tw-text-slate-600">${esc(place)}${place ? ' · ' : ''}${esc(todayText(loc.timezone))}</p>
        </div>
        <div class="${theme.icon} tw-shrink-0">${WeatherIcons.render(cur.kind, { isDay: cur.is_day, size: 72, label: cur.label })}</div>
      </div>

      <div class="tw-mt-4 tw-flex tw-items-end tw-gap-4">
        <p class="num tw-text-7xl tw-font-semibold tw-leading-none tw-text-slate-900">${tempNumber(cur.temperature)}<span class="tw-align-top tw-text-3xl tw-font-medium tw-text-slate-600">°${unitLetter()}</span></p>
        <div class="tw-pb-1">
          <p class="tw-text-lg tw-font-medium tw-text-slate-900">${esc(cur.label)}</p>
          <p class="tw-text-sm tw-text-slate-600">Feels like ${tempText(cur.feels_like)}</p>
        </div>
      </div>

      <dl class="tw-mt-5 tw-grid tw-grid-cols-2 tw-gap-3 sm:tw-grid-cols-4">
        ${renderStat('Humidity', hasNum(cur.humidity) ? `${Math.round(cur.humidity)}%` : '–')}
        ${renderStat('Wind', windText(cur.wind_kmh))}
        ${renderStat('Rain chance', hasNum(today.rain_chance) ? `${Math.round(today.rain_chance)}%` : '–')}
        ${renderStat('UV index', uvText(today.uv_max))}
      </dl>
    </article>`;
  }

  /** The next 24 hours as a sideways-scrolling strip (one card every 3 hours). */
  function renderHourly(hourly) {
    if (!hourly || hourly.length === 0) return '';
    const cards = hourly.map((hour, i) => {
      const theme = themeFor(hour.kind, hour.is_day);
      const when = i === 0 ? 'Now' : hour.time.slice(11, 16);          // "2026-12-03T15:00" -> "15:00"
      return `<li class="tw-w-20 tw-shrink-0 tw-rounded-xl tw-border tw-px-2 tw-py-3 tw-text-center ${theme.card}">
        <p class="num tw-text-xs tw-font-medium tw-text-slate-600">${esc(when)}</p>
        <div class="${theme.icon} tw-my-1.5 tw-flex tw-justify-center">${WeatherIcons.render(hour.kind, { isDay: hour.is_day, size: 30, label: hour.label })}</div>
        <p class="num tw-text-base tw-font-semibold tw-text-slate-900">${tempText(hour.temperature)}</p>
        <p class="num tw-text-xs tw-text-slate-600"><span class="visually-hidden">Chance of rain </span>${hasNum(hour.rain_chance) ? `${Math.round(hour.rain_chance)}%` : '–'}</p>
      </li>`;
    }).join('');
    return `<section class="tw-mt-4 tw-rounded-2xl tw-border tw-border-slate-200 tw-bg-white tw-p-4 sm:tw-p-5" aria-labelledby="hourly-title">
      <h2 id="hourly-title" class="tw-text-lg tw-font-semibold tw-text-slate-900">Next 24 hours</h2>
      <div class="tw-mt-3 tw-overflow-x-auto tw-pb-2" tabindex="0" role="region" aria-label="Hourly forecast (scroll sideways for more)">
        <ul class="tw-m-0 tw-flex tw-list-none tw-gap-2 tw-p-0">${cards}</ul>
      </div>
    </section>`;
  }

  function renderBadgeGroup(title, items, tone, emptyText) {
    const content = items.length
      ? `<ul class="tw-mb-0 tw-mt-2 tw-flex tw-list-none tw-flex-wrap tw-gap-2 tw-p-0">${items.map((item) => `<li class="${BADGE_BASE} ${BADGE_TONES[tone]}">${esc(item)}</li>`).join('')}</ul>`
      : `<p class="tw-mt-2 tw-text-sm tw-text-slate-500">${esc(emptyText)}</p>`;
    return `<div class="tw-mt-5"><h3 class="tw-text-xs tw-font-semibold tw-uppercase tw-tracking-wide tw-text-slate-500">${title}</h3>${content}</div>`;
  }

  function renderOutfit(data) {
    const cur = data.current;
    const today = data.daily[0] || {};
    const plan = Outfit.suggest({
      feelsLike: cur.feels_like, windKmh: cur.wind_kmh, precipMm: cur.precipitation_mm,
      rainChance: today.rain_chance, uv: today.uv_max, humidity: cur.humidity, kind: cur.kind, isDay: cur.is_day,
    });

    return `<article class="tw-mt-4 tw-rounded-2xl tw-border tw-border-slate-200 tw-bg-white tw-p-5 sm:tw-p-6" aria-labelledby="outfit-title">
      <h2 id="outfit-title" class="tw-text-lg tw-font-semibold tw-text-slate-900">Outfit plan</h2>
      <p class="tw-mt-1 tw-text-slate-700">${esc(plan.summary)}</p>
      ${renderBadgeGroup('Wear', plan.wear, 'wear', 'Whatever you like.')}
      ${renderBadgeGroup('Bring', plan.bring, 'bring', 'Nothing special needed.')}
      ${renderBadgeGroup('Do', plan.activities, 'do', '')}
    </article>`;
  }

  function renderForecast(daily) {
    el.forecast.innerHTML = daily.map((day, i) => {
      const theme = themeFor(day.kind);
      const { weekday, date } = dayLabel(day.date, i);
      return `<div class="col"><article class="tw-h-full tw-rounded-xl tw-border tw-p-4 tw-text-center ${theme.card}">
        <h3 class="tw-text-sm tw-font-semibold tw-text-slate-900">${esc(weekday)}</h3>
        <p class="tw-text-xs tw-text-slate-600">${esc(date)}</p>
        <div class="${theme.icon} tw-my-2 tw-flex tw-justify-center">${WeatherIcons.render(day.kind, { size: 40, label: day.label })}</div>
        <p class="tw-text-sm tw-text-slate-800">${esc(day.label)}</p>
        <p class="num tw-mt-1 tw-font-semibold tw-text-slate-900">${tempText(day.temp_max)} <span class="tw-font-normal tw-text-slate-500">/ ${tempText(day.temp_min)}</span></p>
        <p class="num tw-text-xs tw-text-slate-600">Rain ${hasNum(day.rain_chance) ? `${Math.round(day.rain_chance)}%` : '–'}</p>
      </article></div>`;
    }).join('');
    el.forecastSection.hidden = daily.length === 0;
  }

  function renderResult() {
    const data = state.data;
    if (!data) return;
    el.results.innerHTML = renderCurrent(data) + renderHourly(data.hourly) + renderOutfit(data);
    renderForecast(data.daily);
  }

  function renderHistory() {
    const list = state.history;
    el.historyClear.hidden = list.length === 0;
    if (list.length === 0) {
      el.historyList.innerHTML = '<li class="list-group-item px-0 text-muted-ink small">Your searches will appear here.</li>';
      return;
    }
    el.historyList.innerHTML = list.map((item) => {
      const where = [item.city, item.country].filter(Boolean).join(', ');
      return `<li class="list-group-item history-item d-flex align-items-center gap-1 px-0">
        <button type="button" class="history-open" data-id="${item.id}" aria-label="Show weather for ${esc(where)} again">
          <span class="history-city d-block fw-semibold text-truncate">${esc(item.city)}</span>
          <span class="num d-block small text-muted-ink text-truncate">${esc(item.country)}${item.country ? ' · ' : ''}${tempText(item.temperature_c)} · ${esc(item.condition_label)} · ${relativeTime(item.searched_at)}</span>
        </button>
        <button type="button" class="history-remove" data-id="${item.id}" aria-label="Remove ${esc(item.city)} from history">&times;</button>
      </li>`;
    }).join('');
  }

  // ------------------------------------------------------------------ status messages
  function showStatus(kind, message) {
    if (kind === 'loading') {
      el.status.innerHTML = `<div class="d-flex align-items-center gap-2 text-muted-ink">
        <div class="spinner-border spinner-border-sm" aria-hidden="true"></div><span>${esc(message)}</span></div>`;
    } else if (kind === 'error' || kind === 'warning') {
      el.status.innerHTML = `<div class="alert alert-${kind === 'error' ? 'danger' : 'warning'} mb-0" role="alert">${esc(message)}</div>`;
    } else {
      el.status.innerHTML = '';
    }
  }

  function setBusy(busy) {
    el.submit.disabled = busy;
    el.results.classList.toggle('is-busy', busy);
    el.forecast.classList.toggle('is-busy', busy);
    el.results.setAttribute('aria-busy', String(busy));
  }

  // ------------------------------------------------------------------ talking to the server
  async function fetchJson(url, options = {}) {
    let response;
    try {
      response = await fetch(url, { ...options, headers: { Accept: 'application/json', ...(options.headers || {}) } });
    } catch (error) {
      if (error.name === 'AbortError') throw error;
      throw new Error('Could not reach the server. Check your connection and that Apache and MySQL are running.');
    }
    let body = null;
    try { body = await response.json(); } catch { /* the answer was not JSON */ }
    if (!response.ok) throw new Error((body && body.error) || `The server answered with an error (${response.status}).`);
    if (!body) throw new Error('The server sent an answer the page could not read.');
    return body;
  }

  /** Search by city name, an exact place from the suggestions, the visitor's coordinates, or a history entry. */
  async function search({ city, historyId, placeId, coords }) {
    closeSuggestions();
    geoRequest++;                                            // any GPS answer still pending is now outdated
    if (state.controller) state.controller.abort();          // a newer search replaces the one in flight
    const controller = new AbortController();
    state.controller = controller;

    const params = new URLSearchParams(
      historyId ? { history_id: historyId }
        : placeId ? { place_id: placeId }
          : coords ? { lat: coords.lat, lon: coords.lon }
            : { city });
    showStatus('loading', 'Looking up the weather…');
    setBusy(true);

    try {
      const data = await fetchJson(`${API.weather}?${params}`, { signal: controller.signal });
      state.data = data;
      state.history = data.history;
      renderResult();
      renderHistory();
      showStatus(data.history_error ? 'warning' : 'none', 'Your search history is temporarily unavailable.');
      // "Your location" is not something to search for again by text, so leave the box empty then
      el.input.value = data.location.id ? data.location.name : '';
      document.title = `${data.location.name} · Weather Outfit Planner`;
      // a link that always reopens this exact place (several cities share a name); none for "my location"
      window.history.replaceState(null, '', data.location.id ? `?place=${data.location.id}` : location.pathname);
      el.live.textContent = `Showing weather for ${data.location.name}: ${Math.round(data.current.temperature)} degrees, ${data.current.label}.`;
      if (el.results.getBoundingClientRect().top > window.innerHeight * 0.55) {
        el.results.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      }
    } catch (error) {
      if (error.name === 'AbortError') return;               // replaced by a newer search: stay quiet
      showStatus('error', error.message);
    } finally {
      if (state.controller === controller) {
        state.controller = null;
        setBusy(false);
      }
    }
  }

  async function loadHistory() {
    try {
      state.history = (await fetchJson(API.history)).history;
      renderHistory();
    } catch {
      el.historyList.innerHTML = '<li class="list-group-item px-0 text-muted-ink small">History is unavailable right now.</li>';
    }
  }

  async function changeHistory(query, confirmText) {
    if (confirmText && !window.confirm(confirmText)) return;
    try {
      const body = await fetchJson(`${API.history}${query}`, { method: 'DELETE', headers: { 'X-Requested-With': 'fetch' } });
      state.history = body.history;
      renderHistory();
    } catch (error) {
      showStatus('error', error.message);
    }
  }

  // ------------------------------------------------------------------ type-ahead suggestions
  // Combobox pattern: type -> short pause -> api/suggest.php -> list under the box.
  // Arrow keys move, Enter picks, Escape closes. Picking searches that exact place (place_id).
  const suggestions = { items: [], active: -1, timer: null, controller: null };

  function closeSuggestions() {
    clearTimeout(suggestions.timer);
    if (suggestions.controller) suggestions.controller.abort();
    suggestions.items = [];
    suggestions.active = -1;
    el.suggestList.hidden = true;
    el.suggestList.innerHTML = '';
    el.input.setAttribute('aria-expanded', 'false');
    el.input.removeAttribute('aria-activedescendant');
  }

  function renderSuggestions() {
    const { items, active } = suggestions;
    if (items.length === 0) {
      closeSuggestions();
      return;
    }
    el.suggestList.innerHTML = items.map((item, i) => {
      const where = [item.region, item.country].filter(Boolean).join(', ');
      return `<li id="suggest-opt-${i}" class="suggest-item" role="option" data-index="${i}" aria-selected="${i === active}">
        <span class="fw-semibold">${esc(item.name)}</span><span class="small text-muted-ink">${esc(where)}</span></li>`;
    }).join('');
    el.suggestList.hidden = false;
    el.input.setAttribute('aria-expanded', 'true');
    if (active >= 0) el.input.setAttribute('aria-activedescendant', `suggest-opt-${active}`);
    else el.input.removeAttribute('aria-activedescendant');
  }

  async function loadSuggestions(query) {
    if (suggestions.controller) suggestions.controller.abort();
    const controller = new AbortController();
    suggestions.controller = controller;
    try {
      const body = await fetchJson(`${API.suggest}?${new URLSearchParams({ q: query })}`, { signal: controller.signal });
      if (el.input.value.trim() !== query) return;           // the visitor kept typing: this answer is stale
      suggestions.items = body.suggestions;
      suggestions.active = -1;
      renderSuggestions();
    } catch {
      /* suggestions are a nicety: stay quiet on any error */
    }
  }

  function moveActive(step) {
    const count = suggestions.items.length;
    const next = suggestions.active + step;
    suggestions.active = next < 0 ? count - 1 : next >= count ? 0 : next;
    renderSuggestions();
    document.getElementById(`suggest-opt-${suggestions.active}`)?.scrollIntoView({ block: 'nearest' });
  }

  function chooseSuggestion(index) {
    const item = suggestions.items[index];
    if (!item) return;
    closeSuggestions();
    el.input.value = item.name;
    el.input.classList.remove('is-invalid');
    search({ placeId: item.id });
  }

  function onType() {
    el.input.classList.remove('is-invalid');
    clearTimeout(suggestions.timer);
    const query = el.input.value.trim();
    if (query.length < 2 || !CITY_PATTERN.test(query)) {
      closeSuggestions();
      return;
    }
    suggestions.timer = setTimeout(() => loadSuggestions(query), 250);
  }

  // ------------------------------------------------------------------ "use my location"
  const GEO_MESSAGES = {
    1: 'Location permission was denied. You can still search for a city.',
    2: 'Your location is not available right now. Try searching for a city.',
    3: 'Finding your location took too long. Try again or search for a city.',
  };

  function setupLocate() {
    el.locate.hidden = false;                                // always visible; explains itself when it cannot work
    el.locate.addEventListener('click', () => {
      closeSuggestions();
      // Browsers only allow this on HTTPS or localhost
      if (!('geolocation' in navigator) || !window.isSecureContext) {
        showStatus('error', 'Your browser only shares its location on HTTPS or http://localhost. Open the app at http://localhost/weather-outfit-planner/ or search for a city.');
        return;
      }
      showStatus('loading', 'Finding your location…');
      const mine = ++geoRequest;
      navigator.geolocation.getCurrentPosition(
        // rounded here too: the page never even sends the exact spot (2 decimals is about 1 km)
        (pos) => mine === geoRequest && search({ coords: { lat: pos.coords.latitude.toFixed(2), lon: pos.coords.longitude.toFixed(2) } }),
        (err) => mine === geoRequest && showStatus('error', GEO_MESSAGES[err.code] || GEO_MESSAGES[2]),
        { timeout: 10000, maximumAge: 600000 },
      );
    });
  }

  // ------------------------------------------------------------------ events
  function validateCity(value) {
    const city = value.trim();
    if (city.length < 2) return 'Please enter at least 2 letters.';
    if (city.length > 100) return 'That name is too long (100 characters at most).';
    if (!CITY_PATTERN.test(city)) return 'Use letters, spaces, apostrophes, commas, dots or hyphens only.';
    return '';
  }

  el.form.addEventListener('submit', (event) => {
    event.preventDefault();
    const problem = validateCity(el.input.value);
    el.input.classList.toggle('is-invalid', Boolean(problem));
    el.feedback.textContent = problem;
    if (problem) {
      el.input.focus();
      return;
    }
    search({ city: el.input.value.trim() });
  });

  el.input.addEventListener('input', onType);
  el.input.addEventListener('keydown', (event) => {
    const open = !el.suggestList.hidden;
    if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && open) {
      event.preventDefault();
      moveActive(event.key === 'ArrowDown' ? 1 : -1);
    } else if (event.key === 'Enter' && open && suggestions.active >= 0) {
      event.preventDefault();                                 // pick the highlighted suggestion instead of submitting the text
      chooseSuggestion(suggestions.active);
    } else if (event.key === 'Escape' && open) {
      event.preventDefault();
      closeSuggestions();
    }
  });
  el.input.addEventListener('blur', closeSuggestions);
  el.suggestList.addEventListener('mousedown', (event) => event.preventDefault());   // keep the input focused while clicking
  el.suggestList.addEventListener('click', (event) => {
    const option = event.target.closest('[data-index]');
    if (option) chooseSuggestion(Number(option.dataset.index));
  });

  document.addEventListener('click', (event) => {
    const chip = event.target.closest('[data-city]');
    if (chip) {
      el.input.classList.remove('is-invalid');
      el.input.value = chip.dataset.city;
      search({ city: chip.dataset.city });
      return;
    }
    const open = event.target.closest('.history-open');
    if (open) search({ historyId: open.dataset.id });
    const remove = event.target.closest('.history-remove');
    if (remove) changeHistory(`?id=${encodeURIComponent(remove.dataset.id)}`);
  });

  el.historyClear.addEventListener('click', () => changeHistory('', 'Clear your whole search history?'));

  document.querySelectorAll('input[name="unit"]').forEach((radio) => {
    radio.checked = radio.value === state.unit;
    radio.addEventListener('change', () => {
      state.unit = radio.value;
      localStorage.setItem('unit', state.unit);
      renderResult();                                        // no new request: just convert what we have
      renderHistory();
    });
  });

  // ------------------------------------------------------------------ start
  loadHistory();
  setupLocate();
  const query = new URLSearchParams(location.search);
  const initialPlace = query.get('place');                                 // shareable link: ?place=360630 (exact place)
  const initialCity = query.get('city');                                   // also accepted: ?city=Cairo
  if (initialPlace && /^\d{1,10}$/.test(initialPlace)) {
    search({ placeId: Number(initialPlace) });
  } else if (initialCity && !validateCity(initialCity)) {
    el.input.value = initialCity;
    search({ city: initialCity });
  }
})();
