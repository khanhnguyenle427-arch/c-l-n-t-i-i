/* ═══════════════════════════════════════════════════════
   SKYFLOW — app.js
   World Map → Click → Fetch weather → Slide-in panel
═══════════════════════════════════════════════════════ */

// ─── CONFIG ────────────────────────────────────────────
const DEFAULT_API_KEY = "8dee972599de5ce1642912ff7dd2cbf0";
let apiKey        = localStorage.getItem("skyflow_api_key") || DEFAULT_API_KEY;
let currentUnit   = localStorage.getItem("skyflow_unit")    || "metric";
let searchHistory = JSON.parse(localStorage.getItem("skyflow_history")) || [];
let currentWeatherData = null;
let forecastData       = null;
let activeMarker       = null;

// ─── DOM REFERENCES ────────────────────────────────────
const $  = id => document.getElementById(id);
const unitLabel        = document.querySelector(".unit-label");
const toggleUnitBtn    = $("toggle-unit");
const btnSettings      = $("btn-settings");
const btnGeolocate     = $("btn-geolocate");
const settingsModal    = $("settings-modal");
const closeSettingsBtn = $("close-settings");
const apiKeyInput      = $("api-key-input");
const btnSaveKey       = $("btn-save-key");
const btnResetKey      = $("btn-reset-key");
const toggleKeyVis     = $("toggle-key-visibility");

const searchForm       = $("search-form");
const searchInput      = $("search-input");
const searchDropdown   = $("search-dropdown");

const errorToast       = $("error-toast");
const errorMsg         = $("error-message");
const closeErrorBtn    = $("close-error");

const weatherPanel     = $("weather-panel");
const closePanelBtn    = $("close-panel");
const loadingOverlay   = $("loading-overlay");
const weatherEffects   = $("weather-effects");

const cityNameEl       = $("city-name");
const currentDateEl    = $("current-date");
const tempDisplayEl    = $("temp-display");
const weatherIconEl    = $("weather-icon-container");
const weatherDescEl    = $("weather-desc");
const tempRangeEl      = $("temp-range");
const valFeelsLike     = $("val-feels-like");
const valHumidity      = $("val-humidity");
const valWind          = $("val-wind");
const valPressure      = $("val-pressure");
const valVisibility    = $("val-visibility");
const valClouds        = $("val-clouds");
const valSunrise       = $("val-sunrise");
const valSunset        = $("val-sunset");
const forecastGrid     = $("forecast-grid");

// ─── MAP SETUP ─────────────────────────────────────────
const map = L.map("map", {
  center: [20, 0],
  zoom: 2,
  zoomControl: true,
  minZoom: 2,
});

// Dark map tiles — CartoDB Dark Matter
L.tileLayer("https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png", {
  attribution: '&copy; <a href="https://carto.com/">CARTO</a>',
  subdomains: "abcd",
  maxZoom: 19,
}).addTo(map);
loadSavedCities();
  // Load saved cities (up to 5) from localStorage and place markers on the map
  async function loadSavedCities() {
    for (const city of searchHistory) {
      try {
        const res = await fetch(`${BASE}/weather?q=${encodeURIComponent(city)}&units=${currentUnit}&appid=${apiKey}`);
        if (!res.ok) continue;
        const data = await res.json();
        const { lat, lon } = data.coord;
        const marker = L.marker([lat, lon], { icon: pinIcon }).addTo(map);
        marker.bindTooltip(city, { permanent: false });
      } catch (_) {}
    }
  }

// Custom indigo pin icon
const pinIcon = L.divIcon({
  className: "",
  html: `<div style="
    width:18px;height:18px;
    background:#6366f1;
    border:3px solid #fff;
    border-radius:50% 50% 50% 0;
    transform:rotate(-45deg);
    box-shadow:0 3px 12px rgba(99,102,241,0.7);
  "></div>`,
  iconSize:    [18, 18],
  iconAnchor:  [9, 16],
  popupAnchor: [0, -18],
});

// Click anywhere on map → fetch weather
map.on("click", ({ latlng }) => {
  placeMarker(latlng.lat, latlng.lng);
  fetchByCoords(latlng.lat, latlng.lng);
});

function placeMarker(lat, lng) {
  if (activeMarker) map.removeLayer(activeMarker);
  activeMarker = L.marker([lat, lng], { icon: pinIcon }).addTo(map);
}

