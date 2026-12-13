<?php
/**
 * Shared bootstrap: config, database, JSON helpers, validation,
 * authentication, rate limiting, uploads and item matching.
 */
declare(strict_types=1);

$CONFIG = require __DIR__ . '/config.php';
date_default_timezone_set($CONFIG['app']['timezone']);

/* ------------------------------------------------------------------ */
/* HTTP / JSON helpers                                                 */
/* ------------------------------------------------------------------ */

function send_security_headers(): void
{
    header('X-Content-Type-Options: nosniff');
    header('X-Frame-Options: DENY');
    header('Referrer-Policy: same-origin');
    header('Cache-Control: no-store');
}

function respond($data, int $code = 200): void
{
    http_response_code($code);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

/** Stop with an error. $fields maps form field names to messages. */
function fail(string $message, int $code = 400, array $fields = []): void
{
    $out = ['error' => $message];
    if ($fields) {
        $out['fields'] = $fields;
    }
    respond($out, $code);
}

function cfg(string $path)
{
    global $CONFIG;
    $node = $CONFIG;
    foreach (explode('.', $path) as $key) {
        $node = $node[$key] ?? null;
    }
    return $node;
}

function client_ip(): string
{
    return substr($_SERVER['REMOTE_ADDR'] ?? '0.0.0.0', 0, 45);
}

function post(string $key): string
{
    $v = $_POST[$key] ?? '';
    return is_string($v) ? trim($v) : '';
}

/** Untrimmed string value (for passwords). */
function raw_post(string $key): string
{
    $v = $_POST[$key] ?? '';
    return is_string($v) ? $v : '';
}

function query(string $key, string $default = ''): string
{
    $v = $_GET[$key] ?? $default;
    return is_string($v) ? trim($v) : $default;
}

/* ------------------------------------------------------------------ */
/* Database                                                            */
/* ------------------------------------------------------------------ */

function db(): PDO
{
    static $pdo = null;
    if ($pdo) {
        return $pdo;
    }
    $c = cfg('db');
    $dsn = "mysql:host={$c['host']};port={$c['port']};dbname={$c['name']};charset={$c['charset']}";
    try {
        $pdo = new PDO($dsn, $c['user'], $c['pass'], [
            PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES   => true,
        ]);
        $offset = (new DateTime())->format('P');
        $pdo->exec("SET time_zone = '$offset'");
    } catch (PDOException $e) {
        $msg = 'Could not connect to the database. Make sure MySQL is running in XAMPP and that schema.sql has been imported.';
        if (cfg('app.debug')) {
            $msg .= ' (' . $e->getMessage() . ')';
        }
        fail($msg, 503);
    }
    return $pdo;
}

function q(string $sql, array $params = []): PDOStatement
{
    $stmt = db()->prepare($sql);
    $stmt->execute($params);
    return $stmt;
}

/* ------------------------------------------------------------------ */
/* Validation                                                          */
/* ------------------------------------------------------------------ */

function len(string $s): int
{
    return function_exists('mb_strlen') ? mb_strlen($s) : strlen($s);
}

/** Validates an email or Bangladeshi mobile number. Returns normalised value or null. */
function normalize_contact(string $raw): ?string
{
    $raw = trim($raw);
    if ($raw === '') {
        return null;
    }
    if (strpos($raw, '@') !== false) {
        $email = strtolower($raw);
        return filter_var($email, FILTER_VALIDATE_EMAIL) ? $email : null;
    }
    $digits = preg_replace('/[\s\-().]/', '', $raw);
    if (preg_match('/^(?:\+?88)?(01[3-9]\d{8})$/', $digits, $m)) {
        return $m[1];
    }
    return null;
}

function valid_date(string $d): bool
{
    $dt = DateTime::createFromFormat('Y-m-d', $d);
    return $dt && $dt->format('Y-m-d') === $d;
}

function random_code(string $prefix, int $length = 6): string
{
    $alphabet = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // no 0/O/1/I/L
    $out = '';
    for ($i = 0; $i < $length; $i++) {
        $out .= $alphabet[random_int(0, strlen($alphabet) - 1)];
    }
    return $prefix . '-' . $out;
}

function unique_code(string $table, string $prefix): string
{
    do {
        $code = random_code($prefix);
        $exists = q("SELECT 1 FROM $table WHERE tracking_code = ?", [$code])->fetchColumn();
    } while ($exists);
    return $code;
}

/* ------------------------------------------------------------------ */
/* Rate limiting                                                       */
/* ------------------------------------------------------------------ */

function rate_hits(string $action, int $minutes): int
{
    return (int) q(
        "SELECT COUNT(*) FROM rate_events WHERE ip = ? AND action = ? AND created_at > (NOW() - INTERVAL ? MINUTE)",
        [client_ip(), $action, $minutes]
    )->fetchColumn();
}

function rate_record(string $action): void
{
    q("INSERT INTO rate_events (ip, action) VALUES (?, ?)", [client_ip(), $action]);
    if (random_int(1, 50) === 1) {
        q("DELETE FROM rate_events WHERE created_at < (NOW() - INTERVAL 1 DAY)");
    }
}

function rate_guard(string $action, string $limitKey, string $message): void
{
    $l = cfg("limits.$limitKey");
    if (rate_hits($action, $l['minutes']) >= $l['max']) {
        fail($message, 429);
    }
}

/* ------------------------------------------------------------------ */
/* Admin authentication (random tokens, stored hashed, sliding expiry) */
/* ------------------------------------------------------------------ */

function bearer_token(): string
{
    $h = $_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? '';
    if ($h === '' && function_exists('getallheaders')) {
        foreach (getallheaders() as $k => $v) {
            if (strtolower($k) === 'authorization') {
                $h = $v;
            }
        }
    }
    if (stripos($h, 'Bearer ') === 0) {
        return trim(substr($h, 7));
    }
    // Fallback header for Apache setups that strip "Authorization"
    return trim($_SERVER['HTTP_X_AUTH_TOKEN'] ?? '');
}

function ensure_default_admin(): void
{
    $count = (int) q("SELECT COUNT(*) FROM admins")->fetchColumn();
    if ($count === 0) {
        $d = cfg('default_admin');
        q(
            "INSERT INTO admins (username, password_hash, display_name) VALUES (?, ?, ?)",
            [$d['username'], password_hash($d['password'], PASSWORD_DEFAULT), $d['display_name']]
        );
    }
}

function create_session(int $adminId): array
{
    $token = bin2hex(random_bytes(32));
    $hours = (int) cfg('app.session_ttl_hours');
    q(
        "INSERT INTO admin_sessions (token_hash, admin_id, ip, expires_at) VALUES (?, ?, ?, NOW() + INTERVAL ? HOUR)",
        [hash('sha256', $token), $adminId, client_ip(), $hours]
    );
    q("DELETE FROM admin_sessions WHERE expires_at < NOW()");
    return ['token' => $token, 'expires_in' => $hours * 3600];
}

/** Returns the signed-in admin or stops with 401. */
function require_admin(): array
{
    $token = bearer_token();
    if ($token === '' || !ctype_xdigit($token)) {
        fail('Please sign in.', 401);
    }
    $hash = hash('sha256', $token);
    $admin = q(
        "SELECT a.id, a.username, a.display_name FROM admin_sessions s
         JOIN admins a ON a.id = s.admin_id
         WHERE s.token_hash = ? AND s.expires_at > NOW()",
        [$hash]
    )->fetch();
    if (!$admin) {
        fail('Your session has expired. Please sign in again.', 401);
    }
    $hours = (int) cfg('app.session_ttl_hours');
    q("UPDATE admin_sessions SET expires_at = NOW() + INTERVAL ? HOUR WHERE token_hash = ?", [$hours, $hash]);
    $admin['id'] = (int) $admin['id'];
    return $admin;
}

function log_activity(?int $adminId, string $action, string $entityType = '', ?int $entityId = null, string $details = ''): void
{
    q(
        "INSERT INTO activity_log (admin_id, action, entity_type, entity_id, details, ip) VALUES (?, ?, ?, ?, ?, ?)",
        [$adminId, $action, $entityType, $entityId, mb_substr($details, 0, 255), client_ip()]
    );
}

/* ------------------------------------------------------------------ */
/* Photo uploads                                                       */
/* ------------------------------------------------------------------ */

/**
 * Validates and stores an uploaded photo. Returns the stored file name,
 * null when no file was sent, or stops with a 422 error.
 * With GD available, the image is re-encoded (removes EXIF/GPS data and
 * anything hidden inside the file) and resized.
 */
function store_photo(string $field = 'photo'): ?string
{
    if (empty($_FILES[$field]) || ($_FILES[$field]['error'] ?? UPLOAD_ERR_NO_FILE) === UPLOAD_ERR_NO_FILE) {
        return null;
    }
    $f = $_FILES[$field];
    if (is_array($f['error'])) {
        fail('Please upload a single photo.', 422, [$field => 'Please upload a single photo.']);
    }
    if ($f['error'] === UPLOAD_ERR_INI_SIZE || $f['error'] === UPLOAD_ERR_FORM_SIZE) {
        fail('The photo is too large.', 422, [$field => 'The photo is too large (max 4 MB).']);
    }
    if ($f['error'] !== UPLOAD_ERR_OK || !is_uploaded_file($f['tmp_name'])) {
        fail('The photo could not be uploaded.', 422, [$field => 'Upload failed. Please try another photo.']);
    }
    $max = (int) cfg('uploads.max_bytes');
    if ($f['size'] > $max) {
        fail('The photo is too large.', 422, [$field => 'The photo is too large (max ' . round($max / 1048576) . ' MB).']);
    }

    $allowed = ['image/jpeg' => 'jpg', 'image/png' => 'png', 'image/webp' => 'webp'];
    $mime = '';
    if (class_exists('finfo')) {
        $mime = (new finfo(FILEINFO_MIME_TYPE))->file($f['tmp_name']) ?: '';
    }
    $info = @getimagesize($f['tmp_name']);
    if (!$info || !isset($allowed[$info['mime']]) || ($mime && $mime !== $info['mime'])) {
        fail('Unsupported photo format.', 422, [$field => 'Please upload a JPG, PNG or WebP image.']);
    }

    $dir = rtrim((string) cfg('uploads.dir'), '/\\');
    if (!is_dir($dir) && !mkdir($dir, 0755, true)) {
        fail('Upload folder is not writable on the server.', 500);
    }
    $base = date('Ym') . '_' . bin2hex(random_bytes(12));

    // Preferred path: re-encode with GD
    if (function_exists('imagecreatefromstring') && function_exists('imagejpeg')) {
        $img = @imagecreatefromstring((string) file_get_contents($f['tmp_name']));
        if ($img) {
            $img = auto_orient($img, $f['tmp_name'], $info['mime']);
            $w = imagesx($img);
            $h = imagesy($img);
            $side = (int) cfg('uploads.max_side');
            $scale = min(1, $side / max($w, $h));
            $nw = (int) round($w * $scale);
            $nh = (int) round($h * $scale);
            $out = imagecreatetruecolor($nw, $nh);
            imagefill($out, 0, 0, imagecolorallocate($out, 255, 255, 255)); // flatten transparency
            imagecopyresampled($out, $img, 0, 0, 0, 0, $nw, $nh, $w, $h);
            $name = $base . '.jpg';
            imagejpeg($out, "$dir/$name", 84);
            imagedestroy($img);
            imagedestroy($out);
            return $name;
        }
    }

    // Fallback: store the validated original
    $name = $base . '.' . $allowed[$info['mime']];
    if (!move_uploaded_file($f['tmp_name'], "$dir/$name")) {
        fail('Upload folder is not writable on the server.', 500);
    }
    return $name;
}

/** Rotates phone photos according to their EXIF orientation. */
function auto_orient($img, string $path, string $mime)
{
    if ($mime !== 'image/jpeg' || !function_exists('exif_read_data')) {
        return $img;
    }
    $exif = @exif_read_data($path);
    $o = (int) ($exif['Orientation'] ?? 1);
    $angle = [3 => 180, 6 => -90, 8 => 90][$o] ?? 0;
    if ($angle) {
        $rotated = imagerotate($img, $angle, 0);
        if ($rotated) {
            imagedestroy($img);
            return $rotated;
        }
    }
    return $img;
}

function delete_photo(?string $name): void
{
    if (!$name) {
        return;
    }
    $path = rtrim((string) cfg('uploads.dir'), '/\\') . '/' . basename($name);
    if (is_file($path)) {
        @unlink($path);
    }
}

function photo_url(?string $name): ?string
{
    return $name ? cfg('uploads.public_url') . '/' . rawurlencode(basename($name)) : null;
}

/* ------------------------------------------------------------------ */
/* Item formatting & smart matching                                    */
/* ------------------------------------------------------------------ */

const PUBLIC_ITEM_COLUMNS = "id, type, status, category, title, description, location, event_date, photo,
    DATE_FORMAT(created_at, '%Y-%m-%d %H:%i') AS created_at,
    DATE_FORMAT(resolved_at, '%Y-%m-%d %H:%i') AS resolved_at";

function public_item(array $row): array
{
    return [
        'id'          => (int) $row['id'],
        'type'        => $row['type'],
        'status'      => $row['status'],
        'category'    => $row['category'],
        'title'       => $row['title'],
        'description' => $row['description'],
        'location'    => $row['location'],
        'event_date'  => $row['event_date'],
        'photo_url'   => photo_url($row['photo'] ?? null),
        'created_at'  => $row['created_at'],
        'resolved_at' => $row['resolved_at'] ?? null,
    ];
}

function keywords(string $text): array
{
    static $stop = null;
    if ($stop === null) {
        $stop = array_flip(explode(' ', 'the and with for from near have has had was were this that are its it lost found item items left some small big one two set black white color colour inside also very bit got near around floor room'));
    }
    $text = strtolower($text);
    $words = preg_split('/[^a-z0-9]+/', $text, -1, PREG_SPLIT_NO_EMPTY);
    $out = [];
    foreach ($words as $w) {
        if (strlen($w) >= 3 && !isset($stop[$w])) {
            $out[$w] = true;
        }
    }
    return $out;
}

/**
 * Scores how likely two reports describe the same object.
 * Category match, shared keywords (title words count double),
 * same place and close dates all add to the score.
 */
function match_score(array $a, array $b): int
{
    if ($a['type'] === $b['type'] || (int) $a['id'] === (int) $b['id']) {
        return 0;
    }
    $score = 0;
    if ($a['category'] === $b['category']) {
        $score += 3;
    }
    $ta = keywords($a['title']);
    $tb = keywords($b['title']);
    $da = keywords($a['description']);
    $db = keywords($b['description']);
    $score += 2 * count(array_intersect_key($ta, $tb));
    $score += count(array_intersect_key($ta + $da, $tb + $db));
    if (strcasecmp(trim($a['location']), trim($b['location'])) === 0) {
        $score += 2;
    }
    $days = abs((strtotime($a['event_date']) - strtotime($b['event_date'])) / 86400);
    if ($days <= 3) {
        $score += 2;
    } elseif ($days <= 10) {
        $score += 1;
    }
    // A category match alone is not enough to count as a match
    return $score >= 6 ? $score : 0;
}

/** Returns up to $limit open items of the opposite type, best first. */
function find_matches(array $item, int $limit = 5, ?array $pool = null): array
{
    if ($pool === null) {
        $other = $item['type'] === 'lost' ? 'found' : 'lost';
        $pool = q("SELECT " . PUBLIC_ITEM_COLUMNS . " FROM items WHERE status = 'open' AND type = ? ORDER BY created_at DESC LIMIT 500", [$other])->fetchAll();
    }
    $scored = [];
    foreach ($pool as $cand) {
        $s = match_score($item, $cand);
        if ($s > 0) {
            $scored[] = ['score' => $s, 'row' => $cand];
        }
    }
    usort($scored, fn ($x, $y) => $y['score'] <=> $x['score']);
    $out = [];
    foreach (array_slice($scored, 0, $limit) as $m) {
        $pi = public_item($m['row']);
        $pi['score'] = $m['score'];
        $out[] = $pi;
    }
    return $out;
}
