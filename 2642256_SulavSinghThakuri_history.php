<?php
// ============================================================
// history.php — Database Fetch Component
// Sulav Singh Thakuri — Prototype 2
// ============================================================

ob_start();

$serverName = "localhost";
$userName   = "root";
$password   = "";

$conn = mysqli_connect($serverName, $userName, $password);
if (!$conn) {
    ob_end_clean();
    echo json_encode(["error" => "DB connection failed"]);
    exit;
}

mysqli_select_db($conn, "weatherdb");

$cityName    = isset($_GET['q']) ? trim($_GET['q']) : "Coimbatore";
$escapedCity = mysqli_real_escape_string($conn, $cityName);

// -- Get start of today as a UNIX timestamp --
// mktime(0,0,0) = midnight at the very start of today (00:00:00)
// Any record with fetched_at >= todayStart is TODAY — we exclude those.
$todayStart = mktime(0, 0, 0, date('n'), date('j'), date('Y'));

// -- Query explained step by step:
//
// FROM weather WHERE city = ? AND fetched_at < todayStart
//   → only rows from BEFORE today
//
// DATE(FROM_UNIXTIME(fetched_at)) converts the UNIX timestamp to a date string
//   e.g. 1746345600 → '2025-05-04'
//   This lets us GROUP BY date so we get one row per calendar day
//
// MAX(fetched_at) picks the LATEST record of each day
//
// We then JOIN back to the weather table to get all columns for that latest row
//
// ORDER BY day DESC = newest day first
// LIMIT 7 = last 7 distinct days

$selectData = "
SELECT *
FROM weather w
WHERE LOWER(w.city) = LOWER('$escapedCity')
  AND w.fetched_at < $todayStart
  AND w.fetched_at = (
      SELECT MAX(fetched_at)
      FROM weather
      WHERE LOWER(city) = LOWER('$escapedCity')
        AND DATE(FROM_UNIXTIME(fetched_at)) = DATE(FROM_UNIXTIME(w.fetched_at))
        AND fetched_at < $todayStart
  )
ORDER BY w.fetched_at DESC
LIMIT 7;
";

$result = mysqli_query($conn, $selectData);

$rows = [];
while ($row = mysqli_fetch_assoc($result)) {
    // Add a human-readable date string (no time) for JS to display
    // e.g. "Mon, May 4"
    $row['date_label'] = date('D, M j', (int)$row['fetched_at']);
    $rows[] = $row;
}

ob_end_clean();
header('Content-Type: application/json');
echo json_encode($rows);
?>