// ─── DATA FETCHING ─────────────────────────────────────
const BASE = "https://api.openweathermap.org/data/2.5";

async function fetchByCoords(lat, lon) {
  showLoading(true);
  try {
    const [cR, fR] = await Promise.all([
      fetch(`${BASE}/weather?lat=${lat}&lon=${lon}&units=${currentUnit}&appid=${apiKey}`),
      fetch(`${BASE}/forecast?lat=${lat}&lon=${lon}&units=${currentUnit}&appid=${apiKey}`),
    ]);
    await processResponses(cR, fR);
  } catch (e) { handleError(e); }
}

async function fetchByCity(city) {
  showLoading(true);
  hideDropdown();
  const q = encodeURIComponent(city.trim());
  try {
    const [cR, fR] = await Promise.all([
      fetch(`${BASE}/weather?q=${q}&units=${currentUnit}&appid=${apiKey}`),
      fetch(`${BASE}/forecast?q=${q}&units=${currentUnit}&appid=${apiKey}`),
    ]);
    await processResponses(cR, fR);
  } catch (e) { handleError(e); }
}

async function processResponses(cR, fR) {
  if (!cR.ok) throw new Error(`${cR.status}`);
  if (!fR.ok) throw new Error(`${fR.status}`);

  currentWeatherData = await cR.json();
  forecastData       = await fR.json();

  const { lat, lon } = currentWeatherData.coord;
  map.setView([lat, lon], Math.max(map.getZoom(), 6), { animate: true });
  placeMarker(lat, lon);

  addHistory(currentWeatherData.name);
  renderPanel();
  showLoading(false);
  openPanel();
}

// ─── PANEL RENDERING ───────────────────────────────────
function renderPanel() {
  const w   = currentWeatherData;
  const sym = currentUnit === "metric" ? "°C" : "°F";
  const windUnit = currentUnit === "metric" ? "km/h" : "mph";
  const windSpeed = currentUnit === "metric"
    ? Math.round(w.wind.speed * 3.6)
    : Math.round(w.wind.speed);

  cityNameEl.textContent    = `${w.name}, ${w.sys.country}`;
  currentDateEl.textContent = formatDate(w.dt);
  tempDisplayEl.textContent = Math.round(w.main.temp);
  weatherDescEl.textContent = w.weather[0].description;
  tempRangeEl.textContent   = `↑ ${Math.round(w.main.temp_max)}${sym}  ·  ↓ ${Math.round(w.main.temp_min)}${sym}`;

  valFeelsLike.textContent  = `${Math.round(w.main.feels_like)}${sym}`;
  valHumidity.textContent   = `${w.main.humidity}%`;
  valWind.textContent       = `${windSpeed} ${windUnit}`;
  valPressure.textContent   = `${w.main.pressure} hPa`;
  valClouds.textContent     = `${w.clouds.all}%`;

  // Visibility: API returns metres
  const vis = w.visibility;
  valVisibility.textContent = vis >= 1000
    ? `${(vis / 1000).toFixed(1)} km`
    : `${vis} m`;

  // Sunrise / Sunset
  valSunrise.textContent = formatTime(w.sys.sunrise, w.timezone);
  valSunset.textContent  = formatTime(w.sys.sunset,  w.timezone);

  // Sync unit in panel hero
  document.querySelectorAll(".hero-unit").forEach(el => {
    el.textContent = sym;
  });

  const condition = w.weather[0].main;
  weatherIconEl.innerHTML = buildIcon(condition, w.weather[0].icon);

  updateTheme(condition);
  updateParticles(condition);
  renderForecast(forecastData.list);
  renderStats(forecastData.list);
}

function renderForecast(list) {
  forecastGrid.innerHTML = "";
  const sym    = currentUnit === "metric" ? "°C" : "°F";
  const seen   = new Set();
  const today  = new Date().toDateString();
  const days   = [];

  // Prefer ~noon entry per day
  for (const item of list) {
    const d    = new Date(item.dt * 1000);
    const dStr = d.toDateString();
    if (dStr === today) continue;
    const h = d.getHours();
    if (!seen.has(dStr) && h >= 11 && h <= 14) {
      days.push(item); seen.add(dStr);
    }
  }
  // Fallback: one per day
  if (days.length < 5) {
    seen.clear();
    for (const item of list) {
      const dStr = new Date(item.dt * 1000).toDateString();
      if (dStr === today) continue;
      if (!seen.has(dStr)) { days.push(item); seen.add(dStr); }
    }
  }

  days.slice(0, 5).forEach(day => {
    const row = document.createElement("div");
    row.className = "forecast-row";
    row.innerHTML = `
      <span class="forecast-day">${formatDay(day.dt)}</span>
      <div class="forecast-icon">${buildIcon(day.weather[0].main, day.weather[0].icon)}</div>
      <span class="forecast-desc">${day.weather[0].description}</span>
      <span class="forecast-temp">${Math.round(day.main.temp)}${sym}</span>
    `;
    forecastGrid.appendChild(row);
  });
} 

