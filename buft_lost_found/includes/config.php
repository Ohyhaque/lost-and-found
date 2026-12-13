<?php
/**
 * BUFT Lost & Found Hub - configuration
 * ---------------------------------------------------------------
 * Edit these values for your environment. The defaults match a
 * fresh XAMPP install (MySQL/MariaDB user "root" with no password).
 */
return [
    'db' => [
        'host'    => '127.0.0.1',
        'port'    => 3306,
        'name'    => 'buft_lost_found',
        'user'    => 'root',
        'pass'    => '',
        'charset' => 'utf8mb4',
    ],

    // Created automatically the first time anyone signs in, if the
    // "admins" table is empty. Change the password after first login
    // from Admin > Account.
    'default_admin' => [
        'username'     => 'admin',
        'password'     => 'buft2026',
        'display_name' => 'Lost & Found Office',
    ],

    'app' => [
        'name'               => 'BUFT Lost & Found Hub',
        'timezone'           => 'Asia/Dhaka',
        'session_ttl_hours'  => 8,      // admin session lifetime (sliding)
        'debug'              => false,  // true = show SQL errors in API responses (never in production)
    ],

    'uploads' => [
        'dir'        => __DIR__ . '/../uploads',
        'public_url' => 'uploads',
        'max_bytes'  => 4 * 1024 * 1024, // 4 MB
        'max_side'   => 1400,            // photos are resized to fit this box (needs the GD extension)
    ],

    // Simple per-IP abuse protection
    'limits' => [
        'login_failures'  => ['max' => 5,  'minutes' => 15],
        'reports'         => ['max' => 8,  'minutes' => 60],
        'claims'          => ['max' => 10, 'minutes' => 60],
        'track_lookups'   => ['max' => 30, 'minutes' => 15],
    ],

    'categories' => [
        'Electronics', 'ID & Cards', 'Books & Stationery', 'Bags',
        'Clothing & Accessories', 'Keys', 'Wallet & Money',
        'Water Bottle & Lunch Box', 'Other',
    ],

    'locations' => [
        'Main Gate & Reception', 'Cafeteria Ground Floor', 'Library 2nd Floor',
        '3rd Floor Classrooms', '4th Floor Computer Lab', 'Textile Lab',
        'Auditorium', 'Prayer Room', 'Sports Ground', 'Parking Area',
    ],
];
