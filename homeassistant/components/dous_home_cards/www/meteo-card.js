/*
 * meteo-card — carte météo Lovelace (custom:meteo-card), un seul fichier, sans dépendance.
 * Ciel animé sur toute la carte (pluie, neige, orage, brouillard, étoiles), icônes
 * animées, horloge, prévisions horaires et journalières, tuiles de détail.
 * Tout se règle dans l'éditeur visuel : sections, tuiles, ordre, capteurs, effets.
 */

const VERSION = "2.2.0";

const LIBELLES = {
  "clear-night": "Nuit claire",
  cloudy: "Couvert",
  exceptional: "Exceptionnel",
  fog: "Brouillard",
  hail: "Grêle",
  lightning: "Orage",
  "lightning-rainy": "Orage et pluie",
  partlycloudy: "Éclaircies",
  pouring: "Fortes pluies",
  rainy: "Pluie",
  snowy: "Neige",
  "snowy-rainy": "Pluie et neige",
  sunny: "Ensoleillé",
  windy: "Venteux",
  "windy-variant": "Venteux et nuageux",
};
const DIRECTIONS = [
  "nord",
  "nord-est",
  "est",
  "sud-est",
  "sud",
  "sud-ouest",
  "ouest",
  "nord-ouest",
];

const SECTIONS = {
  header: "Ciel et horloge",
  alert: "Bandeau de vigilance",
  hourly: "Prévisions horaires",
  daily: "Prévisions journalières",
  details: "Tuiles de détail",
};
const TUILES = {
  feels_like: "Ressenti",
  wind: "Vent",
  humidity: "Humidité",
  precipitation: "Pluie",
  uv: "Indice UV",
  air_quality: "Qualité de l'air",
  sun: "Soleil",
  pressure: "Pression",
  cloud_cover: "Couverture nuageuse",
  visibility: "Visibilité",
};
const PUCES = {
  minmax: "Max / min du jour",
  forecast: "Température prévue (si capteur local)",
  alert: "Vigilance",
  summary: "Prochaine pluie",
};
const LIGNES = { precipitation: "Pluie", wind: "Vent" };

const DEFAUTS = {
  style: "immersive",
  sections: ["header", "alert", "hourly", "daily", "details"],
  details: [
    "feels_like",
    "wind",
    "humidity",
    "precipitation",
    "uv",
    "air_quality",
    "sun",
    "pressure",
  ],
  chips: ["minmax", "alert"],
  hourly_rows: ["precipitation", "wind"],
  hours: 24,
  days: 7,
  show_clock: true,
  show_date: true,
  show_location: true,
  animated_icons: true,
  icon_style: "fluent",
  effects: true,
  effects_intensity: 1,
  sun: "sun.sun",
};

const esc = (s) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const num = (v) => {
  const n = parseFloat(v);
  return Number.isFinite(n) ? n : null;
};
const borne = (v, a, b) => Math.min(b, Math.max(a, v));
const PLUVIEUX = ["rainy", "pouring", "lightning-rainy", "snowy-rainy", "hail"];

/* ─── Couleurs de température ───────────────────────────────────────────── */

const ECHELLE = [
  [-10, [150, 120, 255]],
  [0, [90, 175, 255]],
  [8, [70, 210, 200]],
  [15, [150, 220, 90]],
  [22, [255, 210, 70]],
  [28, [255, 145, 60]],
  [35, [240, 75, 65]],
];
function couleurTemp(t) {
  if (t <= ECHELLE[0][0]) return `rgb(${ECHELLE[0][1]})`;
  for (let i = 1; i < ECHELLE.length; i++) {
    const [t1, c1] = ECHELLE[i],
      [t0, c0] = ECHELLE[i - 1];
    if (t <= t1) {
      const k = (t - t0) / (t1 - t0);
      return `rgb(${c0.map((c, j) => Math.round(c + (c1[j] - c) * k))})`;
    }
  }
  return `rgb(${ECHELLE[ECHELLE.length - 1][1]})`;
}

/* ─── Icônes animées ────────────────────────────────────────────────────── */

let uid = 0;

const NUAGE =
  "M18 48C11.9 48 7 43.3 7 37.6C7 32.6 10.7 28.5 15.6 27.8C17 20.9 23.2 15.8 30.6 15.8C37.4 15.8 43.2 20.1 45.3 26.1C46.3 25.8 47.3 25.7 48.4 25.7C54.3 25.7 59 30.6 59 36.9C59 43 54.3 48 48.4 48Z";
const GOUTTE =
  "M0 -5.2C1.3 -2.7 3.1 -.2 3.1 1.9A3.1 3.1 0 0 1 -3.1 1.9C-3.1 -.2 -1.3 -2.7 0 -5.2Z";
const BRANCHES = (() => {
  let d = "";
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3,
      c = Math.cos(a),
      s = Math.sin(a);
    const p = (x, y) =>
      `${(x * c - y * s).toFixed(2)} ${(x * s + y * c).toFixed(2)}`;
    d += `M0 0L${p(0, -4.6)}M${p(0, -2.7)}L${p(-1.35, -3.9)}M${p(0, -2.7)}L${p(1.35, -3.9)}`;
  }
  return d;
})();

function iconeDessin(condition, nuit, taille = 40, anime = true) {
  const id = `i${++uid}`;
  const defs = `<defs>
    <linearGradient id="${id}c" gradientUnits="userSpaceOnUse" x1="0" y1="15" x2="0" y2="49"><stop offset="0" stop-color="#FFFFFF"/><stop offset=".55" stop-color="#EDF2F8"/><stop offset="1" stop-color="#C6D2E1"/></linearGradient>
    <linearGradient id="${id}g" gradientUnits="userSpaceOnUse" x1="0" y1="15" x2="0" y2="49"><stop offset="0" stop-color="#F3F6FA"/><stop offset="1" stop-color="#AEBBCC"/></linearGradient>
    <linearGradient id="${id}r" gradientUnits="userSpaceOnUse" x1="0" y1="15" x2="0" y2="49"><stop offset="0" stop-color="#EEF2F7"/><stop offset=".55" stop-color="#C3CDDA"/><stop offset="1" stop-color="#8D9BAF"/></linearGradient>
    <linearGradient id="${id}o" gradientUnits="userSpaceOnUse" x1="0" y1="15" x2="0" y2="49"><stop offset="0" stop-color="#B4BDCB"/><stop offset=".55" stop-color="#7F8BA0"/><stop offset="1" stop-color="#525E73"/></linearGradient>
    <radialGradient id="${id}l" gradientUnits="userSpaceOnUse" cx="27" cy="20" r="22"><stop offset="0" stop-color="#FFFFFF" stop-opacity=".95"/><stop offset="1" stop-color="#FFFFFF" stop-opacity="0"/></radialGradient>
    <radialGradient id="${id}s" cx=".38" cy=".32" r=".78"><stop offset="0" stop-color="#FFF8D2"/><stop offset=".35" stop-color="#FFD84F"/><stop offset=".8" stop-color="#FFA61E"/><stop offset="1" stop-color="#FF8C00"/></radialGradient>
    <radialGradient id="${id}h"><stop offset="0" stop-color="#FFCB45" stop-opacity=".6"/><stop offset=".5" stop-color="#FFCB45" stop-opacity=".18"/><stop offset="1" stop-color="#FFCB45" stop-opacity="0"/></radialGradient>
    <linearGradient id="${id}y" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#FFB224"/><stop offset="1" stop-color="#FFDD5C"/></linearGradient>
    <radialGradient id="${id}m" cx=".32" cy=".3" r=".85"><stop offset="0" stop-color="#FFFFFF"/><stop offset=".5" stop-color="#F6F1DA"/><stop offset="1" stop-color="#D6CC9E"/></radialGradient>
    <radialGradient id="${id}n"><stop offset="0" stop-color="#FFF4C8" stop-opacity=".5"/><stop offset="1" stop-color="#FFF4C8" stop-opacity="0"/></radialGradient>
    <linearGradient id="${id}d" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#D2ECFF"/><stop offset=".5" stop-color="#4BA6FF"/><stop offset="1" stop-color="#1E6FDB"/></linearGradient>
    <linearGradient id="${id}e" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFF4A8"/><stop offset=".45" stop-color="#FFC800"/><stop offset="1" stop-color="#FF8F00"/></linearGradient>
    <radialGradient id="${id}x"><stop offset="0" stop-color="#FFD84F" stop-opacity=".75"/><stop offset="1" stop-color="#FFD84F" stop-opacity="0"/></radialGradient>
    <linearGradient id="${id}f" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stop-color="#FFFFFF" stop-opacity="0"/><stop offset=".22" stop-color="#F2F5F9" stop-opacity=".95"/><stop offset=".78" stop-color="#F2F5F9" stop-opacity=".95"/><stop offset="1" stop-color="#FFFFFF" stop-opacity="0"/></linearGradient>
    <linearGradient id="${id}w" gradientUnits="userSpaceOnUse" x1="4" x2="56" y1="0" y2="0"><stop offset="0" stop-color="#FFFFFF" stop-opacity=".15"/><stop offset=".6" stop-color="#FFFFFF"/><stop offset="1" stop-color="#E4EEF8"/></linearGradient>
    <radialGradient id="${id}k" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#FFFFFF"/><stop offset="1" stop-color="#BFE0FF"/></radialGradient>
    <mask id="${id}q"><rect width="64" height="64" fill="#fff"/><circle cx="39" cy="22" r="13" fill="#000"/></mask>
  </defs>`;

  const nuage = (teinte = "c", tr = "", cls = "a-nuage") =>
    `<g${tr ? ` transform="${tr}"` : ""}><g class="${cls}">
      <path d="${NUAGE}" transform="translate(0 2.4)" fill="#0A1A33" opacity=".16"/>
      <path d="${NUAGE}" fill="url(#${id}${teinte})"/>
      <path d="${NUAGE}" fill="url(#${id}l)" opacity="${teinte === "o" ? 0.35 : 0.8}"/>
      <path d="${NUAGE}" fill="none" stroke="#FFFFFF" stroke-opacity="${teinte === "o" ? 0.25 : 0.7}" stroke-width=".8"/></g></g>`;

  const soleil = (cx, cy, r) => {
    let rayons = "";
    for (let i = 0; i < 8; i++) {
      const l = i % 2 ? 6.2 : 8.4,
        b = r + 3.6;
      rayons += `<path transform="rotate(${i * 45} ${cx} ${cy})" fill="url(#${id}y)" d="M${cx - 1.9} ${cy - b} L${cx + 1.9} ${cy - b} L${cx + 0.75} ${cy - b - l} Q${cx} ${cy - b - l - 1.1} ${cx - 0.75} ${cy - b - l}Z"/>`;
    }
    return `<circle class="a-halo" cx="${cx}" cy="${cy}" r="${r * 2.4}" fill="url(#${id}h)"/>
      <g class="a-rayons">${rayons}</g>
      <circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#${id}s)"/>
      <circle cx="${cx}" cy="${cy}" r="${r - 0.4}" fill="none" stroke="#FFF1B8" stroke-opacity=".7" stroke-width=".8"/>
      <ellipse cx="${cx - r * 0.32}" cy="${cy - r * 0.36}" rx="${r * 0.42}" ry="${r * 0.26}" fill="#FFFFFF" opacity=".35"/>`;
  };

  const etincelle = (x, y, t, d) =>
    `<g transform="translate(${x} ${y})"><path class="a-scint" style="animation-delay:${d}s" fill="#FFF6D0" d="M0 ${-t}C${t * 0.15} ${-t * 0.15} ${t * 0.15} ${-t * 0.15} ${t} 0C${t * 0.15} ${t * 0.15} ${t * 0.15} ${t * 0.15} 0 ${t}C${-t * 0.15} ${t * 0.15} ${-t * 0.15} ${t * 0.15} ${-t} 0C${-t * 0.15} ${-t * 0.15} ${-t * 0.15} ${-t * 0.15} 0 ${-t}Z"/></g>`;

  // Lune dessinée centrée en (32,32), rayon 16, puis placée par transformation.
  const lune = (cx, cy, r, etoiles) => {
    const k = r / 16;
    return `<circle class="a-halo" cx="${cx}" cy="${cy}" r="${r * 2}" fill="url(#${id}n)"/>
      <g transform="translate(${cx} ${cy}) scale(${k}) translate(-32 -32)"><g class="a-lune">
        <g mask="url(#${id}q)">
          <circle cx="32" cy="32" r="16" fill="url(#${id}m)"/>
          <circle cx="25" cy="37" r="3" fill="#CFC394" opacity=".45"/><circle cx="31" cy="44" r="1.9" fill="#CFC394" opacity=".4"/><circle cx="21.5" cy="29" r="1.5" fill="#CFC394" opacity=".35"/>
        </g>
        <circle cx="32" cy="32" r="16" fill="none" mask="url(#${id}q)" stroke="#FFFFFF" stroke-opacity=".5" stroke-width=".8"/>
      </g></g>
      ${etoiles ? etincelle(cx + r * 0.95, cy - r * 0.5, 3.4, 0) + etincelle(cx + r * 0.55, cy + r * 1.05, 2.3, 1.2) + etincelle(cx - r * 1.05, cy - r * 0.95, 2.5, 0.6) : ""}`;
  };

  const gouttes = (xs, dur = 1.15, y = 52) =>
    xs
      .map(
        (
          x,
          i,
        ) => `<g transform="translate(${x} ${y + (i % 2) * 2.5})"><g class="a-goutte" style="animation-duration:${dur}s;animation-delay:${((-i * dur) / xs.length).toFixed(2)}s">
      <path d="${GOUTTE}" fill="url(#${id}d)"/><ellipse cx="-1.1" cy="1.2" rx=".75" ry="1.3" fill="#FFFFFF" opacity=".75"/></g></g>`,
      )
      .join("");

  const flocons = (xs, y = 53) =>
    xs
      .map(
        (
          x,
          i,
        ) => `<g transform="translate(${x} ${y + (i % 2) * 3})"><g class="a-flocon" style="animation-delay:${(-i * 0.8).toFixed(1)}s">
      <path d="${BRANCHES}" transform="translate(.4 .6)" stroke="#2B6CB0" stroke-opacity=".3" stroke-width="1.5" stroke-linecap="round" fill="none"/>
      <path class="a-blanc" d="${BRANCHES}" stroke="#FFFFFF" stroke-width="1.35" stroke-linecap="round" fill="none"/></g></g>`,
      )
      .join("");

  const eclair = `<circle class="a-lueur" cx="34" cy="50" r="13" fill="url(#${id}x)"/>
    <path class="a-eclair" fill="url(#${id}e)" stroke="#FFB300" stroke-width=".7" stroke-linejoin="round" d="M37 37.5 L27 51.5 H33.6 L29.6 62.5 L42.6 46.4 H35.8 L40.2 37.5Z"/>`;

  const brume = (y0) =>
    [
      [13, y0, 34],
      [19, y0 + 6.5, 38],
      [10, y0 + 13, 30],
    ]
      .map(
        ([x, y, l], i) =>
          `<rect class="a-brume${i % 2 ? " b2" : ""}" x="${x}" y="${y - 1.9}" width="${l}" height="3.8" rx="1.9" fill="url(#${id}f)"/>`,
      )
      .join("");

  const vent = `<g fill="none" stroke="url(#${id}w)" stroke-width="3.4" stroke-linecap="round">
      <path class="a-vent" d="M5 26 H36 C42 26 44.5 18 38.6 16.4 C35 15.5 32.4 18 33 20.6"/>
      <path class="a-vent b2" d="M5 36 H46 C52 36 54.6 44 49 46 C45.4 47.2 42.9 44.7 43.5 42.3"/>
      <path class="a-vent b3" d="M11 46 H28"/></g>`;

  const grele = (xs) =>
    xs
      .map(
        (
          x,
          i,
        ) => `<g transform="translate(${x} ${53 + (i % 2) * 2.5})"><g class="a-grele" style="animation-delay:${(-i * 0.33).toFixed(2)}s">
      <circle r="3.1" fill="url(#${id}k)" stroke="#8EC5F5" stroke-width=".8"/><circle cx="-1" cy="-1.1" r=".9" fill="#FFFFFF"/></g></g>`,
      )
      .join("");

  const haut = "translate(0 -8)";
  let corps;
  switch (condition) {
    case "sunny":
    case "clear-night":
      corps =
        nuit || condition === "clear-night"
          ? lune(30, 33, 15, true)
          : soleil(32, 32, 12.5);
      break;
    case "partlycloudy":
      corps =
        (nuit
          ? lune(24, 22, 10.5, false) + etincelle(44, 12, 2.4, 0.4)
          : soleil(23, 22, 9)) + nuage("c", "translate(7 9) scale(.88)");
      break;
    case "cloudy":
      corps =
        nuage("g", "translate(16 5) scale(.72)", "a-nuage b2") +
        nuage("c", "translate(-1 9) scale(.86)");
      break;
    case "fog":
      corps = nuage("g", "translate(2 -7) scale(.95)") + brume(44);
      break;
    case "rainy":
      corps = nuage("r", haut) + gouttes([22, 32, 42]);
      break;
    case "pouring":
      corps = nuage("o", haut) + gouttes([18, 25.5, 33, 40.5, 48], 0.8);
      break;
    case "lightning":
      corps = nuage("o", haut) + eclair;
      break;
    case "lightning-rainy":
      corps = nuage("o", haut) + gouttes([19, 48], 0.9) + eclair;
      break;
    case "snowy":
      corps = nuage("c", haut) + flocons([21, 32, 43]);
      break;
    case "snowy-rainy":
      corps = nuage("r", haut) + flocons([21, 43]) + gouttes([32]);
      break;
    case "hail":
      corps = nuage("o", haut) + grele([22, 32, 42]);
      break;
    case "windy":
      corps = vent;
      break;
    case "windy-variant":
      corps =
        nuage("c", "translate(17 -4) scale(.72)") +
        `<g transform="translate(0 11)">${vent}</g>`;
      break;
    default:
      corps = `<path fill="url(#${id}e)" stroke="#F59F00" stroke-width=".8" stroke-linejoin="round" d="M29 10.5 Q32 6 35 10.5 L57 50 Q59 55 53.5 55 H10.5 Q5 55 7 50Z"/>
        <rect x="30" y="23" width="4" height="17" rx="2" fill="#5D4037"/><circle cx="32" cy="46.5" r="2.6" fill="#5D4037"/>`;
  }
  return `<svg class="icone${anime ? "" : " fixe"}" viewBox="0 0 64 64" width="${taille}" height="${taille}" aria-hidden="true">${defs}${corps}</svg>`;
}

