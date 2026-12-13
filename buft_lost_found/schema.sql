-- =====================================================================
-- BUFT Lost & Found Hub - database schema (v2)
-- Import in phpMyAdmin (Import tab) or:  mysql -u root < schema.sql
-- Already running v1? Use upgrade_v1_to_v2.sql instead to keep your data.
-- =====================================================================

CREATE DATABASE IF NOT EXISTS buft_lost_found CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE buft_lost_found;

CREATE TABLE IF NOT EXISTS items (
  id               INT AUTO_INCREMENT PRIMARY KEY,
  tracking_code    VARCHAR(16)  NOT NULL,
  type             ENUM('lost','found') NOT NULL,
  status           ENUM('pending','open','resolved','rejected') NOT NULL DEFAULT 'pending',
  category         VARCHAR(80)  NOT NULL,
  title            VARCHAR(120) NOT NULL,
  description      TEXT         NOT NULL,
  location         VARCHAR(120) NOT NULL,
  event_date       DATE         NOT NULL,
  photo            VARCHAR(255) NULL,
  reporter_name    VARCHAR(100) NOT NULL,
  reporter_id      VARCHAR(40)  NOT NULL DEFAULT '',
  reporter_contact VARCHAR(120) NOT NULL,
  admin_note       TEXT         NULL,
  submitter_ip     VARCHAR(45)  NULL,
  created_at       TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  approved_at      DATETIME     NULL,
  resolved_at      DATETIME     NULL,
  updated_at       TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_items_code (tracking_code),
  KEY idx_items_status_type (status, type, created_at),
  KEY idx_items_category (category)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS claims (
  id             INT AUTO_INCREMENT PRIMARY KEY,
  tracking_code  VARCHAR(16)  NOT NULL,
  item_id        INT          NOT NULL,
  claimant_name  VARCHAR(100) NOT NULL,
  claimant_id    VARCHAR(40)  NOT NULL DEFAULT '',
  contact        VARCHAR(120) NOT NULL,
  message        TEXT         NOT NULL,
  status         ENUM('pending','approved','rejected') NOT NULL DEFAULT 'pending',
  submitter_ip   VARCHAR(45)  NULL,
  created_at     TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  reviewed_at    DATETIME     NULL,
  UNIQUE KEY uq_claims_code (tracking_code),
  KEY idx_claims_status (status, created_at),
  CONSTRAINT fk_claims_item FOREIGN KEY (item_id) REFERENCES items(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- Admin accounts. The first account is created automatically on first
-- sign-in from the values in includes/config.php (passwords are hashed).
CREATE TABLE IF NOT EXISTS admins (
  id             INT AUTO_INCREMENT PRIMARY KEY,
  username       VARCHAR(60)  NOT NULL UNIQUE,
  password_hash  VARCHAR(255) NOT NULL,
  display_name   VARCHAR(100) NOT NULL,
  last_login_at  DATETIME     NULL,
  created_at     TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS admin_sessions (
  token_hash  CHAR(64)    NOT NULL PRIMARY KEY,
  admin_id    INT         NOT NULL,
  ip          VARCHAR(45) NULL,
  created_at  TIMESTAMP   NOT NULL DEFAULT CURRENT_TIMESTAMP,
  expires_at  DATETIME    NOT NULL,
  KEY idx_sessions_exp (expires_at),
  CONSTRAINT fk_sessions_admin FOREIGN KEY (admin_id) REFERENCES admins(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS activity_log (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  admin_id     INT          NULL,
  action       VARCHAR(60)  NOT NULL,
  entity_type  VARCHAR(30)  NOT NULL DEFAULT '',
  entity_id    INT          NULL,
  details      VARCHAR(255) NOT NULL DEFAULT '',
  ip           VARCHAR(45)  NULL,
  created_at   TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_log_created (created_at),
  CONSTRAINT fk_log_admin FOREIGN KEY (admin_id) REFERENCES admins(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS rate_events (
  id          BIGINT AUTO_INCREMENT PRIMARY KEY,
  ip          VARCHAR(45) NOT NULL,
  action      VARCHAR(30) NOT NULL,
  created_at  TIMESTAMP   NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_rate_lookup (ip, action, created_at)
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- Sample data (safe to delete). Dates are relative to today so the
-- dashboard charts have something to show.
-- ---------------------------------------------------------------------
INSERT IGNORE INTO items (tracking_code, type, status, category, title, description, location, event_date, reporter_name, reporter_id, reporter_contact, created_at, approved_at, resolved_at) VALUES
('BUFT-7KQ2XM', 'lost',  'open',     'Electronics', 'White AirPods Pro 2 case', 'Lost somewhere around the 4th floor computer lab. Has a small cartoon sticker on the front of the case.', '4th Floor Computer Lab', CURDATE() - INTERVAL 3 DAY, 'Tanvir Ahmed', '221-015-621', 'tanvir.ahmed@buft.edu.bd', NOW() - INTERVAL 3 DAY, NOW() - INTERVAL 3 DAY, NULL),
('BUFT-H4N8RP', 'found', 'open',     'Electronics', 'AirPods case with sticker', 'White earbuds case found on a desk in the computer lab after the afternoon class. Cartoon sticker on the front.', '4th Floor Computer Lab', CURDATE() - INTERVAL 2 DAY, 'Nusrat Jahan', '222-031-118', 'nusrat.j@buft.edu.bd', NOW() - INTERVAL 2 DAY, NOW() - INTERVAL 2 DAY, NULL),
('BUFT-3WD9TB', 'found', 'open',     'ID & Cards',  'BUFT student ID card', 'Student ID card found near the cafeteria entrance during lunch hour. Handed to reception.', 'Cafeteria Ground Floor', CURDATE() - INTERVAL 5 DAY, 'Farhana Kabir', '232-009-112', '01711002233', NOW() - INTERVAL 5 DAY, NOW() - INTERVAL 5 DAY, NULL),
('BUFT-P6YV2C', 'lost',  'open',     'Keys',        'Set of 3 keys with black keychain', 'Room and locker keys on a black rubber keychain shaped like a bat.', 'Library 2nd Floor', CURDATE() - INTERVAL 6 DAY, 'Shakil Rahman', '213-044-501', 'shakil.r@gmail.com', NOW() - INTERVAL 6 DAY, NOW() - INTERVAL 6 DAY, NULL),
('BUFT-M2ZK7Q', 'lost',  'open',     'Bags',        'Navy blue backpack', 'Navy backpack with a laptop sleeve and fabric swatches inside. Left in the textile lab after practical class.', 'Textile Lab', CURDATE() - INTERVAL 1 DAY, 'Rafiul Islam', '231-018-044', '01822334455', NOW() - INTERVAL 1 DAY, NOW() - INTERVAL 1 DAY, NULL),
('BUFT-9FRT4H', 'found', 'open',     'Books & Stationery', 'Pattern-making notebook', 'A4 spiral notebook full of pattern-making sketches. Name on the first page is partly smudged.', 'Library 2nd Floor', CURDATE() - INTERVAL 4 DAY, 'Library Desk', '', 'library@buft.edu.bd', NOW() - INTERVAL 4 DAY, NOW() - INTERVAL 4 DAY, NULL),
('BUFT-X8CB3N', 'found', 'resolved', 'Water Bottle & Lunch Box', 'Stainless steel flask', 'Navy blue 750 ml flask with stickers, left on a 3rd floor bench.', '3rd Floor Classrooms', CURDATE() - INTERVAL 12 DAY, 'Campus Security', '', 'security@buft.edu.bd', NOW() - INTERVAL 12 DAY, NOW() - INTERVAL 12 DAY, NOW() - INTERVAL 10 DAY),
('BUFT-Q5JW8E', 'lost',  'resolved', 'Wallet & Money', 'Brown leather wallet', 'Brown wallet with a few cards and a library card inside.', 'Auditorium', CURDATE() - INTERVAL 9 DAY, 'Mehedi Hasan', '221-002-330', '01933445566', NOW() - INTERVAL 9 DAY, NOW() - INTERVAL 9 DAY, NOW() - INTERVAL 7 DAY),
('BUFT-K3TA6V', 'found', 'pending',  'Clothing & Accessories', 'Grey hoodie', 'Grey zip hoodie, size M, left on a chair in the auditorium after the seminar.', 'Auditorium', CURDATE(), 'Ayesha Siddiqua', '241-007-215', 'ayesha.s@buft.edu.bd', NOW(), NULL, NULL);
