import React, { useEffect, useRef, useState } from "react";
import {
  createAdminBoardPost,
  deleteAdminBoardPost,
  fetchAdminBoardPost,
  fetchAdminBoardPosts,
  updateAdminBoardPost,
  type BoardCategoryCode,
  type BoardPostDetail,
  type BoardPostSummary,
} from "../api";
import { TiptapEditor, type TiptapEditorHandle } from "./TiptapEditor";
import { TiptapViewer } from "./TiptapViewer";

interface AdminBoardPanelProps {
  onUnauthorized: () => void;
  onNotify: (msg: string) => void;
}

const CATEGORY_LABELS: Record<BoardCategoryCode, string> = {
  NOTICE: "공지사항",
  GUIDE: "이용안내",
  OPERATIONS: "운영기록",
  RELEASE: "릴리스노트",
};

function formatDateTimeKst(iso: string): string {
  try {
    return new Intl.DateTimeFormat("ko-KR", {
      timeZone: "Asia/Seoul",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function AdminBoardPanel({ onUnauthorized, onNotify }: AdminBoardPanelProps) {
  const [mode, setMode] = useState<"list" | "detail" | "edit">("list");
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [query, setQuery] = useState("");
  const [posts, setPosts] = useState<BoardPostSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [selectedPost, setSelectedPost] = useState<BoardPostDetail | null>(null);

  // Editor form state
  const [editingId, setEditingId] = useState<number | null>(null);
  const [formCategory, setFormCategory] = useState<BoardCategoryCode>("NOTICE");
  const [formTitle, setFormTitle] = useState("");
  const [formPinned, setFormPinned] = useState(false);
  const [formPublished, setFormPublished] = useState(true);
  const [editorInitialHtml, setEditorInitialHtml] = useState("");
  const [editorKey, setEditorKey] = useState(0);
  const [saving, setSaving] = useState(false);
  const editorRef = useRef<TiptapEditorHandle | null>(null);

  const handleError = (err: unknown, fallback: string) => {
    const msg = err instanceof Error ? err.message : fallback;
    setError(msg);
    if (msg.includes("로그인")) {
      onUnauthorized();
    }
  };

  const loadPosts = async (cat = categoryFilter, q = query) => {
    setLoading(true);
    setError(null);
    try {
      const list = await fetchAdminBoardPosts(cat, q);
      setPosts(list);
    } catch (err) {
      handleError(err, "게시글 목록을 불러오지 못했습니다.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadPosts(categoryFilter, query);
  }, [categoryFilter]);

  const openDetail = async (id: number) => {
    setLoading(true);
    setError(null);
    try {
      const detail = await fetchAdminBoardPost(id);
      setSelectedPost(detail);
      setMode("detail");
    } catch (err) {
      handleError(err, "게시글을 불러오지 못했습니다.");
    } finally {
      setLoading(false);
    }
  };

  const openCreate = () => {
    setError(null);
    setEditingId(null);
    setFormCategory("NOTICE");
    setFormTitle("");
    setFormPinned(false);
    setFormPublished(true);
    setEditorInitialHtml("");
    setEditorKey((k) => k + 1);
    setMode("edit");
  };

  const openEdit = (post: BoardPostDetail) => {
    setError(null);
    setEditingId(post.id);
    setFormCategory(post.categoryCode);
    setFormTitle(post.title);
    setFormPinned(post.isPinned);
    setFormPublished(post.isPublished);
    setEditorInitialHtml(post.contentHtml || post.contentMarkdown);
    setEditorKey((k) => k + 1);
    setMode("edit");
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const html = editorRef.current?.getHTML().trim() ?? "";
    const text = editorRef.current?.getText().trim() ?? "";

    if (!formTitle.trim()) {
      setError("제목을 입력해 주세요.");
      return;
    }
    if (!text || editorRef.current?.isEmpty()) {
      setError("본문 내용을 입력해 주세요.");
      return;
    }

    setSaving(true);
    try {
      const payload = {
        categoryCode: formCategory,
        title: formTitle.trim(),
        contentMarkdown: text,
        contentHtml: html,
        isPinned: formPinned,
        isPublished: formPublished,
      };
      const saved = editingId
        ? await updateAdminBoardPost(editingId, payload)
        : await createAdminBoardPost(payload);
      setSelectedPost(saved);
      setMode("detail");
      onNotify(editingId ? "게시글이 수정되었습니다." : "새 게시글이 등록되었습니다.");
      await loadPosts(categoryFilter, query);
    } catch (err) {
      handleError(err, "게시글 저장에 실패했습니다.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (post: BoardPostDetail) => {
    if (!window.confirm(`"${post.title}" 게시글을 삭제하시겠습니까?`)) return;
    setError(null);
    try {
      await deleteAdminBoardPost(post.id);
      setSelectedPost(null);
      setMode("list");
      onNotify("게시글이 삭제되었습니다.");
      await loadPosts(categoryFilter, query);
    } catch (err) {
      handleError(err, "게시글 삭제에 실패했습니다.");
    }
  };

  return (
    <div>
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          justifyContent: "space-between",
          alignItems: "center",
          gap: "12px",
          marginBottom: "20px",
        }}
      >
        <div>
          <h1 style={{ margin: "0 0 4px", fontSize: "24px", color: "var(--ink)" }}>
            관리자 게시판
          </h1>
          <p style={{ margin: 0, fontSize: "14px", color: "var(--ink-muted)" }}>
            공지사항·운영기록·이용안내를 작성하고 관리합니다.
          </p>
        </div>

        <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
          {mode !== "list" && (
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => {
                setMode("list");
                setError(null);
              }}
            >
              ← 목록으로
            </button>
          )}
          {mode === "list" && (
            <>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => void loadPosts(categoryFilter, query)}
              >
                새로고침
              </button>
              <button type="button" className="btn btn-primary btn-sm" onClick={openCreate}>
                + 새 글 작성
              </button>
            </>
          )}
        </div>
      </div>

      {error && (
        <div className="ai-submit-error" role="alert" style={{ marginBottom: "16px" }}>
          {error}
        </div>
      )}

      {/* LIST MODE */}
      {mode === "list" && (
        <div className="admin-table-card">
          <div className="admin-toolbar">
            <div className="filter-pills">
              {[
                { key: "ALL", label: "전체" },
                { key: "NOTICE", label: "공지사항" },
                { key: "GUIDE", label: "이용안내" },
                { key: "OPERATIONS", label: "운영기록" },
                { key: "RELEASE", label: "릴리스노트" },
              ].map((c) => (
                <button
                  key={c.key}
                  type="button"
                  className={`pill ${categoryFilter === c.key ? "active" : ""}`}
                  onClick={() => setCategoryFilter(c.key)}
                >
                  {c.label}
                </button>
              ))}
            </div>

            <form
              style={{ display: "flex", gap: "8px" }}
              onSubmit={(e) => {
                e.preventDefault();
                void loadPosts(categoryFilter, query);
              }}
            >
              <input
                type="search"
                className="search-input"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="제목·내용·작성자 검색"
              />
              <button type="submit" className="btn btn-outline btn-sm">
                검색
              </button>
            </form>
          </div>

          <div className="ai-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th style={{ width: "70px" }}>번호</th>
                  <th style={{ width: "110px" }}>카테고리</th>
                  <th>제목</th>
                  <th style={{ width: "110px" }}>상태</th>
                  <th style={{ width: "140px" }}>작성자</th>
                  <th style={{ width: "165px" }}>수정일시</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={6} className="ai-empty-row">
                      게시글을 불러오는 중입니다...
                    </td>
                  </tr>
                ) : posts.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="ai-empty-row">
                      등록된 게시글이 없습니다. 우측 상단 ‘+ 새 글 작성’ 버튼으로 첫 글을 작성해
                      보세요.
                    </td>
                  </tr>
                ) : (
                  posts.map((p) => (
                    <tr
                      key={p.id}
                      className="board-click-row"
                      onClick={() => void openDetail(p.id)}
                    >
                      <td style={{ fontFamily: "monospace", color: "var(--ink-muted)" }}>
                        #{p.id}
                      </td>
                      <td>
                        <span className={`board-cat cat-${p.categoryCode}`}>
                          {CATEGORY_LABELS[p.categoryCode]}
                        </span>
                      </td>
                      <td>
                        <div className="board-title-cell">
                          {p.isPinned && <span className="board-pin-tag">고정</span>}
                          <strong>{p.title}</strong>
                        </div>
                      </td>
                      <td>
                        <span
                          className={`status-badge ${p.isPublished ? "st-ISSUED" : "st-PENDING"}`}
                        >
                          {p.isPublished ? "공개" : "비공개"}
                        </span>
                      </td>
                      <td>{p.authorName}</td>
                      <td style={{ fontSize: "12.2px", color: "var(--ink-muted)" }}>
                        {formatDateTimeKst(p.updatedAt)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* DETAIL MODE (Tiptap Viewer) */}
      {mode === "detail" && selectedPost && (
        <div className="admin-table-card">
          <div className="board-detail-head">
            <div>
              <div style={{ display: "flex", gap: "8px", alignItems: "center", marginBottom: "8px" }}>
                <span className={`board-cat cat-${selectedPost.categoryCode}`}>
                  {CATEGORY_LABELS[selectedPost.categoryCode]}
                </span>
                {selectedPost.isPinned && <span className="board-pin-tag">상단 고정</span>}
                <span
                  className={`status-badge ${
                    selectedPost.isPublished ? "st-ISSUED" : "st-PENDING"
                  }`}
                >
                  {selectedPost.isPublished ? "공개" : "비공개"}
                </span>
              </div>
              <h2 style={{ margin: "0 0 6px", fontSize: "22px", color: "var(--ink)" }}>
                {selectedPost.title}
              </h2>
              <div style={{ fontSize: "12.8px", color: "var(--ink-muted)" }}>
                작성자: {selectedPost.authorName} · 작성: {formatDateTimeKst(selectedPost.createdAt)}{" "}
                · 수정: {formatDateTimeKst(selectedPost.updatedAt)}
              </div>
            </div>

            <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => openEdit(selectedPost)}
              >
                수정
              </button>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                style={{ color: "var(--danger)", borderColor: "#f0c2c0" }}
                onClick={() => void handleDelete(selectedPost)}
              >
                삭제
              </button>
            </div>
          </div>

          <div className="board-viewer-wrap">
            <TiptapViewer html={selectedPost.contentHtml || selectedPost.contentMarkdown} />
          </div>
        </div>
      )}

      {/* CREATE / EDIT MODE (Tiptap Editor) */}
      {mode === "edit" && (
        <div className="admin-table-card">
          <form onSubmit={handleSave}>
            <div className="board-form-row">
              <div className="admin-field" style={{ marginBottom: 0 }}>
                <label htmlFor="boardCategory">카테고리</label>
                <select
                  id="boardCategory"
                  value={formCategory}
                  onChange={(e) => setFormCategory(e.target.value as BoardCategoryCode)}
                  className="board-select"
                >
                  <option value="NOTICE">공지사항</option>
                  <option value="GUIDE">이용안내</option>
                  <option value="OPERATIONS">운영기록</option>
                  <option value="RELEASE">릴리스노트</option>
                </select>
              </div>
              <div className="admin-field" style={{ marginBottom: 0 }}>
                <label htmlFor="boardTitle">제목 *</label>
                <input
                  id="boardTitle"
                  type="text"
                  required
                  maxLength={200}
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  placeholder="게시글 제목을 입력해 주세요"
                />
              </div>
            </div>

            <div className="board-flags-row">
              <label className="board-flag-check">
                <input
                  type="checkbox"
                  checked={formPinned}
                  onChange={(e) => setFormPinned(e.target.checked)}
                />
                <span>목록 상단 고정</span>
              </label>
              <label className="board-flag-check">
                <input
                  type="checkbox"
                  checked={formPublished}
                  onChange={(e) => setFormPublished(e.target.checked)}
                />
                <span>게시글 공개</span>
              </label>
              <span style={{ fontSize: "12px", color: "var(--ink-muted)", marginLeft: "auto" }}>
                마크다운 단축키(`##`, `-`, `**`, ```)도 지원합니다.
              </span>
            </div>

            <div className="board-editor-wrap">
              <TiptapEditor
                key={editorKey}
                ref={editorRef}
                initialContent={editorInitialHtml}
              />
            </div>

            <div className="board-form-actions">
              <button
                type="button"
                className="btn btn-outline"
                onClick={() => {
                  setMode(selectedPost && editingId ? "detail" : "list");
                  setError(null);
                }}
              >
                취소
              </button>
              <button type="submit" className="btn btn-primary" disabled={saving}>
                {saving ? "저장 중..." : editingId ? "수정 저장" : "게시글 등록"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