function renderStats(list) {
  // Calculate temperature statistics
  const temps = list.map(item => item.main.temp);
  const avgTemp = temps.reduce((sum, t) => sum + t, 0) / temps.length;
  const maxTemp = Math.max(...temps);
  const minTemp = Math.min(...temps);
  // Count rainy forecast periods (Rain or Drizzle)
  const rainyCount = list.filter(item =>
    item.weather.some(w => w.main === "Rain" || w.main === "Drizzle")
  ).length;
  const sym = currentUnit === "metric" ? "°C" : "°F";

  // Travel score based on current weather (use currentWeatherData)
  let score = 0;
  if (currentWeatherData) {
    // Temperature in °C
    let tempC = currentWeatherData.main.temp;
    if (currentUnit === "imperial") {
      tempC = (tempC - 32) * 5 / 9;
    }
    if (tempC >= 20 && tempC <= 28) score += 40;
    // No rain condition
    const hasRain = currentWeatherData.weather.some(w => w.main === "Rain" || w.main === "Drizzle");
    if (!hasRain) score += 30;
    // Wind speed in km/h
    let windKmh = currentWeatherData.wind.speed;
    if (currentUnit === "metric") {
      windKmh = windKmh * 3.6; // m/s to km/h
    } else {
      windKmh = windKmh * 1.60934; // mph to km/h
    }
    if (windKmh < 20) score += 20;
    // Clear weather
    const isClear = currentWeatherData.weather.some(w => w.main === "Clear");
    if (isClear) score += 10;
  }
  if (score > 100) score = 100;

  const card = $("summary-card");
  if (!card) return;
  card.innerHTML = `
    <div class="summary-content">
      <h3>5-Day Summary</h3>
      <p>Avg Temp: ${avgTemp.toFixed(1)}${sym}</p>
      <p>High: ${maxTemp.toFixed(1)}${sym}</p>
      <p>Low: ${minTemp.toFixed(1)}${sym}</p>
      <p>Rainy periods: ${rainyCount}</p>
      <p><strong>Travel Score: ${score}/100</strong></p>
    </div>
  `;
}


