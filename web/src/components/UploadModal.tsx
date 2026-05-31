import { useState, useCallback } from 'react';
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
  useSortable,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { uploadAPI } from '../api/client';

interface ChapterPreview {
  id: string;
  title: string;
  content: string;
  orderNum: number;
}

interface Props {
  projectId: string;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

function SortableChapter({
  chapter,
  index,
  onTitleChange,
  onDelete,
  onMergeUp,
}: {
  chapter: ChapterPreview;
  index: number;
  onTitleChange: (id: string, title: string) => void;
  onDelete: (id: string) => void;
  onMergeUp: (id: string) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: chapter.id,
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className="bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-lg overflow-hidden"
    >
      <div className="flex items-center gap-2 px-3 py-2 border-b border-light-border/50 dark:border-dark-border/50 bg-light-sidebar/50 dark:bg-dark-sidebar/50">
        <span {...attributes} {...listeners} className="cursor-grab text-light-text-secondary dark:text-dark-text-secondary text-sm hover:text-light-accent dark:hover:text-dark-accent">
          ⠿
        </span>
        <span className="text-xs text-light-text-secondary dark:text-dark-text-secondary w-5 text-right font-mono">{index + 1}</span>
        <input
          type="text"
          value={chapter.title}
          onChange={(e) => onTitleChange(chapter.id, e.target.value)}
          className="flex-1 bg-transparent text-sm font-medium text-light-text dark:text-dark-text focus:outline-none border-b border-transparent focus:border-light-accent dark:focus:border-dark-accent px-1"
        />
        <div className="flex gap-1">
          {index > 0 && (
            <button
              onClick={() => onMergeUp(chapter.id)}
              className="text-xs px-1.5 py-0.5 rounded text-light-text-secondary dark:text-dark-text-secondary hover:text-light-accent dark:hover:text-dark-accent border border-light-border/50 dark:border-dark-border/50"
              title="合并到上一章"
            >
              ↑合并
            </button>
          )}
          <button
            onClick={() => onDelete(chapter.id)}
            className="text-xs px-1.5 py-0.5 rounded text-red-400 hover:text-red-600 border border-red-200/50 dark:border-red-800/50"
            title="删除此章节"
          >
            ✕
          </button>
        </div>
      </div>
      <div className="px-3 py-2">
        <p className="text-xs text-light-text-secondary dark:text-dark-text-secondary line-clamp-2 leading-relaxed">
          {chapter.content.slice(0, 200) || '(空)'}
        </p>
      </div>
    </div>
  );
}

export default function UploadModal({ projectId, isOpen, onClose, onSuccess }: Props) {
  const [chapters, setChapters] = useState<ChapterPreview[]>([]);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const [fileName, setFileName] = useState('');

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const handleFile = useCallback(async (file: File) => {
    const ext = file.name.toLowerCase().split('.').pop();
    if (!['txt', 'md', 'docx', 'doc'].includes(ext || '')) {
      setError('仅支持 .txt / .md / .docx 文件');
      return;
    }

    setLoading(true);
    setError('');
    setFileName(file.name);

    try {
      const { data } = await uploadAPI.upload(projectId, file);
      const parsed: ChapterPreview[] = (data.chapters || []).map(
        (ch: { title: string; content: string; orderNum: number }, i: number) => ({
          id: `ch_${i}_${Date.now()}`,
          title: ch.title,
          content: ch.content,
          orderNum: ch.orderNum,
        })
      );
      setChapters(parsed);
    } catch (err: any) {
      setError(err.response?.data?.error || '文件解析失败');
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    const file = e.dataTransfer.files[0];
    if (file) handleFile(file);
  }, [handleFile]);

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) handleFile(file);
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    setChapters((prev) => {
      const oldIndex = prev.findIndex((c) => c.id === active.id);
      const newIndex = prev.findIndex((c) => c.id === over.id);
      if (oldIndex === -1 || newIndex === -1) return prev;

      const reordered = [...prev];
      const [moved] = reordered.splice(oldIndex, 1);
      reordered.splice(newIndex, 0, moved);
      return reordered.map((ch, i) => ({ ...ch, orderNum: i }));
    });
  };

  const handleTitleChange = (id: string, title: string) => {
    setChapters((prev) => prev.map((ch) => (ch.id === id ? { ...ch, title } : ch)));
  };

  const handleDelete = (id: string) => {
    setChapters((prev) => prev.filter((ch) => ch.id !== id));
  };

  const handleMergeUp = (id: string) => {
    setChapters((prev) => {
      const idx = prev.findIndex((ch) => ch.id === id);
      if (idx <= 0) return prev;
      const merged = {
        ...prev[idx - 1],
        content: prev[idx - 1].content + '\n\n' + prev[idx].content,
      };
      const result = [...prev];
      result.splice(idx - 1, 2, merged);
      return result.map((ch, i) => ({ ...ch, orderNum: i }));
    });
  };

