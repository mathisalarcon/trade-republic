-- CreateTable
CREATE TABLE `exchanges` (
    `mic` VARCHAR(16) NOT NULL,
    `name` VARCHAR(128) NOT NULL,
    `country` VARCHAR(2) NOT NULL,
    `currency` VARCHAR(8) NOT NULL,
    `timezone` VARCHAR(64) NOT NULL,
    `is_listed` BOOLEAN NOT NULL DEFAULT true,
    `updated_at` DATETIME(3) NOT NULL,

    PRIMARY KEY (`mic`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `symbols` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `symbol` VARCHAR(64) NOT NULL,
    `display_symbol` VARCHAR(64) NULL,
    `description` VARCHAR(255) NULL,
    `raw_type` VARCHAR(64) NULL,
    `asset_kind` ENUM('STOCK', 'ETP', 'DEPOSITARY_RECEIPT', 'REIT', 'CLOSED_END_FUND', 'PARTNERSHIP', 'UNIT', 'WARRANT', 'RIGHT', 'UNKNOWN') NOT NULL DEFAULT 'UNKNOWN',
    `mic` VARCHAR(16) NULL,
    `currency` VARCHAR(8) NULL,
    `figi` VARCHAR(32) NULL,
    `figi_composite` VARCHAR(32) NULL,
    `share_class_figi` VARCHAR(32) NULL,
    `isin` VARCHAR(32) NULL,
    `symbol2` VARCHAR(64) NULL,
    `is_listed` BOOLEAN NOT NULL DEFAULT false,
    `enrichment_tier` ENUM('FULL', 'PRICE_ONLY', 'EXCLUDED') NOT NULL DEFAULT 'PRICE_ONLY',
    `active` BOOLEAN NOT NULL DEFAULT true,
    `first_seen_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `last_seen_at` DATETIME(3) NOT NULL,
    `delisted_at` DATETIME(3) NULL,

    UNIQUE INDEX `symbols_symbol_key`(`symbol`),
    INDEX `symbols_enrichment_tier_active_idx`(`enrichment_tier`, `active`),
    INDEX `symbols_asset_kind_is_listed_active_idx`(`asset_kind`, `is_listed`, `active`),
    INDEX `symbols_mic_idx`(`mic`),
    INDEX `symbols_description_idx`(`description`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `symbol_peers` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `symbol_id` INTEGER NOT NULL,
    `peer_symbol` VARCHAR(64) NOT NULL,
    `rank` INTEGER NOT NULL,
    `fetched_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `symbol_peers_symbol_id_peer_symbol_key`(`symbol_id`, `peer_symbol`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `company_profiles` (
    `symbol_id` INTEGER NOT NULL,
    `name` VARCHAR(255) NULL,
    `country` VARCHAR(8) NULL,
    `currency` VARCHAR(8) NULL,
    `estimate_currency` VARCHAR(8) NULL,
    `exchange_name` VARCHAR(128) NULL,
    `ipo_date` DATE NULL,
    `market_cap_millions` DECIMAL(20, 4) NULL,
    `shares_outstanding_millions` DECIMAL(20, 4) NULL,
    `floating_shares_millions` DECIMAL(20, 4) NULL,
    `industry` VARCHAR(128) NULL,
    `logo_url` TEXT NULL,
    `phone` VARCHAR(64) NULL,
    `website_url` TEXT NULL,
    `is_empty` BOOLEAN NOT NULL DEFAULT false,
    `source` VARCHAR(32) NOT NULL DEFAULT 'finnhub',
    `fetched_at` DATETIME(3) NOT NULL,

    INDEX `company_profiles_industry_idx`(`industry`),
    INDEX `company_profiles_market_cap_millions_idx`(`market_cap_millions`),
    PRIMARY KEY (`symbol_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `fundamentals` (
    `symbol_id` INTEGER NOT NULL,
    `pe_ttm` DOUBLE NULL,
    `pe_annual` DOUBLE NULL,
    `forward_pe` DOUBLE NULL,
    `peg_ttm` DOUBLE NULL,
    `forward_peg` DOUBLE NULL,
    `pb_quarterly` DOUBLE NULL,
    `ps_ttm` DOUBLE NULL,
    `pfcf_share_ttm` DOUBLE NULL,
    `ev_ebitda_ttm` DOUBLE NULL,
    `ev_revenue_ttm` DOUBLE NULL,
    `price_to_tangible_book` DOUBLE NULL,
    `enterprise_value_millions` DECIMAL(20, 4) NULL,
    `gross_margin_ttm` DOUBLE NULL,
    `operating_margin_ttm` DOUBLE NULL,
    `net_margin_ttm` DOUBLE NULL,
    `net_margin_5y` DOUBLE NULL,
    `roe_ttm` DOUBLE NULL,
    `roe_5y` DOUBLE NULL,
    `roa_ttm` DOUBLE NULL,
    `roi_ttm` DOUBLE NULL,
    `revenue_growth_ttm_yoy` DOUBLE NULL,
    `revenue_growth_quarterly_yoy` DOUBLE NULL,
    `revenue_growth_3y` DOUBLE NULL,
    `revenue_growth_5y` DOUBLE NULL,
    `eps_growth_ttm_yoy` DOUBLE NULL,
    `eps_growth_quarterly_yoy` DOUBLE NULL,
    `eps_growth_3y` DOUBLE NULL,
    `eps_growth_5y` DOUBLE NULL,
    `ebitda_cagr_5y` DOUBLE NULL,
    `free_cash_flow_cagr_5y` DOUBLE NULL,
    `total_debt_to_equity_quarterly` DOUBLE NULL,
    `long_term_debt_to_equity_quarterly` DOUBLE NULL,
    `current_ratio_quarterly` DOUBLE NULL,
    `quick_ratio_quarterly` DOUBLE NULL,
    `net_interest_coverage_ttm` DOUBLE NULL,
    `asset_turnover_ttm` DOUBLE NULL,
    `inventory_turnover_ttm` DOUBLE NULL,
    `dividend_yield_ttm` DOUBLE NULL,
    `dividend_yield_indicated` DOUBLE NULL,
    `dividend_per_share_ttm` DOUBLE NULL,
    `dividend_growth_rate_5y` DOUBLE NULL,
    `payout_ratio_ttm` DOUBLE NULL,
    `eps_ttm` DOUBLE NULL,
    `eps_annual` DOUBLE NULL,
    `book_value_per_share` DOUBLE NULL,
    `tangible_book_value_per_share` DOUBLE NULL,
    `cash_flow_per_share_ttm` DOUBLE NULL,
    `revenue_per_share_ttm` DOUBLE NULL,
    `cash_per_share_quarterly` DOUBLE NULL,
    `beta` DOUBLE NULL,
    `fifty_two_week_high` DOUBLE NULL,
    `fifty_two_week_low` DOUBLE NULL,
    `fifty_two_week_high_date` DATE NULL,
    `fifty_two_week_low_date` DATE NULL,
    `price_return_5d` DOUBLE NULL,
    `price_return_13w` DOUBLE NULL,
    `price_return_26w` DOUBLE NULL,
    `price_return_52w` DOUBLE NULL,
    `price_return_mtd` DOUBLE NULL,
    `price_return_ytd` DOUBLE NULL,
    `volume_avg_10day_millions` DOUBLE NULL,
    `volume_avg_3month_millions` DOUBLE NULL,
    `return_std_dev_3month` DOUBLE NULL,
    `raw_metrics` JSON NULL,
    `series` JSON NULL,
    `metric_count` INTEGER NOT NULL DEFAULT 0,
    `source` VARCHAR(32) NOT NULL DEFAULT 'finnhub',
    `fetched_at` DATETIME(3) NOT NULL,

    INDEX `fundamentals_pe_ttm_idx`(`pe_ttm`),
    INDEX `fundamentals_pb_quarterly_idx`(`pb_quarterly`),
    INDEX `fundamentals_ps_ttm_idx`(`ps_ttm`),
    INDEX `fundamentals_ev_ebitda_ttm_idx`(`ev_ebitda_ttm`),
    INDEX `fundamentals_dividend_yield_ttm_idx`(`dividend_yield_ttm`),
    INDEX `fundamentals_roe_ttm_idx`(`roe_ttm`),
    INDEX `fundamentals_net_margin_ttm_idx`(`net_margin_ttm`),
    INDEX `fundamentals_revenue_growth_ttm_yoy_idx`(`revenue_growth_ttm_yoy`),
    INDEX `fundamentals_eps_growth_ttm_yoy_idx`(`eps_growth_ttm_yoy`),
    INDEX `fundamentals_total_debt_to_equity_quarterly_idx`(`total_debt_to_equity_quarterly`),
    INDEX `fundamentals_beta_idx`(`beta`),
    INDEX `fundamentals_price_return_52w_idx`(`price_return_52w`),
    INDEX `fundamentals_price_return_ytd_idx`(`price_return_ytd`),
    INDEX `fundamentals_metric_count_idx`(`metric_count`),
    INDEX `fundamentals_fetched_at_idx`(`fetched_at`),
    PRIMARY KEY (`symbol_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `latest_quotes` (
    `symbol_id` INTEGER NOT NULL,
    `current` DECIMAL(18, 6) NULL,
    `change_absolute` DECIMAL(18, 6) NULL,
    `change_ratio` DOUBLE NULL,
    `day_high` DECIMAL(18, 6) NULL,
    `day_low` DECIMAL(18, 6) NULL,
    `day_open` DECIMAL(18, 6) NULL,
    `previous_close` DECIMAL(18, 6) NULL,
    `quote_at` DATETIME(3) NULL,
    `source` VARCHAR(32) NOT NULL DEFAULT 'finnhub',
    `fetched_at` DATETIME(3) NOT NULL,

    INDEX `latest_quotes_quote_at_idx`(`quote_at`),
    INDEX `latest_quotes_fetched_at_idx`(`fetched_at`),
    PRIMARY KEY (`symbol_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `daily_closes` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `symbol_id` INTEGER NOT NULL,
    `trading_date` DATE NOT NULL,
    `close` DECIMAL(18, 6) NOT NULL,
    `day_open` DECIMAL(18, 6) NULL,
    `day_high` DECIMAL(18, 6) NULL,
    `day_low` DECIMAL(18, 6) NULL,
    `previous_close` DECIMAL(18, 6) NULL,
    `change_ratio` DOUBLE NULL,
    `price_at` DATETIME(3) NOT NULL,
    `source` VARCHAR(32) NOT NULL DEFAULT 'finnhub',
    `fetched_at` DATETIME(3) NOT NULL,

    INDEX `daily_closes_trading_date_idx`(`trading_date`),
    UNIQUE INDEX `daily_closes_symbol_id_trading_date_key`(`symbol_id`, `trading_date`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `recommendation_trends` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `symbol_id` INTEGER NOT NULL,
    `period` DATE NOT NULL,
    `strong_buy` INTEGER NOT NULL,
    `buy` INTEGER NOT NULL,
    `hold` INTEGER NOT NULL,
    `sell` INTEGER NOT NULL,
    `strong_sell` INTEGER NOT NULL,
    `fetched_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `recommendation_trends_symbol_id_period_key`(`symbol_id`, `period`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `recommendation_summaries` (
    `symbol_id` INTEGER NOT NULL,
    `period` DATE NOT NULL,
    `strong_buy` INTEGER NOT NULL,
    `buy` INTEGER NOT NULL,
    `hold` INTEGER NOT NULL,
    `sell` INTEGER NOT NULL,
    `strong_sell` INTEGER NOT NULL,
    `analyst_count` INTEGER NOT NULL,
    `consensus_score` DOUBLE NOT NULL,
    `fetched_at` DATETIME(3) NOT NULL,

    INDEX `recommendation_summaries_consensus_score_idx`(`consensus_score`),
    INDEX `recommendation_summaries_analyst_count_idx`(`analyst_count`),
    PRIMARY KEY (`symbol_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `earnings_surprises` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `symbol_id` INTEGER NOT NULL,
    `period` DATE NOT NULL,
    `year` INTEGER NULL,
    `quarter` INTEGER NULL,
    `eps_actual` DOUBLE NULL,
    `eps_estimate` DOUBLE NULL,
    `surprise` DOUBLE NULL,
    `surprise_ratio` DOUBLE NULL,
    `fetched_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `earnings_surprises_symbol_id_period_key`(`symbol_id`, `period`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `earnings_summaries` (
    `symbol_id` INTEGER NOT NULL,
    `last_period` DATE NULL,
    `last_surprise_ratio` DOUBLE NULL,
    `avg_surprise_ratio` DOUBLE NULL,
    `beat_count` INTEGER NOT NULL DEFAULT 0,
    `period_count` INTEGER NOT NULL DEFAULT 0,
    `fetched_at` DATETIME(3) NOT NULL,

    INDEX `earnings_summaries_last_surprise_ratio_idx`(`last_surprise_ratio`),
    INDEX `earnings_summaries_avg_surprise_ratio_idx`(`avg_surprise_ratio`),
    PRIMARY KEY (`symbol_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `insider_transactions` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `symbol_id` INTEGER NOT NULL,
    `fingerprint` VARCHAR(64) NOT NULL,
    `person_name` VARCHAR(191) NULL,
    `share_count` DOUBLE NULL,
    `share_change` DOUBLE NULL,
    `transaction_price` DOUBLE NULL,
    `transaction_code` VARCHAR(8) NULL,
    `transaction_date` DATE NULL,
    `filed_date` DATE NULL,
    `fetched_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `insider_transactions_fingerprint_key`(`fingerprint`),
    INDEX `insider_transactions_symbol_id_transaction_date_idx`(`symbol_id`, `transaction_date`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `insider_sentiments` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `symbol_id` INTEGER NOT NULL,
    `year` INTEGER NOT NULL,
    `month` INTEGER NOT NULL,
    `share_change` DOUBLE NULL,
    `mspr` DOUBLE NULL,
    `fetched_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `insider_sentiments_symbol_id_year_month_key`(`symbol_id`, `year`, `month`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `insider_summaries` (
    `symbol_id` INTEGER NOT NULL,
    `mspr_3month` DOUBLE NULL,
    `net_share_change_3month` DOUBLE NULL,
    `transaction_count_3month` INTEGER NOT NULL DEFAULT 0,
    `last_transaction_date` DATE NULL,
    `fetched_at` DATETIME(3) NOT NULL,

    INDEX `insider_summaries_mspr_3month_idx`(`mspr_3month`),
    PRIMARY KEY (`symbol_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `sec_filings` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `symbol_id` INTEGER NOT NULL,
    `access_number` VARCHAR(64) NOT NULL,
    `cik` VARCHAR(32) NULL,
    `form` VARCHAR(32) NULL,
    `filed_date` DATE NULL,
    `accepted_at` DATETIME(3) NULL,
    `report_url` TEXT NULL,
    `filing_url` TEXT NULL,
    `fetched_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `sec_filings_access_number_key`(`access_number`),
    INDEX `sec_filings_symbol_id_filed_date_idx`(`symbol_id`, `filed_date`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `news_articles` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `provider_id` BIGINT NOT NULL,
    `source` VARCHAR(32) NOT NULL DEFAULT 'finnhub',
    `category` VARCHAR(64) NULL,
    `published_at` DATETIME(3) NOT NULL,
    `headline` TEXT NOT NULL,
    `summary` TEXT NULL,
    `publisher` VARCHAR(128) NULL,
    `url` TEXT NULL,
    `image_url` TEXT NULL,
    `related` VARCHAR(255) NULL,
    `fetched_at` DATETIME(3) NOT NULL,

    INDEX `news_articles_published_at_idx`(`published_at`),
    INDEX `news_articles_category_published_at_idx`(`category`, `published_at`),
    UNIQUE INDEX `news_articles_source_provider_id_key`(`source`, `provider_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `news_links` (
    `article_id` INTEGER NOT NULL,
    `symbol_id` INTEGER NOT NULL,

    INDEX `news_links_symbol_id_idx`(`symbol_id`),
    PRIMARY KEY (`article_id`, `symbol_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `earnings_events` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `symbol` VARCHAR(64) NOT NULL,
    `symbol_id` INTEGER NULL,
    `event_date` DATE NOT NULL,
    `hour` VARCHAR(8) NULL,
    `quarter` INTEGER NOT NULL DEFAULT 0,
    `year` INTEGER NOT NULL DEFAULT 0,
    `eps_estimate` DOUBLE NULL,
    `eps_actual` DOUBLE NULL,
    `revenue_estimate` BIGINT NULL,
    `revenue_actual` BIGINT NULL,
    `source` VARCHAR(32) NOT NULL DEFAULT 'finnhub',
    `fetched_at` DATETIME(3) NOT NULL,

    INDEX `earnings_events_event_date_idx`(`event_date`),
    INDEX `earnings_events_symbol_id_event_date_idx`(`symbol_id`, `event_date`),
    UNIQUE INDEX `earnings_events_symbol_event_date_quarter_year_key`(`symbol`, `event_date`, `quarter`, `year`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ipo_events` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `symbol` VARCHAR(64) NOT NULL,
    `event_date` DATE NOT NULL,
    `name` VARCHAR(255) NULL,
    `exchange` VARCHAR(128) NULL,
    `status` VARCHAR(32) NULL,
    `price_range` VARCHAR(64) NULL,
    `number_of_shares` BIGINT NULL,
    `total_shares_value` BIGINT NULL,
    `source` VARCHAR(32) NOT NULL DEFAULT 'finnhub',
    `fetched_at` DATETIME(3) NOT NULL,

    INDEX `ipo_events_event_date_idx`(`event_date`),
    UNIQUE INDEX `ipo_events_symbol_event_date_key`(`symbol`, `event_date`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `market_holidays` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `exchange` VARCHAR(16) NOT NULL,
    `holiday_date` DATE NOT NULL,
    `event_name` VARCHAR(128) NULL,
    `trading_hour` VARCHAR(64) NULL,
    `fetched_at` DATETIME(3) NOT NULL,

    INDEX `market_holidays_holiday_date_idx`(`holiday_date`),
    UNIQUE INDEX `market_holidays_exchange_holiday_date_key`(`exchange`, `holiday_date`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `market_session_states` (
    `exchange` VARCHAR(16) NOT NULL,
    `is_open` BOOLEAN NOT NULL,
    `session` VARCHAR(32) NULL,
    `holiday_name` VARCHAR(128) NULL,
    `timezone` VARCHAR(64) NULL,
    `observed_at` DATETIME(3) NULL,
    `fetched_at` DATETIME(3) NOT NULL,

    PRIMARY KEY (`exchange`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `data_coverage` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `symbol_id` INTEGER NOT NULL,
    `dataset` ENUM('PROFILE', 'FUNDAMENTALS', 'QUOTE', 'RECOMMENDATIONS', 'EARNINGS_SURPRISES', 'INSIDER_TRANSACTIONS', 'INSIDER_SENTIMENT', 'FILINGS', 'PEERS', 'COMPANY_NEWS') NOT NULL,
    `status` ENUM('PENDING', 'OK', 'EMPTY', 'PREMIUM', 'NOT_FOUND', 'RATE_LIMITED', 'ERROR', 'SKIPPED') NOT NULL DEFAULT 'PENDING',
    `field_count` INTEGER NULL,
    `fetched_at` DATETIME(3) NULL,
    `expires_at` DATETIME(3) NULL,
    `attempts` INTEGER NOT NULL DEFAULT 0,
    `last_error_code` VARCHAR(64) NULL,
    `last_error_at` DATETIME(3) NULL,
    `priority_boost` INTEGER NOT NULL DEFAULT 0,

    INDEX `data_coverage_dataset_expires_at_idx`(`dataset`, `expires_at`),
    INDEX `data_coverage_dataset_status_idx`(`dataset`, `status`),
    INDEX `data_coverage_status_idx`(`status`),
    UNIQUE INDEX `data_coverage_symbol_id_dataset_key`(`symbol_id`, `dataset`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `dataset_states` (
    `dataset` ENUM('CATALOG', 'GENERAL_NEWS', 'EARNINGS_CALENDAR', 'IPO_CALENDAR', 'MARKET_HOLIDAYS', 'MARKET_STATUS') NOT NULL,
    `status` ENUM('PENDING', 'OK', 'EMPTY', 'PREMIUM', 'NOT_FOUND', 'RATE_LIMITED', 'ERROR', 'SKIPPED') NOT NULL DEFAULT 'PENDING',
    `item_count` INTEGER NULL,
    `fetched_at` DATETIME(3) NULL,
    `expires_at` DATETIME(3) NULL,
    `last_error_code` VARCHAR(64) NULL,
    `last_error_at` DATETIME(3) NULL,
    `cursor` JSON NULL,

    PRIMARY KEY (`dataset`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `quota_windows` (
    `window_start` DATETIME(3) NOT NULL,
    `limit_per_minute` INTEGER NOT NULL,
    `used` INTEGER NOT NULL DEFAULT 0,
    `agent_used` INTEGER NOT NULL DEFAULT 0,
    `interactive_used` INTEGER NOT NULL DEFAULT 0,
    `sync_used` INTEGER NOT NULL DEFAULT 0,
    `rejected` INTEGER NOT NULL DEFAULT 0,
    `provider_remaining` INTEGER NULL,
    `provider_reset_at` DATETIME(3) NULL,
    `updated_at` DATETIME(3) NOT NULL,

    PRIMARY KEY (`window_start`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `api_calls` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `provider` VARCHAR(32) NOT NULL DEFAULT 'finnhub',
    `endpoint` VARCHAR(64) NOT NULL,
    `symbol` VARCHAR(64) NULL,
    `priority` ENUM('AGENT', 'INTERACTIVE', 'SYNC') NOT NULL,
    `http_status` INTEGER NULL,
    `ok` BOOLEAN NOT NULL,
    `error_code` VARCHAR(64) NULL,
    `duration_ms` INTEGER NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `api_calls_endpoint_created_at_idx`(`endpoint`, `created_at`),
    INDEX `api_calls_created_at_idx`(`created_at`),
    INDEX `api_calls_ok_created_at_idx`(`ok`, `created_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `sync_jobs` (
    `key` VARCHAR(64) NOT NULL,
    `status` ENUM('IDLE', 'RUNNING', 'PAUSED', 'DONE', 'FAILED') NOT NULL DEFAULT 'IDLE',
    `cursor_symbol_id` INTEGER NULL,
    `processed` INTEGER NOT NULL DEFAULT 0,
    `total` INTEGER NOT NULL DEFAULT 0,
    `succeeded` INTEGER NOT NULL DEFAULT 0,
    `failed` INTEGER NOT NULL DEFAULT 0,
    `skipped` INTEGER NOT NULL DEFAULT 0,
    `started_at` DATETIME(3) NULL,
    `finished_at` DATETIME(3) NULL,
    `last_run_at` DATETIME(3) NULL,
    `last_error_code` VARCHAR(64) NULL,
    `meta` JSON NULL,
    `updated_at` DATETIME(3) NOT NULL,

    PRIMARY KEY (`key`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `service_control` (
    `id` INTEGER NOT NULL DEFAULT 1,
    `sync_enabled` BOOLEAN NOT NULL DEFAULT true,
    `sync_paused_until` DATETIME(3) NULL,
    `note` VARCHAR(255) NULL,
    `updated_at` DATETIME(3) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `symbols` ADD CONSTRAINT `symbols_mic_fkey` FOREIGN KEY (`mic`) REFERENCES `exchanges`(`mic`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `symbol_peers` ADD CONSTRAINT `symbol_peers_symbol_id_fkey` FOREIGN KEY (`symbol_id`) REFERENCES `symbols`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `company_profiles` ADD CONSTRAINT `company_profiles_symbol_id_fkey` FOREIGN KEY (`symbol_id`) REFERENCES `symbols`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fundamentals` ADD CONSTRAINT `fundamentals_symbol_id_fkey` FOREIGN KEY (`symbol_id`) REFERENCES `symbols`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `latest_quotes` ADD CONSTRAINT `latest_quotes_symbol_id_fkey` FOREIGN KEY (`symbol_id`) REFERENCES `symbols`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `daily_closes` ADD CONSTRAINT `daily_closes_symbol_id_fkey` FOREIGN KEY (`symbol_id`) REFERENCES `symbols`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `recommendation_trends` ADD CONSTRAINT `recommendation_trends_symbol_id_fkey` FOREIGN KEY (`symbol_id`) REFERENCES `symbols`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `recommendation_summaries` ADD CONSTRAINT `recommendation_summaries_symbol_id_fkey` FOREIGN KEY (`symbol_id`) REFERENCES `symbols`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `earnings_surprises` ADD CONSTRAINT `earnings_surprises_symbol_id_fkey` FOREIGN KEY (`symbol_id`) REFERENCES `symbols`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `earnings_summaries` ADD CONSTRAINT `earnings_summaries_symbol_id_fkey` FOREIGN KEY (`symbol_id`) REFERENCES `symbols`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `insider_transactions` ADD CONSTRAINT `insider_transactions_symbol_id_fkey` FOREIGN KEY (`symbol_id`) REFERENCES `symbols`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `insider_sentiments` ADD CONSTRAINT `insider_sentiments_symbol_id_fkey` FOREIGN KEY (`symbol_id`) REFERENCES `symbols`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `insider_summaries` ADD CONSTRAINT `insider_summaries_symbol_id_fkey` FOREIGN KEY (`symbol_id`) REFERENCES `symbols`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `sec_filings` ADD CONSTRAINT `sec_filings_symbol_id_fkey` FOREIGN KEY (`symbol_id`) REFERENCES `symbols`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `news_links` ADD CONSTRAINT `news_links_article_id_fkey` FOREIGN KEY (`article_id`) REFERENCES `news_articles`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `news_links` ADD CONSTRAINT `news_links_symbol_id_fkey` FOREIGN KEY (`symbol_id`) REFERENCES `symbols`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `earnings_events` ADD CONSTRAINT `earnings_events_symbol_id_fkey` FOREIGN KEY (`symbol_id`) REFERENCES `symbols`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `data_coverage` ADD CONSTRAINT `data_coverage_symbol_id_fkey` FOREIGN KEY (`symbol_id`) REFERENCES `symbols`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

