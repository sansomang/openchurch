-- V3: Remove editor library name from the initial board welcome notice

UPDATE admin_board_post
SET title = 'OpenChurch 관리자 게시판 운영 안내',
    content_markdown = E'관리자 게시판 이용 안내\n\nOpenChurch 관리자 게시판은 제목, 목록, 체크리스트, 표, 링크, 코드블록 편집을 지원합니다.\n\n주요 활용 범위\n- 교회 AI 계정(Anthropic · OpenAI) 운영 공지 및 월별 연장 마감 안내\n- 주간·월간 정기 배포 및 승인 이력 기록\n- 사역팀 내부 운영 매뉴얼 및 릴리스 노트 정리\n\n보안 유의사항: 성도 개인정보, 연락처, 입금 계좌 비밀번호 등 운영 비밀은 게시글에 기재하지 마세요.',
    content_html = '<h2>관리자 게시판 이용 안내</h2><p>OpenChurch 관리자 게시판은 제목, 목록, 체크리스트, 표, 링크, 코드블록 편집을 지원합니다.</p><h3>주요 활용 범위</h3><ul><li><p>교회 AI 계정(Anthropic · OpenAI) 운영 공지 및 월별 연장 마감 안내</p></li><li><p>주간·월간 정기 배포 및 승인 이력 기록</p></li><li><p>사역팀 내부 운영 매뉴얼 및 릴리스 노트 정리</p></li></ul><blockquote><p><strong>보안 유의사항</strong>: 성도 개인정보, 연락처, 입금 계좌 비밀번호 등 운영 비밀은 게시글에 기재하지 마세요.</p></blockquote>',
    updated_at = NOW()
WHERE admin_board_post_id = 1
  AND title LIKE '%Tiptap%';
