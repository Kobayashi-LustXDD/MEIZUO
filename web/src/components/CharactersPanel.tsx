import { useState, useEffect } from 'react';
import { DndContext, closestCenter, PointerSensor, useSensor, useSensors } from '@dnd-kit/core';
import { SortableContext, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { characterAPI, knowledgeAPI, projectsAPI } from '../api/client';

interface Character {
  id: string; name: string; description: string | null; traits: string | null;
  arc: string | null; avatar: string | null; age: number | null; birthDate: string | null;
  role: string | null; hidden: boolean; mentionCount: number;
  appearance: string | null; motivation: string | null; abilities: string | null; catchphrase: string | null;
  sceneType: string | null; sortOrder: number;
  dynamicLog: Array<{ event: string; age: number | null; time: string; chapterId: string }>;
  relationships: Array<{ characterId: string; type: string; level: string; description: string }>;
}

interface Props { projectId: string; }
let _dragCat: string | null = null;

function SortableItem({ ch, onClick, allTypes, onMove }: { ch: Character; onClick: () => void; allTypes: string[]; onMove: () => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: ch.id });
  const [showMove, setShowMove] = useState(false);
  const style = { transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.5 : 1 };
  const others = allTypes.filter((t) => t !== ch.sceneType);
  return (
    <div ref={setNodeRef} style={style}
      className="flex items-center gap-2 px-2 py-1.5 rounded-lg cursor-pointer text-sm hover:bg-light-surface/50 group"
      onClick={onClick}>
      <span {...attributes} {...listeners} className="text-[10px] text-light-text-secondary cursor-grab active:cursor-grabbing">⠿</span>
      <span className={`w-2 h-2 rounded-full shrink-0 ${ch.role === 'antagonist' ? 'bg-red-500' : ch.role === 'protagonist' ? 'bg-yellow-500' : 'bg-light-accent'}`} />
      <span className="flex-1 truncate text-light-text">{ch.name}</span>
      <span className="text-xs text-light-text-secondary">{ch.mentionCount}</span>
      <div className="relative">
        <button onClick={(e) => { e.stopPropagation(); setShowMove(!showMove); }} className="text-[10px] text-light-text-secondary opacity-0 group-hover:opacity-100 hover:text-light-accent px-0.5">⇄</button>
        {showMove && (
          <div className="absolute right-0 top-full z-20 bg-white border border-light-border/50 rounded-lg shadow-xl py-1 min-w-[100px]"
            onClick={(e) => e.stopPropagation()}>
            {others.length === 0 ? (
              <div className="px-3 py-1 text-xs text-light-text-secondary">无其他分类</div>
            ) : others.map((t) => (
              <button key={t} className="block w-full text-left px-3 py-1 text-xs text-light-text hover:bg-light-bg/50"
                onClick={async () => {
                  try { await characterAPI.update(ch.id, { sceneType: t }); onMove(); } catch {}
                  setShowMove(false);
                }}>{t}</button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export default function CharactersPanel({ projectId }: Props) {
  const [characters, setCharacters] = useState<Character[]>([]);
  const [selected, setSelected] = useState<Character | null>(null);
  const [loading, setLoading] = useState(true);
  const [autoUpdating, setAutoUpdating] = useState(false);
  const [search, setSearch] = useState('');
  const [showHidden, setShowHidden] = useState(false);
  const [updateSummary, setUpdateSummary] = useState<string | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [expandedTypes, setExpandedTypes] = useState<Record<string, boolean>>({});
  const [mergeMode, setMergeMode] = useState(false);
  const [mergeTarget, setMergeTarget] = useState<Character | null>(null);
  const [renamingType, setRenamingType] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [categoryOrder, setCategoryOrder] = useState<string[]>([]);
  const [showAiCreate, setShowAiCreate] = useState(false);
  const [aiCreateName, setAiCreateName] = useState('');
  const [aiCreating, setAiCreating] = useState(false);

  useEffect(() => {
    if (!autoUpdating) { setElapsed(0); return; }
    const t = setInterval(() => setElapsed((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, [autoUpdating]);

  const loadCharacters = async () => {
    try {
      const { data } = await characterAPI.list(projectId, showHidden);
      setCharacters(data.characters);
      const proj = await projectsAPI.get(projectId);
      const si = proj.data?.project?.styleInstruction;
      const meta = si ? (() => { try { return JSON.parse(si); } catch { return {}; } })() : {};
      if (meta.categoryOrder) setCategoryOrder(meta.categoryOrder);
    } catch { /* ignore */ } finally { setLoading(false); }
  };

  useEffect(() => { loadCharacters(); }, [projectId, showHidden]);

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));

  const saveReorder = async (order: { id: string; sortOrder: number }[], cats?: string[]) => {
    try { await characterAPI.reorder(projectId, order, cats); if (cats) setCategoryOrder(cats); } catch { /* ignore */ }
  };

  const handleDragEnd = async (event: any) => {
    const { active, over } = event;
    if (!active || !over || active.id === over.id) return;
    const oldIdx = characters.findIndex((c) => c.id === active.id);
    const newIdx = characters.findIndex((c) => c.id === over.id);
    if (oldIdx === -1 || newIdx === -1) return;
    const item = characters.splice(oldIdx, 1)[0];
    characters.splice(newIdx, 0, item);
    // Update local sortOrder to match new array order
    characters.forEach((c, i) => c.sortOrder = i);
    setCharacters([...characters]);
    await saveReorder(characters.map((c, i) => ({ id: c.id, sortOrder: i })));
  };

  const handleAutoUpdate = async () => {
    setAutoUpdating(true); setUpdateSummary(null);
    try { const { data } = await knowledgeAPI.characterExtract(projectId); setUpdateSummary(data.summary || data.message || '分析完成'); loadCharacters(); } catch { /* ignore */ }
    finally { setAutoUpdating(false); }
  };

  const handleHide = async (id: string, hidden: boolean) => { try { await characterAPI.hide(id, hidden); loadCharacters(); } catch { /* ignore */ } };

  const handleDelete = async (id: string) => {
    if (!confirm('确认删除？')) return;
    try { await characterAPI.delete(id); loadCharacters(); if (selected?.id === id) setSelected(null); } catch { /* ignore */ }
  };

  const protagonist = characters.find((c) => c.role === 'protagonist') || characters[0];
  const others = characters.filter((c) => c.id !== protagonist?.id);

  const grouped: Record<string, Character[]> = {};
  for (const ch of others) {
    if (ch.hidden && !showHidden) continue;
    const type = ch.sceneType || '未分类';
    if (!grouped[type]) grouped[type] = [];
    grouped[type].push(ch);
  }
  for (const t of Object.keys(grouped)) grouped[t].sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));

  const catOrder = [...new Set([...categoryOrder, ...Object.keys(grouped)])];
  const displaySortedTypes = Object.keys(grouped).sort((a, b) => {
    const ai = catOrder.indexOf(a), bi = catOrder.indexOf(b);
    if (ai !== -1 && bi !== -1) return ai - bi;
    if (ai !== -1) return -1; if (bi !== -1) return 1;
    return grouped[b].length - grouped[a].length;
  });

  const filteredTypes: Record<string, Character[]> = {};
  if (search) {
    const q = search.toLowerCase();
    for (const [type, chars] of Object.entries(grouped)) {
      const matched = chars.filter((c) => c.name.toLowerCase().includes(q));
      if (matched.length > 0) filteredTypes[type] = matched;
    }
  }
  const displayTypes = search ? filteredTypes : grouped;
  const displaySorted = search ? Object.keys(filteredTypes) : displaySortedTypes;

  const mergeCharacters = async () => {
    if (!selected || !mergeTarget) return;
    // Ask AI for merge preview
    try {
      const preview = await characterAPI.mergePreview(selected.id, mergeTarget.id);
      if (preview.data.warning) {
        if (!confirm(preview.data.message + '\n\n确定继续合并吗？')) return;
      } else if (preview.data.message) {
        // Show AI's analysis result briefly
      }
      const { data } = await characterAPI.merge(selected.id, mergeTarget.id, preview.data.merged || undefined);
      alert(data.message || '合并完成');
    } catch (err: any) { alert(err.response?.data?.error || '合并失败'); }
    setSelected(null); setMergeTarget(null); setMergeMode(false); loadCharacters();
  };

  if (loading) return <div className="p-4 text-sm text-light-text-secondary">加载中...</div>;

  return (
    <div className="flex flex-col h-full">
      <div className="px-3 py-2 border-b shrink-0 space-y-1">
        <div className="flex items-center justify-between">
          <span className="text-xs text-light-text-secondary">{characters.length} 个人物</span>
          <div className="flex gap-1">
            <button onClick={() => setShowHidden(!showHidden)} className="text-xs px-2 py-0.5 rounded border border-light-border/50 text-light-text-secondary hover:text-light-accent">{showHidden ? '隐藏已隐藏' : '显示已隐藏'}</button>
            <button onClick={handleAutoUpdate} disabled={autoUpdating} className="text-xs px-2 py-0.5 rounded bg-light-accent text-white hover:bg-light-accent-hover disabled:opacity-50">{autoUpdating ? '分析中...' : '⟳ 全量分析'}</button>
            <button onClick={() => setShowAiCreate(true)} className="text-xs px-2 py-0.5 rounded border border-purple-400/50 text-purple-500 hover:bg-purple-50">+ AI 新增</button>
          </div>
        </div>
        <input placeholder="搜索角色..." value={search} onChange={(e) => setSearch(e.target.value)}
          className="w-full px-2 py-1 text-xs border rounded bg-white dark:bg-dark-bg focus:outline-none focus:ring-1 focus:ring-light-accent" />
        <div className="flex gap-2 pt-1">
          <button onClick={() => {
            const all: Record<string, boolean> = {};
            displaySorted.forEach((t) => { all[t] = true; });
            setExpandedTypes(all);
          }} className="text-xs text-light-text-secondary hover:text-light-accent">▼ 全部展开</button>
          <button onClick={() => {
            const all: Record<string, boolean> = {};
            displaySorted.forEach((t) => { all[t] = false; });
            setExpandedTypes(all);
          }} className="text-xs text-light-text-secondary hover:text-light-accent">▶ 全部收起</button>
        </div>
      </div>

      {updateSummary && (
        <div className="mx-3 mt-2 p-2 bg-blue-50 border border-blue-200 rounded-lg text-xs text-blue-700 whitespace-pre-wrap">
          {updateSummary}
          <button onClick={() => setUpdateSummary(null)} className="block mt-1 text-blue-500 hover:underline">关闭</button>
        </div>
      )}

      <div className="flex-1 overflow-y-auto p-2">
        {protagonist && (
          <div className="mb-2">
            <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-light-accent/10 border border-light-accent/30 cursor-pointer hover:bg-light-accent/15"
              onClick={() => setSelected(protagonist)}>
              <span className="text-sm">👑</span>
              <span className="text-sm font-bold text-light-accent">{protagonist.name}</span>
              <span className="text-xs text-light-text-secondary">(主角 · {protagonist.mentionCount})</span>
            </div>
          </div>
        )}

        {displaySorted.length === 0 && !search && <div className="text-xs text-center py-4 text-light-text-secondary">暂无角色分类，请先执行全量分析</div>}
        {displaySorted.length === 0 && search && <div className="text-xs text-center py-4 text-light-text-secondary">未找到匹配的角色</div>}

        {displaySorted.map((type) => {
          const isExpanded = expandedTypes[type] !== false;
          const chars = displayTypes[type];
          return (
            <div key={type} className="mb-1">
              <div draggable
                onDragStart={(e) => { _dragCat = type; e.dataTransfer.setData('text/plain', 'cat'); e.dataTransfer.effectAllowed = 'move'; }}
                onDragEnd={() => { _dragCat = null; }}
                onDragOver={(e) => { e.preventDefault(); e.currentTarget.classList.add('bg-light-accent/10'); }}
                onDragLeave={(e) => { e.currentTarget.classList.remove('bg-light-accent/10'); }}
                onDrop={async (e) => {
                  e.preventDefault();
                  e.currentTarget.classList.remove('bg-light-accent/10');
                  if (_dragCat && _dragCat !== type) {
                    const cats = [...displaySorted];
                    const from = cats.indexOf(_dragCat);
                    const to = cats.indexOf(type);
                    if (from !== -1 && to !== -1) { cats.splice(from, 1); cats.splice(to, 0, _dragCat); }
                    await saveReorder([], cats);
                  }
                  _dragCat = null;
                }}
                className="flex items-center gap-1 px-2 py-1.5 text-xs text-light-text-secondary cursor-pointer hover:text-light-text rounded group"
                onClick={() => setExpandedTypes({ ...expandedTypes, [type]: !isExpanded })}>
                <span>{isExpanded ? '▼' : '▶'}</span>
                {renamingType === type ? (
                  <input value={renameValue} onChange={(e) => setRenameValue(e.target.value)}
                    onBlur={async () => {
                      const v = renameValue.trim();
                      if (v && v !== type) { try { for (const ch of grouped[type] || []) await characterAPI.update(ch.id, { sceneType: v }); loadCharacters(); } catch {} }
                      setRenamingType(null);
                    }}
                    onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); if (e.key === 'Escape') setRenamingType(null); }}
                    className="text-xs px-1 py-0.5 border rounded bg-white w-24 focus:outline-none focus:ring-1 focus:ring-light-accent" autoFocus onClick={(e) => e.stopPropagation()} />
                ) : <span className="font-medium text-light-text">{type}</span>}
                <span>({chars.length})</span>
                <button onClick={(e) => { e.stopPropagation(); setRenamingType(type); setRenameValue(type); }}
                  className="text-[10px] text-light-text-secondary opacity-0 group-hover:opacity-100 hover:text-light-accent">✎</button>
                <span className="text-[10px] text-light-text-secondary opacity-0 group-hover:opacity-100 ml-auto cursor-grab">⠿</span>
              </div>
              {isExpanded && (
                <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
                  <SortableContext items={chars.map((c) => c.id)} strategy={verticalListSortingStrategy}>
                    <div className="ml-3 space-y-0.5">
                      {chars.map((ch) => (<SortableItem key={ch.id} ch={ch} onClick={() => setSelected(ch)} allTypes={displaySorted} onMove={() => loadCharacters()} />))}
                    </div>
                  </SortableContext>
                </DndContext>
              )}
            </div>
          );
        })}
      </div>

      {selected && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50" onClick={() => { if (!mergeMode) setSelected(null); }}>
          <div className="bg-light-surface dark:bg-dark-surface rounded-xl w-full max-w-lg max-h-[80vh] mx-4 border shadow-xl flex flex-col" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between px-5 py-4 border-b shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-full bg-light-accent/20 flex items-center justify-center text-sm text-light-accent font-bold">{selected.name[0]}</div>
                <div>
                  <input defaultValue={selected.name}
                    onBlur={async (e) => { const v = e.target.value.trim(); if (v && v !== selected.name) { try { await characterAPI.update(selected.id, { name: v }); setSelected({ ...selected, name: v }); loadCharacters(); } catch {} } }}
                    onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }}
                    className="font-bold text-light-text bg-transparent border-b border-transparent focus:border-light-accent focus:outline-none" />
                  <span className="text-xs text-light-text-secondary">
                    {selected.role === 'protagonist' ? '主角' : selected.role === 'antagonist' ? '反派' : '配角'}
                    {selected.sceneType ? ` · ${selected.sceneType}` : ''}{selected.age !== null ? ` · ${selected.age}岁` : ''} · {selected.mentionCount}
                  </span>
                </div>
              </div>
              <button onClick={() => setSelected(null)} className="text-xl leading-none text-light-text-secondary hover:text-light-text">&times;</button>
            </div>
            {!mergeMode ? (
              <div className="flex-1 overflow-y-auto p-4 space-y-3 text-sm">
                {selected.description && <div><span className="font-bold text-light-text">身份背景：</span>{selected.description}</div>}
                {selected.traits && <div><span className="font-bold text-light-text">性格特质：</span>{selected.traits}</div>}
                {selected.arc && <div><span className="font-bold text-light-text">人物弧光：</span>{selected.arc}</div>}
                {selected.appearance && <div><span className="font-bold text-light-text">外貌特征：</span>{selected.appearance}</div>}
                {selected.motivation && <div><span className="font-bold text-light-text">动机/执念：</span>{selected.motivation}</div>}
                {selected.abilities && <div><span className="font-bold text-light-text">能力与弱点：</span>{selected.abilities}</div>}
                                <div className="flex items-center gap-2 pt-1 border-t border-light-border/30">
                  <span className="text-xs text-light-text-secondary">场景分类：</span>
                  <input defaultValue={selected.sceneType || ''}
                    onBlur={async (e) => { const v = e.target.value.trim() || null; if (v !== selected.sceneType) { try { await characterAPI.update(selected.id, { sceneType: v }); setSelected({ ...selected, sceneType: v }); loadCharacters(); } catch {} } }}
                    onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }}
                    placeholder="未分类" className="flex-1 text-xs px-2 py-1 rounded border border-light-border/50 bg-white dark:bg-dark-bg focus:outline-none focus:ring-1 focus:ring-light-accent" />
                </div>
                {selected.relationships?.length > 0 && (
                  <div className="pt-1 border-t border-light-border/30">
                    <span className="text-xs font-medium text-light-text-secondary">关系网络：</span>
                    <div className="mt-1 space-y-1">
                      {selected.relationships.map((rel, idx) => {
                        const target = characters.find((c) => c.id === rel.characterId);
                        return (
                          <div key={idx} className="flex items-center gap-1 text-xs">
                            <span className={`w-2 h-2 rounded-full ${rel.type === 'enemy' ? 'bg-red-500' : rel.type === 'family' ? 'bg-green-500' : 'bg-blue-500'}`} />
                            <span className="font-medium text-light-text">{target?.name || '未知'}</span>
                            <span className="text-light-text-secondary"> · {rel.type === 'friend' ? '友好' : rel.type === 'rival' ? '竞争' : rel.type === 'family' ? '家族' : rel.type === 'enemy' ? '敌对' : '中性'} · {rel.level === 'core' ? '核心' : rel.level === 'important' ? '重要' : '一般'}</span>
                          </div>
                        );})}
                    </div>
                  </div>
                )}
                <div className="flex gap-2 pt-2 border-t border-light-border/30">
                  <button onClick={async () => {
                    try { const { data } = await characterAPI.analyze(selected.id); if (data.character) { setSelected({ ...selected, ...data.character }); loadCharacters(); alert(data.message); } else { alert(data.message || '分析失败'); }
                    } catch { alert('分析失败'); }
                  }} className="text-xs px-2 py-1 rounded border border-orange-400/50 text-orange-600 hover:bg-orange-50">🔄 重新分析</button>
                  <button onClick={() => setMergeMode(true)} className="text-xs px-2 py-1 rounded border border-purple-400/50 text-purple-500 hover:bg-purple-50">合并角色</button>
                  <button onClick={() => handleHide(selected.id, !selected.hidden)} className="text-xs px-2 py-1 rounded border border-light-border/50 text-light-text-secondary hover:text-light-accent">{selected.hidden ? '显示' : '隐藏'}</button>
                  <button onClick={() => handleDelete(selected.id)} className="text-xs px-2 py-1 rounded border border-red-200 text-red-500 hover:bg-red-50 ml-auto">删除</button>
                </div>
              </div>
            ) : (
              <div className="flex-1 overflow-y-auto p-4 space-y-3">
                <p className="text-sm text-light-text">选择要合并到 <strong>{selected.name}</strong> 的目标角色：</p>
                <div className="space-y-2 max-h-60 overflow-y-auto">
                  {(() => {
                    const others = characters.filter((c) => c.id !== selected.id);
                    const mergeGrouped: Record<string, typeof others> = {};
                    for (const ch of others) {
                      const t = ch.sceneType || '未分类';
                      if (!mergeGrouped[t]) mergeGrouped[t] = [];
                      mergeGrouped[t].push(ch);
                    }
                    return Object.entries(mergeGrouped).sort((a, b) => b[1].length - a[1].length).map(([type, chs]) => (
                      <div key={type}>
                        <div className="text-xs text-light-text-secondary font-medium px-1 py-0.5">{type}（{chs.length}）</div>
                        {chs.map((ch) => (
                          <div key={ch.id} className={`flex items-center gap-2 px-3 py-1.5 rounded-lg cursor-pointer text-sm ml-2 ${mergeTarget?.id === ch.id ? 'bg-light-accent/10 border border-light-accent' : 'hover:bg-light-surface/50 border border-transparent'}`}
                            onClick={() => setMergeTarget(ch)}>
                            <span className="w-2 h-2 rounded-full bg-light-accent shrink-0" />
                            <span className="flex-1 text-light-text">{ch.name}</span>
                            <span className="text-xs text-light-text-secondary">{ch.mentionCount}</span>
                          </div>
                        ))}
                      </div>
                    ));
                  })()}
                </div>
                <div className="flex gap-2 pt-2">
                  <button onClick={mergeCharacters} disabled={!mergeTarget} className="text-xs px-3 py-1.5 rounded bg-purple-500 text-white hover:bg-purple-600 disabled:opacity-50">执行合并</button>
                  <button onClick={() => { setMergeMode(false); setMergeTarget(null); }} className="text-xs px-3 py-1.5 rounded border border-light-border/50 text-light-text-secondary">取消</button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* AI Create modal */}
      {showAiCreate && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50" onClick={() => { if (!aiCreating) setShowAiCreate(false); }}>
          <div className="bg-light-surface rounded-xl p-5 w-full max-w-sm mx-4 border shadow-xl" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-base font-bold text-light-text mb-4">AI 新增人物</h3>
            <p className="text-xs text-light-text-secondary mb-3">输入人物名称，AI 将自动生成人物卡片信息</p>
            <input placeholder="人物名称" value={aiCreateName} onChange={(e) => setAiCreateName(e.target.value)}
              className="w-full px-3 py-2 text-sm border rounded-lg bg-white dark:bg-dark-bg focus:outline-none focus:ring-1 focus:ring-light-accent mb-3"
              onKeyDown={(e) => { if (e.key === 'Enter') document.getElementById('ai-create-btn')?.click(); }} />
            <div className="flex gap-2 justify-end">
              <button onClick={() => { setShowAiCreate(false); setAiCreateName(''); }} disabled={aiCreating} className="px-4 py-2 text-sm border rounded-lg text-light-text">取消</button>
              <button id="ai-create-btn" onClick={async () => {
                const name = aiCreateName.trim();
                if (!name) return;
                setAiCreating(true);
                try {
                  const { data } = await characterAPI.aiGenerate(projectId, name);
                  if (data.character) {
                    alert(`已创建角色 ${name}`);
                    setShowAiCreate(false); setAiCreateName('');
                    loadCharacters();
                  } else { alert(data.message || '生成失败'); }
                } catch (err: any) { alert(err.response?.data?.error || 'AI 生成失败'); }
                finally { setAiCreating(false); }
              }} disabled={aiCreating || !aiCreateName.trim()} className="px-4 py-2 text-sm bg-purple-500 text-white rounded-lg disabled:opacity-50">
                {aiCreating ? 'AI 生成中...' : 'AI 生成'}
              </button>
            </div>
          </div>
        </div>
      )}

      {autoUpdating && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
          <div className="bg-light-surface rounded-xl p-6 shadow-2xl flex flex-col items-center gap-3 min-w-[280px]">
            <div className="w-8 h-8 border-4 border-light-accent border-t-transparent rounded-full animate-spin" />
            <p className="text-sm text-light-text font-medium">正在分析人物...</p>
            <p className="text-xs text-light-text-secondary">已耗时 {Math.floor(elapsed / 60)} 分 {elapsed % 60} 秒</p>
          </div>
        </div>
      )}
    </div>
  );
}
