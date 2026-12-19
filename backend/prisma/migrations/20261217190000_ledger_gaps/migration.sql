-- LEDGER (Agent 2) feature migration: recurring appointments, recurring invoices,
-- hours-to-invoice and ingredient/recipe/modifier stock.
-- FOR ATLAS REVIEW: hand-filtered from `prisma migrate diff`; it only creates new tables and adds
-- nullable / defaulted columns, so it is additive and safe to apply on a live database.
-- The raw diff also proposed unrelated FK/index drops and renames (pre-existing drift on
-- voice_*, commerce_rfq_items, credit_reminder_logs, workflow_dead_letters, etc.); those were
-- deliberately left out and are not part of this change.

-- AlterTable
ALTER TABLE `appointments` ADD COLUMN `series_detached` BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN `series_id` VARCHAR(191) NULL,
    ADD COLUMN `series_index` INTEGER NULL;

-- AlterTable
ALTER TABLE `order_items` ADD COLUMN `modifiers` JSON NULL;

-- AlterTable
ALTER TABLE `project_time_entries` ADD COLUMN `invoice_order_id` VARCHAR(191) NULL,
    ADD COLUMN `invoiced_at` DATETIME(3) NULL;

-- CreateTable
CREATE TABLE `appointment_series` (
    `id` VARCHAR(191) NOT NULL,
    `business_id` VARCHAR(191) NOT NULL,
    `service_id` VARCHAR(191) NOT NULL,
    `staff_user_id` VARCHAR(191) NULL,
    `customer_id` VARCHAR(191) NOT NULL,
    `frequency` ENUM('daily', 'weekly', 'monthly') NOT NULL,
    `interval` INTEGER NOT NULL DEFAULT 1,
    `anchor_starts_at` DATETIME(3) NOT NULL,
    `duration_min` INTEGER NOT NULL,
    `timezone` VARCHAR(64) NOT NULL,
    `occurrence_count` INTEGER NULL,
    `until_date` DATETIME(3) NULL,
    `status` ENUM('active', 'ended', 'cancelled') NOT NULL DEFAULT 'active',
    `parent_series_id` VARCHAR(191) NULL,
    `notes` VARCHAR(500) NULL,
    `created_by_id` VARCHAR(191) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `appointment_series_business_id_status_idx`(`business_id`, `status`),
    INDEX `appointment_series_business_id_customer_id_idx`(`business_id`, `customer_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `recurring_invoices` (
    `id` VARCHAR(191) NOT NULL,
    `business_id` VARCHAR(191) NOT NULL,
    `customer_id` VARCHAR(191) NOT NULL,
    `title` VARCHAR(160) NOT NULL,
    `frequency` ENUM('weekly', 'monthly', 'quarterly', 'yearly') NOT NULL,
    `interval_count` INTEGER NOT NULL DEFAULT 1,
    `start_date` DATE NOT NULL,
    `next_run_date` DATE NOT NULL,
    `end_date` DATE NULL,
    `max_cycles` INTEGER NULL,
    `cycles_issued` INTEGER NOT NULL DEFAULT 0,
    `status` ENUM('active', 'paused', 'ended') NOT NULL DEFAULT 'active',
    `notes` TEXT NULL,
    `last_error` VARCHAR(500) NULL,
    `last_error_at` DATETIME(3) NULL,
    `created_by_id` VARCHAR(191) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `recurring_invoices_business_id_status_next_run_date_idx`(`business_id`, `status`, `next_run_date`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `recurring_invoice_lines` (
    `id` VARCHAR(191) NOT NULL,
    `business_id` VARCHAR(191) NOT NULL,
    `recurring_invoice_id` VARCHAR(191) NOT NULL,
    `product_id` VARCHAR(191) NULL,
    `description` VARCHAR(200) NOT NULL,
    `qty` INTEGER NOT NULL,
    `unit_price` DECIMAL(12, 2) NOT NULL,
    `position` INTEGER NOT NULL DEFAULT 0,

    INDEX `recurring_invoice_lines_recurring_invoice_id_idx`(`recurring_invoice_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `recurring_invoice_runs` (
    `id` VARCHAR(191) NOT NULL,
    `business_id` VARCHAR(191) NOT NULL,
    `recurring_invoice_id` VARCHAR(191) NOT NULL,
    `period_date` DATE NOT NULL,
    `order_id` VARCHAR(191) NOT NULL,
    `issued_by_id` VARCHAR(191) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `recurring_invoice_runs_order_id_key`(`order_id`),
    INDEX `recurring_invoice_runs_business_id_created_at_idx`(`business_id`, `created_at`),
    UNIQUE INDEX `recurring_invoice_runs_recurring_invoice_id_period_date_key`(`recurring_invoice_id`, `period_date`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ingredients` (
    `id` VARCHAR(191) NOT NULL,
    `business_id` VARCHAR(191) NOT NULL,
    `name` VARCHAR(120) NOT NULL,
    `unit` VARCHAR(16) NOT NULL,
    `on_hand_qty` DECIMAL(14, 3) NOT NULL DEFAULT 0,
    `cost_per_unit` DECIMAL(12, 4) NOT NULL DEFAULT 0,
    `reorder_level` DECIMAL(14, 3) NULL,
    `active` BOOLEAN NOT NULL DEFAULT true,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `ingredients_business_id_name_key`(`business_id`, `name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `recipe_lines` (
    `id` VARCHAR(191) NOT NULL,
    `business_id` VARCHAR(191) NOT NULL,
    `product_id` VARCHAR(191) NOT NULL,
    `ingredient_id` VARCHAR(191) NOT NULL,
    `qty` DECIMAL(14, 3) NOT NULL,

    INDEX `recipe_lines_business_id_idx`(`business_id`),
    UNIQUE INDEX `recipe_lines_product_id_ingredient_id_key`(`product_id`, `ingredient_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `modifier_groups` (
    `id` VARCHAR(191) NOT NULL,
    `business_id` VARCHAR(191) NOT NULL,
    `product_id` VARCHAR(191) NOT NULL,
    `name` VARCHAR(80) NOT NULL,
    `min_select` INTEGER NOT NULL DEFAULT 0,
    `max_select` INTEGER NOT NULL DEFAULT 1,
    `position` INTEGER NOT NULL DEFAULT 0,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `modifier_groups_business_id_product_id_idx`(`business_id`, `product_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `modifiers` (
    `id` VARCHAR(191) NOT NULL,
    `business_id` VARCHAR(191) NOT NULL,
    `group_id` VARCHAR(191) NOT NULL,
    `name` VARCHAR(80) NOT NULL,
    `price_delta` DECIMAL(12, 2) NOT NULL DEFAULT 0,
    `active` BOOLEAN NOT NULL DEFAULT true,
    `position` INTEGER NOT NULL DEFAULT 0,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `modifiers_group_id_idx`(`group_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `modifier_ingredients` (
    `id` VARCHAR(191) NOT NULL,
    `business_id` VARCHAR(191) NOT NULL,
    `modifier_id` VARCHAR(191) NOT NULL,
    `ingredient_id` VARCHAR(191) NOT NULL,
    `qty_delta` DECIMAL(14, 3) NOT NULL,

    UNIQUE INDEX `modifier_ingredients_modifier_id_ingredient_id_key`(`modifier_id`, `ingredient_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ingredient_movements` (
    `id` VARCHAR(191) NOT NULL,
    `business_id` VARCHAR(191) NOT NULL,
    `ingredient_id` VARCHAR(191) NOT NULL,
    `kind` VARCHAR(16) NOT NULL,
    `qty` DECIMAL(14, 3) NOT NULL,
    `order_id` VARCHAR(191) NULL,
    `note` VARCHAR(255) NULL,
    `actor_user_id` VARCHAR(191) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `ingredient_movements_business_id_ingredient_id_created_at_idx`(`business_id`, `ingredient_id`, `created_at`),
    INDEX `ingredient_movements_order_id_idx`(`order_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE INDEX `appointments_series_id_starts_at_idx` ON `appointments`(`series_id`, `starts_at`);

-- CreateIndex
CREATE INDEX `project_time_entries_project_id_invoice_order_id_idx` ON `project_time_entries`(`project_id`, `invoice_order_id`);

-- AddForeignKey
ALTER TABLE `appointments` ADD CONSTRAINT `appointments_series_id_fkey` FOREIGN KEY (`series_id`) REFERENCES `appointment_series`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `recurring_invoices` ADD CONSTRAINT `recurring_invoices_customer_id_fkey` FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `recurring_invoice_lines` ADD CONSTRAINT `recurring_invoice_lines_recurring_invoice_id_fkey` FOREIGN KEY (`recurring_invoice_id`) REFERENCES `recurring_invoices`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `recurring_invoice_lines` ADD CONSTRAINT `recurring_invoice_lines_product_id_fkey` FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `recurring_invoice_runs` ADD CONSTRAINT `recurring_invoice_runs_recurring_invoice_id_fkey` FOREIGN KEY (`recurring_invoice_id`) REFERENCES `recurring_invoices`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `recipe_lines` ADD CONSTRAINT `recipe_lines_product_id_fkey` FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `recipe_lines` ADD CONSTRAINT `recipe_lines_ingredient_id_fkey` FOREIGN KEY (`ingredient_id`) REFERENCES `ingredients`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `modifier_groups` ADD CONSTRAINT `modifier_groups_product_id_fkey` FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `modifiers` ADD CONSTRAINT `modifiers_group_id_fkey` FOREIGN KEY (`group_id`) REFERENCES `modifier_groups`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `modifier_ingredients` ADD CONSTRAINT `modifier_ingredients_modifier_id_fkey` FOREIGN KEY (`modifier_id`) REFERENCES `modifiers`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `modifier_ingredients` ADD CONSTRAINT `modifier_ingredients_ingredient_id_fkey` FOREIGN KEY (`ingredient_id`) REFERENCES `ingredients`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ingredient_movements` ADD CONSTRAINT `ingredient_movements_ingredient_id_fkey` FOREIGN KEY (`ingredient_id`) REFERENCES `ingredients`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

