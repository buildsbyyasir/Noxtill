-- Tenant-bound, one-time state for WhatsApp Embedded Signup v4.
CREATE TABLE `whatsapp_signup_sessions` (
  `id` VARCHAR(191) NOT NULL,
  `business_id` VARCHAR(191) NOT NULL,
  `initiated_by_user_id` VARCHAR(191) NOT NULL,
  `connection_mode` ENUM('coexistence', 'standard_cloud_api') NOT NULL,
  `nonce_hash` VARCHAR(64) NOT NULL,
  `status` VARCHAR(24) NOT NULL DEFAULT 'pending',
  `failure_code` VARCHAR(64) NULL,
  `expires_at` DATETIME(3) NOT NULL,
  `completed_at` DATETIME(3) NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL,
  INDEX `whatsapp_signup_sessions_business_id_status_expires_at_idx` (`business_id`, `status`, `expires_at`),
  INDEX `whatsapp_signup_sessions_initiated_by_user_id_created_at_idx` (`initiated_by_user_id`, `created_at`),
  PRIMARY KEY (`id`),
  CONSTRAINT `whatsapp_signup_sessions_business_id_fkey`
    FOREIGN KEY (`business_id`) REFERENCES `businesses` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `whatsapp_signup_sessions_initiated_by_user_id_fkey`
    FOREIGN KEY (`initiated_by_user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
