package com.sansomang.openchurch.service;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.*;

@Service
public class AdminBoardService {
    private static final Set<String> VALID_CATEGORIES = Set.of("NOTICE", "GUIDE", "OPERATIONS", "RELEASE");

    private final JdbcClient jdbc;

    public AdminBoardService(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    public List<BoardPostSummary> listPosts(String category, String query) {
        String cat = trimToEmpty(category).toUpperCase(Locale.ROOT);
        if (!cat.isEmpty() && !"ALL".equals(cat) && !VALID_CATEGORIES.contains(cat)) {
            throw new IllegalArgumentException("올바르지 않은 게시판 카테고리입니다.");
        }
        String q = trimToEmpty(query).toLowerCase(Locale.ROOT);

        List<BoardPostDetail> all = jdbc.sql("""
                SELECT admin_board_post_id, category_code, title, content_markdown, content_html,
                       is_pinned, is_published, author_admin_id, author_name, created_at, updated_at
                FROM admin_board_post
                ORDER BY is_pinned DESC, created_at DESC, admin_board_post_id DESC
                """)
                .query(this::mapRow)
                .list();

        List<BoardPostSummary> result = new ArrayList<>();
        for (BoardPostDetail p : all) {
            if (!cat.isEmpty() && !"ALL".equals(cat) && !cat.equals(p.categoryCode())) {
                continue;
            }
            if (!q.isEmpty()) {
                String hay = (p.title() + " " + p.contentMarkdown() + " " + p.authorName()).toLowerCase(Locale.ROOT);
                if (!hay.contains(q)) {
                    continue;
                }
            }
            result.add(new BoardPostSummary(
                    p.id(), p.categoryCode(), p.title(), p.isPinned(), p.isPublished(),
                    p.authorName(), p.createdAt(), p.updatedAt()
            ));
        }
        return result;
    }

    public BoardPostDetail getPost(long id) {
        return jdbc.sql("""
                SELECT admin_board_post_id, category_code, title, content_markdown, content_html,
                       is_pinned, is_published, author_admin_id, author_name, created_at, updated_at
                FROM admin_board_post
                WHERE admin_board_post_id = :id
                """)
                .param("id", id)
                .query(this::mapRow)
                .optional()
                .orElseThrow(() -> new NoSuchElementException("게시글을 찾을 수 없습니다."));
    }

    @Transactional
    public BoardPostDetail createPost(AdminAuthService.AdminPrincipal author, SavePostCommand cmd) {
        ValidatedPost v = validate(cmd);
        Instant now = Instant.now();
        Long id = jdbc.sql("""
                INSERT INTO admin_board_post (
                    category_code, title, content_markdown, content_html,
                    is_pinned, is_published, author_admin_id, author_name,
                    created_at, updated_at
                ) VALUES (
                    :category, :title, :md, :html,
                    :pinned, :published, :authorId, :authorName,
                    :now, :now
                )
                RETURNING admin_board_post_id
                """)
                .param("category", v.categoryCode())
                .param("title", v.title())
                .param("md", v.contentMarkdown())
                .param("html", v.contentHtml())
                .param("pinned", v.isPinned())
                .param("published", v.isPublished())
                .param("authorId", author.id())
                .param("authorName", author.displayName())
                .param("now", Timestamp.from(now))
                .query(Long.class)
                .single();
        return getPost(id);
    }

    @Transactional
    public BoardPostDetail updatePost(long id, SavePostCommand cmd) {
        ValidatedPost v = validate(cmd);
        int updated = jdbc.sql("""
                UPDATE admin_board_post
                SET category_code = :category,
                    title = :title,
                    content_markdown = :md,
                    content_html = :html,
                    is_pinned = :pinned,
                    is_published = :published,
                    updated_at = NOW()
                WHERE admin_board_post_id = :id
                """)
                .param("category", v.categoryCode())
                .param("title", v.title())
                .param("md", v.contentMarkdown())
                .param("html", v.contentHtml())
                .param("pinned", v.isPinned())
                .param("published", v.isPublished())
                .param("id", id)
                .update();
        if (updated == 0) {
            throw new NoSuchElementException("게시글을 찾을 수 없습니다.");
        }
        return getPost(id);
    }

    @Transactional
    public void deletePost(long id) {
        int deleted = jdbc.sql("DELETE FROM admin_board_post WHERE admin_board_post_id = :id")
                .param("id", id)
                .update();
        if (deleted == 0) {
            throw new NoSuchElementException("게시글을 찾을 수 없습니다.");
        }
    }

    private BoardPostDetail mapRow(java.sql.ResultSet rs, int rowNum) throws java.sql.SQLException {
        Long authorId = rs.getObject("author_admin_id") == null ? null : rs.getLong("author_admin_id");
        return new BoardPostDetail(
                rs.getLong("admin_board_post_id"),
                rs.getString("category_code"),
                rs.getString("title"),
                rs.getString("content_markdown"),
                rs.getString("content_html"),
                rs.getBoolean("is_pinned"),
                rs.getBoolean("is_published"),
                authorId,
                rs.getString("author_name"),
                rs.getTimestamp("created_at").toInstant(),
                rs.getTimestamp("updated_at").toInstant()
        );
    }

    private ValidatedPost validate(SavePostCommand cmd) {
        if (cmd == null) {
            throw new IllegalArgumentException("게시글 정보가 비어 있습니다.");
        }
        String category = trimToEmpty(cmd.categoryCode()).toUpperCase(Locale.ROOT);
        if (category.isEmpty()) category = "NOTICE";
        if (!VALID_CATEGORIES.contains(category)) {
            throw new IllegalArgumentException("허용되지 않은 카테고리입니다: " + category);
        }
        String title = trimToEmpty(cmd.title());
        if (title.isEmpty() || title.length() > 200) {
            throw new IllegalArgumentException("제목은 1~200자 이내로 입력해 주세요.");
        }
        String md = cmd.contentMarkdown() == null ? "" : cmd.contentMarkdown().trim();
        String html = cmd.contentHtml() == null ? "" : cmd.contentHtml().trim();
        if (md.isEmpty() && html.isEmpty()) {
            throw new IllegalArgumentException("본문 내용을 입력해 주세요.");
        }
        if (md.isEmpty()) {
            md = html.replaceAll("<[^>]+>", " ").replaceAll("\\s+", " ").trim();
        }
        if (html.isEmpty()) {
            html = "<p>" + md + "</p>";
        }
        return new ValidatedPost(
                category,
                title,
                md,
                html,
                Boolean.TRUE.equals(cmd.isPinned()),
                cmd.isPublished() == null || cmd.isPublished()
        );
    }

    private static String trimToEmpty(String s) {
        return s == null ? "" : s.trim();
    }

    private record ValidatedPost(
            String categoryCode, String title, String contentMarkdown, String contentHtml,
            boolean isPinned, boolean isPublished
    ) {}

    public record SavePostCommand(
            String categoryCode,
            String title,
            String contentMarkdown,
            String contentHtml,
            Boolean isPinned,
            Boolean isPublished
    ) {}

    public record BoardPostSummary(
            long id, String categoryCode, String title, boolean isPinned, boolean isPublished,
            String authorName, Instant createdAt, Instant updatedAt
    ) {}

    public record BoardPostDetail(
            long id, String categoryCode, String title, String contentMarkdown, String contentHtml,
            boolean isPinned, boolean isPublished, Long authorAdminId, String authorName,
            Instant createdAt, Instant updatedAt
    ) {}
}
