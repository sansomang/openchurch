import React, { useEffect } from "react";
import { EditorContent, useEditor } from "@tiptap/react";
import { createTiptapExtensions } from "./tiptapExtensions";

interface TiptapViewerProps {
  html: string;
}

export function TiptapViewer({ html }: TiptapViewerProps) {
  const editor = useEditor({
    editable: false,
    extensions: createTiptapExtensions(),
    content: html,
    editorProps: {
      attributes: {
        class: "tiptap-prose tiptap-readonly",
      },
    },
  });

  useEffect(() => {
    if (editor && editor.getHTML() !== html) {
      editor.commands.setContent(html, false);
    }
  }, [editor, html]);

  return (
    <div className="tiptap-viewer-shell">
      <EditorContent editor={editor} />
    </div>
  );
}