/* ─── Icônes Fluent 3D ──────────────────────────────────────────────────
 * Images des Fluent Emoji de Microsoft (licence MIT, notice en fin de fichier),
 * en WebP, recomposées et animées couche par couche.
 */
const FLUENT_DONNEES = {
  sun: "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",
  crescent_moon:
    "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",
  cloud:
    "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",
  dashing_away:
    "UklGRj4VAABXRUJQVlA4WAoAAAAQAAAA/wAA/wAAQUxQSJUJAAAB8Ift/9nI///dk05nOtxZ27uzsxitbdu2bdu2be/Tfq5t64m1jWG3nSb3P6aTPJo+Hve8/IqICYD/+////v937OgpP1y8+POM0pJJK3MSU71Y1YxJY5JRozJLNl/TUecK09VU1YNdTVbAU9T9Pq256oUMR9MvIKblqMU7fzpy/PjBbzfOHlgvn8UTR1hcJZ2Ur8eW207UHXtiXoMQRtZEFq4QskmlF/ypIvMvh/pnYZEDmUZ5wBoUaKFL1vF/o6eTf25u1RXGpiwbS8UZh545FCXp/vejIySCRO/4goZ8MiqNjkwqk3AW6Sc9Qc03etuIEf29gob9MClYk/yWRZJNn3XkJ9T9uBUlsm91oaFf9bRogH0sDoLufOeR6f5QKliGxqLhz0VpqMeig66K75Dx3Tw0CD+L3uiY5JOKdFbfbaueyvHI/HEeCvRIQC89ldMdFI3X86UM6Az/iB68k0Z4tk3ovW+qu4MGdm3J7UCn7QZ6dI/oMp5Gb3b2cgeVnmh5XQf0zkAPNxdbnr/Qu9UpkhsImfrK3fu56UFvbrunHviJLOwpev0CyQ2AtdLQufNGVPMD/SvR490EVuA5cnBeKuyDYz13WVzZHyIXx3uqHXpeDRdV8FXko9rFQ9sMgEMFJX+LvPxSwTP3jLBfUBOQny+yeCIg2Qi3xVQlmSN4UPZAQTRirCyi0MfI1WEeKGmIZF8RbUS+JhZkV4oqVVXO4O8Ss0KGiJfF43MTuduMWbBihL9AvH2Qv39aWUlPjPCdeAKecwi7s4L9RhgrnkHI43tWVt2NECMc6yMuYTtWGeye+1MSTivk8yWJEWz33FAQ7hFOYUVWRV2eeh0snHwKr/awgjWe6g3CnYC8dmRnFfrYM0dk8dzgFk5nBWXtnnieDYQbpvLrQ1pW0CqZ3ccYEO9o5PgaZtAqidWrEiDgczxTBzODMo/YnM0NAs6h8Axxd25WkGZlsr7Y0VYQ8WDkvPO7jpnYAIRvTtT2dk4mEPNZ3iGi69rSpulZAIR22vG3M4X9+ppGNhB0QUUAKV2X51Tx1ZfSljuiaDZfEPgMFOj77Y39GAjf+lQkiPhuZSQ1mqJw1SN1JVIcFA8inq9NiHBFSIi/R5BhJYrauSiIBqFxwkJ8VIsEo1Dkygp/8dmeCw3xRrjw+qPoPzcVXNBz4aEyXhLaNKTgRqvAwpJIgN/ZhCUfQyL+FiCqoUjGX21iikqiA35lEVHwXaTkKgFJu5GWw8QzGomZXEc0TV3UwHe5xVI+Ael5xiqS6A9I0WkCiXyDJHWWEkaJd0jUG76CqPYZyTpaDO3sSNf4HAKQpylI2W38y/QL0tYVxbv6L5Ht7WlDzhEBv+Nb2k0qMj1VVwLw+ZkISjTHpFYvkOmJmhKkjCQC7uZXwV+QpfpbVQncy7FEcObkVMhsOzJM2hwFGuVPRMBZXLJ0f4EM743OCJorIRVfWvkj1b+B+hN2VJdBe457ZMDG3Kl4HHU7fukSAnqrP0M67uNM4Z9U1Plxf6f0oDvHNhUJmRDEE3miAzU7z06v6Av6sy1OQlo258kq1KjcWtYoFFhGbLAjNTdzJKviTvlzXdsswDSo03EV6flM5of1R6fy+dzy1lmBbWDTnXFI08L8ALAFysBWytvn+wQka2+esJXydlz/t4qU3cIxOXv9Sd+/VJG6N7kkpa/Qa+mRNyqS2OHPFUumMm3GbzrxWkVKR/HAJ0N03V5TNx68m6AiwVt4iyW0YPmG3cfM3/LrxWd2FSk/2miWQs1Gr/j+/NMkFc3iMkNZmhz4gKbzgJEirqAZPWagqM9oSq8YR7qI5vSecQqhSX1unFpm5bVxKpmVl8YJTjApj4wD00zKbQNZNpqTswYCaHrFjPxiKJCKDtt9PU41F1uM5daSIaZe9/GLdv5+6UmCYgJmeoFmOShPmQY9J6745twzB9l6eZdm3xzlW49e9cvdRHJV40bqPjmr91t68LlCJjUrd9xL6SoNWHchiUJvJU6594vps+VvlTgHgf85Omx5TpkZHCk3Y96IehlZAIBcfMp1lSp1+JHZiYio3FnbLjuDlGGT75HEEcIPvycpUqp/rm6ZgQGAXG2/kx4ngaMlXqSS0nVlfu1AXQCQZ1kiNcbxBDJtVzSktB8eWVTSA5BluYMWRbgCUPqgtpT3F5aRdQCEH6XEHYkzANXO60HEBzPCdIA8RaXDROCv1OqeLkTlZOcATQDzyeDKwyEAvxEfdSHi+0X5NYU6qfA7cDrzRkUfouvrchrgLRWa8Aqg3DUGiHishuQuxEmE+xZ+gXVMIgvEUzWlFL2RiP2B64XOMEE81yZAbhRLhBcBfAOfiU4miPYPSMUhwP1KL9jQ8ZGNf5D9EmnagQiDfiTMCUkIYN1GFkckCFJeS5WZIEx5DU1u2sQB8naK2KNBpNZfCTIQxBpygxy7JcFAvnfEuBoEwq3jIsWLXCDgGZSILQ4i9jlNh6RqIOYC8VSw1wdRDyZCYj0QtuUCCT5VAYGXUwnwOAKE/pX4zmQFsUcooltrA9F/J7bP7UH8FYV2PC8QULoortiBMpCwk6jUPTmAiLZXYjpdAeg4S0RnG0hAyNzJonEeqCwBLX8SinplRFYgZwtxOI4Ozw8Utb0Xguv6kkYhQNX1/Pt7edP0QNmanHOsi5aAuNa3XLtbDAi8hWePMwOFG/OsDpDYP5ZfR4HIu/nVgEqNuXXPQiXf17waBmSez6n4tHTKl8ynFUDo/Vxy5qNUjMKj7UDqAxxyhtEqzMGfNUDsBdz5mJlawY95MwDIXU/lyykLvWA1V+IKAsEDbvKkC5C80Gd+rAOiN3Tx4qQf1WAgJ/7MAHSfzoWneYDw0nwOvCgEpJdmeN3jMNBpi6lXv2QAoQAGu7zrVk7QXu3rBERE+88NJDpBk1hv+i0UNGf8FjUezkknKHrXa5Q5PqA5/0PU/CqKThC0UfWOV/VBe9p7qPNldjoBNHzqBeqejKBzC+r+mVIQstBhtHsNQG+Eog+rUgog7CvFSO9H2kD3cmS4h1YAJb52GeXNpFBgeJ/FRwuxAMKWfzTCjd6BwDJEYYH5yAUQ2OEXh2derigtAdt8yLQswQAgbbutT1Q2zouzKliAeW42pWgGAFKelrO+ux2npuZ6e27byGoh4FF/Jws1C9ncy6EFSlWqVrV8dE5/CQx4hcVjiXhGn8hiGZjqLAn6nGHmCsboWwgm2/KTntM2swUBP2g7HgrmWx76KbWEyb5gytMNPvJJUeJOjsoM5l0OCrLA//3PRwBWUDggggsAAJBJAJ0BKgABAAE+YTCURyQjNKalk6l6kAwJZ27hcG4AyVOv+nscQ9zCqvSR/nPSg6hPeU/JA1QP0p/aPxm/TPzE/0n428Tdpj/ZoPMiF/zff2dN8F/6b+snI13kP6RxG/kfsAfxz+vf9/2WP8f/ueTX8t/1vsBfxf+i/+Dr7fur7C36s/+IhlVVVVVVVVVVVVVVVVVVVVVVVVFwnn03fojCSyGQl5YIWpM8fHmfmXRkec5XA/rEzMyph/Z3yMQWM2f+WjHA9Drne2dgXuLESY0n3yp4oeOuXk7Xd3Du3jQYVlgkaQT7v/R2PmrVoesdfawM1BI9Dt7i7rwXGMoLHGuXa4fmbv3MVjUGM+/M8iFYEiIXtjBOtbmbxOBXxMhXIyp+zxYa9WXmnhKNvtBerYlVKSKBI3D5mVdhOqWbF0IkTmZ+TwKMoA11lGA68Y9KOWFgqxa49j7KyVo2RLg9SufsGAcjGc61rvkDAQTrvYa+RDwGdnOq9qoAgBQmY2OO1puuDlSLGR2d1Uy+yMNKQOlz9t9qcOY0KGMq2lOcicznsNfantVoH4T2NhWfZfsvwQyVlnlCobfcGNrGk5f9xrwPz8zLA59uqOTL1LZxcq2QM9L0TUqNszfjHZ8zaXwLu816aTKMh9EGZmZdgRsB2U0vy/8M8wnwhK9s+Y5kuEfV+yEkP1EREPVcU7jAdmQlxHSdAClFT/+vzP2+JfbordhWNOi9Hh7Czbu7u6CNFIfI2urznyzbfK6v2l/tUKRWQWDpDGiZuL4PIOmb//////8EITEBAAD+9xHAAAAAABvyYLqGA0VY5k6mYF+TdMVFH+ykcH5UQ7Q+G6EmgxwfDROsH4qXKMflpReKJcFfGaaIvmeLo6F7ev8Xlv9WdmyZiM0Dv3cxOrcJkwh6AXRsKVLPj/KG1knxfhAqGuQUbuLrE74Z+oft8z/tNtlfrxYGPK3jTd+wmmWnK/hK0R6buxrUfxcuJgKMnrqKPlafBhfM/X85mmEgvGHn9c0Hlkt0yK104Cl5RIDilcTHEzm53x8RSOf+ic6lh1mNQfK0xqF3F4at9V3ztshBbNO5oWHdNgKrEldzZJcNLxf34SSzFAY8tSRloaY/KFGyoSHfIxI8o3cdXK7Ttmb38949xQzDbpS17v8QozpZ4bN6Ws5gBNq/4+a9Sm5kzQIQFQ8T3yraHmb8h/4G7Cbt6vvd18YW6J106Lhuv2446h1k06QcPcwxEqf67kaM8KIM3EBggA/ghL8HSF4UZjrCR4VaEqB+x8mLmGG14Njs9yt/DM49AZdgR8lnMrQ5uk4lM0POOHqFOJIABN1wOfL/PPghMVlmrY7cFtvbP88/mNpGoRSZTTqgaP81NPy9uiXHaqnPbLv+YviJl9Ijc6OEDHBDlHY6hMSxvhkpXz7nBbjHWiktKwnOSqoJcbNE6OS2OsnPNqrc3zi+8WHsuBvpHDPoX25PQxkWn4jSEnnzYTPNIrTF7ATILE48yz7E+etaStXEjbmY7dtDU6gzAw5favWkUc1YWKhzXbfzUo98FI0TYAfsOnhVaz9vxa81cImFvU9pg82mjxfzDCDTqKBYH1W4GtqkBL9g9Ir6oWZm01sn9l2+TtzulVSx2fOvofS8GrnYDPAb1EPxOlpbR17UElhMolP1eh7+QXAMu9ukz750EkPhWJ4vpsyItF3KzTc0XCfkbA9JjJmlOX4b7BYYwTeKyxAKfS3HA75S+56JMC/sloLEIabd1RjojB1bPZea11uYkDw9nJFzSVdHpESZnw+/88K//2rj/9qVf/9poCPUCx+zNdob+i4LciexJQAVCl8DdJhqfPt4qo+GHCKSWoMC1NuzIV5fGeYCeg0lzY0lpjXmV5Kab27mGVAX1UeWKuO2ZLNGjvFPTimf1BrVisYP2GuFw1Ze1Luu/7gXkQOcyOtnP5F4df2lvbdF9kGaDPsOsP53n7Aw7tVzL+pznVvzwfmAeIhDNaz7VuV8LAnOaRtd+U8hNj4d24dUFgZRHwMyGj90qboejD71vNEkH8/tv0JraePGmwCDpg0PhW2Nq0lccSLnJ/ByBzrVh/3Oz4UoQQU/OYUuBkS/09hgCC9gSRMx+g9LhkAviqrLwBBVwfw/V/hVCeEcOXWmuj4UFrCu8TksR3ngra8SsFQH6BE5g9PLI6PLVicUNb2PK+GOIymdfcAw56IIQN47dWISIpC72TjjRDJlgIq93LGh035oZhcRs3LP6DQZGfdcOA7BaXHuodHyit1v9wFwVmHY4bdFh2xDcB0lIrTBe5yJjuB/qT6ufgUtV1an71lIN2a4tM9A1SDRCNnR50rTYQv8DJ9Iw1FXXn+6y+sqBTpE3HyX2zEGRDL9AePK4DLdYPmUqOTR6ECYSBKO7BruUGs5q34P6tdfYOoLPDSO9aUzOBfo+UxDlh5YlQ0ZhwsbCK8R0c7QHDHwqlPd8s0dAniZPxHxKZnLYqxgkLV9HF2zDsjHFqIEYcSrAxTbvM1DdpE8cUUvpWdJYUIOhX66kuuuEAWbKQhmizwC0UpgzqdUBsK2UP/B8Vf5Si4f7A0Ng+PmxdHf4YQk+Fpxic2kbETQzgqURRC2fGbvpSIHhpsXB9nJCX4Epng1NnwQUfHn8lBpzTHh/Q0Zrcbyce6ugkVKmMlTzGInAGqg42WgWRK9Ye16LHNI7ge3pDc6tep68bxz/juqgjS6I84eun/GR7SYa4Rjt2hca1KZ9EPmuEW8vC2CwyLMKjG0kWo4u5QN6zBX6xIlxPEAQSitETB3jYYLTxLRvYqZjp8zobRfDCixSSf8yf2Nil4Uw/PTjoEuI4KjJ6YwihjryVtpPrMP8+Z7YVFGLGQaMJdu2/+z0zpYJqBhp2ujn3F61ONwDOG7XD6s34MrsudxMRQp4O3xHZU5faMCFYVxzyAtZ6l48xLvx52bfvzkDFrivcE0etwIj7zufn9pj/YeI3bR2821X0dgJyl+UlBdrsRzfh7GLtx7h/tHGHMs1GdzByBXzzDmzUikbsXajcrbNRZby/1K7+6TGtUvSwKssBeENhe1SJQYEWar580X3ZX248+1iSZGMJ1Nxrfot/QfKmjiQjXYaT2jRrHN7bDGfAGRE0VYSKvJym6Jv2Sahi5dErvqh5Fk8t8qHOhPvVAVXYALWOrKbmQBzC05o5O35ndsgL9p3x3Ro1hbTuyAg8ABbvq9vgxDeNr17sY6pa///IyUVsTirFBA7EcwaZV2CFuj+O4/jiHKNGb3rV2kwQbbC16KTFgycNorIg1Cv6c2ADHKIebqeqofLLQc08YiyONEtdMznYnPab9VrF9LU3bh2vCDnJNGTBxN9TmQY9UGG5J2/moVq4u84i/7cW1lYFEUSmXhv0rxSzbpLjUpJjgHmboi0fcolu+FMmjsrcHHK7PYkMlNEzW22QrFIf/+FOziC3+mLNb6fxuQjEDaQBh9ns7d3/ugktvEuc3fO3xUZCtrZ9Mx7ulvZGpY/gz3zkEjABsgrAK379QVKUl7phjGXoSHfsowGVC/yLSaDfbG0vETKCJ4rGiJ3PCoLJSHzc+nbAs0nKM0Z9jHZMrKfxgLBUNxzjqHVAopxWBeA1cFlmNwaNgS2TQRitB1HgGLRXV6/IBIo38AD1KoUF+fiFAAIEuFe5KXQwjDU1gBocLOAOJpWJXMpzRFtebcLmLPGGCPoqXgZQW01fd9XCV4wGxCbGfR1PNnOqZUFoAukC1f1T2aLlYMyQ2xjggDqVwIz01yWVxSeLmFg+UFOHlE+y/4qj52qbtuttAzl74Zu+GO+GvKjBWxQACbpm1awniARvpBevJF3jWssPsxQ9q4tn+P82GWEkNuI/8LNO1h8GJw3GHy7CUEy7lN9zxveALdz2hpKEMDZc7G8Nzcb+oCPTBsimjhIvM7qJFWAAAAAAAAAA==",
  warning:
    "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",
  droplet:
    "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",
  snowflake:
    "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",
  star: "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",
  ice: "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",
  high_voltage:
    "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",
};
const FLUENT = {};
for (const [k, v] of Object.entries(FLUENT_DONNEES)) {
  const b = atob(v),
    o = new Uint8Array(b.length);
  for (let i = 0; i < b.length; i++) o[i] = b.charCodeAt(i);
  FLUENT[k] = URL.createObjectURL(new Blob([o], { type: "image/webp" }));
}

