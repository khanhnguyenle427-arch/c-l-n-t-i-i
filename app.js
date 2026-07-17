/* ═══════════════════════════════════════════════════════
   SKYFLOW — app.js
   World Map → Click → Fetch weather → Slide-in panel
═══════════════════════════════════════════════════════ */

// ─── CONFIG ────────────────────────────────────────────
const DEFAULT_API_KEY = "cefabd37d10090599788d482764bc643";
let apiKey      = localStorage.getItem("skyflow_api_key") || DEFAULT_API_KEY;
let currentUnit = localStorage.getItem("skyflow_unit")    || "metric";
let searchHistory = JSON.parse(localStorage.getItem("skyflow_history")) || [];
let currentWeatherData = null;
let forecastData       = null;
let activeMarker       = null;   // currently shown map marker

// ─── DOM REFERENCES ────────────────────────────────────
const unitLabel         = document.querySelector(".unit-label");
const toggleUnitBtn     = document.getElementById("toggle-unit");
const btnSettings       = document.getElementById("btn-settings");
const btnGeolocate      = document.getElementById("btn-geolocate");
const settingsModal     = document.getElementById("settings-modal");
const closeSettingsBtn  = document.getElementById("close-settings");
const apiKeyInput       = document.getElementById("api-key-input");
const btnSaveKey        = document.getElementById("btn-save-key");
const btnResetKey       = document.getElementById("btn-reset-key");
const toggleKeyVis      = document.getElementById("toggle-key-visibility");

const searchForm        = document.getElementById("search-form");
const searchInput       = document.getElementById("search-input");

const errorToast        = document.getElementById("error-toast");
const errorMsg          = document.getElementById("error-message");
const closeErrorBtn     = document.getElementById("close-error");

const weatherPanel      = document.getElementById("weather-panel");
const closePanel        = document.getElementById("close-panel");
const loadingOverlay    = document.getElementById("loading-overlay");
const weatherEffects    = document.getElementById("weather-effects");

const cityNameEl        = document.getElementById("city-name");
const currentDateEl     = document.getElementById("current-date");
const tempDisplayEl     = document.getElementById("temp-display");
const weatherIconEl     = document.getElementById("weather-icon-container");
const weatherDescEl     = document.getElementById("weather-desc");
const valFeelsLike      = document.getElementById("val-feels-like");
const valHumidity       = document.getElementById("val-humidity");
const valWind           = document.getElementById("val-wind");
const valPressure       = document.getElementById("val-pressure");
const forecastGrid      = document.getElementById("forecast-grid");

// ─── MAP SETUP (LEAFLET) ───────────────────────────────
const map = L.map("map", {
  center: [20, 0],
  zoom: 2,
  zoomControl: true,
  attributionControl: true,
  minZoom: 2,
});

// Dark-themed tile layer (CartoDB Dark Matter)
L.tileLayer("https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png", {
  attribution: '&copy; <a href="https://carto.com/">CARTO</a> contributors',
  subdomains: "abcd",
  maxZoom: 18,
}).addTo(map);

// Custom marker icon (accent-colored pin)
const pinIcon = L.divIcon({
  className: "",
  html: `
    <div style="
      width:20px; height:20px;
      background: #6366f1;
      border: 3px solid #fff;
      border-radius: 50% 50% 50% 0;
      transform: rotate(-45deg);
      box-shadow: 0 4px 14px rgba(99,102,241,0.7);
    "></div>`,
  iconSize:   [20, 20],
  iconAnchor: [10, 18],
  popupAnchor: [0, -20],
});

// Click on map → fetch weather at those coordinates
map.on("click", (e) => {
  const { lat, lng } = e.latlng;
  placeMarker(lat, lng);
  fetchByCoords(lat, lng);
});

function placeMarker(lat, lng) {
  if (activeMarker) map.removeLayer(activeMarker);
  activeMarker = L.marker([lat, lng], { icon: pinIcon }).addTo(map);
}

// ─── DATA FETCHING ─────────────────────────────────────
async function fetchByCoords(lat, lon) {
  showLoading(true);
  const base = `https://api.openweathermap.org/data/2.5`;
  const units = currentUnit;
  try {
    const [curRes, fcRes] = await Promise.all([
      fetch(`${base}/weather?lat=${lat}&lon=${lon}&units=${units}&appid=${apiKey}`),
      fetch(`${base}/forecast?lat=${lat}&lon=${lon}&units=${units}&appid=${apiKey}`),
    ]);
    await handleResponses(curRes, fcRes);
  } catch (e) {
    handleError(e);
  }
}

