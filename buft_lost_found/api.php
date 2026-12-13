<?php
/**
 * BUFT Lost & Found Hub - JSON API
 * All requests arrive as api.php?route=/api/... (see js/common.js).
 */
declare(strict_types=1);

require __DIR__ . '/includes/bootstrap.php';

send_security_headers();

set_exception_handler(function (Throwable $e) {
    error_log('[BUFT L&F] ' . $e->getMessage() . ' @ ' . $e->getFile() . ':' . $e->getLine());
    $msg = 'Something went wrong on the server. Please try again.';
    if (cfg('app.debug')) {
        $msg .= ' (' . $e->getMessage() . ')';
    }
    respond(['error' => $msg], 500);
});

/* ------------------------------------------------------------------ */
/* Tiny router                                                         */
/* ------------------------------------------------------------------ */

$ROUTES = [];
function route(string $method, string $pattern, callable $handler): void
{
    global $ROUTES;
    $ROUTES[] = [$method, '#^' . $pattern . '$#', $handler];
}

/* ================================================================== */
/* PUBLIC ENDPOINTS                                                    */
/* ================================================================== */

route('GET', '/api/meta', function () {
    respond([
        'categories' => cfg('categories'),
        'locations'  => cfg('locations'),
        'max_upload_mb' => round(cfg('uploads.max_bytes') / 1048576, 1),
    ]);
});

