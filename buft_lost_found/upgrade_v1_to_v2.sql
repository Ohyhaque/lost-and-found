-- =====================================================================
-- Upgrade an existing v1 database to v2 WITHOUT losing data.
-- Run once in phpMyAdmin (Import tab). Requires MariaDB (bundled with XAMPP).
-- =====================================================================
USE buft_lost_found;

ALTER TABLE items
  ADD COLUMN IF NOT EXISTS tracking_code VARCHAR(16) NULL AFTER id,
  ADD COLUMN IF NOT EXISTS photo         VARCHAR(255) NULL AFTER event_date,
  ADD COLUMN IF NOT EXISTS admin_note    TEXT NULL AFTER reporter_contact,
  ADD COLUMN IF NOT EXISTS submitter_ip  VARCHAR(45) NULL AFTER admin_note,
  ADD COLUMN IF NOT EXISTS approved_at   DATETIME NULL AFTER created_at,
  ADD COLUMN IF NOT EXISTS resolved_at   DATETIME NULL AFTER approved_at,
  ADD COLUMN IF NOT EXISTS updated_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP;

UPDATE items SET tracking_code = CONCAT('BUFT-', UPPER(SUBSTRING(MD5(CONCAT(id, '-', RAND())), 1, 6))) WHERE tracking_code IS NULL OR tracking_code = '';
UPDATE items SET approved_at = created_at WHERE status IN ('open','resolved') AND approved_at IS NULL;
UPDATE items SET resolved_at = created_at WHERE status = 'resolved' AND resolved_at IS NULL;

ALTER TABLE items
  MODIFY tracking_code VARCHAR(16) NOT NULL,
  ADD UNIQUE KEY IF NOT EXISTS uq_items_code (tracking_code),
  ADD KEY IF NOT EXISTS idx_items_status_type (status, type, created_at),
  ADD KEY IF NOT EXISTS idx_items_category (category);

ALTER TABLE claims
  ADD COLUMN IF NOT EXISTS tracking_code VARCHAR(16) NULL AFTER id,
  ADD COLUMN IF NOT EXISTS submitter_ip  VARCHAR(45) NULL AFTER status,
  ADD COLUMN IF NOT EXISTS reviewed_at   DATETIME NULL AFTER created_at;

UPDATE claims SET tracking_code = CONCAT('CLM-', UPPER(SUBSTRING(MD5(CONCAT(id, '-', RAND())), 1, 6))) WHERE tracking_code IS NULL OR tracking_code = '';

ALTER TABLE claims
  MODIFY tracking_code VARCHAR(16) NOT NULL,
  ADD UNIQUE KEY IF NOT EXISTS uq_claims_code (tracking_code),
  ADD KEY IF NOT EXISTS idx_claims_status (status, created_at);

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
