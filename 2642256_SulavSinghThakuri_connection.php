<?php
// ============================================================
// connection.php — API Server + Database Load & Fetch
// Sulav Singh Thakuri — Prototype 2
// ============================================================

ob_start();

$serverName = "localhost";
$userName   = "root";
$password   = "";

$conn = mysqli_connect($serverName, $userName, $password);
if (!$conn) {
    ob_end_clean();
    echo json_encode(["error" => "DB connection failed: " . mysqli_connect_error()]);
    exit;
}

$createDb = "CREATE DATABASE IF NOT EXISTS weatherdb";
mysqli_query($conn, $createDb);
mysqli_select_db($conn, "weatherdb");

// Create weather table — now includes timezone_offset column
$createTable = "CREATE TABLE IF NOT EXISTS weather (
    id              INT AUTO_INCREMENT PRIMARY KEY,
    city            VARCHAR(100) NOT NULL,
    country         VARCHAR(10)  NOT NULL,
    temp            FLOAT        NOT NULL,
    feels_like      FLOAT        NOT NULL,
    humidity        FLOAT        NOT NULL,
    pressure        FLOAT        NOT NULL,
    wind_speed      FLOAT        NOT NULL,
    wind_deg        FLOAT        NOT NULL,
    condition_main  VARCHAR(100) NOT NULL,
    condition_desc  VARCHAR(200) NOT NULL,
    icon            VARCHAR(20)  NOT NULL,
    timezone_offset INT          NOT NULL DEFAULT 0,
    fetched_at      INT          NOT NULL
)";
mysqli_query($conn, $createTable);

// add timezone_offset column as upgrading (updating) from old table
mysqli_query($conn,
    "ALTER TABLE weather ADD COLUMN IF NOT EXISTS
     timezone_offset INT NOT NULL DEFAULT 0"
);

$cityName = isset($_GET['q']) ? trim($_GET['q']) : "Coimbatore";
$apiKey   = "a94993b3e794aef2e1cd344f823d24c4";

// -- Check 2-hour cache --
$twoHoursAgo = time() - (2 * 60 * 60);
$escapedCity = mysqli_real_escape_string($conn, $cityName);

$checkCache = "SELECT * FROM weather
               WHERE LOWER(city) = LOWER('$escapedCity')
               AND fetched_at >= $twoHoursAgo
               ORDER BY fetched_at DESC
               LIMIT 1";
$cacheResult = mysqli_query($conn, $checkCache);

if (mysqli_num_rows($cacheResult) > 0) {
    // ✅ Fresh cache — return from DB directly
    $cached = mysqli_fetch_assoc($cacheResult);
    ob_end_clean();
    header('Content-Type: application/json');
    echo json_encode([
        "source" => "cache",
        "data"   => $cached
    ]);
    exit;
}

// If Stale/missing — fetch from OpenWeatherMap
$encodedCity = urlencode($cityName);
$apiUrl      = "https://api.openweathermap.org/data/2.5/weather?q={$encodedCity}&APPID={$apiKey}";
$apiResponse = file_get_contents($apiUrl);

if ($apiResponse === false) {
    ob_end_clean();
    echo json_encode(["error" => "Failed to reach OpenWeatherMap API"]);
    exit;
}

$apiData = json_decode($apiResponse, true);

if (isset($apiData['cod']) && $apiData['cod'] != 200) {
    ob_end_clean();
    header('Content-Type: application/json');
    echo json_encode(["error" => $apiData['message']]);
    exit;
}

// -- Extract fields --
$city            = mysqli_real_escape_string($conn, $apiData['name']);
$country         = mysqli_real_escape_string($conn, $apiData['sys']['country']);
$temp            = round($apiData['main']['temp']       - 273.15, 2);
$feels_like      = round($apiData['main']['feels_like'] - 273.15, 2);
$humidity        = $apiData['main']['humidity'];
$pressure        = $apiData['main']['pressure'];
$wind_speed      = $apiData['wind']['speed'];
$wind_deg        = $apiData['wind']['deg'];
$condition_main  = mysqli_real_escape_string($conn, $apiData['weather'][0]['main']);
$condition_desc  = mysqli_real_escape_string($conn, $apiData['weather'][0]['description']);
$icon            = mysqli_real_escape_string($conn, $apiData['weather'][0]['icon']);
// OWM returns timezone as seconds offset from UTC e.g. 19800 = +5:30 (India)
$timezone_offset = isset($apiData['timezone']) ? (int)$apiData['timezone'] : 0;
$fetched_at      = time();


// -- Save to DB --
$insertData = "INSERT INTO weather
    (city, country, temp, feels_like, humidity, pressure, wind_speed, wind_deg,
     condition_main, condition_desc, icon, timezone_offset, fetched_at)
    VALUES
    ('$city','$country','$temp','$feels_like','$humidity','$pressure',
     '$wind_speed','$wind_deg','$condition_main','$condition_desc','$icon',
     '$timezone_offset','$fetched_at')";
mysqli_query($conn, $insertData);

// -- Return fresh data including timezone_offset --
ob_end_clean();
header('Content-Type: application/json');
echo json_encode([
    "source" => "api",
    "data"   => [
        "city"            => $apiData['name'],
        "country"         => $apiData['sys']['country'],
        "temp"            => $temp,
        "feels_like"      => $feels_like,
        "humidity"        => $humidity,
        "pressure"        => $pressure,
        "wind_speed"      => $wind_speed,
        "wind_deg"        => $wind_deg,
        "condition_main"  => $apiData['weather'][0]['main'],
        "condition_desc"  => $apiData['weather'][0]['description'],
        "icon"            => $apiData['weather'][0]['icon'],
        "timezone_offset" => $timezone_offset,
        "fetched_at"      => $fetched_at
    ]
]);
?>
