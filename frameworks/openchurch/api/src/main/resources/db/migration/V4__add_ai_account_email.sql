-- V4: Add AI account email column to ai_account_application
ALTER TABLE ai_account_application
    ADD COLUMN ai_account_email VARCHAR(255) NOT NULL DEFAULT '';

COMMENT ON COLUMN ai_account_application.ai_account_email
    IS 'AI 서비스 초대·사용 이메일 계정 (xxx@sansomang.com, 포탈메일 가능)';
