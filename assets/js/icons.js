/**
 * Weather icons as inline SVG (24x24 outline style, drawn with currentColor so Tailwind text
 * colour classes can tint them). Shapes are adapted from the Feather icon set (MIT licence).
 *
 *   WeatherIcons.render('rain', { isDay: true, size: 64, label: 'Light rain' })
 */
(function (global) {
  'use strict';

  const CLOUD = '<path d="M18 10h-1.26A8 8 0 1 0 9 20h9a5 5 0 0 0 0-10z"/>';

  const SUN = '<circle cx="12" cy="12" r="5"/>'
    + '<line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/>'
    + '<line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/>'
    + '<line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/>'
    + '<line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/>';

  const MOON = '<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/>';

  const SHAPES = {
    'clear-day': SUN,
    'clear-night': MOON,
    // small sun peeking out behind a cloud
    'partly-day': '<circle cx="8" cy="8" r="3"/>'
      + '<line x1="8" y1="1.5" x2="8" y2="2.5"/><line x1="1.5" y1="8" x2="2.5" y2="8"/>'
      + '<line x1="3.4" y1="3.4" x2="4.1" y2="4.1"/><line x1="12.6" y1="3.4" x2="11.9" y2="4.1"/>'
      + '<path d="M20 20.5h-9a4.5 4.5 0 0 1-.4-9 6 6 0 0 1 11.2 1.9A3.6 3.6 0 0 1 20 20.5z"/>',
    'partly-night': '<path d="M12 5.2A5 5 0 1 0 5.2 12 4 4 0 0 1 12 5.2z"/>'
      + '<path d="M20 20.5h-9a4.5 4.5 0 0 1-.4-9 6 6 0 0 1 11.2 1.9A3.6 3.6 0 0 1 20 20.5z"/>',
    cloudy: CLOUD,
    fog: '<line x1="3" y1="7" x2="21" y2="7"/><line x1="5" y1="11" x2="19" y2="11"/>'
      + '<line x1="3" y1="15" x2="17" y2="15"/><line x1="7" y1="19" x2="21" y2="19"/>',
    drizzle: '<path d="M20 16.58A5 5 0 0 0 18 7h-1.26A8 8 0 1 0 4 15.25"/>'
      + '<line x1="8" y1="19" x2="8" y2="21"/><line x1="8" y1="13" x2="8" y2="15"/>'
      + '<line x1="16" y1="19" x2="16" y2="21"/><line x1="16" y1="13" x2="16" y2="15"/>'
      + '<line x1="12" y1="21" x2="12" y2="23"/><line x1="12" y1="15" x2="12" y2="17"/>',
    rain: '<line x1="16" y1="13" x2="16" y2="21"/><line x1="8" y1="13" x2="8" y2="21"/>'
      + '<line x1="12" y1="15" x2="12" y2="23"/>'
      + '<path d="M20 16.58A5 5 0 0 0 18 7h-1.26A8 8 0 1 0 4 15.25"/>',
    snow: '<path d="M20 17.58A5 5 0 0 0 18 8h-1.26A8 8 0 1 0 4 16.25"/>'
      + '<line x1="8" y1="16" x2="8.01" y2="16"/><line x1="8" y1="20" x2="8.01" y2="20"/>'
      + '<line x1="12" y1="18" x2="12.01" y2="18"/><line x1="12" y1="22" x2="12.01" y2="22"/>'
      + '<line x1="16" y1="16" x2="16.01" y2="16"/><line x1="16" y1="20" x2="16.01" y2="20"/>',
    storm: '<path d="M19 16.9A5 5 0 0 0 18 7h-1.26a8 8 0 1 0-11.62 9"/>'
      + '<polyline points="13 11 9 17 15 17 11 23"/>',
  };

  /**
   * @param {string} kind clear | partly | cloudy | fog | drizzle | rain | snow | storm
   * @param {{isDay?: boolean, size?: number, label?: string}} options
   */
  function render(kind, { isDay = true, size = 48, label = '' } = {}) {
    let key = kind;
    if (kind === 'clear' || kind === 'partly') key = `${kind}-${isDay ? 'day' : 'night'}`;
    const shape = SHAPES[key] || SHAPES.cloudy;
    const a11y = label ? `role="img" aria-label="${label.replace(/"/g, '&quot;')}"` : 'aria-hidden="true"';
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" overflow="visible" `
      + `fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" ${a11y}>`
      + `${shape}</svg>`;
  }

  global.WeatherIcons = { render };
})(window);
