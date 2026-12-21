-- OpenChurch v0.02 (Flyway schema V7): Atomic monthly application code sequence table

CREATE TABLE application_code_sequence (
    code_prefix VARCHAR(16) NOT NULL,
    year_month  CHAR(6)     NOT NULL CHECK (year_month ~ '^[0-9]{6}$'),
    last_seq    BIGINT      NOT NULL DEFAULT 0 CHECK (last_seq >= 0),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (code_prefix, year_month)
);

COMMENT ON TABLE application_code_sequence IS '월별 신청 번호(VOL/AI) 원자적 순번 할당 테이블';

-- Seed from any existing applications so future codes never collide with pre-existing rows
INSERT INTO application_code_sequence (code_prefix, year_month, last_seq)
SELECT 'VOL',
       SUBSTRING(application_code FROM '^VOL-([0-9]{6})-[0-9]+$'),
       MAX(CAST(SUBSTRING(application_code FROM '^VOL-[0-9]{6}-([0-9]+)$') AS BIGINT))
FROM volunteer_application
WHERE application_code ~ '^VOL-[0-9]{6}-[0-9]+$'
GROUP BY SUBSTRING(application_code FROM '^VOL-([0-9]{6})-[0-9]+$')
ON CONFLICT (code_prefix, year_month) DO NOTHING;

INSERT INTO application_code_sequence (code_prefix, year_month, last_seq)
SELECT 'AI',
       SUBSTRING(application_code FROM '^AI-([0-9]{6})-[0-9]+$'),
       MAX(CAST(SUBSTRING(application_code FROM '^AI-[0-9]{6}-([0-9]+)$') AS BIGINT))
FROM ai_account_application
WHERE application_code ~ '^AI-[0-9]{6}-[0-9]+$'
GROUP BY SUBSTRING(application_code FROM '^AI-([0-9]{6})-[0-9]+$')
ON CONFLICT (code_prefix, year_month) DO NOTHING;

GRANT SELECT, INSERT, UPDATE, DELETE ON application_code_sequence TO openchurch_app;