// ─── SVG WEATHER ICONS ─────────────────────────────────
function buildIcon(condition, code) {
  const night = code?.includes("n");
  const svg = (body, stroke, extra = "") =>
    `<svg viewBox="0 0 24 24" fill="none" stroke="${stroke}" stroke-width="2"
       stroke-linecap="round" stroke-linejoin="round"
       style="width:100%;height:100%;${extra}">${body}</svg>`;

  switch (condition) {
    case "Clear":
      return night
        ? svg(`<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"
                fill="#c7d2fe" fill-opacity="0.18"/>`, "#c7d2fe")
        : svg(`
            <circle cx="12" cy="12" r="5" fill="#fbbf24" fill-opacity="0.25"/>
            <line x1="12" y1="1"  x2="12" y2="3"/>
            <line x1="12" y1="21" x2="12" y2="23"/>
            <line x1="4.22"  y1="4.22"  x2="5.64"  y2="5.64"/>
            <line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/>
            <line x1="1"  y1="12" x2="3"  y2="12"/>
            <line x1="21" y1="12" x2="23" y2="12"/>
            <line x1="4.22"  y1="19.78" x2="5.64"  y2="18.36"/>
            <line x1="18.36" y1="5.64"  x2="19.78" y2="4.22"/>`,
          "#fbbf24", "animation:spin 18s linear infinite;");

    case "Clouds":
      return svg(`<path d="M18 10h-1.26A8 8 0 1 0 9 20h9a5 5 0 0 0 0-10z"
                   fill="#94a3b8" fill-opacity="0.15"/>`, "#94a3b8");

    case "Drizzle":
    case "Rain":
      return svg(`
        <path d="M18 10h-1.26A8 8 0 1 0 9 20h9a5 5 0 0 0 0-10z" fill="#60a5fa" fill-opacity="0.15"/>
        <line x1="8"  y1="22" x2="6"  y2="24" stroke="#60a5fa"/>
        <line x1="12" y1="22" x2="10" y2="24" stroke="#60a5fa"/>
        <line x1="16" y1="22" x2="14" y2="24" stroke="#60a5fa"/>`, "#60a5fa");

    case "Thunderstorm":
      return svg(`
        <path d="M19 16.9A5 5 0 0 0 18 7h-1.26a8 8 0 1 0-11.62 8.58"
              fill="#a78bfa" fill-opacity="0.15"/>
        <polyline points="13 11 9 17 12 17 11 23 15 15 12 15 13 11"
              fill="#a78bfa" fill-opacity="0.3" stroke="#a78bfa"/>`, "#a78bfa");

    case "Snow":
      return svg(`
        <path d="M20 17.58A5 5 0 0 0 18 8h-1.26A8 8 0 1 0 4 16.25"/>
        <line x1="8"  y1="16" x2="8.01"  y2="16"/>
        <line x1="8"  y1="20" x2="8.01"  y2="20"/>
        <line x1="12" y1="18" x2="12.01" y2="18"/>
        <line x1="16" y1="16" x2="16.01" y2="16"/>
        <line x1="16" y1="20" x2="16.01" y2="20"/>`, "#bae6fd");

    default: // Mist, Fog, Haze, Smoke, etc.
      return svg(`
        <path d="M3 12h18M6 8h12M6 16h12"/>`, "#94a3b8");
  }
}

// ─── THEME (BACKGROUND + BODY CLASS) ──────────────────
const THEMES = {
  Clear:        "linear-gradient(160deg, #f59e0b 0%, #d97706 45%, #78350f 100%)",
  Clouds:       "linear-gradient(160deg, #475569 0%, #1e293b 100%)",
  Rain:         "linear-gradient(160deg, #1e3a5f 0%, #0f172a 100%)",
  Drizzle:      "linear-gradient(160deg, #1e3a5f 0%, #0f172a 100%)",
  Thunderstorm: "linear-gradient(160deg, #1e0533 0%, #0c0117 100%)",
  Snow:         "linear-gradient(160deg, #dbeafe 0%, #6366f1 100%)",
  _default:     "linear-gradient(160deg, #0f172a 0%, #1e1b4b 100%)",
};

const WEATHER_CLASSES = ["weather-clear","weather-clouds","weather-rain","weather-snow","weather-storm"];

function updateTheme(condition) {
  document.body.style.backgroundImage = THEMES[condition] || THEMES._default;
  document.body.classList.remove(...WEATHER_CLASSES);
  if (condition === "Clear") document.body.classList.add("weather-clear");
}

// ─── WEATHER PARTICLES (RAIN / SNOW) ──────────────────
function updateParticles(condition) {
  weatherEffects.innerHTML = "";

  if (["Rain","Drizzle","Thunderstorm"].includes(condition)) {
    createRain(condition === "Thunderstorm" ? 100 : 70);
  } else if (condition === "Snow") {
    createSnow(60);
  }
}

function createRain(count) {
  const frag = document.createDocumentFragment();
  for (let i = 0; i < count; i++) {
    const d = document.createElement("div");
    d.className = "rain-drop";
    d.style.cssText = `
      left:${Math.random()*100}%;
      top:${Math.random()*-80}px;
      animation-duration:${0.35 + Math.random()*0.55}s;
      animation-delay:${Math.random()*-2}s;
      opacity:${0.3 + Math.random()*0.5};
    `;
    frag.appendChild(d);
  }
  weatherEffects.appendChild(frag);
}

function createSnow(count) {
  const frag = document.createDocumentFragment();
  for (let i = 0; i < count; i++) {
    const size = 3 + Math.random() * 5;
    const d = document.createElement("div");
    d.className = "snow-flake";
    d.style.cssText = `
      width:${size}px; height:${size}px;
      left:${Math.random()*100}%;
      top:${Math.random()*-60}px;
      animation-duration:${3 + Math.random()*5}s;
      animation-delay:${Math.random()*-5}s;
      opacity:${0.5 + Math.random()*0.5};
    `;
    frag.appendChild(d);
  }
  weatherEffects.appendChild(frag);
}

