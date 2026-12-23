/**
 * Outfit & activity suggestions.
 *
 * Pure rules, no DOM and no network: give it today's conditions, get back
 *   { summary, wear: [...], bring: [...], activities: [...] }
 * so it is easy to read, explain and test.
 *
 * Temperatures are always in °C here; the page converts only for display.
 */
(function (root) {
  'use strict';

  // Feels-like temperature bands (°C). The first band whose `max` is above the temperature wins.
  const BANDS = [
    { max: -5, word: 'Freezing', wear: ['Heavy winter coat', 'Thermal base layer', 'Warm hat and gloves', 'Insulated boots'] },
    { max: 5,  word: 'Cold',     wear: ['Winter coat', 'Warm sweater', 'Scarf and gloves', 'Closed shoes'] },
    { max: 12, word: 'Chilly',   wear: ['Warm jacket', 'Long-sleeve top', 'Long trousers', 'Closed shoes'] },
    { max: 18, word: 'Cool',     wear: ['Light jacket', 'Long trousers', 'Comfortable sneakers'] },
    { max: 24, word: 'Mild',     wear: ['T-shirt or light shirt', 'Light layer for the evening', 'Comfortable sneakers'] },
    { max: 30, word: 'Warm',     wear: ['T-shirt', 'Shorts or light trousers', 'Breathable fabrics'] },
    { max: Infinity, word: 'Hot',wear: ['Loose, lightweight clothing', 'Shorts', 'Sandals or open shoes', 'Light colours'] },
  ];

  const SKY = {
    clear: 'sunny', partly: 'partly cloudy', cloudy: 'overcast', fog: 'foggy',
    drizzle: 'drizzly', rain: 'rainy', snow: 'snowy', storm: 'stormy',
  };

  const unique = (list) => [...new Set(list)];

  /**
   * @param {object} w
   * @param {number} w.feelsLike   apparent temperature, °C
   * @param {number} w.windKmh
   * @param {number} [w.precipMm]  precipitation right now, mm
   * @param {number} [w.rainChance] today's chance of precipitation, 0-100
   * @param {number} [w.uv]        today's maximum UV index
   * @param {number} [w.humidity]  0-100
   * @param {string} w.kind        clear | partly | cloudy | fog | drizzle | rain | snow | storm
   * @param {boolean} [w.isDay]
   */
  function suggest(w) {
    const t = w.feelsLike;
    const wind = w.windKmh || 0;
    const uv = w.uv ?? 0;
    const isDay = w.isDay !== false;
    const band = BANDS.find((b) => t < b.max);

    const isSnow = w.kind === 'snow';
    const isStorm = w.kind === 'storm';
    const isWet = ['drizzle', 'rain', 'storm'].includes(w.kind) || (w.precipMm ?? 0) >= 0.2 || (w.rainChance ?? 0) >= 60;

    const wear = [...band.wear];
    const bring = [];
    const activities = [];

    // wind & wet weather change what you put on
    if (wind >= 30 && t < 22) wear.push('Windbreaker');
    if (isWet && !isSnow) {
      bring.push('Umbrella');
      if (t < 18 || wind >= 25) wear.push('Waterproof jacket');
      wear.push('Water-resistant shoes');
    }
    if (isSnow) {
      wear.push('Waterproof boots', 'Warm socks');
      bring.push('Extra pair of gloves');
    }

    // sun
    if (isDay && uv >= 6) bring.push('Sunscreen', 'Sunglasses', 'Hat or cap');
    else if (isDay && uv >= 3 && ['clear', 'partly'].includes(w.kind)) bring.push('Sunglasses');
    if (t >= 30) bring.push('Water bottle');
    else if (t >= 24 && isDay && w.kind === 'clear') bring.push('Water bottle');
    if (t >= 25 && (w.humidity ?? 0) >= 70) wear.push('Moisture-wicking top');

    // what to do
    if (isStorm) {
      activities.push('Stay indoors if you can', 'Good day for a movie or a book');
    } else if (isSnow) {
      activities.push('Snow walk if you are well wrapped up', 'Hot drink at a café');
    } else if (isWet) {
      activities.push('Museum, gallery or cinema', 'Café or indoor market', 'Postpone long outdoor plans');
    } else if (w.kind === 'fog') {
      activities.push('Drive carefully and use low beams', 'Keep outdoor plans short');
    } else if (t >= 32) {
      activities.push('Go out early morning or after sunset', 'Cool down at an indoor spot', 'Swimming');
    } else if (t <= 4) {
      activities.push('Short walks only', 'Warm drink at a café');
    } else if (wind >= 40) {
      activities.push('Skip cycling and open-water plans', 'Walk somewhere sheltered');
    } else if (t >= 14 && t <= 29) {
      activities.push(isDay ? 'Great day for a walk or a picnic' : 'Pleasant evening stroll', isDay ? 'Outdoor sports or cycling' : 'Dinner outdoors');
    } else {
      activities.push('Fine for a walk if you dress warmly');
    }

    // one-line summary
    const sky = (w.kind === 'clear' && !isDay) ? 'clear' : SKY[w.kind];
    let advice;
    if (isStorm) advice = 'Stay safe indoors if you can.';
    else if (isSnow) advice = 'Wrap up warm and watch your footing.';
    else if (isWet) advice = 'Keep dry and wear waterproof layers.';
    else if (t >= 30) advice = 'Dress light and drink plenty of water.';
    else if (t < 12) advice = 'Layer up before heading out.';
    else advice = 'A comfortable day to be outside.';

    return {
      summary: `${band.word} and ${sky}. ${advice}`,
      wear: unique(wear),
      bring: unique(bring),
      activities: unique(activities),
    };
  }

  root.Outfit = { suggest };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.Outfit;   // for the Node test
})(typeof window !== 'undefined' ? window : globalThis);