function iconeFluent(condition, nuit, taille = 40, anime = true) {
  const id = `f${++uid}`;
  const img = (n, x, y, s, cls = "", extra = "") =>
    `<image href="${FLUENT[n]}" x="${x}" y="${y}" width="${s}" height="${s}"${cls ? ` class="${cls}"` : ""}${extra}/>`;
  const defs = `<defs>
    <radialGradient id="${id}h"><stop offset="0" stop-color="#FFC83D" stop-opacity=".55"/><stop offset=".55" stop-color="#FFC83D" stop-opacity=".15"/><stop offset="1" stop-color="#FFC83D" stop-opacity="0"/></radialGradient>
    <radialGradient id="${id}n"><stop offset="0" stop-color="#FFF4CC" stop-opacity=".4"/><stop offset="1" stop-color="#FFE9A8" stop-opacity="0"/></radialGradient>
    <radialGradient id="${id}x"><stop offset="0" stop-color="#FFC24A" stop-opacity=".9"/><stop offset="1" stop-color="#FFB02E" stop-opacity="0"/></radialGradient>
    <linearGradient id="${id}f" x1="0" x2="1"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".25" stop-color="#F4F2FA" stop-opacity=".95"/><stop offset=".75" stop-color="#F4F2FA" stop-opacity=".95"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
    <filter id="${id}g"><feColorMatrix type="matrix" values=".86 0 0 0 0 0 .88 0 0 0 0 0 .94 0 0 0 0 0 1 0"/></filter>
    <filter id="${id}o"><feColorMatrix type="matrix" values=".5 0 0 0 0 0 .56 0 0 0 0 0 .78 0 0 0 0 0 1 0"/></filter>
  </defs>`;
  const nuage = (x, y, s, teinte = "", cls = "a-flotte") =>
    img("cloud", x, y, s, cls, teinte ? ` filter="url(#${id}${teinte})"` : "");
  const chute = (n, xs, y, s, cls, dur) =>
    xs
      .map((x, i) =>
        img(
          n,
          x,
          y + (i % 2) * 3,
          s,
          cls,
          ` style="animation-duration:${dur}s;animation-delay:${((-i * dur) / xs.length).toFixed(2)}s"`,
        ),
      )
      .join("");
  const etoile = (x, y, s, d) =>
    img("star", x, y, s, "a-scint", ` style="animation-delay:${d}s"`);
  const soleil = (x, y, s) =>
    `<circle class="a-halo" cx="${x + s / 2}" cy="${y + s / 2}" r="${s * 0.62}" fill="url(#${id}h)"/>${img("sun", x, y, s, "a-tourne")}`;
  const lune = (x, y, s) =>
    `<circle class="a-halo" cx="${x + s / 2}" cy="${y + s / 2}" r="${s * 0.6}" fill="url(#${id}n)"/>${img("crescent_moon", x, y, s, "a-lune")}`;
  const eclair = `<circle class="a-lueur" cx="34" cy="46" r="17" fill="url(#${id}x)"/>${img("high_voltage", 20, 31, 28, "a-eclair")}`;

  let c;
  switch (condition) {
    case "sunny":
    case "clear-night":
      c =
        nuit || condition === "clear-night"
          ? lune(7, 8, 44) +
            etoile(46, 6, 10, 0) +
            etoile(50, 38, 7, 1.1) +
            etoile(6, 44, 6, 0.6)
          : soleil(5, 5, 54);
      break;
    case "partlycloudy":
      c =
        (nuit ? lune(9, 5, 32) + etoile(41, 3, 8, 0.4) : soleil(7, 4, 38)) +
        nuage(11, 15, 51);
      break;
    case "cloudy":
      c = nuage(22, 6, 38, "g", "a-flotte b2") + nuage(3, 15, 50);
      break;
    case "fog":
      c =
        nuage(9, 0, 46, "g") +
        [
          [12, 44, 36],
          [18, 50.5, 38],
          [9, 57, 30],
        ]
          .map(
            ([x, y, l], i) =>
              `<rect class="a-brume${i % 2 ? " b2" : ""}" x="${x}" y="${y}" width="${l}" height="4" rx="2" fill="url(#${id}f)"/>`,
          )
          .join("");
      break;
    case "rainy":
      c =
        nuage(6, -5, 52, "g") +
        chute("droplet", [15, 27, 39], 41, 12, "a-goutte", 1.2);
      break;
    case "pouring":
      c =
        nuage(6, -5, 52, "o") +
        chute("droplet", [10, 19.5, 29, 38.5, 48], 41, 10.5, "a-goutte", 0.85);
      break;
    case "lightning":
      c = nuage(6, -6, 52, "o") + eclair;
      break;
    case "lightning-rainy":
      c =
        nuage(6, -6, 52, "o") +
        chute("droplet", [10, 46], 41, 10.5, "a-goutte", 0.9) +
        eclair;
      break;
    case "snowy":
      c =
        nuage(6, -5, 52) +
        chute("snowflake", [14, 27, 40], 41, 12, "a-flocon", 3);
      break;
    case "snowy-rainy":
      c =
        nuage(6, -5, 52, "g") +
        chute("snowflake", [13, 41], 41, 12, "a-flocon", 3) +
        chute("droplet", [27.5], 43, 11, "a-goutte", 1.2);
      break;
    case "hail":
      c =
        nuage(6, -5, 52, "o") +
        chute("ice", [15, 27, 39], 42, 11, "a-grele", 1.1);
      break;
    case "windy":
      c = img("dashing_away", 4, 6, 54, "a-souffle");
      break;
    case "windy-variant":
      c = nuage(20, 2, 42) + img("dashing_away", 0, 20, 40, "a-souffle");
      break;
    default:
      c = img("warning", 6, 6, 52, "a-halo");
  }
  return `<svg class="icone fluent${anime ? "" : " fixe"}" viewBox="0 0 64 64" width="${taille}" height="${taille}" aria-hidden="true">${defs}${c}</svg>`;
}

function icone(condition, nuit, taille = 40, anime = true) {
  return (icone.style === "dessin" ? iconeDessin : iconeFluent)(
    condition,
    nuit,
    taille,
    anime,
  );
}

/* ─── Ciel animé (canvas) ───────────────────────────────────────────────── */

const FONDS = {
  sunny: ["#4aa6ff", "#2a7ae8", "#1b5cc7"],
  "clear-night": ["#070f26", "#13224d", "#26397a"],
  "partlycloudy-j": ["#5ea2ea", "#3f82d2", "#5c88bd"],
  "partlycloudy-n": ["#0f1a36", "#20305a", "#36497a"],
  "cloudy-j": ["#8697ad", "#677a92", "#4f6179"],
  "cloudy-n": ["#1b222e", "#2b3444", "#3f4a5c"],
  "fog-j": ["#97a2ae", "#7a8693", "#626e7c"],
  "fog-n": ["#1f252e", "#323a45", "#48515d"],
  "rainy-j": ["#5f7895", "#465f7d", "#344b66"],
  "rainy-n": ["#121b28", "#223146", "#31435d"],
  "pouring-j": ["#4b6281", "#344b69", "#243852"],
  "pouring-n": ["#0d141f", "#1b283b", "#283a52"],
  lightning: ["#22253a", "#33375a", "#16182a"],
  "lightning-rainy": ["#1e2236", "#2e3354", "#141626"],
  "snowy-j": ["#86a6cc", "#6788b2", "#4f6e98"],
  "snowy-n": ["#202a3e", "#33415c", "#4a5b7e"],
  "snowy-rainy-j": ["#7f96b3", "#647d9c", "#4d6584"],
  "snowy-rainy-n": ["#1e2836", "#303d50", "#45556c"],
  hail: ["#55667c", "#3f5066", "#2e3d50"],
  "windy-j": ["#66a0dc", "#4d86c8", "#6b93c0"],
  "windy-n": ["#14203b", "#26365c", "#3a4e7c"],
  "windy-variant-j": ["#8199b6", "#647c9c", "#506887"],
  "windy-variant-n": ["#1a2335", "#2b374e", "#405068"],
};
function fond(cond, nuit) {
  const c =
    FONDS[cond] || FONDS[`${cond}-${nuit ? "n" : "j"}`] || FONDS["cloudy-j"];
  return `linear-gradient(170deg, ${c[0]} 0%, ${c[1]} 50%, ${c[2]} 100%)`;
}

