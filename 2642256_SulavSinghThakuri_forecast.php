<?php
// ============================================================
// forecast.php — 5-Day Forecast Fetcher
// Calls OWM /forecast endpoint (free tier — 5 days / 3hr intervals)
// Returns one reading per day (midday snapshot) for 5 days
// ============================================================

ob_start();

$apiKey   = "a94993b3e794aef2e1cd344f823d24c4";
$cityName = isset($_GET['q']) ? trim($_GET['q']) : "Coimbatore";
$encoded  = urlencode($cityName);
$url      = "https://api.openweathermap.org/data/2.5/forecast?q={$encoded}&APPID={$apiKey}";

$response = file_get_contents($url);

if ($response === false) {
    ob_end_clean();
    echo json_encode(["error" => "Failed to reach forecast API"]);
    exit;
}

$data = json_decode($response, true);

if (isset($data['cod']) && $data['cod'] != "200") {
    ob_end_clean();
    header('Content-Type: application/json');
    echo json_encode(["error" => $data['message']]);
    exit;
}

// The forecast list has entries every 3 hours.
// We pick one entry per day — the one closest to 12:00 noon.
$dailyForecasts = [];
$seenDates      = [];

foreach ($data['list'] as $entry) {
    $date = date('Y-m-d', $entry['dt']);
    $hour = (int) date('H', $entry['dt']);

    // Skip today — we already show current weather
    if ($date === date('Y-m-d')) continue;

    // Pick the entry closest to noon for each day
    if (!isset($seenDates[$date]) || abs($hour - 12) < abs($seenDates[$date]['hour'] - 12)) {
        $seenDates[$date] = [
            "hour"           => $hour,
            "date"           => $date,
            "day"            => date('D', $entry['dt']),           // e.g. Mon
            "full_date"      => date('D, M j', $entry['dt']),      // e.g. Mon, Apr 28
            "temp"           => round($entry['main']['temp'] - 273.15, 1),
            "feels_like"     => round($entry['main']['feels_like'] - 273.15, 1),
            "humidity"       => $entry['main']['humidity'],
            "pressure"       => $entry['main']['pressure'],
            "wind_speed"     => $entry['wind']['speed'],
            "wind_deg"       => $entry['wind']['deg'],
            "condition_main" => $entry['weather'][0]['main'],
            "condition_desc" => $entry['weather'][0]['description'],
            "icon"           => $entry['weather'][0]['icon'],
        ];
    }
}

// Return max 5 days, values only
$result = array_values($seenDates);
$result = array_slice($result, 0, 5);

ob_end_clean();
header('Content-Type: application/json');
echo json_encode($result);
?>