route('GET', '/api/stats', function () {
    $r = q("SELECT
            SUM(type='lost'  AND status='open')     AS lost_open,
            SUM(type='found' AND status='open')     AS found_open,
            SUM(status='resolved')                  AS resolved,
            SUM(status='resolved' AND resolved_at >= DATE_FORMAT(CURDATE(), '%Y-%m-01')) AS resolved_month
        FROM items")->fetch();
    $lost = (int) $r['lost_open'];
    $found = (int) $r['found_open'];
    $resolved = (int) $r['resolved'];
    $published = $lost + $found + $resolved;
    respond([
        'lost'           => $lost,
        'found'          => $found,
        'resolved'       => $resolved,
        'resolved_month' => (int) $r['resolved_month'],
        'recovery_rate'  => $published ? (int) round($resolved * 100 / $published) : 0,
    ]);
});

route('GET', '/api/items', function () {
    $status = query('status', 'open');
    if (!in_array($status, ['open', 'resolved'], true)) {
        $status = 'open';
    }
    $where = ['status = :status'];
    $params = [':status' => $status];

    $type = query('type');
    if ($type === 'lost' || $type === 'found') {
        $where[] = 'type = :type';
        $params[':type'] = $type;
    }

    $words = array_slice(preg_split('/\s+/', query('q'), -1, PREG_SPLIT_NO_EMPTY), 0, 6);
    foreach ($words as $i => $w) {
        $like = '%' . addcslashes(mb_substr($w, 0, 40), '%_\\') . '%';
        $where[] = "(title LIKE :q$i OR description LIKE :q$i OR location LIKE :q$i OR category LIKE :q$i)";
        $params[":q$i"] = $like;
    }

    // Category counts for the chips (ignore the category filter itself)
    $facetRows = q("SELECT category, COUNT(*) AS n FROM items WHERE " . implode(' AND ', $where) . " GROUP BY category", $params)->fetchAll();
    $facets = [];
    foreach ($facetRows as $f) {
        $facets[$f['category']] = (int) $f['n'];
    }

    $category = query('category');
    if ($category !== '' && in_array($category, cfg('categories'), true)) {
        $where[] = 'category = :category';
        $params[':category'] = $category;
    }

    $sql_where = implode(' AND ', $where);
    $total = (int) q("SELECT COUNT(*) FROM items WHERE $sql_where", $params)->fetchColumn();

    $order = [
        'newest' => 'created_at DESC, id DESC',
        'oldest' => 'created_at ASC, id ASC',
        'date'   => 'event_date DESC, id DESC',
        'title'  => 'title ASC',
    ][query('sort', 'newest')] ?? 'created_at DESC, id DESC';

    $perPage = max(1, min(48, (int) query('per_page', '12')));
    $page = max(1, (int) query('page', '1'));
    $offset = ($page - 1) * $perPage;

    $rows = q("SELECT " . PUBLIC_ITEM_COLUMNS . " FROM items WHERE $sql_where ORDER BY $order LIMIT $perPage OFFSET $offset", $params)->fetchAll();

    respond([
        'items'    => array_map('public_item', $rows),
        'total'    => $total,
        'page'     => $page,
        'per_page' => $perPage,
        'pages'    => (int) max(1, ceil($total / $perPage)),
        'facets'   => $facets,
    ]);
});

route('GET', '/api/items/(\d+)', function ($id) {
    $row = q("SELECT " . PUBLIC_ITEM_COLUMNS . " FROM items WHERE id = ? AND status IN ('open','resolved')", [(int) $id])->fetch();
    if (!$row) {
        fail('This item is not available.', 404);
    }
    respond(public_item($row));
});

route('GET', '/api/items/(\d+)/matches', function ($id) {
    $row = q("SELECT " . PUBLIC_ITEM_COLUMNS . " FROM items WHERE id = ? AND status = 'open'", [(int) $id])->fetch();
    if (!$row) {
        respond(['matches' => []]);
    }
    respond(['matches' => find_matches($row, 4)]);
});

route('POST', '/api/items', function () {
    if (post('website') !== '') { // honeypot: pretend success for bots
        respond(['id' => 0, 'tracking_code' => 'BUFT-XXXXXX']);
    }
    rate_guard('report', 'reports', 'You have submitted many reports recently. Please wait a while and try again.');

    $type = post('type') === 'found' ? 'found' : 'lost';
    $d = [
        'title'            => post('title'),
        'category'         => post('category'),
        'event_date'       => post('event_date'),
        'location'         => post('location'),
        'description'      => post('description'),
        'reporter_name'    => post('reporter_name'),
        'reporter_id'      => post('reporter_id'),
        'reporter_contact' => post('reporter_contact'),
    ];

    $e = [];
    if (len($d['title']) < 3 || len($d['title']) > 120) $e['title'] = 'Give the item a short name (3–120 characters).';
    if (!in_array($d['category'], cfg('categories'), true)) $e['category'] = 'Choose a category.';
    if (!valid_date($d['event_date'])) {
        $e['event_date'] = 'Enter a valid date.';
    } elseif ($d['event_date'] > date('Y-m-d', strtotime('+1 day'))) {
        $e['event_date'] = 'The date cannot be in the future.';
    } elseif ($d['event_date'] < date('Y-m-d', strtotime('-1 year'))) {
        $e['event_date'] = 'The date must be within the last year.';
    }
    if (len($d['location']) < 2 || len($d['location']) > 120) $e['location'] = 'Tell us where (2–120 characters).';
    if (len($d['description']) < 10 || len($d['description']) > 2000) $e['description'] = 'Describe the item in at least 10 characters.';
    if (len($d['reporter_name']) < 2 || len($d['reporter_name']) > 100) $e['reporter_name'] = 'Enter your name.';
    if ($d['reporter_id'] !== '' && !preg_match('/^[A-Za-z0-9\-\/ ]{3,40}$/', $d['reporter_id'])) $e['reporter_id'] = 'Use letters, numbers and dashes only.';
    $contact = normalize_contact($d['reporter_contact']);
    if (!$contact) $e['reporter_contact'] = 'Enter a valid email or Bangladeshi mobile number (01XXXXXXXXX).';
    if ($e) {
        fail('Please fix the highlighted fields.', 422, $e);
    }

    $photo = store_photo('photo');
    $code = unique_code('items', 'BUFT');
    try {
        q(
            "INSERT INTO items (tracking_code, type, status, category, title, description, location, event_date, photo,
                                reporter_name, reporter_id, reporter_contact, submitter_ip)
             VALUES (?, ?, 'pending', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            [$code, $type, $d['category'], $d['title'], $d['description'], $d['location'], $d['event_date'], $photo,
             $d['reporter_name'], $d['reporter_id'], $contact, client_ip()]
        );
        $newId = (int) db()->lastInsertId();
    } catch (Throwable $ex) {
        delete_photo($photo);
        throw $ex;
    }
    rate_record('report');
    respond(['id' => $newId, 'tracking_code' => $code], 201);
});

route('POST', '/api/items/(\d+)/claim', function ($id) {
    $item = q("SELECT id, type, status FROM items WHERE id = ?", [(int) $id])->fetch();
    if (!$item || $item['status'] !== 'open') {
        fail('This item is no longer accepting requests.', 409);
    }
    rate_guard('claim', 'claims', 'You have sent many requests recently. Please wait a while and try again.');

    $name = post('name');
    $sid = post('student_id');
    $message = post('message');
    $contact = normalize_contact(post('contact'));

    $e = [];
    if (len($name) < 2 || len($name) > 100) $e['name'] = 'Enter your name.';
    if ($sid !== '' && !preg_match('/^[A-Za-z0-9\-\/ ]{3,40}$/', $sid)) $e['student_id'] = 'Use letters, numbers and dashes only.';
    if (!$contact) $e['contact'] = 'Enter a valid email or Bangladeshi mobile number.';
    if (len($message) < 10 || len($message) > 1000) $e['message'] = 'Please write at least 10 characters.';
    if ($e) {
        fail('Please fix the highlighted fields.', 422, $e);
    }

    $dup = q("SELECT tracking_code FROM claims WHERE item_id = ? AND contact = ? AND status = 'pending'", [(int) $id, $contact])->fetchColumn();
    if ($dup) {
        fail("You already have a pending request for this item (reference $dup).", 409);
    }

    $code = unique_code('claims', 'CLM');
    q(
        "INSERT INTO claims (tracking_code, item_id, claimant_name, claimant_id, contact, message, submitter_ip) VALUES (?, ?, ?, ?, ?, ?, ?)",
        [$code, (int) $id, $name, $sid, $contact, $message, client_ip()]
    );
    rate_record('claim');
    respond(['tracking_code' => $code], 201);
});

route('GET', '/api/track', function () {
    rate_guard('track', 'track_lookups', 'Too many lookups. Please wait a few minutes.');
    rate_record('track');

    $code = strtoupper(preg_replace('/\s+/', '', query('code')));
    $contact = normalize_contact(query('contact'));
    $notFound = 'No report or request matches that reference and contact.';
    if ($code === '' || !$contact) {
        fail($notFound, 404);
    }

    if (strpos($code, 'CLM-') === 0) {
        $c = q(
            "SELECT c.tracking_code, c.status, c.contact,
                    DATE_FORMAT(c.created_at, '%Y-%m-%d %H:%i') AS created_at,
                    DATE_FORMAT(c.reviewed_at, '%Y-%m-%d %H:%i') AS reviewed_at,
                    i.id AS item_id, i.title, i.type, i.status AS item_status
             FROM claims c JOIN items i ON i.id = c.item_id WHERE c.tracking_code = ?",
            [$code]
        )->fetch();
        if (!$c || !hash_equals($c['contact'], $contact)) {
            fail($notFound, 404);
        }
        unset($c['contact']);
        $c['kind'] = 'claim';
        respond($c);
    }

    $i = q(
        "SELECT id, tracking_code, type, status, title, category, location, reporter_contact,
                DATE_FORMAT(created_at, '%Y-%m-%d %H:%i') AS created_at,
                DATE_FORMAT(approved_at, '%Y-%m-%d %H:%i') AS approved_at,
                DATE_FORMAT(resolved_at, '%Y-%m-%d %H:%i') AS resolved_at
         FROM items WHERE tracking_code = ?",
        [$code]
    )->fetch();
    if (!$i || !hash_equals($i['reporter_contact'], $contact)) {
        fail($notFound, 404);
    }
    unset($i['reporter_contact']);
    $cl = q("SELECT COUNT(*) AS total, SUM(status='pending') AS pending FROM claims WHERE item_id = ?", [$i['id']])->fetch();
    $i['claims'] = ['total' => (int) $cl['total'], 'pending' => (int) $cl['pending']];
    $i['matches'] = $i['status'] === 'open'
        ? count(find_matches(q("SELECT " . PUBLIC_ITEM_COLUMNS . " FROM items WHERE id = ?", [$i['id']])->fetch(), 10))
        : 0;
    $i['kind'] = 'item';
    respond($i);
});

/* ================================================================== */
/* ADMIN ENDPOINTS                                                     */
/* ================================================================== */

route('POST', '/api/admin/login', function () {
    $l = cfg('limits.login_failures');
    if (rate_hits('login_fail', $l['minutes']) >= $l['max']) {
        fail("Too many failed sign-in attempts. Please try again in {$l['minutes']} minutes.", 429);
    }
    ensure_default_admin();

    $admin = q("SELECT id, username, password_hash, display_name FROM admins WHERE username = ?", [post('username')])->fetch();
    if (!$admin || !password_verify(raw_post('password'), $admin['password_hash'])) {
        rate_record('login_fail');
        log_activity(null, 'login_failed', 'admin', null, 'Username: ' . mb_substr(post('username'), 0, 60));
        fail('Incorrect username or password.', 401);
    }
    if (password_needs_rehash($admin['password_hash'], PASSWORD_DEFAULT)) {
        q("UPDATE admins SET password_hash = ? WHERE id = ?", [password_hash(raw_post('password'), PASSWORD_DEFAULT), $admin['id']]);
    }
    q("UPDATE admins SET last_login_at = NOW() WHERE id = ?", [$admin['id']]);
    $s = create_session((int) $admin['id']);
    log_activity((int) $admin['id'], 'login', 'admin', (int) $admin['id']);
    respond([
        'token'      => $s['token'],
        'expires_in' => $s['expires_in'],
        'admin'      => ['username' => $admin['username'], 'display_name' => $admin['display_name']],
    ]);
});

route('POST', '/api/admin/logout', function () {
    $t = bearer_token();
    if ($t !== '') {
        q("DELETE FROM admin_sessions WHERE token_hash = ?", [hash('sha256', $t)]);
    }
    respond(['ok' => true]);
});

route('GET', '/api/admin/me', function () {
    $a = require_admin();
    respond(['username' => $a['username'], 'display_name' => $a['display_name']]);
});

route('POST', '/api/admin/password', function () {
    $a = require_admin();
    $row = q("SELECT password_hash FROM admins WHERE id = ?", [$a['id']])->fetch();
    if (!password_verify(raw_post('current_password'), $row['password_hash'])) {
        fail('Your current password is incorrect.', 422, ['current_password' => 'Incorrect password.']);
    }
    $new = raw_post('new_password');
    if (strlen($new) < 8) {
        fail('Choose a password with at least 8 characters.', 422, ['new_password' => 'At least 8 characters.']);
    }
    q("UPDATE admins SET password_hash = ? WHERE id = ?", [password_hash($new, PASSWORD_DEFAULT), $a['id']]);
    // Sign out every other session for this admin
    q("DELETE FROM admin_sessions WHERE admin_id = ? AND token_hash <> ?", [$a['id'], hash('sha256', bearer_token())]);
    log_activity($a['id'], 'password_changed', 'admin', $a['id']);
    respond(['ok' => true]);
});

route('GET', '/api/admin/summary', function () {
    require_admin();

    $s = q("SELECT
            SUM(status='pending')  AS pending,
            SUM(status='open')     AS open,
            SUM(status='resolved') AS resolved,
            SUM(status='rejected') AS rejected,
            SUM(status='open' AND type='lost')  AS open_lost,
            SUM(status='open' AND type='found') AS open_found,
            AVG(CASE WHEN status='resolved' AND resolved_at IS NOT NULL
                     THEN TIMESTAMPDIFF(HOUR, created_at, resolved_at) END) AS avg_hours
        FROM items")->fetch();
    $pendingClaims = (int) q("SELECT COUNT(*) FROM claims WHERE status='pending'")->fetchColumn();

    // Last 14 days: reports in, items returned
    $days = [];
    for ($i = 13; $i >= 0; $i--) {
        $d = date('Y-m-d', strtotime("-$i day"));
        $days[$d] = ['date' => $d, 'lost' => 0, 'found' => 0, 'resolved' => 0];
    }
    foreach (q("SELECT DATE(created_at) d, type, COUNT(*) n FROM items WHERE created_at >= CURDATE() - INTERVAL 13 DAY GROUP BY d, type")->fetchAll() as $r) {
        if (isset($days[$r['d']])) $days[$r['d']][$r['type']] = (int) $r['n'];
    }
    foreach (q("SELECT DATE(resolved_at) d, COUNT(*) n FROM items WHERE resolved_at >= CURDATE() - INTERVAL 13 DAY GROUP BY d")->fetchAll() as $r) {
        if (isset($days[$r['d']])) $days[$r['d']]['resolved'] = (int) $r['n'];
    }

    $byCategory = array_map(fn ($r) => ['category' => $r['category'], 'total' => (int) $r['total'], 'resolved' => (int) $r['resolved']],
        q("SELECT category, COUNT(*) total, SUM(status='resolved') resolved FROM items WHERE status IN ('open','resolved') GROUP BY category ORDER BY total DESC")->fetchAll());
    $topLocations = array_map(fn ($r) => ['location' => $r['location'], 'total' => (int) $r['total']],
        q("SELECT location, COUNT(*) total FROM items WHERE status IN ('open','resolved') GROUP BY location ORDER BY total DESC LIMIT 5")->fetchAll());

    $published = (int) $s['open'] + (int) $s['resolved'];
    respond([
        'items' => [
            'pending' => (int) $s['pending'], 'open' => (int) $s['open'],
            'resolved' => (int) $s['resolved'], 'rejected' => (int) $s['rejected'],
            'open_lost' => (int) $s['open_lost'], 'open_found' => (int) $s['open_found'],
        ],
        'pending_claims'    => $pendingClaims,
        'recovery_rate'     => $published ? (int) round((int) $s['resolved'] * 100 / $published) : 0,
        'avg_days_to_return' => $s['avg_hours'] !== null ? round((float) $s['avg_hours'] / 24, 1) : null,
        'daily'             => array_values($days),
        'by_category'       => $byCategory,
        'top_locations'     => $topLocations,
    ]);
});

route('GET', '/api/admin/items', function () {
    require_admin();
    $status = query('status', 'pending');
    $where = [];
    $params = [];
    if ($status !== 'all') {
        if (!in_array($status, ['pending', 'open', 'resolved', 'rejected'], true)) {
            fail('Invalid status filter.');
        }
        $where[] = 'i.status = :status';
        $params[':status'] = $status;
    }
    $search = query('q');
    if ($search !== '') {
        $where[] = '(i.title LIKE :q OR i.description LIKE :q OR i.reporter_name LIKE :q OR i.reporter_contact LIKE :q OR i.tracking_code LIKE :q OR i.location LIKE :q)';
        $params[':q'] = '%' . addcslashes($search, '%_\\') . '%';
    }
    $sqlWhere = $where ? 'WHERE ' . implode(' AND ', $where) : '';
    $rows = q(
        "SELECT i.id, i.tracking_code, i.type, i.status, i.category, i.title, i.description, i.location, i.event_date, i.photo,
                i.reporter_name, i.reporter_id, i.reporter_contact, i.admin_note,
                DATE_FORMAT(i.created_at, '%Y-%m-%d %H:%i') AS created_at,
                DATE_FORMAT(i.resolved_at, '%Y-%m-%d %H:%i') AS resolved_at,
                (SELECT COUNT(*) FROM claims c WHERE c.item_id = i.id AND c.status='pending') AS pending_claims
         FROM items i $sqlWhere ORDER BY i.created_at DESC, i.id DESC LIMIT 300",
        $params
    )->fetchAll();

    // Smart matches against currently open items
    $openPool = q("SELECT " . PUBLIC_ITEM_COLUMNS . " FROM items WHERE status='open' LIMIT 1000")->fetchAll();
    $out = [];
    foreach ($rows as $r) {
        $item = public_item($r);
        $item += [
            'tracking_code'    => $r['tracking_code'],
            'reporter_name'    => $r['reporter_name'],
            'reporter_id'      => $r['reporter_id'],
            'reporter_contact' => $r['reporter_contact'],
            'admin_note'       => $r['admin_note'],
            'pending_claims'   => (int) $r['pending_claims'],
            'matches'          => in_array($r['status'], ['pending', 'open'], true) ? find_matches($r, 3, $openPool) : [],
        ];
        $out[] = $item;
    }
    respond($out);
});

route('POST', '/api/admin/items/(\d+)/status', function ($id) {
    $a = require_admin();
    $status = post('status');
    if (!in_array($status, ['pending', 'open', 'resolved', 'rejected'], true)) {
        fail('Invalid status.');
    }
    $item = q("SELECT id, title, status FROM items WHERE id = ?", [(int) $id])->fetch();
    if (!$item) {
        fail('Item not found.', 404);
    }
    $set = 'status = :s';
    if ($status === 'open') $set .= ', approved_at = COALESCE(approved_at, NOW()), resolved_at = NULL';
    if ($status === 'resolved') $set .= ', approved_at = COALESCE(approved_at, NOW()), resolved_at = NOW()';
    if ($status === 'rejected' || $status === 'pending') $set .= ', resolved_at = NULL';
    q("UPDATE items SET $set WHERE id = :id", [':s' => $status, ':id' => (int) $id]);
    log_activity($a['id'], 'item_' . $status, 'item', (int) $id, $item['title'] . ' (was ' . $item['status'] . ')');
    respond(['ok' => true]);
});

route('POST', '/api/admin/items/(\d+)/note', function ($id) {
    $a = require_admin();
    $note = mb_substr(post('note'), 0, 1000);
    q("UPDATE items SET admin_note = ? WHERE id = ?", [$note === '' ? null : $note, (int) $id]);
    log_activity($a['id'], 'item_note', 'item', (int) $id, mb_substr($note, 0, 120));
    respond(['ok' => true]);
});

route('POST', '/api/admin/items/(\d+)/delete', function ($id) {
    $a = require_admin();
    $item = q("SELECT title, photo FROM items WHERE id = ?", [(int) $id])->fetch();
    if (!$item) {
        fail('Item not found.', 404);
    }
    q("DELETE FROM items WHERE id = ?", [(int) $id]);
    delete_photo($item['photo']);
    log_activity($a['id'], 'item_deleted', 'item', (int) $id, $item['title']);
    respond(['ok' => true]);
});

route('GET', '/api/admin/claims', function () {
    require_admin();
    $status = query('status', 'pending');
    $params = [];
    $where = '';
    if ($status !== 'all') {
        if (!in_array($status, ['pending', 'approved', 'rejected'], true)) {
            fail('Invalid status filter.');
        }
        $where = 'WHERE c.status = ?';
        $params[] = $status;
    }
    $rows = q(
        "SELECT c.id, c.tracking_code, c.item_id, c.claimant_name, c.claimant_id, c.contact, c.message, c.status,
                DATE_FORMAT(c.created_at, '%Y-%m-%d %H:%i') AS created_at,
                DATE_FORMAT(c.reviewed_at, '%Y-%m-%d %H:%i') AS reviewed_at,
                i.type, i.title, i.status AS item_status, i.photo, i.category, i.reporter_name, i.reporter_contact
         FROM claims c JOIN items i ON c.item_id = i.id $where
         ORDER BY (c.status='pending') DESC, c.created_at DESC, c.id DESC LIMIT 300",
        $params
    )->fetchAll();
    foreach ($rows as &$r) {
        $r['id'] = (int) $r['id'];
        $r['item_id'] = (int) $r['item_id'];
        $r['photo_url'] = photo_url($r['photo']);
        unset($r['photo']);
    }
    respond($rows);
});

route('POST', '/api/admin/claims/(\d+)/status', function ($id) {
    $a = require_admin();
    $status = post('status');
    if (!in_array($status, ['pending', 'approved', 'rejected'], true)) {
        fail('Invalid status.');
    }
    $claim = q("SELECT c.id, c.item_id, c.claimant_name, i.title FROM claims c JOIN items i ON i.id = c.item_id WHERE c.id = ?", [(int) $id])->fetch();
    if (!$claim) {
        fail('Request not found.', 404);
    }
    $pdo = db();
    $pdo->beginTransaction();
    try {
        q("UPDATE claims SET status = ?, reviewed_at = IF(? = 'pending', NULL, NOW()) WHERE id = ?", [$status, $status, (int) $id]);
        $autoRejected = 0;
        if ($status === 'approved') {
            q("UPDATE items SET status = 'resolved', resolved_at = NOW(), approved_at = COALESCE(approved_at, NOW()) WHERE id = ?", [$claim['item_id']]);
            $autoRejected = q("UPDATE claims SET status = 'rejected', reviewed_at = NOW() WHERE item_id = ? AND id <> ? AND status = 'pending'", [$claim['item_id'], (int) $id])->rowCount();
        }
        $pdo->commit();
    } catch (Throwable $e) {
        $pdo->rollBack();
        throw $e;
    }
    log_activity($a['id'], 'claim_' . $status, 'claim', (int) $id, $claim['claimant_name'] . ' → ' . $claim['title']);
    respond(['ok' => true, 'auto_rejected' => $autoRejected]);
});

route('GET', '/api/admin/activity', function () {
    require_admin();
    $rows = q(
        "SELECT l.id, l.action, l.entity_type, l.entity_id, l.details, l.ip,
                DATE_FORMAT(l.created_at, '%Y-%m-%d %H:%i') AS created_at, a.display_name AS admin
         FROM activity_log l LEFT JOIN admins a ON a.id = l.admin_id
         ORDER BY l.id DESC LIMIT " . max(1, min(200, (int) query('limit', '100')))
    )->fetchAll();
    respond($rows);
});

route('GET', '/api/admin/export', function () {
    $a = require_admin();
    $status = query('status', 'all');
    $params = [];
    $where = '';
    if (in_array($status, ['pending', 'open', 'resolved', 'rejected'], true)) {
        $where = 'WHERE status = ?';
        $params[] = $status;
    }
    $rows = q(
        "SELECT tracking_code, type, status, category, title, description, location, event_date,
                reporter_name, reporter_id, reporter_contact, admin_note, created_at, approved_at, resolved_at
         FROM items $where ORDER BY created_at DESC",
        $params
    )->fetchAll();
    log_activity($a['id'], 'export_csv', 'item', null, "Status: $status, rows: " . count($rows));

    header('Content-Type: text/csv; charset=utf-8');
    header('Content-Disposition: attachment; filename="buft-lost-found-' . $status . '-' . date('Y-m-d') . '.csv"');
    $out = fopen('php://output', 'w');
    fwrite($out, "\xEF\xBB\xBF"); // UTF-8 BOM so Excel shows Bangla text correctly
    fputcsv($out, ['Reference', 'Type', 'Status', 'Category', 'Title', 'Description', 'Location', 'Date', 'Reporter', 'Reporter ID', 'Contact', 'Admin note', 'Submitted', 'Approved', 'Returned']);
    foreach ($rows as $r) {
        // Prevent spreadsheet formula injection
        $r = array_map(fn ($v) => is_string($v) && preg_match('/^[=+\-@]/', $v) ? "'" . $v : $v, $r);
        fputcsv($out, array_values($r));
    }
    fclose($out);
    exit;
});

/* ------------------------------------------------------------------ */
/* Dispatch                                                            */
/* ------------------------------------------------------------------ */

$path = '/' . trim(query('route'), '/');
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$pathMatched = false;

foreach ($ROUTES as [$m, $pattern, $handler]) {
    if (preg_match($pattern, $path, $args)) {
        $pathMatched = true;
        if ($m === $method) {
            $handler(...array_slice($args, 1));
            exit;
        }
    }
}

if ($pathMatched) {
    fail('Method not allowed.', 405);
}
fail('Endpoint not found: ' . $path, 404);
