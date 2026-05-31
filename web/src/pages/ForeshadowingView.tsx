import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { foreshadowingAPI, inspirationAPI, projectsAPI } from '../api/client';

interface Foreshadowing {
  id: string; title: string; description: string | null; type: string | null;
  attractionLevel: string | null; logicIssues: string | null;
  purpose: string | null; futureResolution: string | null; relatedPlotNode: string | null;
  actualResolution: string | null; status: string;
  resolvedInChapterId: string | null;
  chapter: { id: string; title: string } | null;
  character: { id: string; name: string } | null;
}

const TYPE_LABELS: Record<string, string> = { '核心主线伏笔': '核心主线', '阶段剧情伏笔': '阶段剧情', '本章有效钩子': '有效钩子' };
const ATTR_LABELS: Record<string, string> = { '重点保留': '⭐ 重点保留', '本篇闭环': '本篇闭环', '追读悬念': '🔗 追读悬念' };
const STATUS_LABELS: Record<string, string> = { pending: '已埋', partially_revealed: '部分揭示', fulfilled: '已回收', deprecated: '已作废' };
const STATUS_BG: Record<string, string> = {
  pending: 'bg-yellow-50 text-yellow-700',
  partially_revealed: 'bg-blue-50 text-blue-700',
  fulfilled: 'bg-green-50 text-green-700',
  deprecated: 'bg-gray-100 text-gray-500',
};

