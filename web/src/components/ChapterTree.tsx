import { useState } from 'react';

interface Chapter {
  id: string; title: string; sortOrder: number; status: string;
}

interface Props {
  chapters: Chapter[];
  activeId: string | null;
  onSelect: (id: string) => void;
  onCreate: (title?: string) => void;
  onDelete: (id: string) => void;
  onRename: (id: string, title: string) => void;
  onFinalize?: (id: string, status: string) => void;
  onBatchFinalize?: (ids: string[], status: string) => void;
  indexedChapterIds?: string[];
  collapsed: boolean;
}

export default function ChapterTree({ chapters, activeId, onSelect, onCreate, onDelete, onRename, onFinalize, onBatchFinalize, collapsed }: Props) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [selectMode, setSelectMode] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());

  if (collapsed) return null;

  const startRename = (chapter: Chapter) => { setEditingId(chapter.id); setEditTitle(chapter.title); };
  const submitRename = () => { if (editingId && editTitle.trim()) onRename(editingId, editTitle.trim()); setEditingId(null); };

  const toggleSelect = (id: string) => {
    setSelected((prev) => { const next = new Set(prev); if (next.has(id)) next.delete(id); else next.add(id); return next; });
  };

  // Determine batch action: if all selected are finalized → unfinalize, otherwise finalize
  const getBatchStatus = () => {
    if (selected.size === 0) return 'finalized';
    const allFinalized = Array.from(selected).every((id) => chapters.find((c) => c.id === id)?.status === 'finalized');
    return allFinalized ? 'draft' : 'finalized';
  };

  const handleBatchAction = () => {
    if (selected.size === 0) return;
    const status = getBatchStatus();
    onBatchFinalize?.(Array.from(selected), status);
    setSelected(new Set());
    setSelectMode(false);
  };

  const finalizedCount = chapters.filter((c) => c.status === 'finalized').length;

  return (
    <div className="w-80 bg-light-sidebar dark:bg-dark-sidebar border-r border-light-border dark:border-dark-border flex flex-col h-full">
      <div className="p-3 border-b border-light-border dark:border-dark-border space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-sm font-medium text-light-text dark:text-dark-text">章节目录</span>
          <div className="flex gap-1">
            <button onClick={() => { setSelectMode(!selectMode); setSelected(new Set()); }} className={`text-xs px-2 py-0.5 rounded border ${selectMode ? 'bg-light-accent/20 border-light-accent text-light-accent' : 'border-light-border/50 text-light-text-secondary hover:text-light-accent'}`}>
              {selectMode ? '完成' : '批量'}
            </button>
            <button onClick={() => onCreate()} className="text-light-accent dark:text-dark-accent hover:text-light-accent-hover text-sm px-2 py-0.5 rounded border border-light-accent/30">+ 新建</button>
          </div>
        </div>
        {selectMode && selected.size > 0 && (
          <button onClick={handleBatchAction} className="w-full text-xs py-1.5 rounded bg-light-accent text-white hover:bg-light-accent-hover">
            {getBatchStatus() === 'finalized' ? `定稿 (${selected.size})` : `取消定稿 (${selected.size})`}
          </button>
        )}
        <div className="text-xs text-light-text-secondary">{chapters.length}章 · {finalizedCount}章已定稿</div>
      </div>

      <div className="flex-1 overflow-y-auto">
        {chapters.length === 0 ? (
          <div className="p-4 text-sm text-light-text-secondary text-center">暂无章节</div>
        ) : (
          chapters.map((chapter, index) => {
            const isFinalized = chapter.status === 'finalized';
            return (
              <div key={chapter.id} className={`group flex items-center px-3 py-2 text-sm border-b border-light-border/50 ${activeId === chapter.id ? 'bg-light-accent/10 text-light-accent border-l-2 border-l-light-accent' : 'hover:bg-light-surface text-light-text'}`}>
                {selectMode ? (
                  <input type="checkbox" checked={selected.has(chapter.id)} onChange={() => toggleSelect(chapter.id)} className="mr-2 accent-light-accent" />
                ) : (
                  <span className="w-5 text-light-text-secondary text-xs mr-2" onClick={() => onSelect(chapter.id)}>{index + 1}</span>
                )}
                {editingId === chapter.id ? (
                  <input autoFocus className="flex-1 bg-white dark:bg-dark-bg border border-light-accent rounded px-1 py-0.5 text-sm" value={editTitle} onChange={(e) => setEditTitle(e.target.value)} onBlur={submitRename} onKeyDown={(e) => { if (e.key === 'Enter') submitRename(); if (e.key === 'Escape') setEditingId(null); }} onClick={(e) => e.stopPropagation()} />
                ) : (
                  <span className="flex-1 truncate flex items-center gap-1 cursor-pointer" onClick={() => { if (!selectMode) onSelect(chapter.id); }} onDoubleClick={() => startRename(chapter)}>
                    {isFinalized && <span className="text-green-600 shrink-0 text-xs">✓</span>}
                    {chapter.title}
                  </span>
                )}
                {!selectMode && onFinalize && (
                  <button onClick={(e) => { e.stopPropagation(); onFinalize(chapter.id, isFinalized ? 'draft' : 'finalized'); }} className={`opacity-0 group-hover:opacity-100 ml-1 text-xs px-1 ${isFinalized ? 'text-green-600' : 'text-light-text-secondary hover:text-green-600'}`} title={isFinalized ? '取消定稿' : '定稿'}>
                    {isFinalized ? '↩' : '✓'}
                  </button>
                )}
                {!selectMode && (
                  <button onClick={(e) => { e.stopPropagation(); onDelete(chapter.id); }} className="opacity-0 group-hover:opacity-100 text-red-400 hover:text-red-600 ml-1 text-xs px-1">✕</button>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
