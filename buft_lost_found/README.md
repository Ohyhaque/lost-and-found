# BUFT Lost & Found Hub (v2)

The official lost and found board for **BGMEA University of Fashion & Technology (BUFT)**. Students and staff can report lost or found items, browse the board, claim items, and track their reports. Staff review everything from a dashboard.

Built with plain **HTML, CSS and JavaScript**, a **PHP** JSON API and **MySQL/MariaDB**. It runs on a standard XAMPP install with no build step, no Composer/npm packages, and no internet connection (fonts are bundled).

---

## Quick start (XAMPP)

1. Copy the `buft_lost_found` folder into `C:\xampp\htdocs\`.
2. Start **Apache** and **MySQL** in the XAMPP Control Panel.
3. Open <http://localhost/phpmyadmin>, go to **Import**, and import `schema.sql`.
   - **Already running v1?** Import `upgrade_v1_to_v2.sql` instead. It keeps your existing items and claims.
4. Visit <http://localhost/buft_lost_found/>.
5. Staff dashboard: <http://localhost/buft_lost_found/admin.html>
   - Default sign-in: **admin / buft2026**
   - **Change it right away** in Admin → Account.

All settings (database login, default admin, upload size, rate limits, categories, campus locations) are in `includes/config.php`.

> **Optional:** enable the `gd` extension in `C:\xampp\php\php.ini` (remove the `;` before `extension=gd`, then restart Apache). With GD enabled, uploaded photos are resized and cleaned of hidden data such as GPS location. Without it, uploads still work and are still validated.

---

## Features

### For students & staff
- **Live notice board** with search, Lost/Found filter, category chips with live counts, sorting, and "Load more" pagination.
- **Shareable links.** Filters and opened items are kept in the URL (`?category=Keys`, `?item=12`).
- **Photo uploads** with drag-and-drop and a preview.
- **Smart matching.** Each item shows likely matches from the opposite list, scored on category, shared keywords, place and date.
- **Reference codes.** Every report gets a code (`BUFT-7KQ2XM`) and every claim gets one (`CLM-…`).
- **Track page.** Shows a status timeline. It requires the code **and** the phone/email that was used, so nobody else can look up your report.
- **Claims** with proof of ownership, duplicate-claim protection, and a printable item notice.
- **Privacy.** Contact details are never shown publicly.
- **Validation.** Phone and email are checked (Bangladeshi mobile format `01XXXXXXXXX`).
- **Usability.** Dark mode, mobile layout, keyboard and screen-reader friendly, reduced-motion support.

### For staff (admin dashboard)
- **Overview analytics:**
  - KPIs: pending reviews, claims to verify, live items, recovery rate, average days to return.
  - A 14-day chart of lost/found reports and returns.
  - Category breakdown, campus "hotspots", and a recent activity feed.
- **Moderation queues:** Pending, Live, Returned, Rejected and All, with search across title, reporter, contact and reference code.
- **Possible-match hints** on each report, plus a side-by-side **compare** dialog.
- **Internal notes** on any report (for example, "kept in security office, drawer 3").
- **Claims workflow.** Approving one claim marks the item as returned and automatically closes the other pending claims on that item.
- **CSV export** of any list. It opens correctly in Excel, including Bangla text.
- **Activity log** of every staff action, including failed sign-in attempts.
- **Account page** to change the password. Changing it signs out other sessions.

---

## Security improvements over v1

| v1 | v2 |
|---|---|
| Admin password stored in plain text in `api.php` | Passwords hashed with `password_hash()` in an `admins` table |
| One fixed, never-expiring admin token | Random per-login tokens, stored as SHA-256 hashes, with an 8-hour sliding expiry; logout actually revokes them |
| Unlimited login attempts | Lockout after 5 failed attempts in 15 minutes (per IP) |
| Little input checking | Server-side validation for every field, with clear per-field errors |
| No spam protection apart from a honeypot | Honeypot plus per-IP rate limits on reports, claims and tracking lookups |
| `Access-Control-Allow-Origin: *` | Same-origin only, plus security headers (`nosniff`, `X-Frame-Options`, …) |
| Raw database errors shown to users | Friendly messages; details go to the PHP error log (set `debug` to `true` in config while developing) |
| — | Uploads are checked by real file type, re-encoded, given random names, and stored in a folder where scripts cannot run |
| — | CSV export is protected against spreadsheet formula injection |
| — | `.htaccess` blocks direct access to `includes/`, `.sql` and `.md` files |

All database queries use prepared statements, and all user text is inserted into pages with `textContent`, never `innerHTML`.

---

## Project structure

```
buft_lost_found/
├── index.html              Public board (hero, stats, browse, how it works, FAQ)
├── report.html             Report a lost/found item
├── track.html              Track a report or claim
├── admin.html              Staff dashboard
├── api.php                 JSON API (small router; all endpoints)
├── includes/
│   ├── config.php          ← edit settings here
│   ├── bootstrap.php       DB, validation, auth, rate limiting, uploads, matching
│   └── .htaccess           Blocks web access
├── css/style.css           Design system (light + dark themes)
├── js/
│   ├── common.js           Shared helpers, icon set, API client, theme, toasts
│   ├── home.js  report.js  track.js  admin.js
├── assets/
│   ├── img/                BUFT crest, favicons
│   └── fonts/              Plus Jakarta Sans + Fraunces (SIL OFL)
├── uploads/                Item photos (scripts blocked)
├── schema.sql              Fresh install (with sample data)
└── upgrade_v1_to_v2.sql    Upgrade an existing v1 database
```

## API reference

All endpoints are called as `api.php?route=/api/...`.

| Method | Route | Auth | Purpose |
|---|---|---|---|
| GET | `/api/meta` | – | Categories, locations, upload limit |
| GET | `/api/stats` | – | Public counters and recovery rate |
| GET | `/api/items?status&type&category&q&sort&page&per_page` | – | Paginated list with category counts |
| GET | `/api/items/{id}` | – | Item details |
| GET | `/api/items/{id}/matches` | – | Likely matches |
| POST | `/api/items` (multipart) | – | New report (optional `photo`) |
| POST | `/api/items/{id}/claim` | – | Claim or response |
| GET | `/api/track?code&contact` | – | Status of a report or claim |
| POST | `/api/admin/login` · `/logout` · `/password` | – / ✓ / ✓ | Sessions and password |
| GET | `/api/admin/me` · `/summary` · `/activity` | ✓ | Profile, analytics, log |
| GET | `/api/admin/items?status&q` | ✓ | Reports with contacts and matches |
| POST | `/api/admin/items/{id}/status` · `/note` · `/delete` | ✓ | Moderation |
| GET | `/api/admin/claims?status` | ✓ | Claims |
| POST | `/api/admin/claims/{id}/status` | ✓ | Approve or reject a claim |
| GET | `/api/admin/export?status` | ✓ | CSV download |

Admin requests send `Authorization: Bearer <token>`. The client also sends `X-Auth-Token` as a fallback for Apache setups that strip the `Authorization` header.

## Requirements

PHP 7.4+ (8.x recommended) with `pdo_mysql`, `fileinfo` and `mbstring`, plus `gd` (optional). MariaDB 10.3+ or MySQL 8. `upgrade_v1_to_v2.sql` uses MariaDB syntax, which is what XAMPP ships.
