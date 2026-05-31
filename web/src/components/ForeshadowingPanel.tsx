import { useState, useEffect } from 'react';
import { foreshadowingAPI, knowledgeAPI, inspirationAPI } from '../api/client';


interface Foreshadowing {
  id: string; title: string; description: string | null; type: string | null;
  attractionLevel: string | null; logicIssues: string | null;
  purpose: string | null; futureResolution: string | null; relatedPlotNode: string | null;
  actualResolution: string | null; status: string;
  resolvedInChapterId: string | null;
  chapter: { id: string; title: string } | null;
}

interface Props { projectId: string; onNavigateChapter?: (chapterId: string) => void; }

const TYPE_LABELS: Record<string, string> = { '核心主线伏笔': '核心主线', '阶段剧情伏笔': '阶段剧情', '本章有效钩子': '有效钩子' };
const ATTR_LABELS: Record<string, string> = { '重点保留': '⭐ 重点保留', '本篇闭环': '本篇闭环', '追读悬念': '🔗 追读悬念' };
const STATUS_LABELS: Record<string, string> = { pending: '已埋', partially_revealed: '部分揭示', fulfilled: '已回收', deprecated: '已作废' };
const STATUS_BG: Record<string, string> = {
  pending: 'bg-yellow-50 text-yellow-700 hover:bg-yellow-100',
  partially_revealed: 'bg-blue-50 text-blue-700 hover:bg-blue-100',
  fulfilled: 'bg-green-50 text-green-700 hover:bg-green-100',
  deprecated: 'bg-gray-100 text-gray-500',
};

