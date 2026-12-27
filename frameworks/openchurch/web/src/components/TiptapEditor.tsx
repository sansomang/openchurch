import React, { forwardRef, useImperativeHandle } from "react";
import { EditorContent, useEditor } from "@tiptap/react";
import { createTiptapExtensions } from "./tiptapExtensions";

export interface TiptapEditorHandle {
  getHTML: () => string;
  getText: () => string;
  isEmpty: () => boolean;
}

interface TiptapEditorProps {
  initialContent?: string;
  placeholder?: string;
}

export const TiptapEditor = forwardRef<TiptapEditorHandle, TiptapEditorProps>(
  function TiptapEditor(
    {
      initialContent = "",
      placeholder = "게시글 내용을 입력해 주세요. (제목, 목록, 체크리스트, 표, 링크, 코드블록을 지원합니다)",
    },
    ref
  ) {
    const editor = useEditor({
      extensions: createTiptapExtensions(placeholder),
      content: initialContent,
      editorProps: {
        attributes: {
          class: "tiptap-prose",
        },
      },
    });

    useImperativeHandle(
      ref,
      () => ({
        getHTML: () => editor?.getHTML() ?? "",
        getText: () => editor?.getText({ blockSeparator: "\n" }).trim() ?? "",
        isEmpty: () => {
          if (!editor) return true;
          return editor.getText().trim().length === 0;
        },
      }),
      [editor]
    );

    const handleSetLink = () => {
      if (!editor) return;
      const previousUrl = (editor.getAttributes("link").href as string | undefined) ?? "";
      const url = window.prompt("링크 URL을 입력해 주세요 (예: https://openchurch.sansomang.com)", previousUrl);
      if (url === null) return;
      const trimmed = url.trim();
      if (!trimmed) {
        editor.chain().focus().extendMarkRange("link").unsetLink().run();
        return;
      }
      if (!/^https?:\/\//i.test(trimmed) && !trimmed.startsWith("/")) {
        window.alert("https:// 또는 http://로 시작하는 올바른 주소를 입력해 주세요.");
        return;
      }
      editor.chain().focus().extendMarkRange("link").setLink({ href: trimmed }).run();
    };

    if (!editor) {
      return <div className="tiptap-shell" style={{ padding: "20px", color: "var(--ink-muted)" }}>에디터 초기화 중...</div>;
    }

    const inTable = editor.isActive("table");

    return (
      <div className="tiptap-shell">
        <div className="tiptap-toolbar" role="toolbar" aria-label="게시판 서식 도구 모음">
          <div className="tiptap-group">
            <button
              type="button"
              className="tiptap-btn"
              title="실행 취소"
              disabled={!editor.can().undo()}
              onClick={() => editor.chain().focus().undo().run()}
            >
              ↶
            </button>
            <button
              type="button"
              className="tiptap-btn"
              title="다시 실행"
              disabled={!editor.can().redo()}
              onClick={() => editor.chain().focus().redo().run()}
            >
              ↷
            </button>
          </div>

          <div className="tiptap-group">
            <button
              type="button"
              className={`tiptap-btn ${editor.isActive("paragraph") ? "active" : ""}`}
              onClick={() => editor.chain().focus().setParagraph().run()}
            >
              본문
            </button>
            <button
              type="button"
              className={`tiptap-btn ${editor.isActive("heading", { level: 2 }) ? "active" : ""}`}
              onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
            >
              H2
            </button>
            <button
              type="button"
              className={`tiptap-btn ${editor.isActive("heading", { level: 3 }) ? "active" : ""}`}
              onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}
            >
              H3
            </button>
          </div>

          <div className="tiptap-group">
            <button
              type="button"
              className={`tiptap-btn ${editor.isActive("bold") ? "active" : ""}`}
              title="굵게"
              onClick={() => editor.chain().focus().toggleBold().run()}
            >
              <strong>B</strong>
            </button>
            <button
              type="button"
              className={`tiptap-btn ${editor.isActive("italic") ? "active" : ""}`}
              title="기울임"
              onClick={() => editor.chain().focus().toggleItalic().run()}
            >
              <em>I</em>
            </button>
            <button
              type="button"
              className={`tiptap-btn ${editor.isActive("underline") ? "active" : ""}`}
              title="밑줄"
              onClick={() => editor.chain().focus().toggleUnderline().run()}
            >
              <u>U</u>
            </button>
            <button
              type="button"
              className={`tiptap-btn ${editor.isActive("strike") ? "active" : ""}`}
              title="취소선"
              onClick={() => editor.chain().focus().toggleStrike().run()}
            >
              <s>S</s>
            </button>
            <button
              type="button"
              className={`tiptap-btn ${editor.isActive("code") ? "active" : ""}`}
              title="인라인 코드"
              onClick={() => editor.chain().focus().toggleCode().run()}
            >
              {"</>"}
            </button>
          </div>

          <div className="tiptap-group">
            <button
              type="button"
              className={`tiptap-btn ${editor.isActive({ textAlign: "left" }) ? "active" : ""}`}
              title="왼쪽 정렬"
              onClick={() => editor.chain().focus().setTextAlign("left").run()}
            >
              좌
            </button>
            <button
              type="button"
              className={`tiptap-btn ${editor.isActive({ textAlign: "center" }) ? "active" : ""}`}
              title="가운데 정렬"
              onClick={() => editor.chain().focus().setTextAlign("center").run()}
            >
              중
            </button>
            <button
              type="button"
              className={`tiptap-btn ${editor.isActive({ textAlign: "right" }) ? "active" : ""}`}
              title="오른쪽 정렬"
              onClick={() => editor.chain().focus().setTextAlign("right").run()}
            >
              우
            </button>
          </div>

          <div className="tiptap-group">
            <button
              type="button"
              className={`tiptap-btn ${editor.isActive("bulletList") ? "active" : ""}`}
              onClick={() => editor.chain().focus().toggleBulletList().run()}
            >
              • 목록
            </button>
            <button
              type="button"
              className={`tiptap-btn ${editor.isActive("orderedList") ? "active" : ""}`}
              onClick={() => editor.chain().focus().toggleOrderedList().run()}
            >
              1. 번호
            </button>
            <button
              type="button"
              className={`tiptap-btn ${editor.isActive("taskList") ? "active" : ""}`}
              onClick={() => editor.chain().focus().toggleTaskList().run()}
            >
              ☑ 체크
            </button>
            <button
              type="button"
              className={`tiptap-btn ${editor.isActive("blockquote") ? "active" : ""}`}
              onClick={() => editor.chain().focus().toggleBlockquote().run()}
            >
              인용
            </button>
            <button
              type="button"
              className={`tiptap-btn ${editor.isActive("codeBlock") ? "active" : ""}`}
              onClick={() => editor.chain().focus().toggleCodeBlock().run()}
            >
              코드블록
            </button>
            <button
              type="button"
              className="tiptap-btn"
              onClick={() => editor.chain().focus().setHorizontalRule().run()}
            >
              구분선
            </button>
          </div>

          <div className="tiptap-group">
            <button
              type="button"
              className={`tiptap-btn ${editor.isActive("link") ? "active" : ""}`}
              onClick={handleSetLink}
            >
              링크
            </button>
            <button
              type="button"
              className={`tiptap-btn ${inTable ? "active" : ""}`}
              onClick={() =>
                editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()
              }
            >
              표 삽입
            </button>
            {inTable && (
              <>
                <button
                  type="button"
                  className="tiptap-btn"
                  onClick={() => editor.chain().focus().addRowAfter().run()}
                >
                  +행
                </button>
                <button
                  type="button"
                  className="tiptap-btn"
                  onClick={() => editor.chain().focus().addColumnAfter().run()}
                >
                  +열
                </button>
                <button
                  type="button"
                  className="tiptap-btn danger"
                  onClick={() => editor.chain().focus().deleteTable().run()}
                >
                  표 삭제
                </button>
              </>
            )}
          </div>
        </div>

        <div className="tiptap-editor-body">
          <EditorContent editor={editor} />
        </div>
      </div>
    );
  }
);