async function fetchByCity(city) {
  showLoading(true);
  const base  = `https://api.openweathermap.org/data/2.5`;
  const units = currentUnit;
  const q     = encodeURIComponent(city.trim());
  try {
    const [curRes, fcRes] = await Promise.all([
      fetch(`${base}/weather?q=${q}&units=${units}&appid=${apiKey}`),
      fetch(`${base}/forecast?q=${q}&units=${units}&appid=${apiKey}`),
    ]);
    await handleResponses(curRes, fcRes, city);
  } catch (e) {
    handleError(e);
  }
}

async function handleResponses(curRes, fcRes, cityQuery) {
  if (!curRes.ok) throw new Error(`${curRes.status}`);
  if (!fcRes.ok)  throw new Error(`${fcRes.status}`);

  currentWeatherData = await curRes.json();
  forecastData       = await fcRes.json();

  // Pan map to fetched location
  const { lon, lat } = currentWeatherData.coord;
  map.setView([lat, lon], Math.max(map.getZoom(), 6), { animate: true });
  placeMarker(lat, lon);

  // Save history
  const name = currentWeatherData.name;
  addHistory(name);

  renderPanel();
  showLoading(false);
  openPanel();
}

// ─── RENDER ────────────────────────────────────────────
function renderPanel() {
  const w    = currentWeatherData;
  const sym  = currentUnit === "metric" ? "°C" : "°F";
  const wind = currentUnit === "metric"
    ? `${Math.round(w.wind.speed * 3.6)} km/h`
    : `${Math.round(w.wind.speed)} mph`;

  cityNameEl.textContent    = `${w.name}, ${w.sys.country}`;
  currentDateEl.textContent = formatDate(w.dt);
  tempDisplayEl.textContent = Math.round(w.main.temp);
  weatherDescEl.textContent = w.weather[0].description;
  valFeelsLike.textContent  = `${Math.round(w.main.feels_like)}${sym}`;
  valHumidity.textContent   = `${w.main.humidity}%`;
  valWind.textContent       = wind;
  valPressure.textContent   = `${w.main.pressure} hPa`;

  // Sync unit label inside panel
  document.querySelectorAll(".hero-unit").forEach(el => {
    el.textContent = currentUnit === "metric" ? "°C" : "°F";
  });

  const type = w.weather[0].main;
  weatherIconEl.innerHTML = buildSVGIcon(type, w.weather[0].icon);

  updateBackground(type);
  updateRainEffect(type);
  renderForecast(forecastData.list);
}

function renderForecast(list) {
  forecastGrid.innerHTML = "";
  const sym     = currentUnit === "metric" ? "°C" : "°F";
  const seen    = new Set();
  const today   = new Date().toDateString();
  const days    = [];

  // Collect one entry per future day (prefer ~noon)
  for (const item of list) {
    const d     = new Date(item.dt * 1000);
    const dStr  = d.toDateString();
    if (dStr === today) continue;
    const hour  = d.getHours();
    if (!seen.has(dStr) && hour >= 11 && hour <= 14) {
      days.push(item); seen.add(dStr);
    }
  }
  // Fallback: just one per day
  if (days.length < 5) {
    seen.clear();
    for (const item of list) {
      const d    = new Date(item.dt * 1000);
      const dStr = d.toDateString();
      if (dStr === today) continue;
      if (!seen.has(dStr)) { days.push(item); seen.add(dStr); }
    }
  }

  days.slice(0, 5).forEach(day => {
    const row  = document.createElement("div");
    row.className = "forecast-row";
    const type = day.weather[0].main;
    row.innerHTML = `
      <span class="forecast-day">${formatDay(day.dt)}</span>
      <div class="forecast-icon">${buildSVGIcon(type, day.weather[0].icon)}</div>
      <span class="forecast-desc">${day.weather[0].description}</span>
      <span class="forecast-temp">${Math.round(day.main.temp)}${sym}</span>
    `;
    forecastGrid.appendChild(row);
  });
}

