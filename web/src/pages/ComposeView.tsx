import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { expandAPI, outlineAPI, inspirationAPI, chaptersAPI, projectsAPI } from '../api/client';

interface Inspiration {
  id: string; content: string; status: string; source: string | null;
  notes: string | null; createdAt: string;
}

export default function ComposeView() {
  const { id: projectId } = useParams();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [chapterId, setChapterId] = useState<string | null>(null);
  const [chapterTitle, setChapterTitle] = useState('');

  // Step 1: 灵感收集
  const [step, setStep] = useState(1);
  const [points, setPoints] = useState<string[]>(['']);
  const [draft, setDraft] = useState('');
  const [preview, setPreview] = useState('');
  const [revisionNotes, setRevisionNotes] = useState('');

  // Right sidebar: collected inspirations
  const [collected, setCollected] = useState<Inspiration[]>([]);

  // Generation modal
  const [showGenModal, setShowGenModal] = useState(false);
  const [genMode, setGenMode] = useState<'free' | 'points' | null>(null);
  const [genPoints, setGenPoints] = useState('');
  const [genResults, setGenResults] = useState<Inspiration[]>([]);
  const [genEditTexts, setGenEditTexts] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!projectId) return;
    chaptersAPI.create(projectId, { title: '新章节' }).then(({ data }) => {
      setChapterId(data.chapter.id);
      setChapterTitle(data.chapter.title || '新章节');
    }).catch(() => setError('创建章节失败'));
    loadCollected();
  }, [projectId]);

  const loadCollected = async () => {
    if (!projectId) return;
    try {
      const { data } = await inspirationAPI.list(projectId, 'collected');
      setCollected(data.inspirations || []);
    } catch { /* ignore */ }
  };

  const addPoint = () => setPoints((prev) => [...prev, '']);
  const removePoint = (i: number) => setPoints((prev) => prev.filter((_, idx) => idx !== i));
  const updatePoint = (i: number, val: string) => setPoints((prev) => prev.map((p, idx) => idx === i ? val : p));
  const addInspiration = (content: string) => {
    setPoints((prev) => {
      const next = [...prev];
      const lastIdx = next.length - 1;
      if (next[lastIdx]?.trim() === '') next[lastIdx] = content;
      else next.push(content);
      return next;
    });
  };

  // ---- Generation modal handlers (matching InspirationView) ----
  const handleFreeGen = async () => {
    if (!projectId) return;
    setLoading(true); setGenMode('free');
    try {
      const { data } = await inspirationAPI.generate(projectId);
      const items = data.suggestions || [];
      setGenResults(items);
      const texts: Record<string, string> = {};
      items.forEach((item: Inspiration) => { texts[item.id] = item.content; });
      setGenEditTexts(texts);
      setShowGenModal(true);
    } catch { /* ignore */ }
    finally { setLoading(false); }
  };

  const handleFreeGenFromPoints = async () => {
    if (!projectId || !genPoints.trim()) return;
    setLoading(true); setGenMode('points');
    try {
      const { data } = await inspirationAPI.generateWithPoints(projectId, genPoints.trim());
      const items = data.suggestions || [];
      setGenResults(items);
      const texts: Record<string, string> = {};
      items.forEach((item: Inspiration) => { texts[item.id] = item.content; });
      setGenEditTexts(texts);
      setGenPoints('');
      setShowGenModal(true);
    } catch { /* ignore */ }
    finally { setLoading(false); }
  };

  const handleGenCollect = async (item: Inspiration) => {
    const editedContent = genEditTexts[item.id] || item.content;
    try {
      await inspirationAPI.update(item.id, { status: 'collected', content: editedContent });
      setGenResults((prev) => prev.filter((i) => i.id !== item.id));
      loadCollected();
    } catch { /* ignore */ }
  };

  const handleGenDiscard = async (item: Inspiration) => {
    try {
      await inspirationAPI.update(item.id, { status: 'discarded' });
      setGenResults((prev) => prev.filter((i) => i.id !== item.id));
    } catch { /* ignore */ }
  };

  const handleGenAdoptAll = () => {
    for (const item of genResults) {
      addInspiration(genEditTexts[item.id] || item.content);
    }
    setShowGenModal(false);
    setGenResults([]);
  };
  // ---- End generation modal handlers ----

  const handleGenerateDraft = async () => {
    const valid = points.filter((p) => p.trim());
    if (valid.length < 1) { setError('请至少输入一个梗概'); return; }
    if (!chapterId) { setError('章节还未创建'); return; }
    setError(''); setLoading(true);
    try {
      const { data } = await outlineAPI.generateDraftFromPoints(projectId!, chapterId, valid);
      if (data.draft) { setDraft(data.draft); setStep(2); }
      else { setError(data.message || '生成失败'); }
    } catch { setError('生成失败'); }
    finally { setLoading(false); }
  };

  const [previewText, setPreviewText] = useState('');

  const stripHtml = (html: string) => html.replace(/<[^>]*>/g, '').trim();
  const toHtml = (text: string) => {
    if (!text) return '';
    return text.split(/\n\s*\n/).map((p) => `<p>${p.trim().replace(/\n/g, '<br>')}</p>`).join('\n');
  };

  const handleGenerateChapter = async () => {
    if (!draft.trim() || !chapterId) return;
    setLoading(true); setError('');
    try {
      const { data } = await expandAPI.expand(projectId!, chapterId, [draft], revisionNotes || undefined, preview || undefined);
      if (data.content) { setPreview(data.content); setPreviewText(stripHtml(data.content)); setStep(3); setRevisionNotes(''); }
      else { setError('生成失败'); }
    } catch { setError('扩写失败'); }
    finally { setLoading(false); }
  };

  const handleConfirm = async () => {
    if (!chapterId || !previewText) return;
    setLoading(true);
    try {
      const html = toHtml(previewText);
      await chaptersAPI.update(chapterId, { content: html });
      navigate(`/project/${projectId}?focus=${chapterId}`);
    } catch { setError('保存失败'); }
    finally { setLoading(false); }
  };

  const handleDeleteInspiration = async (id: string) => {
    if (!confirm('确定删除此灵感？')) return;
    try { await inspirationAPI.delete(id); loadCollected(); } catch { /* ignore */ }
  };

  const stepLabel = ['', '📝 灵感收集', '📋 大纲草稿', '📄 稿件预览'];

  return (
    <div className="min-h-screen bg-light-bg dark:bg-dark-bg flex flex-col">
      <header className="h-12 border-b border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface flex items-center px-4 gap-3 shrink-0">
        <button onClick={() => navigate(-1)} className="text-xs px-2 py-1 rounded border border-light-border/50 text-light-text-secondary hover:text-light-accent">← 返回</button>
        <span className="text-light-border">|</span>
        <span className="text-sm font-medium text-light-text">创作新章节</span>
        <span className="text-xs text-light-text-secondary">{stepLabel[step]}</span>
      </header>

      <div className="flex flex-1 overflow-hidden">
        {/* Left: Main 3-step area */}
        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {error && <div className="text-xs text-red-500 bg-red-50 p-3 rounded-lg">{error}</div>}

          {/* Step 1: 灵感收集 */}
          {step === 1 && (
            <>
              <div className="space-y-2">
                {points.map((point, i) => (
                  <div key={i} className="flex items-start gap-2">
                    <span className="text-sm text-light-accent w-6 text-right shrink-0 mt-2">{i + 1}.</span>
                    <textarea value={point} onChange={(e) => updatePoint(i, e.target.value)}
                      placeholder={`梗概 ${i + 1}`} rows={3}
                      className="flex-1 px-3 py-2 text-sm border border-light-border rounded-lg bg-white dark:bg-dark-bg focus:outline-none focus:ring-1 focus:ring-light-accent resize-none" />
                    {points.length > 1 && <button onClick={() => removePoint(i)} className="text-red-400 hover:text-red-600 text-xs mt-2">✕</button>}
                  </div>
                ))}
              </div>
              <div className="flex items-center gap-2 pt-1 flex-wrap">
                <button onClick={addPoint} className="text-xs px-3 py-1.5 rounded border border-light-border/50 text-light-text-secondary hover:text-light-accent">+ 添加梗概</button>
                <button onClick={handleFreeGen} disabled={loading}
                  className="text-xs px-3 py-1.5 rounded border border-yellow-400/50 text-yellow-600 hover:bg-yellow-50 disabled:opacity-50">✨ 自由生成</button>
                <button onClick={() => { setGenPoints(''); setGenMode('points'); }}
                  className="text-xs px-3 py-1.5 rounded border border-green-400/50 text-green-600 hover:bg-green-50">📝 按要点生成</button>
                <button onClick={handleGenerateDraft} disabled={loading || !chapterId}
                  className="text-xs px-4 py-1.5 rounded bg-light-accent text-white hover:bg-light-accent-hover disabled:opacity-50 ml-auto">
                  {loading ? '生成中...' : '下一步：梳理本章细纲 →'}
                </button>
              </div>

              {/* Points input for 按要点生成 */}
              {genMode === 'points' && !showGenModal && (
                <div className="bg-white dark:bg-dark-surface border border-light-border/50 rounded-xl p-4 space-y-3">
                  <p className="text-sm text-light-text-secondary">输入你关注的剧情要点</p>
                  <textarea value={genPoints} onChange={(e) => setGenPoints(e.target.value)}
                    placeholder="例如：主角如何突破当前困境、反派的下一个阴谋..."
                    className="w-full h-24 px-3 py-2 text-sm border rounded-lg bg-white dark:bg-dark-bg focus:outline-none focus:ring-1 focus:ring-light-accent resize-none" />
                  <div className="flex gap-2">
                    <button onClick={handleFreeGenFromPoints} disabled={!genPoints.trim()}
                      className="px-4 py-1.5 bg-light-accent text-white rounded-lg hover:bg-light-accent-hover text-sm disabled:opacity-50">生成</button>
                    <button onClick={() => setGenMode(null)} className="px-4 py-1.5 border border-light-border/50 text-light-text-secondary rounded-lg hover:text-light-text text-sm">取消</button>
                  </div>
                </div>
              )}
            </>
          )}

          {/* Step 2: 大纲草稿 */}
          {step === 2 && (
            <>
              <textarea value={draft} onChange={(e) => setDraft(e.target.value)}
                className="w-full h-64 px-4 py-3 text-sm border border-light-border rounded-lg bg-white dark:bg-dark-bg focus:outline-none focus:ring-1 focus:ring-light-accent resize-y" />
              <div className="flex items-center gap-2">
                <button onClick={() => setStep(1)} className="text-xs px-3 py-1.5 rounded border border-light-border/50 text-light-text-secondary hover:text-light-accent">← 上一步</button>
                <button onClick={handleGenerateDraft} disabled={loading}
                  className="text-xs px-3 py-1.5 rounded border border-light-border/50 text-light-text-secondary hover:text-light-accent">
                  {loading ? '生成中...' : '重新生成'}
                </button>
                <button onClick={handleGenerateChapter} disabled={loading || !draft.trim()}
                  className="text-xs px-4 py-1.5 rounded bg-light-accent text-white hover:bg-light-accent-hover disabled:opacity-50 ml-auto">
                  {loading ? '生成中...' : '下一步：生成本章正式稿件 →'}
                </button>
              </div>
            </>
          )}

          {/* Step 3: 稿件预览 */}
          {step === 3 && (
            <>
              <textarea value={previewText} onChange={(e) => setPreviewText(e.target.value)}
                className="w-full min-h-[800px] max-h-[1000px] px-4 py-3 text-sm border border-light-border rounded-lg bg-white dark:bg-dark-bg focus:outline-none focus:ring-1 focus:ring-light-accent resize-y font-['Microsoft_YaHei','微软雅黑','sans-serif'] leading-relaxed" />
              <div className="flex gap-3 items-start">
                <div className="flex-1">
                  <textarea value={revisionNotes} onChange={(e) => setRevisionNotes(e.target.value)}
                    placeholder="输入修改意见（可选）..." rows={3}
                    className="w-full px-3 py-2 text-sm border border-light-border rounded-lg bg-white dark:bg-dark-bg focus:outline-none focus:ring-1 focus:ring-light-accent resize-none" />
                </div>
                <button onClick={handleGenerateChapter} disabled={loading || !draft.trim()}
                  className="text-xs px-4 py-2 rounded bg-light-accent text-white hover:bg-light-accent-hover disabled:opacity-50 shrink-0">
                  {loading ? '生成中...' : '重新生成'}
                </button>
              </div>
              <div className="flex items-center gap-2">
                <button onClick={() => setStep(2)} className="text-xs px-3 py-1.5 rounded border border-light-border/50 text-light-text-secondary hover:text-light-accent">← 上一步</button>
                <button onClick={handleConfirm} disabled={loading || !preview}
                  className="text-xs px-4 py-1.5 rounded bg-green-600 text-white hover:bg-green-700 disabled:opacity-50 ml-auto">
                  {loading ? '保存中...' : '✅ 确认使用并跳转'}
                </button>
              </div>
            </>
          )}
        </div>

        {/* Right: 已收藏灵感 */}
        <div className="w-80 border-l border-light-border/50 bg-light-sidebar dark:bg-dark-sidebar flex flex-col">
          <div className="px-3 py-2 border-b border-light-border/50 shrink-0">
            <span className="text-xs font-medium text-light-text-secondary">已收藏灵感（{collected.length}）</span>
          </div>
          <div className="flex-1 overflow-y-auto p-2 space-y-2">
            {collected.length === 0 ? (
              <div className="text-xs text-light-text-secondary text-center py-8">暂无已收藏灵感</div>
            ) : collected.map((item) => (
              <div key={item.id} className="bg-white dark:bg-dark-surface border border-light-border/50 rounded-lg p-3 space-y-2">
                <p className="text-xs text-light-text leading-relaxed line-clamp-4">{item.content}</p>
                <div className="flex gap-1.5">
                  <button onClick={() => { addInspiration(item.content); }}
                    className="text-xs px-2 py-1 rounded bg-light-accent text-white hover:bg-light-accent-hover">选入梗概</button>
                  <button onClick={() => handleDeleteInspiration(item.id)}
                    className="text-xs px-2 py-1 rounded border border-red-200 text-red-500 hover:bg-red-50">删除</button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Generation result modal */}
      {showGenModal && genResults.length > 0 && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50" onClick={() => setShowGenModal(false)}>
          <div className="bg-light-surface dark:bg-dark-surface rounded-xl w-full max-w-2xl max-h-[80vh] flex flex-col mx-4 border shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between px-5 py-4 border-b shrink-0">
              <h3 className="text-base font-bold text-light-text">生成结果</h3>
              <button onClick={() => { setShowGenModal(false); }} className="text-xl leading-none text-light-text-secondary hover:text-light-text">&times;</button>
            </div>
            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {genResults.map((item, i) => (
                <div key={item.id} className="bg-light-bg dark:bg-dark-bg border border-light-border/50 rounded-xl p-4">
                  <div className="flex gap-3">
                    <span className="text-light-accent font-bold text-sm shrink-0 w-5 text-right">{i + 1}</span>
                    <div className="flex-1 min-w-0">
                      <textarea value={genEditTexts[item.id] || ''}
                        onChange={(e) => setGenEditTexts({ ...genEditTexts, [item.id]: e.target.value })}
                        className="w-full text-sm text-light-text bg-transparent resize-y border border-transparent focus:border-light-accent/30 focus:outline-none rounded p-1 min-h-[60px]" />
                      <div className="flex gap-2 mt-2">
                        <button onClick={() => handleGenCollect(item)}
                          className="text-xs px-3 py-1 rounded bg-green-600 text-white hover:bg-green-700">⭐ 收藏</button>
                        <button onClick={() => handleGenDiscard(item)}
                          className="text-xs px-3 py-1 rounded border border-red-200 text-red-500 hover:bg-red-50">🗑 废弃</button>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
            <div className="flex items-center justify-between px-5 py-3 border-t shrink-0">
              <button onClick={() => { setShowGenModal(false); setGenResults([]); }}
                className="text-xs px-3 py-1.5 rounded border border-light-border/50 text-light-text-secondary">关闭</button>
              <div className="flex gap-2">
                <button onClick={handleFreeGen} disabled={loading}
                  className="text-xs px-3 py-1.5 rounded border border-dashed border-light-accent/30 text-light-accent hover:bg-light-accent/5 disabled:opacity-50">⟳ 自由生成</button>
                <button onClick={handleGenAdoptAll}
                  className="text-xs px-4 py-1.5 rounded bg-light-accent text-white hover:bg-light-accent-hover">全部选入梗概</button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
