import { useState, useRef, useEffect, useCallback } from 'react';
import { outlineAPI, chaptersAPI } from '../api/client';

let _dragChapter: number | null = null;


interface OutlineItem {
  id: string; title: string; content: string; orderNum: number;
  chapterId: string | null; volumeName: string | null; arcName: string | null;
  type: string; // 'volume' | 'arc' | 'summary'
}

interface Props {
  projectId: string;
  onSelectChapter?: (chapterId: string) => void;
  onFinalizeChapter?: (chapterId: string, status: string) => void;
  onDeleteChapter?: (chapterId: string) => void;
  onCreateChapter?: (title?: string) => void;
  onBatchFinalize?: (ids: string[], status: string) => void;
}

export default function OutlineTree({ projectId, onSelectChapter, onFinalizeChapter, onDeleteChapter, onCreateChapter, onBatchFinalize }: Props) {
  const [tab, setTab] = useState<'chapters' | 'outline'>('chapters');
  const [outlines, setOutlines] = useState<OutlineItem[]>([]);
  const [width, setWidth] = useState(280);
  const [collapsed, setCollapsed] = useState(false);
  const [chapters, setChapters] = useState<any[]>([]);
  const [activeChapter, setActiveChapter] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [formTitle, setFormTitle] = useState('');
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [expandedVolumes, setExpandedVolumes] = useState<Record<string, boolean>>({});
  const [expandedArcs, setExpandedArcs] = useState<Record<string, boolean>>({});
  const dragging = useRef(false);
  const dragStart = useRef({ x: 0, w: 0 });


  const load = useCallback(async () => {
    try {
      const { data } = await outlineAPI.list(projectId);
      setOutlines(data.outlines || []);
    } catch { /* ignore */ }
  }, [projectId]);

  const loadChapters = useCallback(async () => {
    try {
      const { data } = await chaptersAPI.list(projectId);
      setChapters(data.chapters || []);
    } catch { /* ignore */ }
  }, [projectId]);

  useEffect(() => {
    if (tab === 'outline') load();
    if (tab === 'chapters') loadChapters();
  }, [tab, load, loadChapters]);

  const handleMouseDown = (e: React.MouseEvent) => {
    dragging.current = true; dragStart.current = { x: e.clientX, w: width };
    document.body.style.cursor = 'col-resize';
  };
  useEffect(() => {
    const move = (e: MouseEvent) => { if (dragging.current) setWidth(Math.max(200, Math.min(800, dragStart.current.w + e.clientX - dragStart.current.x))); };
    const up = () => { dragging.current = false; document.body.style.cursor = ''; };
    window.addEventListener('mousemove', move); window.addEventListener('mouseup', up);
    return () => { window.removeEventListener('mousemove', move); window.removeEventListener('mouseup', up); };
  }, [width]);

  if (collapsed) {
    return (
      <div className="flex flex-col items-center py-2 border-r border-light-border/50 bg-light-sidebar w-10">
        <button onClick={() => setCollapsed(false)} className="text-xs text-light-text-secondary p-1">▶</button>
      </div>
    );
  }

  // Group outlines by volume
  const volumesMap = new Map<string, OutlineItem[]>();
  const arcItems: OutlineItem[] = [];
  const summaryItems: OutlineItem[] = [];
  for (const item of outlines) {
    if (item.type === 'volume') {
      if (!volumesMap.has(item.title)) volumesMap.set(item.title, []);
    } else if (item.type === 'arc') {
      arcItems.push(item);
    } else if (item.type === 'summary') {
      summaryItems.push(item);
    }
  }

  return (
    <div className="flex">
      <div className="border-r border-light-border/50 bg-light-sidebar flex flex-col" style={{ width }}>
        {/* Tabs */}
        <div className="flex border-b border-light-border/50">
          <button onClick={() => setTab('chapters')} className={`flex-1 py-2 text-xs font-medium ${tab === 'chapters' ? 'text-light-accent border-b-2 border-light-accent' : 'text-light-text-secondary'}`}>章节目录</button>
          <button onClick={() => setTab('outline')} className={`flex-1 py-2 text-xs font-medium ${tab === 'outline' ? 'text-light-accent border-b-2 border-light-accent' : 'text-light-text-secondary'}`}>大纲</button>
        </div>

        <div className="flex-1 overflow-y-auto p-2">
          {tab === 'chapters' && (
            <div className="space-y-0.5">
              <div className="flex items-center justify-between px-1 py-1">
                {!selectMode ? (
                  <button onClick={() => setSelectMode(true)} className="text-xs text-light-text-secondary hover:text-light-accent">☐ 批量选择</button>
                ) : (
                  <div className="flex items-center gap-1 flex-wrap">
                    <button onClick={() => { if (selectedIds.size > 0) { onBatchFinalize?.(Array.from(selectedIds), 'finalized'); setSelectedIds(new Set()); setSelectMode(false); } }} disabled={selectedIds.size === 0} className="text-xs px-2 py-0.5 rounded bg-green-600 text-white hover:bg-green-700 disabled:opacity-50">批量定稿</button>
                    <button onClick={() => { if (selectedIds.size > 0) { onBatchFinalize?.(Array.from(selectedIds), 'draft'); setSelectedIds(new Set()); setSelectMode(false); } }} disabled={selectedIds.size === 0} className="text-xs px-2 py-0.5 rounded border border-yellow-400 text-yellow-600 hover:bg-yellow-50 disabled:opacity-50">批量取消</button>
                    <button onClick={() => { setSelectMode(false); setSelectedIds(new Set()); }} className="text-xs text-light-text-secondary hover:text-light-accent">取消</button>
                  </div>
                )}
              </div>
              {chapters.map((ch, chIdx) => (
                <div key={ch.id}
                  draggable={!selectMode}
                  onDragStart={(e) => { if (!selectMode) { _dragChapter = chIdx; e.dataTransfer.setData('text/plain', 'ch'); e.dataTransfer.effectAllowed = 'move'; } }}
                  onDragOver={(e) => { if (!selectMode) { e.preventDefault(); e.currentTarget.style.borderTop = '2px solid #C9A96E'; } }}
                  onDragLeave={(e) => { if (!selectMode) { e.currentTarget.style.borderTop = ''; } }}
                  onDrop={async (e) => {
                    if (selectMode || _dragChapter === null) return;
                    e.preventDefault(); e.currentTarget.style.borderTop = '';
                    const from = _dragChapter; _dragChapter = null;
                    if (from === chIdx) return;
                    const item = chapters.splice(from, 1)[0];
                    chapters.splice(chIdx, 0, item);
                    const order = chapters.map((c, i) => ({ id: c.id, sortOrder: i }));
                    try { await chaptersAPI.reorder(projectId, order); } catch {}
                    loadChapters();
                  }}
                  className={`group relative flex items-center gap-1 px-3 py-1.5 text-sm cursor-pointer ${activeChapter === ch.id ? 'bg-light-accent/10 text-light-accent border-l-2 border-l-light-accent' : 'hover:bg-light-bg text-light-text'}`}>
                  {selectMode && (
                    <input type="checkbox" checked={selectedIds.has(ch.id)} onChange={() => { const next = new Set(selectedIds); if (next.has(ch.id)) next.delete(ch.id); else next.add(ch.id); setSelectedIds(next); }}
                      className="shrink-0" onClick={(e) => e.stopPropagation()} />
                  )}
                  {!selectMode && <span className="text-[10px] text-light-text-secondary cursor-grab active:cursor-grabbing shrink-0">⠿</span>}
                  <span className="text-xs text-light-text-secondary w-5 text-right shrink-0">{ch.sortOrder + 1}</span>
                  {ch.status === 'finalized' && <span className="text-green-600 text-xs shrink-0">✓</span>}
                  <span onClick={() => { setActiveChapter(ch.id); onSelectChapter?.(ch.id); }} className="flex-1 truncate min-w-0">{ch.title}</span>
                  {ch.status === 'finalized' && !selectMode && (
                    <span className="text-[10px] text-light-text-secondary shrink-0 flex gap-0.5">
                      {ch.analysisStatus?.indexed ? <span className="text-green-600" title="已索引">✅</span> : <span className="text-yellow-500 cursor-pointer" title="点击索引" onClick={(e) => { e.stopPropagation(); alert('请在状态页操作'); }}>◻</span>}
                      {ch.analysisStatus?.characters ? <span className="text-green-600" title="已分析人物">👤</span> : <span className="text-yellow-500" title="未分析人物">◻</span>}
                      {ch.analysisStatus?.foreshadowings ? <span className="text-green-600" title="已识别伏笔">🔍</span> : <span className="text-yellow-500" title="未识别伏笔">◻</span>}
                      {ch.analysisStatus?.outline ? <span className="text-green-600" title="已生成大纲">📋</span> : <span className="text-yellow-500" title="未生成大纲">◻</span>}
                    </span>
                  )}
                  {!selectMode && (
                  <div className="hidden group-hover:flex items-center gap-0.5 shrink-0 ml-1">
                    {ch.status === 'finalized' ? (
                      <button onClick={(e) => { e.stopPropagation(); onFinalizeChapter?.(ch.id, 'draft'); loadChapters(); }} className="text-[10px] px-1 py-0.5 rounded text-yellow-600 hover:bg-yellow-50 border border-yellow-200" title="取消定稿">↩</button>
                    ) : (
                      <button onClick={(e) => { e.stopPropagation(); onFinalizeChapter?.(ch.id, 'finalized'); loadChapters(); }} className="text-[10px] px-1 py-0.5 rounded text-green-600 hover:bg-green-50 border border-green-200" title="定稿">✓</button>
                    )}
                    <button onClick={(e) => { e.stopPropagation(); if (confirm('确认删除？')) { onDeleteChapter?.(ch.id); loadChapters(); } }} className="text-[10px] px-1 py-0.5 rounded text-red-400 hover:text-red-600 hover:bg-red-50 border border-red-200" title="删除">✕</button>
                  </div>
                  )}
                </div>
              ))}
              {onCreateChapter && !selectMode && (
                <button onClick={async () => { await onCreateChapter(); loadChapters(); }} className="w-full text-xs px-3 py-1.5 text-light-text-secondary hover:text-light-accent text-left">+ 新建章节</button>
              )}
            </div>
          )}

          {tab === 'outline' && (
            <div className="space-y-2">
              {outlines.length === 0 ? (
                <div className="text-xs text-light-text-secondary text-center py-4">暂无大纲</div>
              ) : (
                <div className="space-y-2">
                  {Array.from(volumesMap.keys()).map((volName) => {
                    const isVolExpanded = expandedVolumes[volName] !== false;
                    const volArcs = arcItems.filter((a) => a.volumeName === volName);
                    const volSummaries = summaryItems.filter((s) => s.volumeName === volName);
                    return (
                      <div key={volName} className="border border-light-border/50 rounded-lg overflow-hidden">
                        <div
                          className="flex items-center gap-1 px-3 py-2 bg-light-bg/50 cursor-pointer text-sm font-medium text-light-text"
                          onClick={() => setExpandedVolumes({ ...expandedVolumes, [volName]: !isVolExpanded })}
                        >
                          <span className="text-xs">{isVolExpanded ? '▼' : '▶'}</span>
                          <span>{volName}</span>
                          <span className="text-xs text-light-text-secondary ml-1">({volSummaries.length}章)</span>
                        </div>
                        {isVolExpanded && (
                          <div className="space-y-0.5 p-1 ml-2">
                            {volSummaries.sort((a, b) => a.orderNum - b.orderNum).map((s) => (
                              <div
                                key={s.id}
                                className="flex items-center gap-1 px-2 py-1 text-xs rounded hover:bg-light-bg/50 cursor-pointer"
                                onClick={() => { if (s.chapterId) { setActiveChapter(s.chapterId); onSelectChapter?.(s.chapterId); } }}
                              >
                                <span className="text-light-text-secondary w-4 text-right shrink-0">{s.orderNum}</span>
                                <span className="text-light-text truncate">{s.title}</span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

            </div>
          )}
        </div>
      </div>

      {/* Drag handle */}
      <div className="w-1 cursor-col-resize hover:bg-light-accent/50 shrink-0" onMouseDown={handleMouseDown} />
    </div>
  );
}