class Ciel {
  constructor(canvas) {
    this.cv = canvas;
    this.ctx = canvas.getContext("2d");
    this.w = this.h = 0;
    this.obstacles = [];
    this.actif = false;
    this.p = {
      cond: "sunny",
      nuit: false,
      intensite: 1,
      vent: 0,
      cap: 0,
      statique: false,
    };
    this._boucle = (t) => this._frame(t);
  }
  taille(w, h) {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    this.w = w;
    this.h = h;
    this.cv.width = Math.round(w * dpr);
    this.cv.height = Math.round(h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this._construire();
  }
  regler(p) {
    const avant = `${this.p.cond}|${this.p.nuit}|${this.p.intensite.toFixed(2)}`;
    Object.assign(this.p, p);
    if (
      avant !== `${this.p.cond}|${this.p.nuit}|${this.p.intensite.toFixed(2)}`
    )
      this._construire();
  }
  demarrer() {
    if (this.actif) return;
    this.actif = true;
    this._t = null;
    if (this.p.statique) {
      this._dessiner(0);
      this.actif = false;
      return;
    }
    this._raf = requestAnimationFrame(this._boucle);
  }
  arreter() {
    this.actif = false;
    cancelAnimationFrame(this._raf);
  }

  _construire() {
    const { cond, nuit } = this.p,
      w = this.w,
      h = this.h;
    if (!w || !h) return;
    const aire = (w * h) / (420 * 900),
      k = this.p.intensite;
    const r = Math.random;
    const couches = new Set();
    const ajoute = (...c) => c.forEach((x) => couches.add(x));
    switch (cond) {
      case "sunny":
        nuit ? ajoute("etoiles", "filantes") : ajoute("soleil", "poussieres");
        break;
      case "clear-night":
        ajoute("etoiles", "filantes");
        break;
      case "partlycloudy":
        ajoute(nuit ? "etoiles" : "soleil", "nuages");
        break;
      case "cloudy":
        ajoute("nuages", "nuagesDenses");
        break;
      case "fog":
        ajoute("brouillard");
        break;
      case "rainy":
        ajoute("nuagesSombres", "pluie");
        break;
      case "pouring":
        ajoute("nuagesSombres", "pluie", "averse");
        break;
      case "lightning":
        ajoute("nuagesSombres", "orage");
        break;
      case "lightning-rainy":
        ajoute("nuagesSombres", "pluie", "averse", "orage");
        break;
      case "snowy":
        ajoute("nuages", "neige");
        break;
      case "snowy-rainy":
        ajoute("nuages", "neige", "pluie");
        break;
      case "hail":
        ajoute("nuagesSombres", "grele");
        break;
      case "windy":
        ajoute(nuit ? "etoiles" : "soleil", "vent");
        break;
      case "windy-variant":
        ajoute("nuages", "vent");
        break;
      default:
        ajoute("nuages");
    }
    this.couches = couches;
    const nb = (base) => Math.round(base * aire * k);

    this.gouttes = [];
    if (couches.has("pluie")) {
      const n = nb(
        couches.has("averse") ? 340 : cond === "snowy-rainy" ? 70 : 170,
      );
      for (let i = 0; i < n; i++) this.gouttes.push(this._goutte(true));
    }
    this.grelons = couches.has("grele")
      ? Array.from({ length: nb(110) }, () => this._grelon(true))
      : [];
    this.eclats = [];
    this.flocons = couches.has("neige")
      ? Array.from({ length: nb(cond === "snowy" ? 170 : 90) }, () => {
          const z = r();
          return {
            x: r() * w,
            y: r() * h,
            z,
            rr: 0.8 + z * 3.2,
            v: 18 + z * 55,
            ph: r() * 6.28,
            amp: 10 + r() * 25,
          };
        })
      : [];
    this.etoiles = couches.has("etoiles")
      ? Array.from(
          { length: Math.round((cond === "partlycloudy" ? 50 : 120) * aire) },
          () => ({
            x: r() * w,
            y: r() * h * 0.75,
            rr: 0.4 + r() * 1.3,
            ph: r() * 6.28,
            v: 0.6 + r() * 1.8,
          }),
        )
      : [];
    this.filante = null;
    this._prochaineFilante = 3 + r() * 6;
    this.poussieres = couches.has("poussieres")
      ? Array.from({ length: Math.round(40 * aire) }, () => ({
          x: r() * w,
          y: r() * h,
          rr: 0.6 + r() * 1.8,
          v: 4 + r() * 10,
          ph: r() * 6.28,
        }))
      : [];
    this.nuages = [];
    const nuageux = ["nuages", "nuagesDenses", "nuagesSombres"].filter((c) =>
      couches.has(c),
    );
    if (nuageux.length) {
      const n = couches.has("nuagesDenses")
        ? 7
        : couches.has("nuagesSombres")
          ? 6
          : 3;
      const teinte = couches.has("nuagesSombres")
        ? [40, 50, 65]
        : nuit
          ? [120, 135, 160]
          : [255, 255, 255];
      const alpha = couches.has("nuagesSombres") ? 0.45 : nuit ? 0.18 : 0.32;
      for (let i = 0; i < n; i++)
        this.nuages.push(this._nuage(teinte, alpha, i / n));
    }
    this.brumes = couches.has("brouillard")
      ? Array.from({ length: 6 }, (_, i) => ({
          y: (i + 0.5) * (h / 6),
          x: r() * w,
          l: w * (0.8 + r() * 0.8),
          e: 60 + r() * 90,
          v: (6 + r() * 14) * (i % 2 ? 1 : -1),
          a: 0.08 + r() * 0.1,
        }))
      : [];
    this.traits = couches.has("vent")
      ? Array.from({ length: Math.round(22 * aire + 6) }, () =>
          this._trait(true),
        )
      : [];
    this.flash = 0;
    this.eclair = null;
    this._prochainEclair = 2 + r() * 5;
  }
  _pente() {
    const v = borne(this.p.vent / 60, 0, 0.55);
    return -Math.sin(((this.p.cap || 0) * Math.PI) / 180) * v;
  }
  _goutte(init) {
    const z = Math.random(),
      w = this.w,
      h = this.h;
    const x = Math.random() * (w + 200) - 100;
    let arret = h + 10;
    if (z > 0.35 && Math.random() < 0.55) {
      const ob = this.obstacles.filter((o) => x >= o.x && x <= o.x + o.w);
      if (ob.length) arret = ob[Math.floor(Math.random() * ob.length)].y;
    }
    return {
      x,
      y: init ? Math.random() * h : -20 - Math.random() * 120,
      z,
      l: 9 + z * 22,
      v: 650 + z * 750,
      a: 0.12 + z * 0.4,
      e: 0.6 + z * 1.1,
      arret,
    };
  }
  _grelon(init) {
    const z = Math.random();
    return {
      x: Math.random() * this.w,
      y: init ? Math.random() * this.h : -10,
      z,
      v: 500 + z * 500,
      vy: 0,
      rr: 1 + z * 2,
      rebond: 0,
    };
  }
  _nuage(teinte, alpha, f) {
    const w = this.w,
      h = this.h,
      r = Math.random;
    const lw = 220 + r() * 260,
      lh = lw * 0.42;
    const off = document.createElement("canvas");
    off.width = Math.ceil(lw + 80);
    off.height = Math.ceil(lh + 80);
    const c = off.getContext("2d");
    c.filter = "blur(16px)";
    c.fillStyle = `rgba(${teinte},1)`;
    for (let i = 0; i < 7; i++) {
      c.beginPath();
      c.ellipse(
        40 + lw * (0.15 + r() * 0.7),
        40 + lh * (0.35 + r() * 0.4),
        lw * (0.14 + r() * 0.14),
        lh * (0.3 + r() * 0.25),
        0,
        0,
        6.29,
      );
      c.fill();
    }
    return {
      img: off,
      x: f * (w + lw) - lw * 0.5 + r() * 80,
      y: -lh * 0.3 + r() * Math.min(h * 0.45, 320),
      v: 4 + r() * 10,
      a: alpha * (0.6 + r() * 0.6),
      lw,
    };
  }
  _trait(init) {
    const r = Math.random;
    return {
      x: init ? r() * this.w : -200 - r() * 300,
      y: r() * this.h,
      l: 60 + r() * 140,
      v: 260 + r() * 340,
      a: 0.06 + r() * 0.12,
      ph: r() * 6.28,
    };
  }
  _frame(t) {
    if (!this.actif) return;
    const dt = this._t == null ? 0.016 : Math.min((t - this._t) / 1000, 0.05);
    this._t = t;
    this._dessiner(dt, t / 1000);
    this._raf = requestAnimationFrame(this._boucle);
  }
  _dessiner(dt, s = 0) {
    const c = this.ctx,
      w = this.w,
      h = this.h,
      r = Math.random;
    if (!w) return;
    c.clearRect(0, 0, w, h);
    const C = this.couches || new Set();

    if (C.has("soleil")) {
      const cx = w - Math.min(90, w * 0.2),
        cy = 40,
        rr = Math.max(w, 500) * 0.55 * (1 + Math.sin(s * 0.6) * 0.04);
      const g = c.createRadialGradient(cx, cy, 0, cx, cy, rr);
      g.addColorStop(0, "rgba(255,240,190,.55)");
      g.addColorStop(0.25, "rgba(255,225,150,.18)");
      g.addColorStop(1, "rgba(255,220,140,0)");
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
      c.save();
      c.translate(cx, cy);
      c.rotate(s * 0.03);
      for (let i = 0; i < 12; i++) {
        c.rotate(Math.PI / 6);
        const gr = c.createLinearGradient(0, 0, rr * 1.2, 0);
        gr.addColorStop(0, "rgba(255,245,210,.10)");
        gr.addColorStop(1, "rgba(255,245,210,0)");
        c.fillStyle = gr;
        c.beginPath();
        c.moveTo(0, 0);
        c.lineTo(rr * 1.2, -rr * 0.08);
        c.lineTo(rr * 1.2, rr * 0.08);
        c.fill();
      }
      c.restore();
    }
    for (const p of this.poussieres) {
      p.y -= p.v * dt;
      p.x += Math.sin(s * 0.5 + p.ph) * 6 * dt;
      if (p.y < -5) {
        p.y = h + 5;
        p.x = r() * w;
      }
      c.fillStyle = `rgba(255,248,220,${0.25 + 0.25 * Math.sin(s * 1.3 + p.ph)})`;
      c.beginPath();
      c.arc(p.x, p.y, p.rr, 0, 6.29);
      c.fill();
    }
    for (const e of this.etoiles) {
      const a = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(s * e.v + e.ph));
      c.fillStyle = `rgba(255,255,255,${a.toFixed(3)})`;
      c.beginPath();
      c.arc(e.x, e.y, e.rr, 0, 6.29);
      c.fill();
    }
    if (C.has("filantes") && dt) {
      this._prochaineFilante -= dt;
      if (!this.filante && this._prochaineFilante <= 0) {
        this.filante = {
          x: r() * w * 0.7 + w * 0.2,
          y: r() * h * 0.3,
          vx: -(500 + r() * 300),
          vy: 180 + r() * 120,
          vie: 0,
        };
        this._prochaineFilante = 6 + r() * 10;
      }
      const f = this.filante;
      if (f) {
        f.vie += dt;
        f.x += f.vx * dt;
        f.y += f.vy * dt;
        const a = Math.max(0, 1 - f.vie / 0.9);
        const g = c.createLinearGradient(
          f.x,
          f.y,
          f.x - f.vx * 0.18,
          f.y - f.vy * 0.18,
        );
        g.addColorStop(0, `rgba(255,255,255,${a})`);
        g.addColorStop(1, "rgba(255,255,255,0)");
        c.strokeStyle = g;
        c.lineWidth = 1.6;
        c.lineCap = "round";
        c.beginPath();
        c.moveTo(f.x, f.y);
        c.lineTo(f.x - f.vx * 0.18, f.y - f.vy * 0.18);
        c.stroke();
        if (a <= 0) this.filante = null;
      }
    }
    for (const n of this.nuages) {
      n.x += n.v * dt;
      if (n.x > w + 40) n.x = -n.lw - 80;
      c.globalAlpha = n.a;
      c.drawImage(n.img, n.x, n.y);
      c.globalAlpha = 1;
    }
    for (const b of this.brumes) {
      b.x += b.v * dt;
      if (b.x > w + b.l / 2) b.x = -b.l / 2;
      if (b.x < -b.l / 2) b.x = w + b.l / 2;
      const g = c.createRadialGradient(b.x, b.y, 0, b.x, b.y, b.l / 2);
      g.addColorStop(0, `rgba(235,240,245,${b.a})`);
      g.addColorStop(1, "rgba(235,240,245,0)");
      c.save();
      c.translate(b.x, b.y);
      c.scale(1, b.e / (b.l / 2));
      c.translate(-b.x, -b.y);
      c.fillStyle = g;
      c.beginPath();
      c.arc(b.x, b.y, b.l / 2, 0, 6.29);
      c.fill();
      c.restore();
    }
    for (const t of this.traits) {
      t.x += t.v * dt;
      if (t.x > w + 50) Object.assign(t, this._trait(false));
      const y = t.y + Math.sin(s * 2 + t.ph) * 6;
      const g = c.createLinearGradient(t.x - t.l, y, t.x, y);
      g.addColorStop(0, "rgba(255,255,255,0)");
      g.addColorStop(1, `rgba(255,255,255,${t.a})`);
      c.strokeStyle = g;
      c.lineWidth = 1.4;
      c.lineCap = "round";
      c.beginPath();
      c.moveTo(t.x - t.l, y);
      c.quadraticCurveTo(t.x - t.l / 2, y - 6, t.x, y);
      c.stroke();
    }
    if (this.gouttes.length) {
      const pente = this._pente();
      c.lineCap = "round";
      for (const d of this.gouttes) {
        d.y += d.v * dt;
        d.x += d.v * pente * dt;
        if (d.y >= d.arret) {
          if (d.z > 0.45 && dt) this._eclabousser(d.x, d.arret, d.z);
          Object.assign(d, this._goutte(false));
          continue;
        }
        c.strokeStyle = `rgba(210,228,255,${d.a})`;
        c.lineWidth = d.e;
        c.beginPath();
        c.moveTo(d.x, d.y);
        c.lineTo(d.x - d.l * pente, d.y - d.l);
        c.stroke();
      }
    }
    for (const g of this.grelons) {
      g.vy = g.vy || g.v;
      g.y += g.vy * dt;
      g.vy += 900 * dt * (g.rebond ? 1 : 0);
      if (g.y > h - 4 && !g.rebond) {
        g.rebond = 1;
        g.vy = -g.v * 0.3;
        g.y = h - 4;
      }
      if (g.y > h + 10 || (g.rebond && g.y > h))
        Object.assign(g, this._grelon(false));
      c.fillStyle = `rgba(240,248,255,${0.4 + g.z * 0.5})`;
      c.beginPath();
      c.arc(g.x, g.y, g.rr, 0, 6.29);
      c.fill();
    }
    if (this.eclats.length) {
      c.fillStyle = "rgba(215,232,255,.55)";
      this.eclats = this.eclats.filter((e) => {
        e.vie += dt;
        e.x += e.vx * dt;
        e.y += e.vy * dt;
        e.vy += 900 * dt;
        if (e.vie > 0.32) return false;
        c.globalAlpha = 1 - e.vie / 0.32;
        c.beginPath();
        c.arc(e.x, e.y, e.rr, 0, 6.29);
        c.fill();
        return true;
      });
      c.globalAlpha = 1;
    }
    for (const f of this.flocons) {
      f.y += f.v * dt;
      const x =
        f.x + Math.sin(s * 0.8 + f.ph) * f.amp + this._pente() * f.y * 0.5;
      if (f.y > h + 5) {
        f.y = -5;
        f.x = r() * w;
      }
      if (f.z > 0.7) {
        const g = c.createRadialGradient(x, f.y, 0, x, f.y, f.rr * 1.6);
        g.addColorStop(0, "rgba(255,255,255,.95)");
        g.addColorStop(1, "rgba(255,255,255,0)");
        c.fillStyle = g;
        c.beginPath();
        c.arc(x, f.y, f.rr * 1.6, 0, 6.29);
        c.fill();
      } else {
        c.fillStyle = `rgba(255,255,255,${0.45 + f.z * 0.5})`;
        c.beginPath();
        c.arc(x, f.y, f.rr, 0, 6.29);
        c.fill();
      }
    }
    if (C.has("orage") && dt) {
      this._prochainEclair -= dt;
      if (this._prochainEclair <= 0) {
        this.flash = 1;
        this._double = r() < 0.6 ? 0.18 : 0;
        this.eclair = {
          pts: this._zigzag(w * (0.15 + r() * 0.7), 0, h * (0.45 + r() * 0.35)),
          vie: 0,
        };
        this._prochainEclair = 3 + r() * 7;
      }
      if (this._double > 0) {
        this._double -= dt;
        if (this._double <= 0) this.flash = 0.8;
      }
      if (this.flash > 0) {
        c.fillStyle = `rgba(220,225,255,${(this.flash * 0.35).toFixed(3)})`;
        c.fillRect(0, 0, w, h);
        this.flash = Math.max(0, this.flash - dt * 4);
      }
      if (this.eclair) {
        const e = this.eclair;
        e.vie += dt;
        const a = Math.max(0, 1 - e.vie / 0.35);
        c.save();
        c.shadowColor = "rgba(190,200,255,.9)";
        c.shadowBlur = 18;
        c.strokeStyle = `rgba(255,255,255,${a})`;
        c.lineWidth = 2.2;
        c.lineJoin = "round";
        c.beginPath();
        e.pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
        c.stroke();
        c.restore();
        if (a <= 0) this.eclair = null;
      }
    }
  }
  _eclabousser(x, y, z) {
    if (this.eclats.length > 160) return;
    const n = 2 + Math.round(Math.random() * 2);
    for (let i = 0; i < n; i++)
      this.eclats.push({
        x,
        y,
        vx: (Math.random() - 0.5) * 120,
        vy: -(60 + Math.random() * 120) * z,
        rr: 0.7 + z * 0.8,
        vie: 0,
      });
  }
  _zigzag(x, y, yFin) {
    const pts = [[x, y]];
    while (y < yFin) {
      y += 12 + Math.random() * 22;
      x += (Math.random() - 0.5) * 34;
      pts.push([x, y]);
    }
    return pts;
  }
}

/* ─── Courbe lissée ─────────────────────────────────────────────────────── */