export default function ForeshadowingPanel({ projectId, onNavigateChapter }: Props) {
  const [items, setItems] = useState<Foreshadowing[]>([]);
  const [loading, setLoading] = useState(true);
  const [aiDetecting, setAiDetecting] = useState(false);
  const [showFulfilled, setShowFulfilled] = useState(false);

  const load = async () => {
    try { const { data } = await foreshadowingAPI.list(projectId); setItems(data.foreshadowings); }
    catch { /* ignore */ } finally { setLoading(false); }
  };

  useEffect(() => { load(); }, [projectId]);

  const handleStatusToggle = async (item: Foreshadowing) => {
    const cycle: Record<string, string> = { pending: 'partially_revealed', partially_revealed: 'fulfilled', fulfilled: 'pending', deprecated: 'pending' };
    const newStatus = cycle[item.status] || 'pending';
    try {
      await foreshadowingAPI.update(item.id, { status: newStatus });
      if (newStatus === 'fulfilled') setShowFulfilled(true);
      load();
    }
    catch { /* ignore */ }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('确定删除此伏笔？')) return;
    try { await foreshadowingAPI.delete(id); load(); }
    catch { /* ignore */ }
  };

  const handleCollectResolution = async (item: Foreshadowing) => {
    const text = item.futureResolution || item.actualResolution || item.purpose;
    if (!text) return;
    try { await inspirationAPI.create(projectId, { content: text, source: '伏笔回收路径', status: 'collected' }); }
    catch { /* ignore */ }
  };

  const handleAiDetect = async () => {
    setAiDetecting(true);
    try {
      const { data } = await knowledgeAPI.aiDetectForeshadowings(projectId);
      alert(data.message || '分析完成');
      load();
    } catch (err: any) { alert(err.response?.data?.error || 'AI 分析失败'); }
    finally { setAiDetecting(false); }
  };

  const renderItem = (item: Foreshadowing) => (
    <div key={item.id} className={`rounded-lg border p-3 text-sm ${item.logicIssues ? 'border-red-300 bg-red-50/50' : 'border-light-border/50 bg-light-surface dark:bg-dark-surface'}`}>
      <div className="flex items-start justify-between gap-2">
        <div className="flex-1 min-w-0 space-y-1.5">
          <div className="flex items-center gap-1.5 flex-wrap">
            {item.type && <span className="text-xs px-1.5 py-0.5 rounded bg-light-accent/10 text-light-accent font-medium">{TYPE_LABELS[item.type] || item.type}</span>}
            {item.attractionLevel && <span className="text-xs px-1.5 py-0.5 rounded border text-light-text-secondary">{ATTR_LABELS[item.attractionLevel] || item.attractionLevel}</span>}
            <span className={`text-xs px-1.5 py-0.5 rounded cursor-pointer ${STATUS_BG[item.status] || 'bg-gray-50 text-gray-600'}`} onClick={() => handleStatusToggle(item)} title="点击切换：已埋→部分揭示→已回收→已埋">
              {STATUS_LABELS[item.status] || item.status} ↻
            </span>
          </div>
          <div className="font-medium text-light-text dark:text-dark-text">{item.title}</div>
          {item.chapter && <button onClick={() => onNavigateChapter?.(item.chapter!.id)} className="text-xs text-light-accent hover:underline">📖 {item.chapter.title}</button>}
          {item.logicIssues && (
            <div className="p-2 bg-red-50 border border-red-200 rounded text-xs text-red-700">⚠️ {item.logicIssues}</div>
          )}
          {item.purpose && <div className="text-xs text-light-text-secondary"><span className="text-light-accent">作用：</span>{item.purpose}</div>}
          {item.status === 'fulfilled' && item.actualResolution ? (
            <div className="p-2 bg-green-50 border border-green-200 rounded text-xs text-green-700">回收方式：{item.actualResolution}</div>
          ) : item.futureResolution ? (
            <div className="p-2 bg-light-bg border border-light-border/50 rounded text-xs text-light-text-secondary flex items-start justify-between gap-2">
              <span>回收方向：{item.futureResolution}</span>
              <button onClick={() => handleCollectResolution(item)} className="shrink-0 text-light-accent hover:text-light-accent-hover whitespace-nowrap">⭐ 收藏</button>
            </div>
          ) : null}
          {item.relatedPlotNode && <div className="text-xs text-light-text-secondary italic">关联：{item.relatedPlotNode}</div>}
        </div>
        <div className="flex flex-col gap-1 shrink-0 self-start">
          <button onClick={async () => {
            try { const { data } = await foreshadowingAPI.analyze(item.id); if (data.foreshadowing) load(); alert(data.message || '分析完成'); } catch { alert('分析失败'); }
          }} className="text-xs px-1.5 py-0.5 rounded border border-orange-400/50 text-orange-600 hover:bg-orange-50">🔄</button>
          <button onClick={() => handleDelete(item.id)} className="text-xs text-red-400 hover:text-red-600">✕</button>
        </div>
      </div>
    </div>
  );

  if (loading) return <div className="p-4 text-sm text-light-text-secondary">加载中...</div>;

  const pending = items.filter((i) => i.status !== 'fulfilled');
  const fulfilled = items.filter((i) => i.status === 'fulfilled');

  return (
    <div className="flex flex-col h-full">
      <div className="px-3 py-2 border-b flex items-center justify-between shrink-0">
        <span className="text-xs text-light-text-secondary">{pending.length} 待处理 · <button onClick={() => setShowFulfilled(!showFulfilled)} className="hover:text-light-accent">{fulfilled.length} 已回收 {showFulfilled ? '▼' : '▶'}</button></span>
        <div className="flex gap-1">
          <button onClick={handleAiDetect} disabled={aiDetecting} className="text-xs px-2 py-0.5 rounded border border-light-border/50 text-light-text-secondary hover:text-light-accent">
            {aiDetecting ? '分析中...' : 'AI 识别'}
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-2 space-y-2">
        {items.length === 0 ? (
          <div className="p-4 text-sm text-center text-light-text-secondary">暂无伏笔，点击"AI 识别"分析</div>
        ) : (<>
          {pending.map((item) => renderItem(item))}
          {fulfilled.length > 0 && (
            <div className="border-t border-light-border/50 pt-2 mt-2">
              <button onClick={() => setShowFulfilled(!showFulfilled)} className="flex items-center gap-1 text-xs text-light-text-secondary hover:text-light-text w-full py-1">
                <span>{showFulfilled ? '▼' : '▶'}</span> 已回收 ({fulfilled.length})
              </button>
              {showFulfilled && fulfilled.map((item) => renderItem(item))}
            </div>
          )}
        </>)}
      </div>
    </div>
  );
}