export default function ForeshadowingView() {
  const { id: projectId } = useParams();
  const navigate = useNavigate();
  const [items, setItems] = useState<Foreshadowing[]>([]);
  const [projectName, setProjectName] = useState('');
  const [loading, setLoading] = useState(true);
  const [analyzing, setAnalyzing] = useState<string | null>(null);
  const [showFulfilled, setShowFulfilled] = useState(false);
  const [filter, setFilter] = useState<string>('all');

  useEffect(() => {
    if (!projectId) return;
    projectsAPI.get(projectId).then(({ data }) => setProjectName(data.project?.name || '')).catch(() => {});
    load();
  }, [projectId]);

  const load = async () => {
    if (!projectId) return;
    try {
      const { data } = await foreshadowingAPI.list(projectId);
      setItems(data.foreshadowings || []);
    } catch { /* ignore */ }
    finally { setLoading(false); }
  };

  const handleStatusToggle = async (item: Foreshadowing) => {
    const cycle: Record<string, string> = { pending: 'partially_revealed', partially_revealed: 'fulfilled', fulfilled: 'pending', deprecated: 'pending' };
    try { await foreshadowingAPI.update(item.id, { status: cycle[item.status] || 'pending' }); load(); } catch { /* ignore */ }
  };

  const handleReAnalyze = async (id: string) => {
    setAnalyzing(id);
    try {
      const { data } = await foreshadowingAPI.analyze(id);
      if (data.foreshadowing) load();
      alert(data.message || '分析完成');
    } catch { alert('分析失败'); }
    finally { setAnalyzing(null); }
  };

  const handleCollectResolution = async (item: Foreshadowing) => {
    const text = item.futureResolution || item.actualResolution || item.purpose;
    if (!text) return;
    try { await inspirationAPI.create(projectId!, { content: text, source: '伏笔回收路径', status: 'collected' }); alert('已收藏'); } catch { /* ignore */ }
  };

  const filtered = filter === 'all' ? items : filter === 'pending' ? items.filter((i) => i.status !== 'fulfilled') : items.filter((i) => i.status === filter);

  return (
    <div className="min-h-screen bg-light-bg dark:bg-dark-bg flex flex-col">
      <header className="h-12 border-b border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface flex items-center px-4 gap-3 shrink-0">
        <button onClick={() => navigate(-1)} className="text-xs px-2 py-1 rounded border border-light-border/50 text-light-text-secondary hover:text-light-accent">← 返回</button>
        <span className="text-light-border">|</span>
        <span className="text-sm font-medium text-light-text">{projectName}</span>
        <span className="text-xs text-light-text-secondary">/ 伏笔</span>
      </header>

      <div className="flex-1 max-w-5xl mx-auto p-6 w-full">
        {loading ? (
          <div className="text-sm text-light-text-secondary text-center py-10">加载中...</div>
        ) : items.length === 0 ? (
          <div className="text-sm text-light-text-secondary text-center py-10">暂无伏笔</div>
        ) : (
          <div className="space-y-4">
            {/* Filters */}
            <div className="flex items-center gap-2">
              {[
                { key: 'all', label: `全部 (${items.length})` },
                { key: 'pending', label: `待处理 (${items.filter((i) => i.status !== 'fulfilled').length})` },
                { key: 'fulfilled', label: `已回收 (${items.filter((i) => i.status === 'fulfilled').length})` },
                { key: 'deprecated', label: `已作废 (${items.filter((i) => i.status === 'deprecated').length})` },
              ].map((f) => (
                <button key={f.key} onClick={() => setFilter(f.key)}
                  className={`text-xs px-3 py-1.5 rounded border ${filter === f.key ? 'bg-light-accent text-white border-light-accent' : 'border-light-border/50 text-light-text-secondary hover:text-light-accent'}`}>
                  {f.label}
                </button>
              ))}
            </div>

            {/* Cards */}
            {filtered.map((item) => (
              <div key={item.id} className={`rounded-xl border p-4 shadow-sm bg-white dark:bg-dark-surface ${item.logicIssues ? 'border-red-300' : 'border-light-border/50'}`}>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex-1 min-w-0 space-y-2">
                    {/* Tags */}
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {item.type && <span className="text-xs px-1.5 py-0.5 rounded bg-light-accent/10 text-light-accent font-medium">{TYPE_LABELS[item.type] || item.type}</span>}
                      {item.attractionLevel && <span className="text-xs px-1.5 py-0.5 rounded border text-light-text-secondary">{ATTR_LABELS[item.attractionLevel] || item.attractionLevel}</span>}
                      <button onClick={() => handleStatusToggle(item)}
                        className={`text-xs px-1.5 py-0.5 rounded cursor-pointer ${STATUS_BG[item.status] || 'bg-gray-50 text-gray-600'}`}>
                        {STATUS_LABELS[item.status] || item.status} ↻
                      </button>
                    </div>
                    {/* Title */}
                    <div className="font-medium text-light-text text-base">{item.title}</div>
                    {/* Chapter */}
                    {item.chapter && <div className="text-xs text-light-accent">📖 第{item.chapter.id ? '?' : ''}章 {item.chapter.title}</div>}
                    {/* Logic issues */}
                    {item.logicIssues && <div className="p-2 bg-red-50 border border-red-200 rounded text-xs text-red-700">⚠️ {item.logicIssues}</div>}
                    {/* Purpose */}
                    {item.purpose && <div className="text-sm text-light-text-secondary"><span className="text-light-accent font-medium">作用：</span>{item.purpose}</div>}
                    {/* Resolution */}
                    {item.status === 'fulfilled' && item.actualResolution ? (
                      <div className="p-3 bg-green-50 border border-green-200 rounded text-sm text-green-700">回收方式：{item.actualResolution}</div>
                    ) : item.futureResolution ? (
                      <div className="p-3 bg-light-bg border border-light-border/50 rounded text-sm text-light-text-secondary flex items-start justify-between gap-2">
                        <span>回收方向：{item.futureResolution}</span>
                        <button onClick={() => handleCollectResolution(item)} className="shrink-0 text-light-accent hover:text-light-accent-hover whitespace-nowrap text-xs">⭐ 收藏</button>
                      </div>
                    ) : null}
                    {/* Related plot */}
                    {item.relatedPlotNode && <div className="text-xs text-light-text-secondary italic">关联：{item.relatedPlotNode}</div>}
                  </div>
                  {/* Actions */}
                  <div className="flex flex-col gap-1 shrink-0">
                    <button onClick={() => handleReAnalyze(item.id)} disabled={analyzing === item.id}
                      className="text-xs px-2 py-1 rounded border border-orange-400/50 text-orange-600 hover:bg-orange-50 disabled:opacity-50">
                      {analyzing === item.id ? '分析中...' : '🔄 重新分析'}
                    </button>
                    <button onClick={async () => { if (!confirm('确定删除？')) return; try { await foreshadowingAPI.delete(item.id); load(); } catch { /* ignore */ } }}
                      className="text-xs px-2 py-1 rounded border border-red-200 text-red-500 hover:bg-red-50">
                      删除
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
