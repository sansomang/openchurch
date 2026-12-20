-- V2: Admin Board Posts (Tiptap rich-text editor storage)

CREATE TABLE admin_board_post (
    admin_board_post_id BIGSERIAL PRIMARY KEY,
    category_code       VARCHAR(30)  NOT NULL DEFAULT 'NOTICE'
                        CHECK (category_code IN ('NOTICE', 'GUIDE', 'OPERATIONS', 'RELEASE')),
    title               VARCHAR(200) NOT NULL,
    content_markdown    TEXT         NOT NULL,
    content_html        TEXT         NOT NULL,
    is_pinned           BOOLEAN      NOT NULL DEFAULT FALSE,
    is_published        BOOLEAN      NOT NULL DEFAULT TRUE,
    author_admin_id     BIGINT       REFERENCES admin_user (admin_user_id) ON DELETE SET NULL,
    author_name         VARCHAR(80)  NOT NULL,
    created_at          TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE admin_board_post IS 'OpenChurch 관리자 게시판 (Tiptap 리치 텍스트 에디터 작성)';
COMMENT ON COLUMN admin_board_post.category_code IS '카테고리 (NOTICE/GUIDE/OPERATIONS/RELEASE)';
COMMENT ON COLUMN admin_board_post.content_markdown IS '검색 및 요약용 평문/마크다운 본문';
COMMENT ON COLUMN admin_board_post.content_html IS 'Tiptap 에디터 HTML 본문';

CREATE INDEX idx_admin_board_post_list
    ON admin_board_post (is_pinned DESC, created_at DESC);

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE admin_board_post TO openchurch_app;
GRANT USAGE, SELECT ON SEQUENCE admin_board_post_admin_board_post_id_seq TO openchurch_app;

INSERT INTO admin_board_post (
    category_code, title, content_markdown, content_html, is_pinned, is_published, author_name
) VALUES (
    'NOTICE',
    'OpenChurch 관리자 게시판(Tiptap) 운영 안내',
    E'관리자 게시판 이용 안내\n\nOpenChurch 관리자 게시판은 Tiptap 리치 텍스트 에디터 기반으로 제목, 목록, 체크리스트, 표, 링크, 코드블록 편집을 지원합니다.\n\n주요 활용 범위\n- 교회 AI 계정(Anthropic · OpenAI) 운영 공지 및 월별 연장 마감 안내\n- 주간·월간 정기 배포 및 승인 이력 기록\n- 사역팀 내부 운영 매뉴얼 및 릴리스 노트 정리\n\n보안 유의사항: 성도 개인정보, 연락처, 입금 계좌 비밀번호 등 운영 비밀은 게시글에 기재하지 마세요.',
    '<h2>관리자 게시판 이용 안내</h2><p>OpenChurch 관리자 게시판은 <strong>Tiptap</strong> 리치 텍스트 에디터 기반으로 제목, 목록, 체크리스트, 표, 링크, 코드블록 편집을 지원합니다.</p><h3>주요 활용 범위</h3><ul><li><p>교회 AI 계정(Anthropic · OpenAI) 운영 공지 및 월별 연장 마감 안내</p></li><li><p>주간·월간 정기 배포 및 승인 이력 기록</p></li><li><p>사역팀 내부 운영 매뉴얼 및 릴리스 노트 정리</p></li></ul><blockquote><p><strong>보안 유의사항</strong>: 성도 개인정보, 연락처, 입금 계좌 비밀번호 등 운영 비밀은 게시글에 기재하지 마세요.</p></blockquote>',
    TRUE,
    TRUE,
    '산소망교회 관리자'
);