// ─── WEATHER SVG ICONS ─────────────────────────────────
function buildSVGIcon(condition, iconCode) {
  const night = iconCode && iconCode.includes("n");
  const s = (path, color, extra="") =>
    `<svg viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="width:100%;height:100%;${extra}">${path}</svg>`;

  switch (condition) {
    case "Clear":
      return night
        ? s(`<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" fill="#c7d2fe" fill-opacity="0.15" stroke="#c7d2fe"/>`, "#c7d2fe")
        : s(`<circle cx="12" cy="12" r="5" fill="#fbbf24" fill-opacity="0.25"/>
             <line x1="12" y1="1" x2="12" y2="3"/>
             <line x1="12" y1="21" x2="12" y2="23"/>
             <line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/>
             <line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/>
             <line x1="1" y1="12" x2="3" y2="12"/>
             <line x1="21" y1="12" x2="23" y2="12"/>
             <line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/>
             <line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/>`, "#fbbf24",
             "animation:spin 20s linear infinite;");

    case "Clouds":
      return s(`<path d="M18 10h-1.26A8 8 0 1 0 9 20h9a5 5 0 0 0 0-10z" fill="#94a3b8" fill-opacity="0.15"/>`, "#94a3b8");

    case "Drizzle":
    case "Rain":
      return s(`<path d="M18 10h-1.26A8 8 0 1 0 9 20h9a5 5 0 0 0 0-10z" fill="#60a5fa" fill-opacity="0.15"/>
                <line x1="8" y1="22" x2="6" y2="24" stroke="#60a5fa"/>
                <line x1="12" y1="22" x2="10" y2="24" stroke="#60a5fa"/>
                <line x1="16" y1="22" x2="14" y2="24" stroke="#60a5fa"/>`, "#60a5fa");

    case "Thunderstorm":
      return s(`<path d="M19 16.9A5 5 0 0 0 18 7h-1.26a8 8 0 1 0-11.62 8.58" fill="#a78bfa" fill-opacity="0.15"/>
                <polyline points="13 11 9 17 12 17 11 23 15 15 12 15 13 11" fill="#a78bfa" fill-opacity="0.3" stroke="#a78bfa"/>`, "#a78bfa");

    case "Snow":
      return s(`<path d="M20 17.58A5 5 0 0 0 18 8h-1.26A8 8 0 1 0 4 16.25"/>
                <line x1="8" y1="16" x2="8.01" y2="16"/>
                <line x1="8" y1="20" x2="8.01" y2="20"/>
                <line x1="12" y1="18" x2="12.01" y2="18"/>
                <line x1="16" y1="16" x2="16.01" y2="16"/>
                <line x1="16" y1="20" x2="16.01" y2="20"/>`, "#bae6fd");

    default: // Mist, Haze, Smoke, Fog, Atmosphere, etc.
      return s(`<path d="M3 12h18M6 8h12M6 16h12"/>`, "#94a3b8");
  }
}

// ─── BACKGROUND THEME ──────────────────────────────────
const bgGradients = {
  Clear:        "linear-gradient(135deg, #f59e0b 0%, #d97706 40%, #78350f 100%)",
  Clouds:       "linear-gradient(135deg, #475569 0%, #1e293b 100%)",
  Rain:         "linear-gradient(135deg, #1e3a5f 0%, #0f172a 100%)",
  Drizzle:      "linear-gradient(135deg, #1e3a5f 0%, #0f172a 100%)",
  Thunderstorm: "linear-gradient(135deg, #1e0533 0%, #0c0117 100%)",
  Snow:         "linear-gradient(135deg, #e0e7ff 0%, #6366f1 100%)",
  default:      "linear-gradient(135deg, #0f172a 0%, #1e1b4b 100%)",
};

function updateBackground(condition) {
  const grad = bgGradients[condition] || bgGradients.default;
  document.body.style.setProperty("--current-bg", grad);
  // Apply directly to map tint via a CSS var driven pseudo
  const panel = document.getElementById("weather-panel");
  panel.style.background = "";   // Let CSS handle it
  // Also tint the page background color
  document.body.style.backgroundImage = grad;
}

// ─── RAIN EFFECT ───────────────────────────────────────
function updateRainEffect(condition) {
  weatherEffects.innerHTML = "";
  if (!["Rain","Drizzle","Thunderstorm"].includes(condition)) return;

  const count = 80;
  const frag  = document.createDocumentFragment();
  for (let i = 0; i < count; i++) {
    const d = document.createElement("div");
    d.className = "rain-drop";
    d.style.left    = `${Math.random() * 100}%`;
    d.style.top     = `${Math.random() * -80}px`;
    d.style.animationDuration = `${0.4 + Math.random() * 0.6}s`;
    d.style.animationDelay    = `${Math.random() * -2}s`;
    d.style.opacity = `${0.3 + Math.random() * 0.5}`;
    frag.appendChild(d);
  }
  weatherEffects.appendChild(frag);
}

