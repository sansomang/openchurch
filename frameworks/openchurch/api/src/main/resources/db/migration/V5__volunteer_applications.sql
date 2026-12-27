-- OpenChurch v0.02 (Flyway schema V5): Volunteer Applications & Role Selections

CREATE TABLE volunteer_application (
    volunteer_application_id BIGSERIAL PRIMARY KEY,
    application_code         VARCHAR(32)  NOT NULL UNIQUE,
    applicant_name           VARCHAR(80)  NOT NULL,
    applicant_contact        VARCHAR(120) NOT NULL,
    affiliation              VARCHAR(120),
    availability             VARCHAR(120),
    experience_memo          TEXT,
    portfolio_url            VARCHAR(300),
    application_status       VARCHAR(20)  NOT NULL DEFAULT 'PENDING'
                             CHECK (application_status IN ('PENDING', 'REVIEWING', 'APPROVED', 'REJECTED', 'CANCELLED')),
    admin_memo               TEXT,
    approved_at              TIMESTAMPTZ,
    approved_by_admin_id     BIGINT       REFERENCES admin_user (admin_user_id) ON DELETE SET NULL,
    created_at               TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at               TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE volunteer_application IS 'OpenChurch 동역자 참여 지원 신청 헤더';
COMMENT ON COLUMN volunteer_application.application_code IS '지원 식별 번호 (예: VOL-202612-0001)';
COMMENT ON COLUMN volunteer_application.application_status IS '지원 처리 상태 (PENDING/REVIEWING/APPROVED/REJECTED/CANCELLED)';

CREATE INDEX idx_volunteer_application_created_at
    ON volunteer_application (created_at DESC);

CREATE INDEX idx_volunteer_application_status
    ON volunteer_application (application_status, created_at DESC);

CREATE TABLE volunteer_application_role (
    volunteer_application_role_id BIGSERIAL PRIMARY KEY,
    volunteer_application_id      BIGINT      NOT NULL
                                  REFERENCES volunteer_application (volunteer_application_id) ON DELETE CASCADE,
    role_code                     VARCHAR(20) NOT NULL,
    created_at                    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_volunteer_app_role UNIQUE (volunteer_application_id, role_code)
);

COMMENT ON TABLE volunteer_application_role IS '동역자 지원 희망 역할 목록 (복수 선택 가능)';

CREATE INDEX idx_volunteer_application_role_code
    ON volunteer_application_role (role_code);

GRANT SELECT, INSERT, UPDATE, DELETE ON volunteer_application, volunteer_application_role TO openchurch_app;
GRANT USAGE, SELECT ON SEQUENCE volunteer_application_volunteer_application_id_seq,
                                volunteer_application_role_volunteer_application_role_id_seq TO openchurch_app;
