import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { inspirationAPI, projectsAPI } from '../api/client';

interface Inspiration {
  id: string; content: string; status: string; source: string | null;
  notes: string | null; createdAt: string;
}

export default function InspirationView() {
  const { id: projectId } = useParams();
  const navigate = useNavigate();
  const [projectName, setProjectName] = useState('');
  const [collected, setCollected] = useState<Inspiration[]>([]);   // 已收藏
  const [generated, setGenerated] = useState<Inspiration[]>([]);   // 新生成的（可编辑）
  const [loading, setLoading] = useState(false);
  const [mode, setMode] = useState<'free' | 'points' | 'mainline' | null>(null);
  const [pointsInput, setPointsInput] = useState('');
  const [editTexts, setEditTexts] = useState<Record<string, string>>({}); // 编辑中的文本
  const [mainLineContent, setMainLineContent] = useState('');
  const [mainLineSaving, setMainLineSaving] = useState(false);
  const [mainLineEditing, setMainLineEditing] = useState(false);

  useEffect(() => {
    if (!projectId) return;
    projectsAPI.get(projectId).then(({ data }) => setProjectName(data.project?.name || '')).catch(() => {});
    loadCollected();
    loadMainLine();
  }, [projectId]);

  const loadMainLine = async () => {
    if (!projectId) return;
    try {
      const { data } = await projectsAPI.getMainLine(projectId);
      setMainLineContent(data.content || '');
      if (!data.content) setMainLineEditing(true);
    } catch { /* ignore */ }
  };

  const saveMainLine = async () => {
    if (!projectId) return;
    setMainLineSaving(true);
    try {
      await projectsAPI.updateMainLine(projectId, mainLineContent);
      setMainLineEditing(false);
    } catch { alert('保存失败，请重试'); }
    finally { setMainLineSaving(false); }
  };

  const loadCollected = async () => {
    if (!projectId) return;
    try {
      const { data } = await inspirationAPI.list(projectId, 'collected');
      setCollected(data.inspirations || []);
    } catch { /* ignore */ }
  };

  const handleFreeGenerate = async () => {
    if (!projectId) return;
    setLoading(true);
    setMode('free');
    try {
      const { data } = await inspirationAPI.generate(projectId);
      const items = data.suggestions || [];
      setGenerated(items);
      const texts: Record<string, string> = {};
      items.forEach((item: Inspiration) => { texts[item.id] = item.content; });
      setEditTexts(texts);
    } catch { /* ignore */ }
    finally { setLoading(false); }
  };

  const handlePointsGenerate = async () => {
    if (!projectId || !pointsInput.trim()) return;
    setLoading(true);
    setMode('points');
    try {
      const { data } = await inspirationAPI.generateWithPoints(projectId, pointsInput.trim());
      const items = data.suggestions || [];
      setGenerated(items);
      const texts: Record<string, string> = {};
      items.forEach((item: Inspiration) => { texts[item.id] = item.content; });
      setEditTexts(texts);
      setPointsInput('');
    } catch { /* ignore */ }
    finally { setLoading(false); }
  };

  const handleCollect = async (item: Inspiration) => {
    const editedContent = editTexts[item.id] || item.content;
    try {
      await inspirationAPI.update(item.id, { status: 'collected', content: editedContent });
      setGenerated((prev) => prev.filter((i) => i.id !== item.id));
      loadCollected();
    } catch { /* ignore */ }
  };

  const handleDiscard = async (item: Inspiration) => {
    try {
      await inspirationAPI.update(item.id, { status: 'discarded' });
      setGenerated((prev) => prev.filter((i) => i.id !== item.id));
    } catch { /* ignore */ }
  };

  const handleDeleteCollected = async (id: string) => {
    if (!confirm('确定删除此灵感？')) return;
    try { await inspirationAPI.delete(id); loadCollected(); } catch { /* ignore */ }
  };

  return (
    <div className="min-h-screen bg-light-bg dark:bg-dark-bg flex flex-col">
      <header className="h-12 border-b border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface flex items-center px-4 gap-3 shrink-0">
        <button onClick={() => navigate(-1)} className="text-xs px-2 py-1 rounded border border-light-border/50 text-light-text-secondary hover:text-light-accent">← 返回</button>
        <span className="text-light-border">|</span>
        <span className="text-sm font-medium text-light-text">{projectName}</span>
        <span className="text-xs text-light-text-secondary">/ 灵感</span>
      </header>

      <div className="flex-1 max-w-5xl mx-auto p-6 w-full space-y-6">
        {/* Generation buttons */}
        <div className="flex items-center gap-3 flex-wrap">
          <button onClick={handleFreeGenerate} disabled={loading}
            className="text-sm px-4 py-2 rounded-lg bg-light-accent text-white hover:bg-light-accent-hover disabled:opacity-50">
            ✨ 自由生成
          </button>
          <button onClick={() => { setMode('points'); setGenerated([]); }} disabled={loading}
            className="text-sm px-4 py-2 rounded-lg border border-light-border/50 text-light-text-secondary hover:text-light-accent disabled:opacity-50">
            📝 按要点生成
          </button>
          <button onClick={() => setMode(mode === 'mainline' ? null : 'mainline')}
            className={`text-sm px-4 py-2 rounded-lg border ${mode === 'mainline' ? 'bg-blue-100 text-blue-700 border-blue-400' : 'border-light-border/50 text-light-text-secondary hover:text-light-accent'}`}>
            📜 主线设定
          </button>
          {loading && <span className="text-xs text-light-accent animate-pulse">AI 生成中...</span>}
        </div>

        {/* Main line setting */}
        {mode === 'mainline' && (
          <div className="bg-white dark:bg-dark-surface border border-light-border/50 rounded-xl p-4 space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-sm font-medium text-light-text">📜 全书主线设定</h3>
                <p className="text-xs text-light-text-secondary mt-0.5">此内容将在生成灵感、细纲和正文时作为参考提供给 AI</p>
              </div>
              <button
                onClick={mainLineEditing ? saveMainLine : () => setMainLineEditing(true)}
                disabled={mainLineSaving}
                className={`text-xs px-3 py-1.5 rounded border shrink-0 disabled:opacity-50 ${mainLineEditing ? 'bg-blue-600 text-white border-blue-600 hover:bg-blue-700' : 'border-light-border/50 text-light-text-secondary hover:text-light-accent'}`}
              >
                {mainLineSaving ? '保存中...' : mainLineEditing ? '保存' : '编辑'}
              </button>
            </div>

            {mainLineEditing ? (
              <textarea value={mainLineContent} onChange={(e) => setMainLineContent(e.target.value)}
                placeholder={`例如：
1. 主角真实身份是前朝太子，这个秘密在100章左右被揭露
2. 反派"赵无痕"实际上是主角失散多年的兄弟
3. 女主身上的玉佩是开启上古遗迹的钥匙`}
                className="w-full h-[1000px] px-4 py-3 text-sm border rounded-lg bg-white dark:bg-dark-bg focus:outline-none focus:ring-1 focus:ring-light-accent resize-y font-['Microsoft_YaHei','微软雅黑','sans-serif'] leading-relaxed"
              />
            ) : (
              <div className="w-full px-4 py-3 text-sm rounded-lg bg-yellow-50 dark:bg-yellow-900/10 text-light-text whitespace-pre-wrap font-['Microsoft_YaHei','微软雅黑','sans-serif'] leading-relaxed">
                {mainLineContent || '（暂未设定主线内容）'}
              </div>
            )}
          </div>
        )}

        {/* Points input */}
        {mode === 'points' && !loading && generated.length === 0 && (
          <div className="bg-white dark:bg-dark-surface border border-light-border/50 rounded-xl p-4 space-y-3">
            <p className="text-sm text-light-text-secondary">输入你关注的剧情要点</p>
            <textarea value={pointsInput} onChange={(e) => setPointsInput(e.target.value)}
              placeholder="例如：主角如何突破当前困境、反派的下一个阴谋..."
              className="w-full h-24 px-3 py-2 text-sm border rounded-lg bg-white dark:bg-dark-bg focus:outline-none focus:ring-1 focus:ring-light-accent resize-none" />
            <div className="flex gap-2">
              <button onClick={handlePointsGenerate} disabled={!pointsInput.trim()}
                className="px-4 py-1.5 bg-light-accent text-white rounded-lg hover:bg-light-accent-hover text-sm disabled:opacity-50">生成</button>
              <button onClick={() => setMode(null)} className="px-4 py-1.5 border border-light-border/50 text-light-text-secondary rounded-lg hover:text-light-text text-sm">取消</button>
            </div>
          </div>
        )}

        {/* Generated cards (editable) */}
        {generated.length > 0 && (
          <div className="space-y-3">
            <h3 className="text-sm font-medium text-light-text">生成结果</h3>
            {generated.map((item, i) => (
              <div key={item.id} className="bg-white dark:bg-dark-surface border border-light-border/50 rounded-xl p-4">
                <div className="flex gap-3">
                  <span className="text-light-accent font-bold text-sm shrink-0 w-5 text-right">{i + 1}</span>
                  <div className="flex-1 min-w-0">
                    <textarea
                      value={editTexts[item.id] || ''}
                      onChange={(e) => setEditTexts({ ...editTexts, [item.id]: e.target.value })}
                      className="w-full text-sm text-light-text bg-transparent resize-y border border-transparent focus:border-light-accent/30 focus:outline-none rounded p-1 min-h-[60px]"
                    />
                    <div className="flex gap-2 mt-2">
                      <button onClick={() => handleCollect(item)}
                        className="text-xs px-3 py-1 rounded bg-green-600 text-white hover:bg-green-700">⭐ 收藏</button>
                      <button onClick={() => handleDiscard(item)}
                        className="text-xs px-3 py-1 rounded border border-red-200 text-red-500 hover:bg-red-50">🗑 废弃</button>
                    </div>
                  </div>
                </div>
              </div>
            ))}
            <div className="flex gap-2 pt-1">
              <button onClick={handleFreeGenerate} disabled={loading}
                className="text-xs px-3 py-1.5 rounded border border-dashed border-light-accent/30 text-light-accent hover:bg-light-accent/5 disabled:opacity-50">⟳ 自由生成</button>
              <button onClick={() => { setMode('points'); setGenerated([]); }}
                className="text-xs px-3 py-1.5 rounded border border-dashed border-light-border/50 text-light-text-secondary hover:text-light-accent">📝 按要点生成</button>
            </div>
          </div>
        )}

        {/* Collected inspirations */}
        <div>
          <h3 className="text-sm font-medium text-light-text mb-3">已收藏灵感 {collected.length > 0 && `（${collected.length}）`}</h3>
          {collected.length === 0 ? (
            <div className="text-sm text-light-text-secondary text-center py-10 bg-white dark:bg-dark-surface border border-light-border/50 rounded-xl">
              暂无已收藏的灵感
            </div>
          ) : (
            <div className="space-y-2">
              {collected.map((item) => (
                <div key={item.id} className="bg-white dark:bg-dark-surface border border-light-border/50 rounded-xl p-4 flex items-start justify-between gap-3">
                  <div className="flex-1 min-w-0">
                    <div className="text-sm text-light-text">{item.content}</div>
                    <div className="text-xs text-light-text-secondary mt-1">
                      {item.source && <span className="mr-2">来源：{item.source}</span>}
                      {item.notes && <span>备注：{item.notes}</span>}
                    </div>
                  </div>
                  <button onClick={() => handleDeleteCollected(item.id)}
                    className="text-xs text-red-400 hover:text-red-600 shrink-0">✕</button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
