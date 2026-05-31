import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Placeholder from '@tiptap/extension-placeholder';
import { Mark } from '@tiptap/core';
import { useEffect, useState, useCallback } from 'react';

// Custom mark for foreshadowing highlights
const ForeshadowMark = Mark.create({
  name: 'foreshadow',
  priority: 1000,
  addAttributes() {
    return { id: { default: null }, foreshadowingId: { default: null } };
  },
  parseHTML() {
    return [{ tag: 'span[data-foreshadow]' }];
  },
  renderHTML({ HTMLAttributes }) {
    return ['span', { 'data-foreshadow': '', class: 'foreshadow-mark', ...HTMLAttributes }, 0];
  },
});

interface Props {
  content: string;
  onChange: (html: string) => void;
  projectId?: string;
  activeChapterId?: string | null;
  editable?: boolean;
  onMarkForeshadow?: (data: { title: string; description?: string; selectedText: string; chapterId: string }) => void;
}

export default function TipTapEditor({ content, onChange, projectId, activeChapterId, editable = true, onMarkForeshadow }: Props) {
  const [showFloating, setShowFloating] = useState(false);
  const [floatPos, setFloatPos] = useState({ x: 0, y: 0 });
  const [selectedText, setSelectedText] = useState('');

  const editor = useEditor({
    extensions: [
      StarterKit,
      Placeholder.configure({ placeholder: '开始写作...' }),
      ForeshadowMark,
    ],
    content,
    onUpdate: ({ editor }) => {
      onChange(editor.getHTML());
    },
    editorProps: {
      attributes: {
        class: 'prose prose-lg max-w-none focus:outline-none min-h-[500px] px-8 py-6',
      },
    },
  });

  // Handle text selection for foreshadowing
  const handleMouseUp = useCallback(() => {
    if (!editor) return;
    const { from, to, empty } = editor.state.selection;
    if (empty || from === to) {
      setShowFloating(false);
      return;
    }
    const text = editor.state.doc.textBetween(from, to);
    if (!text.trim()) { setShowFloating(false); return; }

    // Calculate position
    const coords = editor.view.coordsAtPos(to);
    setFloatPos({ x: coords.left, y: coords.top - 10 });
    setSelectedText(text);
    setShowFloating(true);
  }, [editor]);

  // Handle click outside to hide floating menu
  const handleClick = useCallback(() => {
    // Don't hide immediately, let click events propagate
  }, []);

  useEffect(() => {
    if (!editor) return;
    const el = editor.view.dom;
    el.addEventListener('mouseup', handleMouseUp);
    el.addEventListener('click', handleClick);
    return () => {
      el.removeEventListener('mouseup', handleMouseUp);
      el.removeEventListener('click', handleClick);
    };
  }, [editor, handleMouseUp, handleClick]);

  // Update content when switching chapters
  useEffect(() => {
    if (editor && editor.getHTML() !== content) {
      editor.commands.setContent(content);
    }
  }, [content, editor]);

  // Set editable state based on finalized status
  useEffect(() => {
    if (editor) {
      editor.setEditable(editable);
    }
  }, [editable, editor]);

  const handleMarkClick = () => {
    if (onMarkForeshadow && projectId && activeChapterId && selectedText) {
      onMarkForeshadow({
        title: selectedText.slice(0, 40),
        description: '',
        selectedText,
        chapterId: activeChapterId,
      });
    }
    setShowFloating(false);
  };

  return (
    <div className="relative">
      <EditorContent editor={editor} />
      {showFloating && (
        <div
          className="fixed z-50 bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-lg shadow-lg px-3 py-2"
          style={{ left: floatPos.x, top: floatPos.y - 40 }}
        >
          <button
            onClick={handleMarkClick}
            className="text-xs px-2 py-1 rounded bg-light-accent/20 dark:bg-dark-accent/20 text-light-accent dark:text-dark-accent hover:bg-light-accent/30 whitespace-nowrap"
          >
            🔍 标记为伏笔
          </button>
        </div>
      )}
    </div>
  );
}