  const handleConfirm = async () => {
    if (chapters.length === 0) return;
    setUploading(true);
    setError('');
    try {
      await uploadAPI.confirmUpload(projectId, chapters.map((ch) => ({
        title: ch.title,
        content: ch.content,
        orderNum: ch.orderNum,
      })));
      onSuccess();
      onClose();
      setChapters([]);
      setFileName('');
    } catch (err: any) {
      setError(err.response?.data?.error || '保存失败');
    } finally {
      setUploading(false);
    }
  };

  const handleClose = () => {
    if (chapters.length > 0 && !confirm('有未确认的章节，确定关闭吗？')) return;
    onClose();
    setChapters([]);
    setFileName('');
    setError('');
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50" onClick={handleClose}>
      <div
        className="bg-light-surface dark:bg-dark-surface rounded-xl w-full max-w-3xl max-h-[85vh] flex flex-col mx-4 border border-light-border dark:border-dark-border shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-light-border dark:border-dark-border">
          <h2 className="text-lg font-bold text-light-text dark:text-dark-text">批量导入章节</h2>
          <button onClick={handleClose} className="text-light-text-secondary dark:text-dark-text-secondary hover:text-light-text dark:hover:text-dark-text text-xl leading-none">&times;</button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6">
          {error && (
            <div className="mb-4 p-3 bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400 rounded-lg text-sm">{error}</div>
          )}

          {chapters.length === 0 ? (
            // Upload area
            <div
              onDrop={handleDrop}
              onDragOver={(e) => e.preventDefault()}
              className="border-2 border-dashed border-light-border dark:border-dark-border rounded-xl p-12 text-center hover:border-light-accent dark:hover:border-dark-accent transition-colors cursor-pointer"
              onClick={() => document.getElementById('file-input')?.click()}
            >
              <div className="text-4xl mb-3 text-light-text-secondary dark:text-dark-text-secondary">📄</div>
              <p className="text-light-text dark:text-dark-text font-medium mb-1">
                {loading ? '正在解析文件...' : '拖拽文件到此处，或点击选择'}
              </p>
              <p className="text-sm text-light-text-secondary dark:text-dark-text-secondary">支持 .txt / .md / .doc / .docx 格式</p>
              <input
                id="file-input"
                type="file"
                accept=".txt,.md,.docx,.doc"
                className="hidden"
                onChange={handleFileSelect}
              />
            </div>
          ) : (
            // Chapter preview list
            <div>
              <div className="flex items-center justify-between mb-4">
                <span className="text-sm text-light-text dark:text-dark-text">
                  已解析 <strong>{chapters.length}</strong> 个章节
                  {fileName && <span className="text-light-text-secondary dark:text-dark-text-secondary ml-2">({fileName})</span>}
                </span>
                <div className="flex gap-2">
                  <button
                    onClick={() => { setChapters([]); setFileName(''); }}
                    className="text-xs px-3 py-1.5 border border-light-border dark:border-dark-border rounded-lg text-light-text-secondary dark:text-dark-text-secondary hover:bg-gray-50 dark:hover:bg-gray-800"
                  >
                    重新选择文件
                  </button>
                </div>
              </div>

              <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
                <SortableContext items={chapters.map((c) => c.id)} strategy={verticalListSortingStrategy}>
                  <div className="space-y-2">
                    {chapters.map((chapter, index) => (
                      <SortableChapter
                        key={chapter.id}
                        chapter={chapter}
                        index={index}
                        onTitleChange={handleTitleChange}
                        onDelete={handleDelete}
                        onMergeUp={handleMergeUp}
                      />
                    ))}
                  </div>
                </SortableContext>
              </DndContext>
            </div>
          )}
        </div>

        {/* Footer */}
        {chapters.length > 0 && (
          <div className="flex items-center justify-between px-6 py-4 border-t border-light-border dark:border-dark-border bg-light-sidebar/30 dark:bg-dark-sidebar/30">
            <span className="text-xs text-light-text-secondary dark:text-dark-text-secondary">
              拖拽左侧 ⠿ 可调整顺序，点击标题可编辑，↑合并到上一章
            </span>
            <div className="flex gap-3">
              <button onClick={handleClose} className="px-4 py-2 border border-light-border dark:border-dark-border rounded-lg text-light-text dark:text-dark-text hover:bg-gray-50 dark:hover:bg-gray-800 text-sm">
                取消
              </button>
              <button
                onClick={handleConfirm}
                disabled={uploading}
                className="px-6 py-2 bg-light-accent dark:bg-dark-accent text-white rounded-lg hover:bg-light-accent-hover dark:hover:bg-dark-accent-hover disabled:opacity-50 text-sm"
              >
                {uploading ? '保存中...' : `确认导入 ${chapters.length} 章`}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
