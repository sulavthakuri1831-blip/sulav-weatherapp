// ============================================================
// weather.js — Prototype 3
// Sulav Singh Thakuri
// NEW in Prototype 3:
//   Cache-then-Network strategy using browser localStorage.
//   - Online  → fetch from PHP → save to localStorage → display
//   - Offline → read from localStorage → display (no network needed)
//   All other features from Prototype 2 are kept exactly the same.
// ============================================================

const defaultCity = "Coimbatore";
const apiEndpoint =
  "http://localhost/weatherApp-Prototype3/2642256_SulavSinghThakuri_connection.php";
const historyEndpoint =
  "http://localhost/weatherApp-Prototype3/2642256_SulavSinghThakuri_history.php";
const forecastEndpoint =
  "http://localhost/weatherApp-Prototype3/2642256_SulavSinghThakuri_forecast.php";

const searchInput = document.querySelector("#searchInput");
const searchBtn = document.querySelector("#searchBtn");
const errorMsg = document.querySelector("#errorMsg");
const sourceBadge = document.querySelector("#sourceBadge");

// Holds the interval ID for the city clock
let clockInterval = null;

// ---- Helper: show/hide error ----
function showError(visible) {
  errorMsg.classList.toggle("show", visible);
}

// ---- Helper: format date only (no time) for history cards ----
function formatDateOnly(unixTs) {
  const d = new Date(unixTs * 1000);
  return d.toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

// ---- City local time clock using OWM timezone offset ----
// Clears old interval before starting new one (city switch safety)
function startCityClock(timezoneOffsetSeconds) {
  if (clockInterval) {
    clearInterval(clockInterval);
    clockInterval = null;
  }

  function updateCityTime() {
    // UTC now + city offset = city local time
    const cityMs = Date.now() + timezoneOffsetSeconds * 1000;
    const cityDate = new Date(cityMs);
    const h = String(cityDate.getUTCHours()).padStart(2, "0");
    const m = String(cityDate.getUTCMinutes()).padStart(2, "0");
    const s = String(cityDate.getUTCSeconds()).padStart(2, "0");
    const timeEl = document.getElementById("timeStr");
    if (timeEl) timeEl.textContent = `${h}:${m}:${s}`;
  }

  updateCityTime();
  clockInterval = setInterval(updateCityTime, 1000);
}

// ---- Date string for main card ----
function dayDateString() {
  const now = new Date();
  return now.toLocaleDateString("en-US", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

// ---- Dynamic background theme ----
function theme(conditionMain) {
  document.body.classList.remove(
    "theme-sunny",
    "theme-rainy",
    "theme-cloudy",
    "theme-night",
    "theme-storm",
    "theme-snow",
  );
  const c = conditionMain.toLowerCase();
  if (c === "thunderstorm") document.body.classList.add("theme-storm");
  else if (c === "drizzle" || c === "rain")
    document.body.classList.add("theme-rainy");
  else if (c === "snow") document.body.classList.add("theme-snow");
  else if (c === "clear") document.body.classList.add("theme-sunny");
  else if (c === "clouds") document.body.classList.add("theme-cloudy");
  else document.body.classList.add("theme-cloudy");
}

// ============================================================
// updateWeatherCard — shared helper used by BOTH online & offline paths
// Takes a data object and updates every DOM element on the card
// ============================================================
function updateWeatherCard(data) {
  document.getElementById("cityName").textContent =
    `${data.city}, ${data.country}`;
  document.getElementById("dateStr").textContent = dayDateString();
  document.getElementById("conditionMain").textContent = data.condition_main;
  document.getElementById("conditionDesc").textContent = data.condition_desc;
  document.getElementById("weatherIcon").src =
    `https://openweathermap.org/img/wn/${data.icon}@2x.png`;
  document.getElementById("weatherIcon").alt = data.condition_desc;
  document.getElementById("tempDisplay").innerHTML =
    `${data.temp}<span>°C</span>`;
  document.getElementById("feelsLike").textContent =
    `Feels like ${data.feels_like}°C`;
  document.getElementById("pressure").textContent = data.pressure;
  document.getElementById("humidity").textContent = data.humidity;
  document.getElementById("windSpeed").textContent = data.wind_speed;
  document.getElementById("windDeg").textContent = data.wind_deg;
  document.getElementById("windArrow").style.transform =
    `rotate(${data.wind_deg}deg)`;

  const offset = parseInt(data.timezone_offset) || 0;
  startCityClock(offset);
  theme(data.condition_main);
}

// ============================================================
// MAIN FETCH — Prototype 3: Cache-then-Network with localStorage
// ============================================================
async function fetchWeatherJsonData(city = defaultCity) {
  showError(false);
  sourceBadge.className = "source-badge";

  // ── STEP 1: Check if browser is online ──────────────────
  if (navigator.onLine) {
    // ── ONLINE PATH ─────────────────────────────────────────
    try {
      // STEP 2: Fetch from PHP backend (which handles DB cache + OWM API)
      const url = `${apiEndpoint}?q=${encodeURIComponent(city)}`;
      const response = await fetch(url);
      if (!response.ok) throw new Error(`HTTP error: ${response.status}`);

      const result = await response.json();

      if (result.error) {
        showError(true);
        return;
      }

      const data = result.data;

      // STEP 3: Save fresh data to localStorage using city name as key
      // JSON.stringify converts the data object into a string for storage
      // localStorage can only store strings, not objects
      localStorage.setItem(city, JSON.stringify(data));

      // Source badge — shows where PHP got the data from
      if (result.source === "cache") {
        sourceBadge.className = "source-badge cached";
        sourceBadge.textContent = "⚡ DB Cache (< 2 hours old)";
      } else {
        sourceBadge.className = "source-badge live";
        sourceBadge.textContent = "🌐 Live — fetched from API & saved";
      }

      // STEP 4: Update the weather card with fresh data
      updateWeatherCard(data);

      // Load forecast and history in parallel (online only)
      fetchForecast(city);
      fetchHistory(city);
    } catch (err) {
      // Network error even though navigator.onLine was true
      // (can happen with flaky connections)
      // Fall back to localStorage if something is stored
      console.error("Fetch failed, trying localStorage fallback:", err);
      const stored = localStorage.getItem(city);
      if (stored) {
        const data = JSON.parse(stored);
        sourceBadge.className = "source-badge cached";
        sourceBadge.textContent = "⚠️ Network error — showing saved data";
        updateWeatherCard(data);
      } else {
        showError(true);
      }
    }
  } else {
    // ── OFFLINE PATH ────────────────────────────────────────
    // STEP 4 (offline): Retrieve data from localStorage using city name as key
    // JSON.parse converts the stored string back into a JavaScript object
    const stored = localStorage.getItem(city);

    if (stored) {
      const data = JSON.parse(stored);

      sourceBadge.className = "source-badge cached";
      sourceBadge.textContent = "📴 Offline — showing locally saved data";

      // Update the card with the locally stored data
      updateWeatherCard(data);

      // Note: forecast and history are NOT loaded offline
      // because they require a server connection
      const forecastRow = document.getElementById("forecastRow");
      if (forecastRow) {
        forecastRow.innerHTML = `<div class="history-empty">📴 Forecast unavailable offline.</div>`;
      }
      const historyList = document.getElementById("historyList");
      if (historyList) {
        historyList.innerHTML = `<div class="history-empty">📴 History unavailable offline.</div>`;
      }
    } else {
      // Nothing in localStorage either — no data at all
      showError(true);
      sourceBadge.className = "source-badge cached";
      sourceBadge.textContent = "📴 Offline — no saved data for this city";
    }
  }
}

// ============================================================
// FORECAST FETCH (unchanged from Prototype 2)
// ============================================================
async function fetchForecast(city) {
  try {
    const url = `${forecastEndpoint}?q=${encodeURIComponent(city)}`;
    const response = await fetch(url);
    const days = await response.json();

    if (days.error || !Array.isArray(days)) return;

    // Option A — horizontal scroll row
    const forecastRow = document.getElementById("forecastRow");
    if (forecastRow) {
      forecastRow.innerHTML = "";
      days.forEach((day) => {
        const card = document.createElement("div");
        card.className = "forecast-card";
        card.innerHTML = `
          <div class="fc-day">${day.day}</div>
          <div class="fc-date">${day.full_date}</div>
          <img src="https://openweathermap.org/img/wn/${day.icon}@2x.png"
               alt="${day.condition_desc}" />
          <div class="fc-temp">${day.temp}°C</div>
          <div class="fc-desc">${day.condition_desc}</div>
          <div class="fc-hum">💧 ${day.humidity}%</div>
        `;
        forecastRow.appendChild(card);
      });
    }
  } catch (err) {
    console.error("Forecast fetch error:", err);
  }
}

// ============================================================
// HISTORY FETCH (unchanged from Prototype 2)
// ============================================================
async function fetchHistory(city) {
  try {
    const url = `${historyEndpoint}?q=${encodeURIComponent(city)}`;
    const response = await fetch(url);
    const rows = await response.json();

    const historyList = document.getElementById("historyList");
    if (!historyList) return;

    historyList.innerHTML = "";

    if (!Array.isArray(rows) || rows.length === 0) {
      historyList.innerHTML = `
        <div class="history-empty">
          No past records yet. Search a city and come back tomorrow!
        </div>`;
      return;
    }

    rows.forEach((row) => {
      const dateLabel = row.date_label || formatDateOnly(row.fetched_at);
      const card = document.createElement("div");
      card.className = "history-card";
      card.innerHTML = `
        <div class="history-left">
          <div class="h-city">${row.city}, ${row.country}</div>
          <div class="h-date">📅 ${dateLabel}</div>
          <div class="h-cond">${row.condition_desc}</div>
        </div>
        <div class="history-right">
          <div>
            <div class="h-stats">
              💧 ${row.humidity}% &nbsp; 📊 ${row.pressure} hPa<br>
              🌬 ${row.wind_speed} m/s
            </div>
          </div>
          <img src="https://openweathermap.org/img/wn/${row.icon}@2x.png"
               alt="${row.condition_desc}" />
          <div class="h-temp">${row.temp}°C</div>
        </div>
      `;
      historyList.appendChild(card);
    });
  } catch (err) {
    console.error("History fetch error:", err);
  }
}

// ============================================================
// EVENT LISTENERS
// ============================================================
searchBtn.addEventListener("click", () => {
  const city = searchInput.value.trim();
  if (city) {
    fetchWeatherJsonData(city);
    searchInput.value = "";
  }
});

searchInput.addEventListener("keyup", (e) => {
  if (e.key === "Enter") {
    const city = searchInput.value.trim();
    if (city) {
      fetchWeatherJsonData(city);
      searchInput.value = "";
    }
  }
});

// Load default city on page load
fetchWeatherJsonData(defaultCity);