// ─── PANEL OPEN / CLOSE ────────────────────────────────
function openPanel() {
  weatherPanel.classList.add("open");
  document.body.classList.add("panel-open");
}
function closePanelFn() {
  weatherPanel.classList.remove("open");
  document.body.classList.remove("panel-open");
  if (activeMarker) { map.removeLayer(activeMarker); activeMarker = null; }
}
closePanel.addEventListener("click", closePanelFn);

// ─── LOADING STATE ─────────────────────────────────────
function showLoading(on) {
  loadingOverlay.classList.toggle("hidden", !on);
}

// ─── ERROR HANDLING ────────────────────────────────────
function handleError(err) {
  showLoading(false);
  console.error(err);
  const code = String(err.message);
  if (code.includes("404"))      showError("City not found. Please try another name.");
  else if (code.includes("401")) showError("Invalid API key. Check Settings.");
  else                           showError("Network error. Check your connection.");
}

let errorTimer;
function showError(msg) {
  errorMsg.textContent = msg;
  errorToast.classList.remove("hidden");
  clearTimeout(errorTimer);
  errorTimer = setTimeout(() => errorToast.classList.add("hidden"), 6000);
}
closeErrorBtn.addEventListener("click", () => errorToast.classList.add("hidden"));

// ─── SEARCH HISTORY ────────────────────────────────────
function addHistory(city) {
  searchHistory = [city, ...searchHistory.filter(c => c.toLowerCase() !== city.toLowerCase())].slice(0, 5);
  localStorage.setItem("skyflow_history", JSON.stringify(searchHistory));
}

// ─── UTILITIES ─────────────────────────────────────────
function formatDate(ts) {
  return new Date(ts * 1000).toLocaleDateString("en-US", { weekday:"long", day:"numeric", month:"short" });
}
function formatDay(ts) {
  return new Date(ts * 1000).toLocaleDateString("en-US", { weekday:"short" });
}

// ─── SEARCH FORM ───────────────────────────────────────
searchForm.addEventListener("submit", e => {
  e.preventDefault();
  const q = searchInput.value.trim();
  if (q) { fetchByCity(q); searchInput.value = ""; }
});

// ─── GEOLOCATION ───────────────────────────────────────
btnGeolocate.addEventListener("click", () => {
  if (!navigator.geolocation) return showError("Geolocation not supported.");
  showLoading(true);
  navigator.geolocation.getCurrentPosition(
    ({ coords }) => fetchByCoords(coords.latitude, coords.longitude),
    () => { showLoading(false); showError("Unable to detect location."); }
  );
});

// ─── UNIT TOGGLE ───────────────────────────────────────
toggleUnitBtn.addEventListener("click", () => {
  currentUnit = currentUnit === "metric" ? "imperial" : "metric";
  localStorage.setItem("skyflow_unit", currentUnit);
  unitLabel.textContent = currentUnit === "metric" ? "°C" : "°F";
  if (currentWeatherData) {
    const { lat, lon } = currentWeatherData.coord;
    fetchByCoords(lat, lon);
  }
});

// ─── SETTINGS MODAL ────────────────────────────────────
btnSettings.addEventListener("click", () => {
  apiKeyInput.value = apiKey;
  settingsModal.classList.remove("hidden");
});
closeSettingsBtn.addEventListener("click", () => settingsModal.classList.add("hidden"));
settingsModal.addEventListener("click", e => { if (e.target === settingsModal) settingsModal.classList.add("hidden"); });

btnSaveKey.addEventListener("click", () => {
  const k = apiKeyInput.value.trim();
  if (!k) return showError("API key cannot be empty.");
  apiKey = k;
  localStorage.setItem("skyflow_api_key", apiKey);
  settingsModal.classList.add("hidden");
  if (currentWeatherData) { const { lat, lon } = currentWeatherData.coord; fetchByCoords(lat, lon); }
});
btnResetKey.addEventListener("click", () => { apiKeyInput.value = DEFAULT_API_KEY; });
toggleKeyVis.addEventListener("click", () => {
  const show = apiKeyInput.type === "password";
  apiKeyInput.type = show ? "text" : "password";
  toggleKeyVis.textContent = show ? "Hide" : "Show";
});

// ─── INIT ──────────────────────────────────────────────
function init() {
  unitLabel.textContent = currentUnit === "metric" ? "°C" : "°F";

  // If history exists, preload last city silently
  if (searchHistory.length > 0) {
    fetchByCity(searchHistory[0]);
  }
}

// Leaflet uses `spin` for its internal spinner — avoid name clash
// We use our own @keyframes `spin` only in the spinner div.
// (Leaflet doesn't use CSS class `spin` internally by default.)

window.addEventListener("DOMContentLoaded", init);
