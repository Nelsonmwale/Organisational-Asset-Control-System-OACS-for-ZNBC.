-- ============================================================
-- OACS – Organisational Asset Control System
-- MySQL / MariaDB Database Schema (for XAMPP / phpMyAdmin)
-- Converted from supabase/schema.sql
-- ============================================================

CREATE DATABASE IF NOT EXISTS `oacs`
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE `oacs`;

SET FOREIGN_KEY_CHECKS = 0;

-- ============ TABLES ============

-- Departments
CREATE TABLE IF NOT EXISTS `departments` (
  `id`         CHAR(36) NOT NULL,
  `name`       VARCHAR(191) NOT NULL UNIQUE,
  `code`       VARCHAR(50) NOT NULL UNIQUE,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- User profiles (standalone for XAMPP/PHP auth; replaces Supabase auth.users)
CREATE TABLE IF NOT EXISTS `profiles` (
  `id`            CHAR(36) NOT NULL,
  `full_name`     VARCHAR(191) NOT NULL,
  `username`      VARCHAR(100) UNIQUE,
  `email`         VARCHAR(191) NOT NULL UNIQUE,
  `password_hash` VARCHAR(255) NULL,
  `employee_id`   VARCHAR(100) UNIQUE,
  `department_id` CHAR(36) NULL,
  `role`          ENUM('admin', 'dept_supervisor', 'giving_officer', 'ict_officer', 'employee') NOT NULL DEFAULT 'giving_officer',
  `active`        TINYINT(1) NOT NULL DEFAULT 1,
  `created_at`    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at`    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_profiles_department` FOREIGN KEY (`department_id`) REFERENCES `departments` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Employees (can be separate from auth users)
CREATE TABLE IF NOT EXISTS `employees` (
  `id`              CHAR(36) NOT NULL,
  `employee_number` VARCHAR(100) NOT NULL UNIQUE,
  `full_name`       VARCHAR(191) NOT NULL,
  `department_id`   CHAR(36) NOT NULL,
  `section`         VARCHAR(191) NULL,
  `email`           VARCHAR(191) NULL,
  `profile_id`      CHAR(36) NULL,
  `active`          TINYINT(1) NOT NULL DEFAULT 1,
  `is_unassigned`   TINYINT(1) NOT NULL DEFAULT 0,
  `created_at`      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_employees_department` (`department_id`),
  CONSTRAINT `fk_employees_department` FOREIGN KEY (`department_id`) REFERENCES `departments` (`id`),
  CONSTRAINT `fk_employees_profile` FOREIGN KEY (`profile_id`) REFERENCES `profiles` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Asset categories
CREATE TABLE IF NOT EXISTS `asset_categories` (
  `id`          CHAR(36) NOT NULL,
  `name`        VARCHAR(191) NOT NULL UNIQUE,
  `code`        VARCHAR(50) NOT NULL UNIQUE,
  `description` TEXT NULL,
  `created_at`  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Assets
CREATE TABLE IF NOT EXISTS `assets` (
  `id`                  CHAR(36) NOT NULL,
  `asset_tag`           VARCHAR(100) NOT NULL UNIQUE, -- e.g. OACS-LPT-0001
  `tag_number`          VARCHAR(100) NULL,            -- physical device tag number
  `serial_number`       VARCHAR(191) NOT NULL UNIQUE,
  `category_id`         CHAR(36) NOT NULL,
  `manufacturer`        VARCHAR(191) NOT NULL,
  `model`               VARCHAR(191) NOT NULL,
  `owner_department_id` CHAR(36) NOT NULL,
  `location`            VARCHAR(255) NOT NULL,
  `purchase_date`       DATE NULL,
  `condition`           VARCHAR(100) NOT NULL DEFAULT 'Good',
  `status`              ENUM(
                          'Pending verification',
                          'Available',
                          'Reserved',
                          'Under Assessment',
                          'Issued',
                          'Return Processing',
                          'Maintenance',
                          'Under Investigation',
                          'Lost',
                          'Retired'
                        ) NOT NULL DEFAULT 'Pending verification',
  `verification_status` ENUM('pending', 'verified', 'rejected') NOT NULL DEFAULT 'pending',
  `registered_by`       CHAR(36) NULL,
  `created_at`          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at`          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_assets_status` (`status`),
  INDEX `idx_assets_category` (`category_id`),
  INDEX `idx_assets_department` (`owner_department_id`),
  INDEX `idx_assets_serial` (`serial_number`),
  INDEX `idx_assets_tag_number` (`tag_number`),
  CONSTRAINT `fk_assets_category` FOREIGN KEY (`category_id`) REFERENCES `asset_categories` (`id`),
  CONSTRAINT `fk_assets_department` FOREIGN KEY (`owner_department_id`) REFERENCES `departments` (`id`),
  CONSTRAINT `fk_assets_registered_by` FOREIGN KEY (`registered_by`) REFERENCES `profiles` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Asset accessories
CREATE TABLE IF NOT EXISTS `asset_accessories` (
  `id`       CHAR(36) NOT NULL,
  `asset_id` CHAR(36) NOT NULL,
  `name`     VARCHAR(191) NOT NULL,
  `required` TINYINT(1) NOT NULL DEFAULT 1,
  PRIMARY KEY (`id`),
  INDEX `idx_accessories_asset` (`asset_id`),
  CONSTRAINT `fk_accessories_asset` FOREIGN KEY (`asset_id`) REFERENCES `assets` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Inspection templates (category-specific checklists)
CREATE TABLE IF NOT EXISTS `inspection_templates` (
  `id`                   CHAR(36) NOT NULL,
  `category_id`          CHAR(36) NOT NULL,
  `version`              INT NOT NULL DEFAULT 1,
  `active`               TINYINT(1) NOT NULL DEFAULT 1,
  `required_photo_count` INT NOT NULL DEFAULT 2,
  `created_at`           DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_template_category_version` (`category_id`, `version`),
  CONSTRAINT `fk_templates_category` FOREIGN KEY (`category_id`) REFERENCES `asset_categories` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Template checklist items
CREATE TABLE IF NOT EXISTS `template_items` (
  `id`          CHAR(36) NOT NULL,
  `template_id` CHAR(36) NOT NULL,
  `item_label`  TEXT NOT NULL,
  `sort_order`  INT NOT NULL DEFAULT 0,
  PRIMARY KEY (`id`),
  INDEX `idx_template_items_template` (`template_id`),
  CONSTRAINT `fk_template_items_template` FOREIGN KEY (`template_id`) REFERENCES `inspection_templates` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Asset requests
CREATE TABLE IF NOT EXISTS `asset_requests` (
  `id`                   CHAR(36) NOT NULL,
  `request_number`       VARCHAR(100) NOT NULL UNIQUE,
  `employee_id`          CHAR(36) NOT NULL,
  `supervisor_id`        CHAR(36) NOT NULL,
  `asset_id`             CHAR(36) NOT NULL,
  `purpose`              TEXT NOT NULL,
  `date_required`        DATE NOT NULL,
  `expected_return_date` DATE NOT NULL,
  `status`               ENUM(
                           'Submitted',
                           'Awaiting Giving Officer',
                           'Awaiting ICT Confirmation',
                           'ICT Approved',
                           'ICT Denied',
                           'Awaiting ICT',
                           'Assessment in Progress',
                           'Awaiting Approval',
                           'Approved',
                           'Awaiting Collection',
                           'Issued',
                           'Return Processing',
                           'ICT Return Cleared',
                           'ICT Return Flagged',
                           'Completed',
                           'Done',
                           'Rejected',
                           'Correction Requested',
                           'Cancelled',
                           'Expired'
                         ) NOT NULL DEFAULT 'Awaiting Giving Officer',
  `cancel_reason`        TEXT NULL,
  `remarks`              TEXT NULL,

  -- Giving Officer handover fields
  `handover_items`       JSON NULL,
  `given_by`             VARCHAR(191) NULL,
  `given_at`             DATETIME NULL,

  -- ICT confirmation fields
  `ict_confirmed_by`     VARCHAR(191) NULL,
  `ict_decision`         ENUM('Approved', 'Denied') NULL,
  `ict_decision_notes`   TEXT NULL,
  `ict_comments`         JSON NULL,
  `ict_decided_at`       DATETIME NULL,

  -- Return inspection fields
  `return_inspected_by`  VARCHAR(191) NULL,
  `return_outcome`       ENUM('Okay', 'Faults Found') NULL,
  `return_notes`         TEXT NULL,
  `return_comments`      JSON NULL,
  `return_details`       JSON NULL,
  `return_inspected_at`  DATETIME NULL,

  -- Closure
  `closed_by`            VARCHAR(191) NULL,
  `closed_at`            DATETIME NULL,

  `created_at`           DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at`           DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

  PRIMARY KEY (`id`),
  INDEX `idx_requests_status` (`status`),
  INDEX `idx_requests_employee` (`employee_id`),
  INDEX `idx_requests_supervisor` (`supervisor_id`),
  INDEX `idx_requests_asset` (`asset_id`),
  CONSTRAINT `chk_return_after_required` CHECK (`expected_return_date` > `date_required`),
  CONSTRAINT `fk_requests_employee` FOREIGN KEY (`employee_id`) REFERENCES `employees` (`id`),
  CONSTRAINT `fk_requests_supervisor` FOREIGN KEY (`supervisor_id`) REFERENCES `profiles` (`id`),
  CONSTRAINT `fk_requests_asset` FOREIGN KEY (`asset_id`) REFERENCES `assets` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Issuance records (chain of custody)
CREATE TABLE IF NOT EXISTS `issuance_records` (
  `id`             CHAR(36) NOT NULL,
  `request_id`     CHAR(36) NOT NULL,
  `asset_id`       CHAR(36) NOT NULL,
  `employee_id`    CHAR(36) NOT NULL,
  `collected_by`   CHAR(36) NOT NULL, -- dept supervisor who collected
  `released_by`    CHAR(36) NOT NULL, -- ICT officer who released
  `handed_over_by` CHAR(36) NOT NULL, -- dept supervisor who handed to employee
  `issued_at`      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `created_at`     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_issuance_request` (`request_id`),
  INDEX `idx_issuance_asset` (`asset_id`),
  CONSTRAINT `fk_issuance_request` FOREIGN KEY (`request_id`) REFERENCES `asset_requests` (`id`),
  CONSTRAINT `fk_issuance_asset` FOREIGN KEY (`asset_id`) REFERENCES `assets` (`id`),
  CONSTRAINT `fk_issuance_employee` FOREIGN KEY (`employee_id`) REFERENCES `employees` (`id`),
  CONSTRAINT `fk_issuance_collected_by` FOREIGN KEY (`collected_by`) REFERENCES `profiles` (`id`),
  CONSTRAINT `fk_issuance_released_by` FOREIGN KEY (`released_by`) REFERENCES `profiles` (`id`),
  CONSTRAINT `fk_issuance_handed_over_by` FOREIGN KEY (`handed_over_by`) REFERENCES `profiles` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Assessments (outgoing and return inspections)
CREATE TABLE IF NOT EXISTS `assessments` (
  `id`                CHAR(36) NOT NULL,
  `request_id`        CHAR(36) NOT NULL,
  `issuance_id`       CHAR(36) NULL,
  `type`              ENUM('outgoing', 'return') NOT NULL,
  `template_version`  INT NULL,
  `officer_id`        CHAR(36) NOT NULL,
  `overall_condition` VARCHAR(100) NOT NULL DEFAULT 'Pending',
  `recommendation`    ENUM('Pass', 'Fail', 'Requires further investigation') NOT NULL DEFAULT 'Pass',
  `status`            VARCHAR(100) NOT NULL DEFAULT 'In Progress',
  `assessed_at`       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `created_at`        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_assessments_request` (`request_id`),
  INDEX `idx_assessments_officer` (`officer_id`),
  INDEX `idx_assessments_status` (`status`),
  CONSTRAINT `fk_assessments_request` FOREIGN KEY (`request_id`) REFERENCES `asset_requests` (`id`),
  CONSTRAINT `fk_assessments_issuance` FOREIGN KEY (`issuance_id`) REFERENCES `issuance_records` (`id`),
  CONSTRAINT `fk_assessments_officer` FOREIGN KEY (`officer_id`) REFERENCES `profiles` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Assessment checklist items
CREATE TABLE IF NOT EXISTS `assessment_items` (
  `id`             CHAR(36) NOT NULL,
  `assessment_id`  CHAR(36) NOT NULL,
  `checklist_item` TEXT NOT NULL,
  `condition`      ENUM('Good', 'Faulty', 'N/A') NOT NULL DEFAULT 'Good',
  `comments`       TEXT NULL,
  PRIMARY KEY (`id`),
  INDEX `idx_assessment_items_assessment` (`assessment_id`),
  CONSTRAINT `fk_assessment_items_assessment` FOREIGN KEY (`assessment_id`) REFERENCES `assessments` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Assessment approvals
CREATE TABLE IF NOT EXISTS `assessment_approvals` (
  `id`            CHAR(36) NOT NULL,
  `assessment_id` CHAR(36) NOT NULL,
  `supervisor_id` CHAR(36) NOT NULL,
  `decision`      ENUM('Approved', 'Rejected', 'Correction Requested') NOT NULL,
  `comments`      TEXT NULL,
  `decided_at`    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_approvals_assessment` (`assessment_id`),
  CONSTRAINT `fk_approvals_assessment` FOREIGN KEY (`assessment_id`) REFERENCES `assessments` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_approvals_supervisor` FOREIGN KEY (`supervisor_id`) REFERENCES `profiles` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Asset photos
CREATE TABLE IF NOT EXISTS `asset_photos` (
  `id`            CHAR(36) NOT NULL,
  `assessment_id` CHAR(36) NOT NULL,
  `file_path`     TEXT NOT NULL,
  `description`   TEXT NULL,
  `created_at`    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_photos_assessment` (`assessment_id`),
  CONSTRAINT `fk_photos_assessment` FOREIGN KEY (`assessment_id`) REFERENCES `assessments` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Return records
CREATE TABLE IF NOT EXISTS `return_records` (
  `id`                            CHAR(36) NOT NULL,
  `issuance_id`                   CHAR(36) NOT NULL,
  `received_by`                   CHAR(36) NOT NULL, -- ICT officer
  `returned_by`                   CHAR(36) NOT NULL, -- dept supervisor
  `returned_at`                   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `linked_outgoing_assessment_id` CHAR(36) NOT NULL,
  `created_at`                    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_return_issuance` (`issuance_id`),
  CONSTRAINT `fk_return_issuance` FOREIGN KEY (`issuance_id`) REFERENCES `issuance_records` (`id`),
  CONSTRAINT `fk_return_received_by` FOREIGN KEY (`received_by`) REFERENCES `profiles` (`id`),
  CONSTRAINT `fk_return_returned_by` FOREIGN KEY (`returned_by`) REFERENCES `profiles` (`id`),
  CONSTRAINT `fk_return_assessment` FOREIGN KEY (`linked_outgoing_assessment_id`) REFERENCES `assessments` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Signatures (drawn or OTP)
CREATE TABLE IF NOT EXISTS `signatures` (
  `id`          CHAR(36) NOT NULL,
  `record_type` VARCHAR(100) NOT NULL, -- e.g. 'issuance', 'return', 'handover'
  `record_id`   CHAR(36) NOT NULL,
  `signer_id`   CHAR(36) NOT NULL,
  `method`      ENUM('drawn', 'otp') NOT NULL,
  `payload`     LONGTEXT NOT NULL,     -- base64 image for drawn, or hashed OTP confirmation
  `signed_at`   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_signatures_record` (`record_type`, `record_id`),
  CONSTRAINT `fk_signatures_signer` FOREIGN KEY (`signer_id`) REFERENCES `profiles` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Custody events (full asset movement trail)
CREATE TABLE IF NOT EXISTS `custody_events` (
  `id`          CHAR(36) NOT NULL,
  `asset_id`    CHAR(36) NOT NULL,
  `from_party`  VARCHAR(191) NULL,
  `to_party`    VARCHAR(191) NULL,
  `event_type`  VARCHAR(100) NOT NULL, -- Registered, Verified, Issued, Returned, Maintenance, etc.
  `recorded_by` CHAR(36) NOT NULL,
  `occurred_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_custody_asset` (`asset_id`),
  INDEX `idx_custody_time` (`occurred_at`),
  CONSTRAINT `fk_custody_asset` FOREIGN KEY (`asset_id`) REFERENCES `assets` (`id`),
  CONSTRAINT `fk_custody_recorded_by` FOREIGN KEY (`recorded_by`) REFERENCES `profiles` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Return date extensions
CREATE TABLE IF NOT EXISTS `return_extensions` (
  `id`          CHAR(36) NOT NULL,
  `issuance_id` CHAR(36) NOT NULL,
  `old_date`    DATE NOT NULL,
  `new_date`    DATE NOT NULL,
  `approved_by` CHAR(36) NULL,
  `reason`      TEXT NOT NULL,
  `status`      ENUM('Pending', 'Approved', 'Rejected') NOT NULL DEFAULT 'Pending',
  `created_at`  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  CONSTRAINT `chk_new_date_after_old` CHECK (`new_date` > `old_date`),
  CONSTRAINT `fk_extensions_issuance` FOREIGN KEY (`issuance_id`) REFERENCES `issuance_records` (`id`),
  CONSTRAINT `fk_extensions_approved_by` FOREIGN KEY (`approved_by`) REFERENCES `profiles` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Maintenance records
CREATE TABLE IF NOT EXISTS `maintenance_records` (
  `id`                    CHAR(36) NOT NULL,
  `asset_id`              CHAR(36) NOT NULL,
  `source_assessment_id`  CHAR(36) NULL,
  `maintenance_type`      ENUM('general', 'preventative') NOT NULL DEFAULT 'general',
  `issue_description`     TEXT NOT NULL,
  `preventative_form`     JSON NULL,
  `next_maintenance_date` DATE NULL,
  `reminder_sent`         TINYINT(1) NOT NULL DEFAULT 0,
  `status`                ENUM('Open', 'In Progress', 'Resolved', 'Closed') NOT NULL DEFAULT 'Open',
  `resolution`            TEXT NULL,
  `resolved_at`           DATETIME NULL,
  `created_at`            DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_maintenance_asset` (`asset_id`),
  INDEX `idx_maintenance_status` (`status`),
  CONSTRAINT `fk_maintenance_asset` FOREIGN KEY (`asset_id`) REFERENCES `assets` (`id`),
  CONSTRAINT `fk_maintenance_assessment` FOREIGN KEY (`source_assessment_id`) REFERENCES `assessments` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Amendments (audit trail for record edits)
CREATE TABLE IF NOT EXISTS `amendments` (
  `id`          CHAR(36) NOT NULL,
  `record_type` VARCHAR(100) NOT NULL,
  `record_id`   CHAR(36) NOT NULL,
  `changed_by`  CHAR(36) NOT NULL,
  `reason`      TEXT NOT NULL,
  `old_values`  JSON NOT NULL,
  `new_values`  JSON NOT NULL,
  `created_at`  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_amendments_record` (`record_type`, `record_id`),
  CONSTRAINT `fk_amendments_changed_by` FOREIGN KEY (`changed_by`) REFERENCES `profiles` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Notifications
CREATE TABLE IF NOT EXISTS `notifications` (
  `id`         CHAR(36) NOT NULL,
  `user_id`    CHAR(36) NOT NULL,
  `title`      VARCHAR(255) NOT NULL,
  `message`    TEXT NOT NULL,
  `link`       VARCHAR(255) NULL,
  `read_at`    DATETIME NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_notifications_user` (`user_id`),
  INDEX `idx_notifications_unread` (`user_id`, `read_at`),
  CONSTRAINT `fk_notifications_user` FOREIGN KEY (`user_id`) REFERENCES `profiles` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Audit logs (immutable system-wide trail; populated by PHP API layer)
CREATE TABLE IF NOT EXISTS `audit_logs` (
  `id`          CHAR(36) NOT NULL,
  `user_id`     CHAR(36) NULL,
  `action`      VARCHAR(50) NOT NULL,
  `entity_type` VARCHAR(100) NOT NULL,
  `entity_id`   CHAR(36) NULL,
  `old_values`  JSON NULL,
  `new_values`  JSON NULL,
  `created_at`  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_audit_user` (`user_id`),
  INDEX `idx_audit_entity` (`entity_type`, `entity_id`),
  INDEX `idx_audit_time` (`created_at`),
  CONSTRAINT `fk_audit_user` FOREIGN KEY (`user_id`) REFERENCES `profiles` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Auth tokens (for Bearer token sessions in PHP API)
CREATE TABLE IF NOT EXISTS `auth_tokens` (
  `token`      VARCHAR(128) NOT NULL,
  `user_id`    CHAR(36) NOT NULL,
  `expires_at` DATETIME NOT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`token`),
  INDEX `idx_auth_tokens_user` (`user_id`),
  CONSTRAINT `fk_auth_tokens_user` FOREIGN KEY (`user_id`) REFERENCES `profiles` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

SET FOREIGN_KEY_CHECKS = 1;


-- ============ TRIGGERS ============

DELIMITER $$

-- Auto-generate UUIDs if id is omitted or empty
CREATE TRIGGER `trg_departments_uuid` BEFORE INSERT ON `departments`
FOR EACH ROW BEGIN IF NEW.id IS NULL OR NEW.id = '' THEN SET NEW.id = UUID(); END IF; END$$

CREATE TRIGGER `trg_profiles_uuid` BEFORE INSERT ON `profiles`
FOR EACH ROW BEGIN IF NEW.id IS NULL OR NEW.id = '' THEN SET NEW.id = UUID(); END IF; END$$

CREATE TRIGGER `trg_employees_uuid` BEFORE INSERT ON `employees`
FOR EACH ROW BEGIN IF NEW.id IS NULL OR NEW.id = '' THEN SET NEW.id = UUID(); END IF; END$$

CREATE TRIGGER `trg_asset_categories_uuid` BEFORE INSERT ON `asset_categories`
FOR EACH ROW BEGIN IF NEW.id IS NULL OR NEW.id = '' THEN SET NEW.id = UUID(); END IF; END$$

CREATE TRIGGER `trg_asset_accessories_uuid` BEFORE INSERT ON `asset_accessories`
FOR EACH ROW BEGIN IF NEW.id IS NULL OR NEW.id = '' THEN SET NEW.id = UUID(); END IF; END$$

CREATE TRIGGER `trg_inspection_templates_uuid` BEFORE INSERT ON `inspection_templates`
FOR EACH ROW BEGIN IF NEW.id IS NULL OR NEW.id = '' THEN SET NEW.id = UUID(); END IF; END$$

CREATE TRIGGER `trg_template_items_uuid` BEFORE INSERT ON `template_items`
FOR EACH ROW BEGIN IF NEW.id IS NULL OR NEW.id = '' THEN SET NEW.id = UUID(); END IF; END$$

CREATE TRIGGER `trg_asset_requests_uuid` BEFORE INSERT ON `asset_requests`
FOR EACH ROW BEGIN IF NEW.id IS NULL OR NEW.id = '' THEN SET NEW.id = UUID(); END IF; END$$

CREATE TRIGGER `trg_issuance_records_uuid` BEFORE INSERT ON `issuance_records`
FOR EACH ROW BEGIN IF NEW.id IS NULL OR NEW.id = '' THEN SET NEW.id = UUID(); END IF; END$$

CREATE TRIGGER `trg_assessments_uuid` BEFORE INSERT ON `assessments`
FOR EACH ROW BEGIN IF NEW.id IS NULL OR NEW.id = '' THEN SET NEW.id = UUID(); END IF; END$$

CREATE TRIGGER `trg_assessment_items_uuid` BEFORE INSERT ON `assessment_items`
FOR EACH ROW BEGIN IF NEW.id IS NULL OR NEW.id = '' THEN SET NEW.id = UUID(); END IF; END$$

CREATE TRIGGER `trg_assessment_approvals_uuid` BEFORE INSERT ON `assessment_approvals`
FOR EACH ROW BEGIN IF NEW.id IS NULL OR NEW.id = '' THEN SET NEW.id = UUID(); END IF; END$$

CREATE TRIGGER `trg_asset_photos_uuid` BEFORE INSERT ON `asset_photos`
FOR EACH ROW BEGIN IF NEW.id IS NULL OR NEW.id = '' THEN SET NEW.id = UUID(); END IF; END$$

CREATE TRIGGER `trg_return_records_uuid` BEFORE INSERT ON `return_records`
FOR EACH ROW BEGIN IF NEW.id IS NULL OR NEW.id = '' THEN SET NEW.id = UUID(); END IF; END$$

CREATE TRIGGER `trg_signatures_uuid` BEFORE INSERT ON `signatures`
FOR EACH ROW BEGIN IF NEW.id IS NULL OR NEW.id = '' THEN SET NEW.id = UUID(); END IF; END$$

CREATE TRIGGER `trg_custody_events_uuid` BEFORE INSERT ON `custody_events`
FOR EACH ROW BEGIN IF NEW.id IS NULL OR NEW.id = '' THEN SET NEW.id = UUID(); END IF; END$$

CREATE TRIGGER `trg_return_extensions_uuid` BEFORE INSERT ON `return_extensions`
FOR EACH ROW BEGIN IF NEW.id IS NULL OR NEW.id = '' THEN SET NEW.id = UUID(); END IF; END$$

CREATE TRIGGER `trg_maintenance_records_uuid` BEFORE INSERT ON `maintenance_records`
FOR EACH ROW BEGIN IF NEW.id IS NULL OR NEW.id = '' THEN SET NEW.id = UUID(); END IF; END$$

CREATE TRIGGER `trg_amendments_uuid` BEFORE INSERT ON `amendments`
FOR EACH ROW BEGIN IF NEW.id IS NULL OR NEW.id = '' THEN SET NEW.id = UUID(); END IF; END$$

CREATE TRIGGER `trg_notifications_uuid` BEFORE INSERT ON `notifications`
FOR EACH ROW BEGIN IF NEW.id IS NULL OR NEW.id = '' THEN SET NEW.id = UUID(); END IF; END$$

CREATE TRIGGER `trg_audit_logs_uuid` BEFORE INSERT ON `audit_logs`
FOR EACH ROW BEGIN IF NEW.id IS NULL OR NEW.id = '' THEN SET NEW.id = UUID(); END IF; END$$

-- Assets: auto-generate UUID and asset_tag (OACS-<CATEGORY_CODE>-<4-digit sequence>)
CREATE TRIGGER `trg_assets_before_insert`
BEFORE INSERT ON `assets`
FOR EACH ROW
BEGIN
  DECLARE v_code VARCHAR(50);
  DECLARE v_seq  INT;

  IF NEW.id IS NULL OR NEW.id = '' THEN
    SET NEW.id = UUID();
  END IF;

  IF NEW.asset_tag IS NULL OR NEW.asset_tag = '' THEN
    SELECT `code` INTO v_code FROM `asset_categories` WHERE `id` = NEW.category_id;

    SELECT COALESCE(MAX(CAST(SUBSTRING_INDEX(`asset_tag`, '-', -1) AS UNSIGNED)), 0) + 1
    INTO v_seq
    FROM `assets`
    WHERE `category_id` = NEW.category_id;

    SET NEW.asset_tag = CONCAT('OACS-', v_code, '-', LPAD(v_seq, 4, '0'));
  END IF;
END$$

-- Separation of duties: ICT officer cannot approve their own assessment
CREATE TRIGGER `trg_separation_of_duties_ins`
BEFORE INSERT ON `assessment_approvals`
FOR EACH ROW
BEGIN
  DECLARE v_officer_id CHAR(36);
  SELECT `officer_id` INTO v_officer_id FROM `assessments` WHERE `id` = NEW.assessment_id;
  IF NEW.supervisor_id = v_officer_id THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'Separation of duties violation: the approving supervisor cannot be the same person who conducted the assessment.';
  END IF;
END$$

CREATE TRIGGER `trg_separation_of_duties_upd`
BEFORE UPDATE ON `assessment_approvals`
FOR EACH ROW
BEGIN
  DECLARE v_officer_id CHAR(36);
  SELECT `officer_id` INTO v_officer_id FROM `assessments` WHERE `id` = NEW.assessment_id;
  IF NEW.supervisor_id = v_officer_id THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'Separation of duties violation: the approving supervisor cannot be the same person who conducted the assessment.';
  END IF;
END$$

-- Prevent deletion of historical records (append-only policy)
CREATE TRIGGER `trg_no_delete_requests`
BEFORE DELETE ON `asset_requests`
FOR EACH ROW
BEGIN
  SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Historical records cannot be deleted from asset_requests.';
END$$

CREATE TRIGGER `trg_no_delete_assessments`
BEFORE DELETE ON `assessments`
FOR EACH ROW
BEGIN
  SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Historical records cannot be deleted from assessments.';
END$$

CREATE TRIGGER `trg_no_delete_issuances`
BEFORE DELETE ON `issuance_records`
FOR EACH ROW
BEGIN
  SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Historical records cannot be deleted from issuance_records.';
END$$

CREATE TRIGGER `trg_no_delete_returns`
BEFORE DELETE ON `return_records`
FOR EACH ROW
BEGIN
  SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Historical records cannot be deleted from return_records.';
END$$

CREATE TRIGGER `trg_no_delete_audit`
BEFORE DELETE ON `audit_logs`
FOR EACH ROW
BEGIN
  SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Historical records cannot be deleted from audit_logs.';
END$$

DELIMITER ;


-- ============ SEED DATA ============

-- Departments
INSERT IGNORE INTO `departments` (`id`, `name`, `code`) VALUES
  ('d1000000-0000-0000-0000-000000000001', 'ICT', 'ICT'),
  ('d1000000-0000-0000-0000-000000000002', 'Finance', 'FIN'),
  ('d1000000-0000-0000-0000-000000000003', 'Human Resources', 'HR'),
  ('d1000000-0000-0000-0000-000000000004', 'Operations', 'OPS'),
  ('d1000000-0000-0000-0000-000000000005', 'Administration', 'ADM');

-- Default Admin User (username: admin, password: password)
INSERT IGNORE INTO `profiles` (`id`, `full_name`, `username`, `email`, `password_hash`, `department_id`, `role`, `active`) VALUES
  ('a1000000-0000-0000-0000-000000000001', 'System Administrator', 'admin', 'admin@oacs.local', '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'd1000000-0000-0000-0000-000000000001', 'admin', 1);

-- Asset categories
INSERT IGNORE INTO `asset_categories` (`id`, `name`, `code`, `description`) VALUES
  ('c1000000-0000-0000-0000-000000000001', 'Laptops', 'LPT', 'Portable business laptops and ultrabooks'),
  ('c1000000-0000-0000-0000-000000000002', 'Desktops', 'DSK', 'Workstation and office desktop computers'),
  ('c1000000-0000-0000-0000-000000000003', 'Projectors', 'PRJ', 'Conference room and portable projectors'),
  ('c1000000-0000-0000-0000-000000000004', 'Tablets', 'TAB', 'Field and executive tablets'),
  ('c1000000-0000-0000-0000-000000000005', 'Networking Gear', 'NET', 'Portable hotspots, switches, and routers');

-- Inspection templates
INSERT IGNORE INTO `inspection_templates` (`id`, `category_id`, `version`, `active`, `required_photo_count`) VALUES
  ('t1000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001', 1, 1, 2),
  ('t1000000-0000-0000-0000-000000000002', 'c1000000-0000-0000-0000-000000000003', 1, 1, 2),
  ('t1000000-0000-0000-0000-000000000003', 'c1000000-0000-0000-0000-000000000004', 1, 1, 2);

-- Template items for laptops
INSERT INTO `template_items` (`template_id`, `item_label`, `sort_order`) VALUES
  ('t1000000-0000-0000-0000-000000000001', 'Screen & Display (no cracks/dead pixels)', 1),
  ('t1000000-0000-0000-0000-000000000001', 'Keyboard & Trackpad responsiveness', 2),
  ('t1000000-0000-0000-0000-000000000001', 'Battery health & AC charger included', 3),
  ('t1000000-0000-0000-0000-000000000001', 'USB / HDMI / Network ports', 4),
  ('t1000000-0000-0000-0000-000000000001', 'Chassis & Hinges physical condition', 5);

-- Template items for projectors
INSERT INTO `template_items` (`template_id`, `item_label`, `sort_order`) VALUES
  ('t1000000-0000-0000-0000-000000000002', 'Lens clarity & focus ring', 1),
  ('t1000000-0000-0000-0000-000000000002', 'Lamp brightness & cooling fan', 2),
  ('t1000000-0000-0000-0000-000000000002', 'HDMI/VGA cable & remote control included', 3);

-- Template items for tablets
INSERT INTO `template_items` (`template_id`, `item_label`, `sort_order`) VALUES
  ('t1000000-0000-0000-0000-000000000003', 'Physical body & screen integrity', 1),
  ('t1000000-0000-0000-0000-000000000003', 'Power on & charging port', 2),
  ('t1000000-0000-0000-0000-000000000003', 'Required accessories complete', 3);