function courbe(pts) {
  if (pts.length < 2) return "";
  let d = `M${pts[0][0]},${pts[0][1].toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i],
      p1 = pts[i],
      p2 = pts[i + 1],
      p3 = pts[i + 2] || p2;
    d += ` C${(p1[0] + (p2[0] - p0[0]) / 6).toFixed(1)},${(p1[1] + (p2[1] - p0[1]) / 6).toFixed(1)} ${(p2[0] - (p3[0] - p1[0]) / 6).toFixed(1)},${(p2[1] - (p3[1] - p1[1]) / 6).toFixed(1)} ${p2[0]},${p2[1].toFixed(1)}`;
  }
  return d;
}

/* ─── Styles ────────────────────────────────────────────────────────────── */

const STYLE = `
:host { display: block; container-type: inline-size; }
* { box-sizing: border-box; }
ha-card { position: relative; overflow: hidden; isolation: isolate;
  --t1: var(--primary-text-color); --t2: var(--secondary-text-color); --pan: color-mix(in srgb, var(--primary-text-color) 4%, transparent);
  --pan-bord: transparent; --piste: color-mix(in srgb, var(--primary-text-color) 10%, transparent); --bleu: #3d8be0; --div: var(--divider-color); --accent: var(--primary-color, #03a9f4); }
ha-card.immersif { color: #fff; background: var(--fond); border: none; transition: background 1.2s;
  --t1: #fff; --t2: rgba(255,255,255,.74); --pan: rgba(255,255,255,.12); --pan-bord: rgba(255,255,255,.18);
  --piste: rgba(255,255,255,.2); --bleu: #9fd0ff; --div: rgba(255,255,255,.16); --accent: #fff; }
ha-card.immersif::before { content: ""; position: absolute; inset: 0; z-index: -1; pointer-events: none;
  background: linear-gradient(180deg, rgba(0,0,0,0) 35%, rgba(0,0,0,.22)); }
canvas.fx { position: absolute; inset: 0; width: 100%; height: 100%; z-index: 0; pointer-events: none; }
.corps { position: relative; z-index: 1; display: grid; gap: 12px; padding: 12px; grid-template-columns: minmax(0, 1fr); grid-auto-flow: row dense; }
.pan { position: relative; border-radius: 22px; padding: 14px; background: var(--pan); border: 1px solid var(--pan-bord); }
.immersif .pan { backdrop-filter: blur(16px) saturate(140%); -webkit-backdrop-filter: blur(16px) saturate(140%);
  box-shadow: 0 8px 24px rgba(0,0,0,.08), inset 0 1px 0 rgba(255,255,255,.12); }
.titre { flex-wrap: wrap; margin: 0 0 10px; font-size: 12.5px; font-weight: 600; letter-spacing: .06em; text-transform: uppercase; color: var(--t2);
  display: flex; align-items: center; gap: 6px; }
.titre ha-icon { --mdc-icon-size: 16px; }
.titre .resume { margin-left: auto; text-transform: none; letter-spacing: 0; font-weight: 400; font-size: 12.5px; text-align: right; }
.vide { color: var(--t2); padding: 18px 0; font-size: 14px; }

/* Ciel */
.ciel { position: relative; color: #fff; padding: 12px 10px 6px; cursor: pointer; text-shadow: 0 1px 3px rgba(0,0,0,.18); }
.classique .ciel { margin: -12px -12px 0; padding: 20px 22px 18px; overflow: hidden; background: var(--fond); border-radius: var(--ha-card-border-radius, 12px) var(--ha-card-border-radius, 12px) 0 0; }
.ciel-g { position: relative; z-index: 1; display: grid; grid-template-columns: 1fr auto; grid-template-areas: "horloge lieu" "principal principal" "puces puces"; column-gap: 12px; }
.g-horloge { grid-area: horloge; } .lieu { grid-area: lieu; } .principal { grid-area: principal; } .puces { grid-area: puces; }
.horloge { font-size: 46px; font-weight: 200; line-height: 1; letter-spacing: -1px; font-variant-numeric: tabular-nums; }
.horloge .sec { opacity: .55; animation: battre 2s steps(1) infinite; }
.date { font-size: 14.5px; opacity: .9; margin-top: 4px; }
.lieu { font-size: 13px; opacity: .9; display: flex; align-items: center; gap: 4px; white-space: nowrap; align-self: start; }
.lieu ha-icon { --mdc-icon-size: 16px; }
.principal { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-top: 8px; }
.temp { font-size: 96px; font-weight: 200; line-height: .95; letter-spacing: -4px; display: flex; }
.temp sup { font-size: .38em; letter-spacing: 0; margin: .1em 0 0 4px; font-weight: 300; }
.cond { font-size: 19px; font-weight: 500; margin-top: 4px; }
.sous { font-size: 14px; opacity: .88; margin-top: 2px; }
.principal .icone { width: 140px; height: 140px; flex: none; margin: -10px -6px -10px 0; filter: drop-shadow(0 10px 18px rgba(0,0,0,.2)); }
.puces { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 12px; }
.puce { display: inline-flex; align-items: center; gap: 5px; padding: 5px 11px; border-radius: 999px; font-size: 12.5px; font-weight: 500;
  background: rgba(255,255,255,.18); border: 1px solid rgba(255,255,255,.22); backdrop-filter: blur(8px); -webkit-backdrop-filter: blur(8px); text-shadow: none; }
.puce ha-icon { --mdc-icon-size: 15px; }
.pastille { width: 8px; height: 8px; border-radius: 50%; box-shadow: 0 0 0 2px rgba(255,255,255,.35); }

.alerte { display: flex; gap: 10px; align-items: center; font-size: 14px; cursor: pointer;
  background: color-mix(in srgb, var(--c) 28%, var(--pan)); border-color: color-mix(in srgb, var(--c) 60%, transparent); }
.alerte ha-icon { color: var(--c); animation: battre 2.4s ease-in-out infinite; }

/* Heures */
.defile { overflow-x: auto; overflow-y: hidden; scrollbar-width: none; -webkit-overflow-scrolling: touch; margin: 0 -14px -6px; padding: 0 10px 6px;
  mask-image: linear-gradient(90deg, transparent 0, #000 14px, #000 calc(100% - 24px), transparent); scroll-snap-type: x proximity; }
.defile::-webkit-scrollbar { display: none; }
.bande { position: relative; }
.defile { touch-action: pan-x pan-y; cursor: grab; user-select: none; -webkit-user-select: none; overscroll-behavior-x: contain; }
.defile.tire { cursor: grabbing; scroll-snap-type: none; }
.bande button { position: absolute; top: 50%; width: 34px; height: 34px; margin-top: -17px; border-radius: 50%; border: 1px solid var(--pan-bord);
  display: grid; place-items: center; padding: 0; cursor: pointer; color: var(--t1); opacity: 0; pointer-events: none; transition: opacity .2s;
  background: color-mix(in srgb, var(--card-background-color, #fff) 55%, transparent); backdrop-filter: blur(10px); -webkit-backdrop-filter: blur(10px);
  box-shadow: 0 2px 8px rgba(0,0,0,.18); }
.immersif .bande button { background: rgba(255,255,255,.22); }
.bande button ha-icon { --mdc-icon-size: 22px; }
.fl-g { left: -6px; } .fl-d { right: -6px; }
.bande.a-gauche .fl-g, .bande.a-droite .fl-d { opacity: 1; pointer-events: auto; }
.defile svg { display: block; }
.defile text { fill: var(--t1); font-family: inherit; }
.defile .h { font-size: 12.5px; fill: var(--t2); font-weight: 500; }
.defile .h.fort { fill: var(--t1); font-weight: 700; }
.defile .t { font-size: 15.5px; font-weight: 600; }
.defile .p { font-size: 11px; fill: var(--bleu); font-weight: 600; }
.defile .v { font-size: 11px; fill: var(--t2); }
.defile .fl { fill: var(--t2); }
.defile .maint { fill: var(--t1); opacity: .1; }
.defile .sep { stroke: var(--div); stroke-dasharray: 3 4; }

/* Jours */
.jour { display: grid; grid-template-columns: minmax(84px, 1fr) 52px 28px minmax(60px, 1.6fr) 28px; align-items: center; gap: 8px; min-height: 48px; font-size: 15px; }
.jour + .jour { border-top: 1px solid var(--div); }
.jour .nom { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; font-weight: 500; }
.jour .ic { display: flex; flex-direction: column; align-items: center; line-height: 1; }
.jour .pluie { font-size: 10.5px; color: var(--bleu); font-weight: 600; white-space: nowrap; margin-top: 1px; }
.jour .min { color: var(--t2); text-align: right; }
.jour .max { font-weight: 600; }
.barre { position: relative; height: 6px; border-radius: 3px; background: var(--piste); }
.barre i { position: absolute; top: 0; bottom: 0; border-radius: 3px; box-shadow: 0 0 10px -2px currentColor; }
.barre b { position: absolute; top: 50%; width: 11px; height: 11px; margin: -5.5px 0 0 -5.5px; border-radius: 50%; background: #fff;
  box-shadow: 0 0 0 2.5px rgba(0,0,0,.35); }

/* Tuiles */
.tuiles { display: grid; gap: 12px; grid-template-columns: repeat(2, minmax(0, 1fr)); align-content: start; }
.tuile { min-height: 128px; display: flex; flex-direction: column; cursor: pointer; transition: transform .2s; }
.tuile:active { transform: scale(.97); }
.tuile .lib { font-size: 12px; font-weight: 600; letter-spacing: .05em; text-transform: uppercase; color: var(--t2); display: flex; align-items: center; gap: 5px; }
.tuile .lib ha-icon { --mdc-icon-size: 16px; }
.tuile .val { font-size: 30px; font-weight: 300; margin-top: 6px; line-height: 1.1; }
.tuile .val small { font-size: 14px; color: var(--t2); margin-left: 3px; font-weight: 400; }
.tuile .txt { font-size: 12.5px; color: var(--t2); margin-top: auto; padding-top: 6px; line-height: 1.35; }
.tuile .ligne { display: flex; align-items: center; justify-content: space-between; gap: 6px; }
.jauge { position: relative; height: 6px; border-radius: 3px; margin-top: 10px; }
.jauge b { position: absolute; top: 50%; width: 13px; height: 13px; margin: -6.5px 0 0 -6.5px; border-radius: 50%; background: #fff; box-shadow: 0 0 0 3px rgba(0,0,0,.4); }
.mini { flex: none; overflow: visible; }
.mini text { font-size: 9px; fill: var(--t2); font-weight: 700; }
.fleche { transition: transform 1s cubic-bezier(.3,1.5,.6,1); transform-origin: 29px 29px; }

/* Animations des icônes */
.icone .a-rayons { transform-origin: center; transform-box: fill-box; animation: tourne 30s linear infinite; }
.icone .a-halo { transform-origin: center; transform-box: fill-box; animation: pulse 4.5s ease-in-out infinite; }
.icone .a-nuage { animation: flotte 7s ease-in-out infinite alternate; }
.icone .a-nuage.b2 { animation-duration: 9s; animation-direction: alternate-reverse; }
.icone .a-goutte { animation: goutte 1.15s cubic-bezier(.45,0,1,1) infinite; }
.icone .a-flocon { transform-origin: center; transform-box: fill-box; animation: flocon 3s linear infinite; }
.icone .a-eclair { animation: eclair 3.4s ease-in-out infinite; }
.icone .a-lueur { transform-origin: center; transform-box: fill-box; animation: lueur 3.4s ease-in-out infinite; }
.icone .a-brume { animation: brume 4.5s ease-in-out infinite alternate; }
.icone .a-brume.b2 { animation-direction: alternate-reverse; animation-duration: 5.5s; }
.icone .a-vent { stroke-dasharray: 46 18; animation: vent 2.2s linear infinite; }
.icone .a-vent.b2 { animation-duration: 2.8s; } .icone .a-vent.b3 { stroke-dasharray: 12 8; animation-duration: 1.6s; }
.icone .a-scint { transform-origin: center; transform-box: fill-box; animation: scint 2.8s ease-in-out infinite; }
.icone .a-lune { transform-origin: 32px 32px; animation: balance 8s ease-in-out infinite alternate; }
.icone .a-grele { animation: grele 1.1s cubic-bezier(.5,0,1,1) infinite; }
.icone image { transform-box: fill-box; transform-origin: center; }
.icone .a-tourne { animation: tourne 40s linear infinite; }
.icone .a-flotte { animation: flotte3d 4s ease-in-out infinite alternate; }
.icone .a-flotte.b2 { animation-duration: 5.5s; animation-direction: alternate-reverse; }
.icone .a-souffle { animation: souffle 2.6s ease-in-out infinite; }
.icone.fluent .a-goutte { animation-name: goutte3d; animation-timing-function: cubic-bezier(.45,0,1,1); animation-iteration-count: infinite; }
.icone.fluent .a-flocon { animation-name: flocon3d; animation-timing-function: linear; animation-iteration-count: infinite; }
.icone.fluent .a-grele { animation: grele3d 1.1s cubic-bezier(.5,0,1,1) infinite; }
.icone.fluent .a-lune { transform-origin: center; animation: balance 8s ease-in-out infinite alternate; }
@keyframes flotte3d { from { transform: translate(-1px, -.8px); } to { transform: translate(1px, .8px); } }
@keyframes souffle { 0%, 100% { transform: translateX(-2px); opacity: .9; } 50% { transform: translateX(3px); opacity: 1; } }
@keyframes goutte3d { 0% { transform: translateY(-4px) scale(.8); opacity: 0; } 20% { opacity: 1; } 75% { opacity: 1; } 100% { transform: translateY(11px) scale(1); opacity: 0; } }
@keyframes flocon3d { 0% { transform: translateY(-4px) rotate(0); opacity: 0; } 20% { opacity: 1; } 80% { opacity: 1; } 100% { transform: translateY(11px) rotate(150deg); opacity: 0; } }
@keyframes grele3d { 0% { transform: translateY(-4px); opacity: 0; } 25% { opacity: 1; } 65% { transform: translateY(8px); } 80% { transform: translateY(5px) rotate(20deg); } 100% { transform: translateY(9px) rotate(30deg); opacity: 0; } }
.icone.fixe * { animation: none !important; }
.sur-clair .pan .icone { filter: drop-shadow(0 1px 1.5px rgba(25,45,80,.3)); }
.sur-clair .pan .icone .a-vent { stroke: #8D9EB4; }
.sur-clair .pan .icone .a-brume { fill: #A3B1C3; }
.sur-clair .pan .icone .a-blanc { stroke: #6FA8E0; }
@keyframes tourne { to { transform: rotate(360deg); } }
@keyframes pulse { 50% { transform: scale(1.1); opacity: .7; } }
@keyframes flotte { from { transform: translateX(-1.4px); } to { transform: translateX(1.4px); } }
@keyframes goutte { 0% { transform: translateY(-3px); opacity: 0; } 18% { opacity: 1; } 75% { opacity: 1; } 100% { transform: translateY(10px); opacity: 0; } }
@keyframes flocon { 0% { transform: translateY(-3px) rotate(0); opacity: 0; } 20% { opacity: 1; } 80% { opacity: 1; } 100% { transform: translateY(9px) rotate(90deg); opacity: 0; } }
@keyframes eclair { 0%, 38%, 54%, 100% { opacity: 1; } 42%, 50% { opacity: .1; } 46% { opacity: 1; } }
@keyframes lueur { 0%, 38%, 54%, 100% { opacity: .5; transform: scale(1); } 46% { opacity: 1; transform: scale(1.25); } 42%, 50% { opacity: 0; } }
@keyframes brume { from { transform: translateX(-3.5px); } to { transform: translateX(3.5px); } }
@keyframes vent { to { stroke-dashoffset: -64; } }
@keyframes scint { 0%, 100% { transform: scale(.45); opacity: .35; } 50% { transform: scale(1.1); opacity: 1; } }
@keyframes balance { from { transform: rotate(-7deg); } to { transform: rotate(5deg); } }
@keyframes grele { 0% { transform: translateY(-4px); opacity: 0; } 25% { opacity: 1; } 65% { transform: translateY(7px); } 80% { transform: translateY(4px); } 100% { transform: translateY(8px); opacity: 0; } }
@keyframes battre { 50% { opacity: .35; } }
@keyframes apparait { from { opacity: 0; transform: translateY(8px); } }
.corps > * { animation: apparait .5s ease-out backwards; }
.corps > *:nth-child(2) { animation-delay: .06s; } .corps > *:nth-child(3) { animation-delay: .12s; } .corps > *:nth-child(4) { animation-delay: .18s; } .corps > *:nth-child(5) { animation-delay: .24s; }
@media (prefers-reduced-motion: reduce) { .icone *, .corps > *, .horloge .sec, .alerte ha-icon { animation: none !important; } }

.pleine { grid-column: 1 / -1; }
.corps > .pan:not(.pleine) { align-self: start; }

@container (min-width: 700px) {
  .corps { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 14px; padding: 16px; }
  .ciel { padding: 14px 12px 8px; }
  .classique .ciel { margin: -16px -16px 0; padding: 26px 30px 22px; }
  .ciel-g { grid-template-areas: "lieu principal" "horloge principal" "puces principal"; column-gap: 24px; }
  .g-horloge { align-self: center; padding: 6px 0 12px; }
  .horloge { font-size: 84px; letter-spacing: -3px; }
  .date { font-size: 17px; }
  .principal { margin-top: 0; flex-direction: row-reverse; gap: 12px; text-align: right; }
  .temp { font-size: 120px; }
  .principal .icone { width: 170px; height: 170px; }
  .puces { align-self: end; }
}
@container (min-width: 1100px) {
  .corps { grid-template-columns: minmax(0, 1fr) minmax(0, 1.25fr); }
  .tuiles { grid-template-columns: repeat(3, minmax(0, 1fr)); }
}
@container (max-width: 480px) {
  .titre .resume { flex-basis: 100%; margin-left: 22px; text-align: left; }
  .mini { width: 42px; height: auto; flex-shrink: 1; min-width: 0; }
  .tuile .val { font-size: 26px; }
  .tuile .lib { letter-spacing: .02em; }
}
@container (max-width: 380px) {
  .temp { font-size: 76px; }
  .principal .icone { width: 112px; height: 112px; }
  .horloge { font-size: 40px; }
  .jour { grid-template-columns: minmax(78px, 1fr) 46px 26px minmax(44px, 1.4fr) 26px; gap: 6px; font-size: 14px; }
}
`;

/* ─── La carte ──────────────────────────────────────────────────────────── */

class MeteoCard extends HTMLElement {
  static getStubConfig(hass) {
    return {
      entity:
        Object.keys(hass.states).find((e) => e.startsWith("weather.")) ||
        "weather.maison",
    };
  }
  static getConfigElement() {
    return document.createElement("meteo-card-editor");
  }

  setConfig(config) {
    if (
      !config ||
      !config.entity ||
      !String(config.entity).startsWith("weather.")
    )
      throw new Error("meteo-card : « entity » doit être une entité weather.*");
    const ancienne = this._config?.entity,
      ancienStyle = this._config?.style;
    this._config = { ...DEFAUTS, ...config };
    if (ancienne && ancienne !== config.entity) {
      this._desabonner();
      this._fc = null;
    }
    this._fc = this._fc || { hourly: null, daily: null };
    if (this.shadowRoot && ancienStyle !== this._config.style)
      this._squelette();
    this._signature = null;
    this._abonner();
    this._planifier();
  }

  set hass(hass) {
    this._hass = hass;
    this._abonner();
    const sig = this._entites().map((e) => hass.states[e]);
    if (!this._signature || sig.some((s, i) => s !== this._signature[i])) {
      this._signature = sig;
      this._planifier();
    }
  }

  getCardSize() {
    return 14;
  }
  getGridOptions() {
    return { columns: "full", rows: "auto", min_columns: 6 };
  }

  connectedCallback() {
    this._abonner();
    this._minuteur = setInterval(() => this._tic(), 1000);
    this._visible = () => this._effets();
    document.addEventListener("visibilitychange", this._visible);
    this._planifier();
  }
  disconnectedCallback() {
    clearInterval(this._minuteur);
    document.removeEventListener("visibilitychange", this._visible);
    this._desabonner();
    this._ro?.disconnect();
    this._io?.disconnect();
    this._ciel?.arreter();
  }

  _entites() {
    const c = this._config || {};
    return [
      c.entity,
      c.sun,
      c.temperature_sensor,
      c.humidity_sensor,
      c.uv_sensor,
      c.rain_chance_sensor,
      c.air_quality_sensor,
      c.alert_sensor,
      c.condition_sensor,
    ].filter(Boolean);
  }
  _abonner() {
    if (this._abos || !this._hass || !this._config || !this.isConnected) return;
    const entity = this._config.entity;
    this._abos = ["hourly", "daily"].map((type) =>
      this._hass.connection
        .subscribeMessage(
          (ev) => {
            this._fc[type] = ev.forecast || [];
            this._planifier();
          },
          {
            type: "weather/subscribe_forecast",
            forecast_type: type,
            entity_id: entity,
          },
        )
        .catch(() => {
          this._fc[type] = [];
          this._planifier();
          return null;
        }),
    );
  }
  _desabonner() {
    if (!this._abos) return;
    this._abos.forEach((p) =>
      p.then((f) => typeof f === "function" && f()).catch(() => {}),
    );
    this._abos = null;
  }
  _planifier() {
    if (this._rendu) return;
    this._rendu = requestAnimationFrame(() => {
      this._rendu = null;
      this._dessiner();
    });
  }

  /* ─── Outils ─── */
  get _lang() {
    return this._hass?.locale?.language || this._hass?.language || "fr";
  }
  _fmt(d, o) {
    return new Intl.DateTimeFormat(this._lang, {
      timeZone: this._hass?.config?.time_zone,
      ...o,
    }).format(d);
  }
  _minutes(d) {
    const [h, m] = this._fmt(d, {
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .split(":")
      .map(Number);
    return h * 60 + m;
  }
  _h(d) {
    return parseInt(this._fmt(d, { hour: "numeric", hourCycle: "h23" }), 10);
  }
  _hhmm(d) {
    return this._fmt(d, {
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    });
  }
  _date(d) {
    const t = this._fmt(d, { weekday: "long", day: "numeric", month: "long" });
    return t.charAt(0).toUpperCase() + t.slice(1);
  }
  _jour(d) {
    return this._fmt(d, { year: "numeric", month: "2-digit", day: "2-digit" });
  }
  _n(v, dec = 0) {
    return v == null
      ? "–"
      : new Intl.NumberFormat(this._lang, {
          maximumFractionDigits: dec,
        }).format(v);
  }
  _etat(id) {
    const s = id && this._hass?.states[id];
    return s && !["unknown", "unavailable"].includes(s.state) ? s : null;
  }
  _vigilance(e) {
    return (
      { Vert: "verte", Jaune: "jaune", Orange: "orange", Rouge: "rouge" }[e] ||
      String(e).toLowerCase()
    );
  }
  _soleil() {
    const s = this._etat(this._config.sun);
    if (!s) return null;
    const lever = new Date(s.attributes.next_rising),
      coucher = new Date(s.attributes.next_setting);
    return {
      lever,
      coucher,
      mLever: this._minutes(lever),
      mCoucher: this._minutes(coucher),
      leve: s.state === "above_horizon",
    };
  }
  _nuit(d, sol) {
    if (!sol) return false;
    const m = this._minutes(d);
    return m < sol.mLever || m >= sol.mCoucher;
  }
  _temp(w) {
    const s = this._etat(this._config.temperature_sensor);
    return num(s ? s.state : w.attributes.temperature);
  }
  _quand(d, maintenant) {
    const k = this._jour(d);
    const j =
      k === this._jour(maintenant)
        ? ""
        : k === this._jour(new Date(maintenant.getTime() + 86400000))
          ? "demain "
          : `${this._fmt(d, { weekday: "long" })} `;
    return `${j}vers ${this._h(d)} h`;
  }
  _prochainePluie(maintenant) {
    return (this._fc.hourly || []).find(
      (f) =>
        new Date(f.datetime) > maintenant &&
        ((num(f.precipitation) || 0) >= 0.2 ||
          (num(f.precipitation_probability) || 0) >= 50),
    );
  }
  _plusInfo(entityId) {
    if (!entityId) return;
    const ev = new Event("hass-more-info", { bubbles: true, composed: true });
    ev.detail = { entityId };
    this.dispatchEvent(ev);
  }

  /* ─── Squelette et effets ─── */
  _squelette() {
    if (!this.shadowRoot) this.attachShadow({ mode: "open" });
    this._ro?.disconnect();
    this._io?.disconnect();
    this._ciel?.arreter();
    const immersif = this._config.style !== "classic";
    this.shadowRoot.innerHTML = `<style>${STYLE}</style><ha-card class="${immersif ? "immersif" : "classique sur-clair"}"><canvas class="fx"></canvas><div class="corps"></div></ha-card>`;
    this._carte = this.shadowRoot.querySelector("ha-card");
    this._corps = this.shadowRoot.querySelector(".corps");
    this._canvas = this.shadowRoot.querySelector("canvas");
    this._ciel = new Ciel(this._canvas);
    this._dejaRendu = false;
    this._ro = new ResizeObserver(() => this._dimensionner());
    this._ro.observe(this._carte);
    this._io = new IntersectionObserver((e) => {
      this._dansVue = e[0].isIntersecting;
      this._effets();
    });
    this._io.observe(this);
    this._corps.addEventListener("click", (e) => {
      const t = e.target.closest("[data-entite]");
      if (t) this._plusInfo(t.dataset.entite);
    });
  }
  _dimensionner() {
    if (!this._carte) return;
    const classique = this._config.style === "classic";
    const hote = classique
      ? this.shadowRoot.querySelector(".ciel")
      : this._carte;
    if (!hote) return;
    if (classique && this._canvas.parentElement !== hote)
      hote.prepend(this._canvas);
    const r = hote.getBoundingClientRect();
    if (!r.width) return;
    this._ciel.obstacles = classique
      ? []
      : [...this._corps.querySelectorAll(".pan")]
          .map((p) => {
            const q = p.getBoundingClientRect();
            return {
              x: q.left - r.left + 8,
              y: q.top - r.top,
              w: q.width - 16,
            };
          })
          .filter((o) => o.y > 4);
    if (
      Math.round(r.width) !== this._ciel.w ||
      Math.round(r.height) !== this._ciel.h
    )
      this._ciel.taille(Math.round(r.width), Math.round(r.height));
    this._effets();
  }
  _effets() {
    if (!this._ciel) return;
    const ok =
      this._config.effects !== false &&
      this._dansVue !== false &&
      !document.hidden;
    this._canvas.style.display = this._config.effects === false ? "none" : "";
    if (ok) this._ciel.demarrer();
    else this._ciel.arreter();
  }

  _tic() {
    if (!this._corps || !this._hass) return;
    const m = new Date();
    const h = this.shadowRoot.getElementById("horloge");
    if (h) {
      const [hh, mm] = this._hhmm(m).split(":");
      const v = `${hh}:${mm}`;
      if (h.dataset.v !== v) {
        h.dataset.v = v;
        h.innerHTML = `${hh}<span class="sec">:</span>${mm}`;
      }
    }
    const d = this.shadowRoot.getElementById("date");
    if (d) d.textContent = this._date(m);
    if (
      this._fmt(m, { hour: "numeric", hourCycle: "h23" }) !== this._heureRendue
    )
      this._planifier();
  }

  /* ─── Rendu ─── */
  _dessiner() {
    if (!this._hass || !this._config) return;
    if (!this.shadowRoot) this._squelette();
    const c = this._config,
      w = this._hass.states[c.entity];
    if (!w) {
      this._corps.innerHTML = `<div class="pan vide">Entité introuvable : ${esc(c.entity)}</div>`;
      return;
    }
    const maintenant = new Date();
    this._heureRendue = this._fmt(maintenant, {
      hour: "numeric",
      hourCycle: "h23",
    });
    const sol = this._soleil();
    const nuit = sol ? !sol.leve : false;
    const cond = w.state === "sunny" && nuit ? "clear-night" : w.state;
    this._carte.style.setProperty("--fond", fond(cond, nuit));
    this._anime = c.animated_icons !== false;
    icone.style = c.icon_style;

    const sections = (c.sections || DEFAUTS.sections).filter(
      (s) => SECTIONS[s],
    );
    const html = sections
      .map((s) => {
        const autre =
          s === "daily" ? "details" : s === "details" ? "daily" : null;
        const pleine = !autre || !sections.includes(autre);
        switch (s) {
          case "header":
            return this._ciel_(w, cond, nuit, maintenant);
          case "alert":
            return this._alerte();
          case "hourly":
            return this._heures(w, cond, sol, maintenant);
          case "daily":
            return this._jours(w, maintenant, pleine);
          case "details":
            return this._tuiles(w, sol, maintenant, pleine);
        }
        return "";
      })
      .join("");
    const defile = this.shadowRoot.querySelector(".defile");
    const pos = defile ? defile.scrollLeft : 0;
    this._corps.innerHTML = html;
    const neuf = this.shadowRoot.querySelector(".defile");
    if (neuf) {
      neuf.scrollLeft = pos;
      this._defilement(neuf);
    }
    if (this._dejaRendu)
      this._corps
        .querySelectorAll(":scope > *")
        .forEach((e) => (e.style.animation = "none"));
    this._dejaRendu = true;

    const h0 = (this._fc.hourly || [])[0];
    const pluie = num(h0?.precipitation) || 0;
    const intensite =
      (PLUVIEUX.includes(cond) ? borne(0.7 + pluie / 2.5, 0.6, 1.8) : 1) *
      (num(c.effects_intensity) ?? 1);
    this._ciel.regler({
      cond,
      nuit,
      intensite,
      vent: num(w.attributes.wind_speed) || 0,
      cap: num(w.attributes.wind_bearing) || 0,
      statique: !!window.matchMedia?.("(prefers-reduced-motion: reduce)")
        .matches,
    });
    requestAnimationFrame(() => this._dimensionner());
  }

  _defilement(el) {
    const bande = el.parentElement;
    const maj = () => {
      const max = el.scrollWidth - el.clientWidth;
      bande.classList.toggle("a-gauche", el.scrollLeft > 4);
      bande.classList.toggle("a-droite", el.scrollLeft < max - 4);
    };
    el.addEventListener("scroll", maj, { passive: true });
    requestAnimationFrame(maj);
    // La molette verticale fait défiler la bande ; aux extrémités, la page reprend la main.
    el.addEventListener(
      "wheel",
      (e) => {
        if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
        const max = el.scrollWidth - el.clientWidth;
        if (
          (e.deltaY < 0 && el.scrollLeft <= 0) ||
          (e.deltaY > 0 && el.scrollLeft >= max - 1)
        )
          return;
        e.preventDefault();
        el.scrollLeft += e.deltaY;
      },
      { passive: false },
    );
    let tire = null;
    el.addEventListener("pointerdown", (e) => {
      if (e.pointerType !== "mouse" || e.button !== 0) return;
      tire = { x: e.clientX, g: el.scrollLeft, bouge: false };
      el.setPointerCapture(e.pointerId);
    });
    el.addEventListener("pointermove", (e) => {
      if (!tire) return;
      const d = e.clientX - tire.x;
      if (Math.abs(d) > 3) {
        tire.bouge = true;
        el.classList.add("tire");
      }
      el.scrollLeft = tire.g - d;
    });
    const fin = () => {
      if (tire?.bouge)
        el.addEventListener("click", (e) => e.stopPropagation(), {
          capture: true,
          once: true,
        });
      tire = null;
      el.classList.remove("tire");
    };
    el.addEventListener("pointerup", fin);
    el.addEventListener("pointercancel", fin);
    const pas = () => Math.max(el.clientWidth * 0.8, 120);
    bande.querySelector(".fl-g").addEventListener("click", (e) => {
      e.stopPropagation();
      el.scrollBy({ left: -pas(), behavior: "smooth" });
    });
    bande.querySelector(".fl-d").addEventListener("click", (e) => {
      e.stopPropagation();
      el.scrollBy({ left: pas(), behavior: "smooth" });
    });
  }

  _ciel_(w, cond, nuit, maintenant) {
    const a = w.attributes,
      c = this._config;
    const temp = this._temp(w);
    const libelle =
      this._etat(c.condition_sensor)?.state || LIBELLES[cond] || cond;
    const auj =
      (this._fc.daily || []).find(
        (f) => this._jour(new Date(f.datetime)) === this._jour(maintenant),
      ) || (this._fc.daily || [])[0];
    const nom = c.name ?? this._hass.config.location_name ?? "";
    const ressenti = num(a.apparent_temperature);
    const puces = [];
    for (const p of c.chips || []) {
      if (p === "minmax" && auj)
        puces.push(
          `<span class="puce"><ha-icon icon="mdi:arrow-up-thin"></ha-icon>${this._n(Math.round(auj.temperature))}°<ha-icon icon="mdi:arrow-down-thin"></ha-icon>${this._n(Math.round(auj.templow))}°</span>`,
        );
      if (
        p === "forecast" &&
        this._etat(c.temperature_sensor) &&
        num(a.temperature) != null
      )
        puces.push(
          `<span class="puce"><ha-icon icon="mdi:weather-partly-cloudy"></ha-icon>Prévu ${this._n(Math.round(num(a.temperature)))}°</span>`,
        );
      if (p === "alert") {
        const al = this._etat(c.alert_sensor);
        if (al)
          puces.push(
            `<span class="puce"><span class="pastille" style="background:${{ Vert: "#4caf50", Jaune: "#ffd600", Orange: "#ff9100", Rouge: "#ff1744" }[al.state] || "#9e9e9e"}"></span>Vigilance ${esc(this._vigilance(al.state))}</span>`,
          );
      }
      if (p === "summary") {
        const pp = this._prochainePluie(maintenant);
        puces.push(
          `<span class="puce"><ha-icon icon="mdi:umbrella${pp ? "" : "-closed"}"></ha-icon>${pp ? `Pluie ${this._quand(new Date(pp.datetime), maintenant)}` : "Pas de pluie prévue"}</span>`,
        );
      }
    }
    const [hh, mm] = this._hhmm(maintenant).split(":");
    const horloge = `${c.show_clock ? `<div class="horloge" id="horloge" data-v="${hh}:${mm}">${hh}<span class="sec">:</span>${mm}</div>` : ""}${c.show_date ? `<div class="date" id="date">${this._date(maintenant)}</div>` : ""}`;
    return `<div class="ciel pleine" data-entite="${esc(c.entity)}"><div class="ciel-g">
      <div class="g-horloge">${horloge}</div>
      ${c.show_location && nom ? `<div class="lieu"><ha-icon icon="mdi:map-marker"></ha-icon>${esc(nom)}</div>` : ""}
      <div class="principal">
        <div><div class="temp">${this._n(temp == null ? null : Math.round(temp))}<sup>°</sup></div>
          <div class="cond">${esc(libelle)}</div>
          ${ressenti != null ? `<div class="sous">Ressenti ${this._n(Math.round(ressenti))}°</div>` : ""}</div>
        ${icone(cond, nuit, 140, this._anime)}
      </div>
      ${puces.length ? `<div class="puces">${puces.join("")}</div>` : ""}
    </div></div>`;
  }

  _alerte() {
    const c = this._config,
      a = this._etat(c.alert_sensor);
    const couleurs = { Jaune: "#ffd600", Orange: "#ff9100", Rouge: "#ff1744" };
    if (!a || !couleurs[a.state]) return "";
    const risques = Object.entries(a.attributes)
      .filter(([, v]) => ["Jaune", "Orange", "Rouge"].includes(v))
      .map(([k]) => k);
    return `<div class="pan alerte pleine" style="--c:${couleurs[a.state]}" data-entite="${esc(c.alert_sensor)}"><ha-icon icon="mdi:alert"></ha-icon>
      <div><b>Vigilance ${esc(this._vigilance(a.state))}</b>${risques.length ? ` · ${esc(risques.join(", "))}` : ""}</div></div>`;
  }

  _heures(w, cond, sol, maintenant) {
    const c = this._config,
      fc = this._fc.hourly;
    const pp = this._prochainePluie(maintenant);
    const resume = fc
      ? pp
        ? `Pluie ${this._quand(new Date(pp.datetime), maintenant)}`
        : `Pas de pluie dans les ${c.hours} h`
      : "";
    const tete = `<h3 class="titre"><ha-icon icon="mdi:clock-outline"></ha-icon>Prochaines heures<span class="resume">${esc(resume)}</span></h3>`;
    if (!fc)
      return `<div class="pan pleine">${tete}<div class="vide">Chargement…</div></div>`;
    const a = w.attributes;
    const futur = fc
      .filter(
        (f) =>
          new Date(f.datetime).getTime() > maintenant.getTime() - 30 * 60000,
      )
      .slice(0, c.hours);
    const cols = [
      {
        now: true,
        d: maintenant,
        condition: cond,
        temperature: num(a.temperature),
        wind_speed: num(a.wind_speed),
        wind_bearing: num(a.wind_bearing),
        precipitation: num(futur[0]?.precipitation),
      },
      ...futur.map((f) => ({ ...f, d: new Date(f.datetime) })),
    ];
    if (cols.length < 2) return "";

    const lignes = c.hourly_rows || [];
    const L = 62;
    const yIc = 24,
      yHaut = 96,
      yBas = 128;
    let y0 = yBas + 18;
    const yPluie = lignes.includes("precipitation") ? (y0 += 20) : null;
    const yVent = lignes.includes("wind") ? (y0 += yPluie ? 26 : 16) : null;
    const H = y0 + 10;
    const temps = cols.map((x) => num(x.temperature)).filter((t) => t != null);
    const tMin = Math.min(...temps),
      tMax = Math.max(...temps),
      plage = Math.max(tMax - tMin, 4);
    const y = (t) => yBas - ((t - tMin) / plage) * (yBas - yHaut);
    const pts = cols.map((x, i) => [
      i * L + L / 2,
      y(num(x.temperature) ?? tMin),
    ]);
    const larg = cols.length * L;
    const maxP = Math.max(2, ...cols.map((x) => num(x.precipitation) || 0));
    const g = `hc${++uid}`;
    const ligne = courbe(pts);

    let s = `<svg width="${larg}" height="${H}" viewBox="0 0 ${larg} ${H}"><defs>
      <linearGradient id="${g}f" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${couleurTemp(tMax)}" stop-opacity=".45"/><stop offset="1" stop-color="${couleurTemp(tMin)}" stop-opacity="0"/></linearGradient>
      <linearGradient id="${g}l" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="${yHaut}" y2="${yBas}"><stop offset="0" stop-color="${couleurTemp(tMax)}"/><stop offset="1" stop-color="${couleurTemp(tMin)}"/></linearGradient></defs>
      <rect class="maint" x="4" y="2" width="${L - 8}" height="${H - 4}" rx="16"/>
      <path d="${ligne} L${pts[pts.length - 1][0]},${yBas + 16} L${pts[0][0]},${yBas + 16}Z" fill="url(#${g}f)"/>
      <path d="${ligne}" fill="none" stroke="url(#${g}l)" stroke-width="3" stroke-linecap="round"/>`;
    cols.forEach((col, i) => {
      const x = i * L + L / 2,
        h = this._h(col.d);
      if (!col.now && h === 0)
        s += `<line class="sep" x1="${i * L}" y1="6" x2="${i * L}" y2="${H - 6}"/>`;
      const lib = col.now
        ? "Maint."
        : h === 0
          ? esc(this._fmt(col.d, { weekday: "short" }))
          : `${h} h`;
      s += `<text class="h${col.now || h === 0 ? " fort" : ""}" x="${x}" y="17" text-anchor="middle">${lib}</text>`;
      const nuitH = col.now
        ? cond === "clear-night" || (sol && !sol.leve)
        : this._nuit(col.d, sol);
      const ic = icone(col.condition, nuitH, 46, this._anime);
      s += ic.replace(
        /^<svg class="([^"]*)"[^>]*>/,
        `<svg class="$1" x="${x - 23}" y="${yIc - 3}" width="46" height="46" viewBox="0 0 64 64">`,
      );
      const prob = num(col.precipitation_probability);
      if (prob != null && prob >= 10)
        s += `<text class="p" x="${x}" y="${yIc + 50}" text-anchor="middle">${prob} %</text>`;
      const t = num(col.temperature);
      if (t != null) {
        s += `<text class="t" x="${x}" y="${pts[i][1] - 11}" text-anchor="middle">${this._n(Math.round(t))}°</text>`;
        s += `<circle cx="${x}" cy="${pts[i][1]}" r="${col.now ? 5 : 3.2}" fill="${col.now ? "var(--t1)" : couleurTemp(t)}" stroke="rgba(0,0,0,.25)" stroke-width="1"/>`;
      }
      if (yPluie) {
        const p = num(col.precipitation);
        if (p != null && p > 0) {
          const hb = Math.max(3, (p / maxP) * 16);
          s += `<rect x="${x - 10}" y="${yPluie - hb}" width="20" height="${hb}" rx="4" fill="var(--bleu)" opacity=".9"/>`;
          s += `<text class="p" x="${x}" y="${yPluie + 13}" text-anchor="middle">${this._n(p, 1)}</text>`;
        } else
          s += `<rect x="${x - 10}" y="${yPluie - 2}" width="20" height="2" rx="1" fill="var(--div)"/>`;
      }
      if (yVent) {
        const v = num(col.wind_speed),
          b = num(col.wind_bearing);
        if (v != null) {
          if (b != null)
            s += `<path class="fl" transform="translate(${x - 12} ${yVent - 4}) rotate(${b + 180})" d="M0,-5.5 L4,4.5 L0,2.2 L-4,4.5Z"/>`;
          s += `<text class="v" x="${x + (b != null ? 5 : 0)}" y="${yVent}" text-anchor="middle">${this._n(Math.round(v))}</text>`;
        }
      }
    });
    s += "</svg>";
    return `<div class="pan pleine">${tete}<div class="bande"><div class="defile">${s}</div>
      <button class="fl-g" aria-label="Heures précédentes"><ha-icon icon="mdi:chevron-left"></ha-icon></button>
      <button class="fl-d" aria-label="Heures suivantes"><ha-icon icon="mdi:chevron-right"></ha-icon></button></div></div>`;
  }

  _jours(w, maintenant, pleine) {
    const c = this._config,
      fc = this._fc.daily,
      n = c.days;
    const tete = `<h3 class="titre"><ha-icon icon="mdi:calendar-blank-outline"></ha-icon>${n} jours</h3>`;
    if (!fc)
      return `<div class="pan${pleine ? " pleine" : ""}">${tete}<div class="vide">Chargement…</div></div>`;
    const jours = fc.slice(0, n);
    const actuelle = this._temp(w);
    const temps = jours
      .flatMap((f) => [num(f.templow), num(f.temperature)])
      .filter((t) => t != null);
    if (actuelle != null) temps.push(actuelle);
    const gMin = Math.min(...temps),
      gMax = Math.max(...temps),
      plage = Math.max(gMax - gMin, 1);
    const pos = (t) => ((t - gMin) / plage) * 100;
    const auj = this._jour(maintenant),
      dem = this._jour(new Date(maintenant.getTime() + 86400000));
    const lignes = jours
      .map((f) => {
        const d = new Date(f.datetime),
          k = this._jour(d);
        const nom =
          k === auj
            ? "Aujourd'hui"
            : k === dem
              ? "Demain"
              : this._fmt(d, { weekday: "long" }).replace(/^./, (x) =>
                  x.toUpperCase(),
                );
        const lo = num(f.templow),
          hi = num(f.temperature),
          p = num(f.precipitation),
          prob = num(f.precipitation_probability);
        const pluie =
          prob != null && prob >= 10
            ? `${prob} %`
            : p
              ? `${this._n(p, 1)} mm`
              : "";
        let barre = "";
        if (lo != null && hi != null) {
          barre = `<i style="left:${pos(lo)}%;width:${Math.max(pos(hi) - pos(lo), 3)}%;color:${couleurTemp(hi)};background:linear-gradient(90deg,${couleurTemp(lo)},${couleurTemp(hi)})"></i>`;
          if (k === auj && actuelle != null)
            barre += `<b style="left:${borne(pos(actuelle), 0, 100)}%"></b>`;
        }
        return `<div class="jour"><span class="nom">${esc(nom)}</span><span class="ic">${icone(f.condition, false, 38, false)}${pluie ? `<span class="pluie">${pluie}</span>` : ""}</span>
        <span class="min">${this._n(lo == null ? null : Math.round(lo))}°</span><div class="barre">${barre}</div><span class="max">${this._n(hi == null ? null : Math.round(hi))}°</span></div>`;
      })
      .join("");
    return `<div class="pan${pleine ? " pleine" : ""}" data-entite="${esc(c.entity)}">${tete}${lignes}</div>`;
  }

  _tuiles(w, sol, maintenant, pleine) {
    const a = w.attributes,
      c = this._config;
    const tuile = (entite, icon, lib, val, txt, extra = "", bas = "") =>
      `<div class="pan tuile" data-entite="${esc(entite || c.entity)}"><div class="lib"><ha-icon icon="${icon}"></ha-icon>${lib}</div>${extra ? `<div class="ligne"><div class="val">${val}</div>${extra}</div>` : `<div class="val">${val}</div>`}${txt ? `<div class="txt">${txt}</div>` : ""}${bas}</div>`;
    const t = this._temp(w);
    const out = [];
    for (const nom of c.details || []) {
      if (nom === "feels_like") {
        const r = num(a.apparent_temperature);
        if (r == null) continue;
        const e = t == null ? 0 : r - t;
        out.push(
          tuile(
            c.entity,
            "mdi:thermometer",
            "Ressenti",
            `${this._n(Math.round(r))}°`,
            e <= -2
              ? "Le vent rend l'air plus froid"
              : e >= 2
                ? "L'humidité rend l'air plus chaud"
                : "Proche de la température réelle",
          ),
        );
      }
      if (nom === "wind") {
        const v = num(a.wind_speed),
          raf = num(a.wind_gust_speed),
          b = num(a.wind_bearing);
        if (v == null) continue;
        const u = a.wind_speed_unit || "km/h";
        const dir = b != null ? DIRECTIONS[Math.round(b / 45) % 8] : "";
        const de = dir
          ? /^[eo]/.test(dir)
            ? `Vient de l'${dir}`
            : `Vient du ${dir}`
          : "";
        const bou =
          b != null
            ? `<svg class="mini" width="60" height="60" viewBox="0 0 58 58">
            <circle cx="29" cy="29" r="25" fill="none" stroke="var(--div)" stroke-width="1.5"/>
            ${Array.from({ length: 24 }, (_, i) => {
              const an = (i * 15 * Math.PI) / 180,
                l = i % 6 ? 2.5 : 5;
              return `<line x1="${(29 + Math.sin(an) * (25 - l)).toFixed(1)}" y1="${(29 - Math.cos(an) * (25 - l)).toFixed(1)}" x2="${(29 + Math.sin(an) * 25).toFixed(1)}" y2="${(29 - Math.cos(an) * 25).toFixed(1)}" stroke="var(--t2)" stroke-width="1.2" opacity="${i % 6 ? 0.5 : 1}"/>`;
            }).join("")}
            <text x="29" y="15" text-anchor="middle">N</text>
            <g class="fleche" style="transform:rotate(${b + 180}deg)"><path d="M29 9 L35.5 31 L29 26.5 L22.5 31Z" fill="var(--accent)"/><line x1="29" y1="27" x2="29" y2="47" stroke="var(--accent)" stroke-width="2.6" stroke-linecap="round" opacity=".6"/></g></svg>`
            : "";
        out.push(
          tuile(
            c.entity,
            "mdi:weather-windy",
            "Vent",
            `${this._n(Math.round(v))}<small>${esc(u)}</small>`,
            [de, raf ? `rafales ${this._n(Math.round(raf))} ${u}` : ""]
              .filter(Boolean)
              .join(" · "),
            bou,
          ),
        );
      }
      if (nom === "humidity") {
        const hc = this._etat(c.humidity_sensor),
          hum = num(hc ? hc.state : a.humidity);
        if (hum == null) continue;
        let txt = "";
        if (t != null) {
          const g = Math.log(hum / 100) + (17.62 * t) / (243.12 + t);
          txt = `Point de rosée ${this._n(Math.round((243.12 * g) / (17.62 - g)))}°`;
        }
        const gid = `hg${++uid}`;
        const goutte = `<svg class="mini" width="40" height="52" viewBox="0 0 40 52"><defs><clipPath id="${gid}"><path d="M20 3 C30 17 36 25 36 33 A16 16 0 0 1 4 33 C4 25 10 17 20 3Z"/></clipPath></defs>
          <path d="M20 3 C30 17 36 25 36 33 A16 16 0 0 1 4 33 C4 25 10 17 20 3Z" fill="none" stroke="var(--div)" stroke-width="1.5"/>
          <rect clip-path="url(#${gid})" x="0" y="${(49 - (hum / 100) * 46).toFixed(1)}" width="40" height="52" fill="var(--bleu)" opacity=".75"/></svg>`;
        out.push(
          tuile(
            hc ? c.humidity_sensor : c.entity,
            "mdi:water-percent",
            "Humidité",
            `${this._n(Math.round(hum))}<small>%</small>`,
            txt,
            goutte,
          ),
        );
      }
      if (nom === "precipitation") {
        const pc = this._etat(c.rain_chance_sensor),
          auj = (this._fc.daily || [])[0],
          mm = num(auj?.precipitation);
        if (!pc && mm == null) continue;
        const pp = this._prochainePluie(maintenant);
        out.push(
          tuile(
            pc ? c.rain_chance_sensor : c.entity,
            "mdi:weather-pouring",
            pc ? "Risque de pluie" : "Pluie",
            pc
              ? `${this._n(num(pc.state))}<small>%</small>`
              : `${this._n(mm ?? 0, 1)}<small>mm</small>`,
            [
              pc && mm != null ? `${this._n(mm, 1)} mm aujourd'hui` : "",
              pp
                ? `Pluie ${this._quand(new Date(pp.datetime), maintenant)}`
                : "Pas de pluie prévue",
            ]
              .filter(Boolean)
              .join(" · "),
          ),
        );
      }
      if (nom === "uv") {
        const us = this._etat(c.uv_sensor),
          uv = num(us ? us.state : a.uv_index);
        if (uv == null) continue;
        const lib =
          uv < 3
            ? "Faible"
            : uv < 6
              ? "Modéré"
              : uv < 8
                ? "Élevé"
                : uv < 11
                  ? "Très élevé"
                  : "Extrême";
        out.push(
          tuile(
            us ? c.uv_sensor : c.entity,
            "mdi:white-balance-sunny",
            "Indice UV",
            `${this._n(uv)}<small>${lib}</small>`,
            uv < 3 ? "Pas de protection nécessaire" : "Protection recommandée",
            "",
            `<div class="jauge" style="background:linear-gradient(90deg,#4caf50,#cddc39 25%,#ffc107 45%,#ff5722 70%,#9c27b0)"><b style="left:${borne(uv / 11, 0, 1) * 100}%"></b></div>`,
          ),
        );
      }
      if (nom === "air_quality") {
        const aq = this._etat(c.air_quality_sensor),
          q = num(aq?.state);
        if (q == null) continue;
        const lib =
          q <= 50
            ? "Bonne"
            : q <= 100
              ? "Moyenne"
              : q <= 150
                ? "Mauvaise pour les sensibles"
                : q <= 200
                  ? "Mauvaise"
                  : q <= 300
                    ? "Très mauvaise"
                    : "Dangereuse";
        out.push(
          tuile(
            c.air_quality_sensor,
            "mdi:leaf",
            "Qualité de l'air",
            `${this._n(q)}`,
            lib,
            "",
            `<div class="jauge" style="background:linear-gradient(90deg,#4caf50,#ffeb3b 25%,#ff9800 45%,#f44336 62%,#9c27b0 80%,#7b1f3a)"><b style="left:${borne(q / 300, 0, 1) * 100}%"></b></div>`,
          ),
        );
      }
      if (nom === "sun" && sol) {
        const meme = this._jour(sol.coucher) === this._jour(maintenant);
        const lever =
          sol.lever > sol.coucher
            ? new Date(sol.lever.getTime() - 86400000)
            : sol.lever;
        const k = borne(
          sol.leve
            ? (maintenant - lever) / (sol.coucher - lever)
            : meme
              ? 0
              : 1,
          0,
          1,
        );
        const ax = 10 + k * 100,
          ay = 52 - 160 * k * (1 - k);
        const duree = Math.round((sol.coucher - lever) / 60000);
        const sg = `sg${++uid}`;
        const arc = `<svg width="100%" height="66" viewBox="0 0 120 64" style="margin-top:2px;overflow:visible">
          <defs><linearGradient id="${sg}" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#FFC23A" stop-opacity=".45"/><stop offset="1" stop-color="#FFC23A" stop-opacity="0"/></linearGradient></defs>
          <path d="M10 52 Q60 -28 110 52" fill="none" stroke="var(--div)" stroke-width="2" stroke-dasharray="3 4"/>
          ${sol.leve ? `<path d="M10 52 Q${10 + k * 50} ${52 - k * 80} ${ax} ${ay} L${ax} 52Z" fill="url(#${sg})"/><path d="M10 52 Q${10 + k * 50} ${52 - k * 80} ${ax} ${ay}" fill="none" stroke="#FFC23A" stroke-width="2.5" stroke-linecap="round"/>` : ""}
          <line x1="0" y1="52" x2="120" y2="52" stroke="var(--div)" stroke-width="1.5"/>
          ${sol.leve ? `<circle cx="${ax}" cy="${ay}" r="9" fill="#FFC23A" opacity=".3"/>` : ""}
          <circle cx="${ax}" cy="${ay}" r="5.5" fill="${sol.leve ? "#FFC23A" : "var(--t2)"}"/></svg>`;
        out.push(`<div class="pan tuile" data-entite="${esc(c.sun)}"><div class="lib"><ha-icon icon="mdi:weather-sunset"></ha-icon>Soleil</div>${arc}
          <div class="txt" style="padding-top:2px">${sol.leve ? `Coucher à ${this._hhmm(sol.coucher)}` : `Lever à ${this._hhmm(sol.lever)}`} · ${Math.floor(duree / 60)} h ${String(duree % 60).padStart(2, "0")} de jour</div></div>`);
      }
      if (nom === "pressure") {
        const p = num(a.pressure);
        if (p == null) continue;
        const k = borne((p - 970) / 80, 0, 1),
          an = Math.PI * (1 - k);
        const jauge = `<svg class="mini" width="60" height="38" viewBox="0 0 58 38">
          <path d="M5 33 A24 24 0 0 1 53 33" fill="none" stroke="var(--piste)" stroke-width="5" stroke-linecap="round"/>
          <path d="M5 33 A24 24 0 0 1 ${(29 + Math.cos(an) * 24).toFixed(1)} ${(33 - Math.sin(an) * 24).toFixed(1)}" fill="none" stroke="var(--accent)" stroke-width="5" stroke-linecap="round"/></svg>`;
        out.push(
          tuile(
            c.entity,
            "mdi:gauge",
            "Pression",
            `${this._n(Math.round(p))}<small>${esc(a.pressure_unit || "hPa")}</small>`,
            p < 1000
              ? "Basse : temps instable"
              : p > 1022
                ? "Haute : temps stable"
                : "Normale",
            jauge,
          ),
        );
      }
      if (nom === "cloud_cover") {
        const cc = num(a.cloud_coverage);
        if (cc == null) continue;
        out.push(
          tuile(
            c.entity,
            "mdi:cloud-percent-outline",
            "Nuages",
            `${this._n(Math.round(cc))}<small>%</small>`,
            cc < 20
              ? "Ciel dégagé"
              : cc < 60
                ? "Partiellement nuageux"
                : "Ciel couvert",
            "",
            `<div class="jauge" style="background:var(--piste)"><b style="left:${cc}%"></b></div>`,
          ),
        );
      }
      if (nom === "visibility") {
        const vi = num(a.visibility);
        if (vi == null) continue;
        out.push(
          tuile(
            c.entity,
            "mdi:eye-outline",
            "Visibilité",
            `${this._n(vi, 1)}<small>${esc(a.visibility_unit || "km")}</small>`,
            vi < 1 ? "Brouillard" : vi < 5 ? "Réduite" : "Bonne",
          ),
        );
      }
    }
    return out.length
      ? `<div class="tuiles${pleine ? " pleine" : ""}">${out.join("")}</div>`
      : "";
  }
}

/* ─── Éditeur visuel ────────────────────────────────────────────────────── */

const opts = (o) =>
  Object.entries(o).map(([value, label]) => ({ value, label }));
const SCHEMA = [
  {
    name: "entity",
    required: true,
    selector: { entity: { domain: "weather" } },
  },
  { name: "name", selector: { text: {} } },
  {
    type: "expandable",
    name: "",
    title: "Apparence",
    icon: "mdi:palette-outline",
    schema: [
      {
        name: "style",
        selector: {
          select: {
            mode: "box",
            options: [
              {
                value: "immersive",
                label: "Immersif : le ciel sur toute la carte",
              },
              { value: "classic", label: "Classique : couleurs du thème" },
            ],
          },
        },
      },
      {
        name: "icon_style",
        selector: {
          select: {
            mode: "box",
            options: [
              { value: "fluent", label: "Fluent 3D" },
              { value: "dessin", label: "Dessinées" },
            ],
          },
        },
      },
      {
        type: "grid",
        name: "",
        schema: [
          { name: "effects", selector: { boolean: {} } },
          { name: "animated_icons", selector: { boolean: {} } },
        ],
      },
      {
        name: "effects_intensity",
        selector: { number: { min: 0.3, max: 2, step: 0.1, mode: "slider" } },
      },
    ],
  },
  {
    type: "expandable",
    name: "",
    title: "Contenu",
    icon: "mdi:view-dashboard-edit-outline",
    schema: [
      {
        name: "sections",
        selector: {
          select: { multiple: true, reorder: true, options: opts(SECTIONS) },
        },
      },
      {
        type: "grid",
        name: "",
        schema: [
          { name: "show_clock", selector: { boolean: {} } },
          { name: "show_date", selector: { boolean: {} } },
          { name: "show_location", selector: { boolean: {} } },
        ],
      },
      {
        name: "chips",
        selector: {
          select: { multiple: true, reorder: true, options: opts(PUCES) },
        },
      },
      {
        name: "hours",
        selector: { number: { min: 6, max: 48, step: 1, mode: "slider" } },
      },
      {
        name: "hourly_rows",
        selector: { select: { multiple: true, options: opts(LIGNES) } },
      },
      {
        name: "days",
        selector: { number: { min: 3, max: 10, step: 1, mode: "slider" } },
      },
      {
        name: "details",
        selector: {
          select: { multiple: true, reorder: true, options: opts(TUILES) },
        },
      },
    ],
  },
  {
    type: "expandable",
    name: "",
    title: "Capteurs complémentaires",
    icon: "mdi:thermometer-lines",
    schema: [
      {
        name: "temperature_sensor",
        selector: { entity: { domain: "sensor", device_class: "temperature" } },
      },
      {
        name: "humidity_sensor",
        selector: { entity: { domain: "sensor", device_class: "humidity" } },
      },
      { name: "condition_sensor", selector: { entity: { domain: "sensor" } } },
      {
        name: "rain_chance_sensor",
        selector: { entity: { domain: "sensor" } },
      },
      { name: "uv_sensor", selector: { entity: { domain: "sensor" } } },
      {
        name: "air_quality_sensor",
        selector: { entity: { domain: "sensor" } },
      },
      { name: "alert_sensor", selector: { entity: { domain: "sensor" } } },
      { name: "sun", selector: { entity: { domain: "sun" } } },
    ],
  },
];
const ETIQUETTES = {
  entity: "Entité météo",
  name: "Nom du lieu (vide : nom de la maison)",
  style: "Style",
  effects: "Effets météo animés",
  animated_icons: "Icônes animées",
  icon_style: "Style des icônes",
  effects_intensity: "Intensité des effets",
  sections: "Sections, dans l'ordre",
  show_clock: "Horloge",
  show_date: "Date",
  show_location: "Lieu",
  chips: "Pastilles sous la température",
  hours: "Nombre d'heures",
  hourly_rows: "Lignes sous la courbe",
  days: "Nombre de jours",
  details: "Tuiles, dans l'ordre",
  temperature_sensor: "Température locale (remplace celle de la prévision)",
  humidity_sensor: "Humidité locale",
  condition_sensor: "Libellé de la condition (ex. Météo-France)",
  rain_chance_sensor: "Risque de pluie (%)",
  uv_sensor: "Indice UV",
  air_quality_sensor: "Qualité de l'air (AQI)",
  alert_sensor: "Vigilance Météo-France",
  sun: "Soleil",
};

class MeteoCardEditor extends HTMLElement {
  setConfig(config) {
    this._config = config;
    this._rendre();
  }
  set hass(hass) {
    this._hass = hass;
    if (this._form) this._form.hass = hass;
    else this._rendre();
  }
  _rendre() {
    if (!this._hass || !this._config) return;
    if (!this._form) {
      this._form = document.createElement("ha-form");
      this._form.computeLabel = (s) => ETIQUETTES[s.name] ?? s.name;
      this._form.addEventListener("value-changed", (ev) => {
        const config = { ...ev.detail.value };
        for (const [k, v] of Object.entries(config))
          if (v === "" || v == null) delete config[k];
        this._config = config;
        this.dispatchEvent(
          new CustomEvent("config-changed", {
            detail: { config },
            bubbles: true,
            composed: true,
          }),
        );
      });
      this.appendChild(this._form);
    }
    this._form.hass = this._hass;
    this._form.schema = SCHEMA;
    this._form.data = { ...DEFAUTS, ...this._config };
  }
}

if (!customElements.get("meteo-card")) {
  customElements.define("meteo-card", MeteoCard);
  customElements.define("meteo-card-editor", MeteoCardEditor);
  window.customCards = window.customCards || [];
  window.customCards.push({
    type: "meteo-card",
    name: "Météo",
    description:
      "Ciel animé, horloge, prévisions horaires et journalières, détails.",
    preview: true,
  });
  console.info(
    `%c meteo-card %c ${VERSION} `,
    "background:#2f80ea;color:#fff;border-radius:3px 0 0 3px",
    "background:#444;color:#fff;border-radius:0 3px 3px 0",
  );
}

/*
 * Fluent Emoji — https://github.com/microsoft/fluentui-emoji
 *
 * MIT License
 *
 * Copyright (c) Microsoft Corporation.
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE
 */
