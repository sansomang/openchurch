-- OpenChurch v0.02 (Flyway schema V6): Add applicant_note to ai_account_application
ALTER TABLE ai_account_application
    ADD COLUMN applicant_note TEXT;

COMMENT ON COLUMN ai_account_application.applicant_note
    IS '신청자 남기는 말 (선택 입력, 보호자 정보·전달 사항 등)';
