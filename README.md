# SkyFlow // Premium Weather Application

SkyFlow is a lightweight, responsive, and beautifully designed weather dashboard. Built using glassmorphic UI elements and dynamic, context-aware background transitions, SkyFlow brings you current weather details and a 5-day forecast powered by the OpenWeatherMap API.

## Features

- 🔍 **Intuitive Search**: Instantly look up weather by city name.
- 📍 **Geolocation Detection**: Instantly fetch weather stats for your current coordinates.
- 🌡️ **Interactive Conversions**: Toggle dynamically between Celsius (°C) and Fahrenheit (°F).
- 📅 **5-Day Forecast**: Comprehensive 5-day daily forecast with custom weather representations.
- 🎨 **Adaptive Themes**: Beautiful UI backgrounds that adapt dynamically to current weather conditions (rainy, clear sky, clouds, snow, etc.).
- ⚙️ **Custom API Credentials**: An in-app configuration panel to customize or update your OpenWeatherMap API Key, stored securely in browser `localStorage`.
- 🗂️ **Search History**: Saves recent searches as convenient quick-access chips.

## Getting Started

Since the project is implemented with pure HTML, CSS, and Vanilla JavaScript, it does not require any dependencies or build processes.

### Running the App

1. Simply double-click the `index.html` file to open it directly in your browser.
2. Alternatively, run a local development server in the directory. For example, using python:
   ```bash
   python -m http.server 8000
   ```
   Then open `http://localhost:8000` in your web browser.

### API Key

The application is pre-configured with a default fallback API Key. If you wish to use your own:
1. Click the ⚙️ icon in the top right corner.
2. Register and copy a free API key from [OpenWeatherMap](https://openweathermap.org/api).
3. Paste the key into the input field and click **Save Changes**.
