-- OpenChurch v1.2 snake_case data standard (§4.3)
-- V1: Church AI Account Applications & Admin Authentication tables

CREATE TABLE ai_account_application (
    ai_account_application_id BIGSERIAL PRIMARY KEY,
    application_code          VARCHAR(32)    NOT NULL UNIQUE,
    applicant_name            VARCHAR(80)    NOT NULL,
    applicant_phone           VARCHAR(40)    NOT NULL,
    start_month               CHAR(7)        NOT NULL CHECK (start_month ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
    fx_rate_krw               NUMERIC(10, 2) NOT NULL CHECK (fx_rate_krw > 0),
    fx_source                 VARCHAR(120)   NOT NULL,
    fx_is_live                BOOLEAN        NOT NULL DEFAULT TRUE,
    fx_fetched_at             TIMESTAMPTZ    NOT NULL,
    total_usd                 NUMERIC(10, 2) NOT NULL CHECK (total_usd > 0),
    total_krw                 INTEGER        NOT NULL CHECK (total_krw > 0),
    application_status        VARCHAR(20)    NOT NULL DEFAULT 'PENDING'
                              CHECK (application_status IN ('PENDING', 'APPROVED', 'PAID', 'ISSUED', 'CANCELLED')),
    admin_memo                TEXT,
    created_at                TIMESTAMPTZ    NOT NULL DEFAULT NOW(),
    updated_at                TIMESTAMPTZ    NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE ai_account_application IS '산소망교회 AI 계정 비영리 단체 할인 신청 헤더';
COMMENT ON COLUMN ai_account_application.application_code IS '신청 식별 번호 (예: AI-202612-0001)';
COMMENT ON COLUMN ai_account_application.start_month IS '사용 시작월 (YYYY-MM, 신청 시점 현재월 이상)';
COMMENT ON COLUMN ai_account_application.fx_rate_krw IS '신청 시점 적용 USD/KRW 환율';
COMMENT ON COLUMN ai_account_application.application_status IS '신청 처리 상태 (PENDING/APPROVED/PAID/ISSUED/CANCELLED)';

CREATE INDEX idx_ai_account_application_created_at
    ON ai_account_application (created_at DESC);

CREATE INDEX idx_ai_account_application_status
    ON ai_account_application (application_status, created_at DESC);

CREATE TABLE ai_account_application_item (
    ai_account_application_item_id BIGSERIAL PRIMARY KEY,
    ai_account_application_id      BIGINT         NOT NULL
                                   REFERENCES ai_account_application (ai_account_application_id) ON DELETE CASCADE,
    vendor_code                    VARCHAR(20)    NOT NULL CHECK (vendor_code IN ('ANTHROPIC', 'OPENAI')),
    vendor_name                    VARCHAR(60)    NOT NULL,
    product_name                   VARCHAR(80)    NOT NULL,
    plan_name                      VARCHAR(120)   NOT NULL,
    billing_cycle                  VARCHAR(16)    NOT NULL CHECK (billing_cycle IN ('MONTHLY', 'YEARLY')),
    unit_usd                       NUMERIC(10, 2) NOT NULL CHECK (unit_usd > 0),
    amount_krw                     INTEGER        NOT NULL CHECK (amount_krw > 0),
    usage_start_date               DATE           NOT NULL,
    usage_end_date                 DATE           NOT NULL,
    created_at                     TIMESTAMPTZ    NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_ai_application_vendor UNIQUE (ai_account_application_id, vendor_code),
    CONSTRAINT chk_ai_usage_dates CHECK (usage_end_date >= usage_start_date)
);

COMMENT ON TABLE ai_account_application_item IS '교회 AI 계정 신청 벤더별 상세 항목 (벤더사당 월간 또는 연간 1건)';

CREATE INDEX idx_ai_account_application_item_parent
    ON ai_account_application_item (ai_account_application_id);

CREATE TABLE admin_user (
    admin_user_id BIGSERIAL PRIMARY KEY,
    username      VARCHAR(50)  NOT NULL UNIQUE,
    password_hash VARCHAR(120) NOT NULL,
    display_name  VARCHAR(80)  NOT NULL,
    role_code     VARCHAR(30)  NOT NULL DEFAULT 'ADMIN',
    is_active     BOOLEAN      NOT NULL DEFAULT TRUE,
    created_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE admin_user IS 'OpenChurch 포털 관리자 계정';

CREATE TABLE admin_session (
    admin_session_id   BIGSERIAL PRIMARY KEY,
    session_token_hash CHAR(64)    NOT NULL UNIQUE,
    admin_user_id      BIGINT      NOT NULL REFERENCES admin_user (admin_user_id) ON DELETE CASCADE,
    expires_at         TIMESTAMPTZ NOT NULL,
    created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE admin_session IS 'OpenChurch 관리자 로그인 세션 (HttpOnly 쿠키 토큰 SHA-256 해시)';

CREATE INDEX idx_admin_session_expires_at
    ON admin_session (expires_at);

GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO openchurch_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO openchurch_app;