// ─── PANEL OPEN / CLOSE ────────────────────────────────
function openPanel() {
  weatherPanel.classList.add("open");
  document.body.classList.add("panel-open");
}
function closePanel() {
  weatherPanel.classList.remove("open");
  document.body.classList.remove("panel-open");
  if (activeMarker) { map.removeLayer(activeMarker); activeMarker = null; }
}
closePanelBtn.addEventListener("click", closePanel);

// ─── LOADING ───────────────────────────────────────────
function showLoading(on) {
  loadingOverlay.classList.toggle("hidden", !on);
}

// ─── ERROR HANDLING ────────────────────────────────────
function handleError(err) {
  showLoading(false);
  console.error(err);
  const code = String(err.message);
  if (code.includes("404"))      showError("City not found. Try a different name.");
  else if (code.includes("401")) showError("Invalid API key — check Settings.");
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

// ─── SEARCH DROPDOWN ───────────────────────────────────
function showDropdown(items) {
  if (!items.length) { hideDropdown(); return; }
  searchDropdown.innerHTML = `<div class="dropdown-label">Recent</div>` +
    items.map(city => `
      <div class="dropdown-item" data-city="${city}">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <path stroke-linecap="round" stroke-linejoin="round" d="M12 6v6l4 2"/>
          <circle cx="12" cy="12" r="9"/>
        </svg>
        ${city}
      </div>
    `).join("");

  searchDropdown.classList.remove("hidden");

  searchDropdown.querySelectorAll(".dropdown-item").forEach(el => {
    el.addEventListener("click", () => {
      fetchByCity(el.dataset.city);
      searchInput.value = "";
    });
  });
}
function hideDropdown() { searchDropdown.classList.add("hidden"); }

searchInput.addEventListener("focus", () => {
  if (searchHistory.length) showDropdown(searchHistory);
});
searchInput.addEventListener("input", () => {
  const q = searchInput.value.trim().toLowerCase();
  if (!q) { showDropdown(searchHistory); return; }
  showDropdown(searchHistory.filter(c => c.toLowerCase().startsWith(q)));
});
document.addEventListener("click", e => {
  if (!e.target.closest(".search-wrapper")) hideDropdown();
});

// ─── SEARCH FORM SUBMIT ────────────────────────────────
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
    () => { showLoading(false); showError("Location access denied."); }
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
settingsModal.addEventListener("click", e => {
  if (e.target === settingsModal) settingsModal.classList.add("hidden");
});
btnSaveKey.addEventListener("click", () => {
  const k = apiKeyInput.value.trim();
  if (!k) return showError("API key cannot be empty.");
  apiKey = k;
  localStorage.setItem("skyflow_api_key", apiKey);
  settingsModal.classList.add("hidden");
  if (currentWeatherData) {
    const { lat, lon } = currentWeatherData.coord;
    fetchByCoords(lat, lon);
  }
});
btnResetKey.addEventListener("click", () => { apiKeyInput.value = DEFAULT_API_KEY; });
toggleKeyVis.addEventListener("click", () => {
  const show = apiKeyInput.type === "password";
  apiKeyInput.type = show ? "text" : "password";
  toggleKeyVis.textContent = show ? "Hide" : "Show";
});

// ─── UTILITIES ─────────────────────────────────────────
function formatDate(ts) {
  return new Date(ts * 1000).toLocaleDateString("en-US", {
    weekday: "long", day: "numeric", month: "short",
  });
}
function formatDay(ts) {
  return new Date(ts * 1000).toLocaleDateString("en-US", { weekday: "short" });
}
function formatTime(ts, tzOffset) {
  // ts is UTC unix, tzOffset is seconds from UTC
  const d = new Date((ts + tzOffset) * 1000);
  const h = d.getUTCHours().toString().padStart(2, "0");
  const m = d.getUTCMinutes().toString().padStart(2, "0");
  return `${h}:${m}`;
}

// ─── INIT ──────────────────────────────────────────────
window.addEventListener("DOMContentLoaded", () => {
  unitLabel.textContent = currentUnit === "metric" ? "°C" : "°F";
  // Auto-load last searched city
  if (searchHistory.length > 0) {
    fetchByCity(searchHistory[0]);
  }
});
