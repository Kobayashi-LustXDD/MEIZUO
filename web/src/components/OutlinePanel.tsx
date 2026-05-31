import { useState, useEffect } from 'react';
import { expandAPI, outlineAPI, inspirationAPI } from '../api/client';

interface Props {
  projectId: string;
  chapterId: string | null;
  onContentUpdated: (html: string) => void;
}

export default function OutlinePanel({ projectId, chapterId, onContentUpdated }: Props) {
  const [step, setStep] = useState(1); // 1=灵感收集, 2=大纲草稿, 3=稿件预览
  const [collapsed, setCollapsed] = useState(true);
  const [points, setPoints] = useState<string[]>(['']);
  const [draft, setDraft] = useState('');
  const [preview, setPreview] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [inspirations, setInspirations] = useState<any[]>([]);
  const [showInspirations, setShowInspirations] = useState(false);
  const [showPointsInput, setShowPointsInput] = useState(false);
  const [revisionNotes, setRevisionNotes] = useState('');
  const [pointsInput, setPointsInput] = useState('');

  useEffect(() => {
    if (showInspirations) {
      inspirationAPI.list(projectId, 'collected').then(({ data }) => {
        setInspirations(data.inspirations || []);
      }).catch(() => {});
    }
  }, [showInspirations, projectId]);

  const stepLabel = ['', '📝 灵感收集', '📋 大纲草稿', '📄 稿件预览'];

  const addPoint = () => setPoints((prev) => [...prev, '']);
  const removePoint = (i: number) => setPoints((prev) => prev.filter((_, idx) => idx !== i));
  const updatePoint = (i: number, val: string) => setPoints((prev) => prev.map((p, idx) => idx === i ? val : p));

  const handleGenerateDraft = async () => {
    const valid = points.filter((p) => p.trim());
    if (valid.length < 1) { setError('请至少输入一个要点'); return; }
    if (!chapterId) { setError('请先选择章节'); return; }
    setError(''); setLoading(true);
    try {
      const { data } = await outlineAPI.generateDraftFromPoints(projectId, chapterId, valid);
      if (data.draft) { setDraft(data.draft); setStep(2); }
      else { setError(data.message || '生成失败'); }
    } catch { setError('生成失败'); }
    finally { setLoading(false); }
  };

  const handleGenerateChapter = async () => {
    if (!draft.trim() || !chapterId) return;
    setLoading(true); setError('');
    try {
      const { data } = await expandAPI.expand(projectId, chapterId, [draft], revisionNotes || undefined, preview || undefined);
      if (data.content) { setPreview(data.content); setStep(3); setRevisionNotes(''); }
      else { setError('生成失败'); }
    } catch { setError('扩写失败'); }
    finally { setLoading(false); }
  };

  const handleConfirm = () => {
    if (preview) { onContentUpdated(preview); setCollapsed(true); }
  };

  const addInspiration = (content: string) => {
    setPoints((prev) => {
      const next = [...prev];
      // Replace last empty if exists, otherwise append
      const lastIdx = next.length - 1;
      if (next[lastIdx]?.trim() === '') next[lastIdx] = content;
      else next.push(content);
      return next;
    });
  };

  return (
    <div className="border-b border-light-border dark:border-dark-border bg-light-surface/80 dark:bg-dark-surface/80">
      <button onClick={() => setCollapsed(!collapsed)}
        className="w-full flex items-center justify-between px-4 py-2 text-sm text-light-text-secondary hover:text-light-text">
        <span>{stepLabel[step]} {!collapsed && `（第${step}步）`}</span>
        <span>{collapsed ? '展开' : '收起'}</span>
      </button>

      {!collapsed && (
        <div className="px-4 pb-4 space-y-3">
          {error && <div className="text-xs text-red-500">{error}</div>}

          {/* Step 1: 灵感收集 */}
          {step === 1 && (
            <>
              <div className="space-y-1">
                {points.map((point, i) => (
                  <div key={i} className="flex items-center gap-2">
                    <span className="text-xs text-light-accent w-5 text-right shrink-0">{i + 1}.</span>
                    <textarea value={point} onChange={(e) => updatePoint(i, e.target.value)}
                      placeholder={`梗概 ${i + 1}`}
                      rows={2}
                      className="flex-1 px-3 py-1.5 text-sm border border-light-border rounded-lg bg-white dark:bg-dark-bg focus:outline-none focus:ring-1 focus:ring-light-accent resize-none" />
                    {points.length > 1 && <button onClick={() => removePoint(i)} className="text-red-400 hover:text-red-600 text-xs px-1">✕</button>}
                  </div>
                ))}
              </div>
              <div className="flex items-center gap-2 pt-1 flex-wrap">
                <button onClick={addPoint} className="text-xs px-2 py-1 rounded border border-light-border/50 text-light-text-secondary hover:text-light-accent">+ 添加要点</button>
                <button onClick={() => setShowInspirations(true)} className="text-xs px-2 py-1 rounded border border-purple-400/50 text-purple-500 hover:bg-purple-50">💡 从灵感选择</button>
                <button onClick={async () => {
                  if (!chapterId) return; setLoading(true);
                  try { const { data } = await outlineAPI.generateContextInspirations(projectId, chapterId); if (data.inspirations) { setPoints((prev) => { const next = [...prev]; data.inspirations.forEach((insp: any, i: number) => { if (next[next.length-1]?.trim() === '' && i === 0) next[next.length-1] = insp.content; else next.push(insp.content); }); return next; }); } } catch {}
                  finally { setLoading(false); }
                }} disabled={loading || !chapterId} className="text-xs px-2 py-1 rounded border border-yellow-400/50 text-yellow-600 hover:bg-yellow-50 disabled:opacity-50">✨ 自由生成</button>
                <button onClick={() => { setPointsInput(''); setShowPointsInput(true); }} disabled={!chapterId} className="text-xs px-2 py-1 rounded border border-green-400/50 text-green-600 hover:bg-green-50 disabled:opacity-50">📝 按要点生成</button>
                <button onClick={handleGenerateDraft} disabled={loading || !chapterId}
                  className="text-xs px-3 py-1 rounded bg-light-accent text-white hover:bg-light-accent-hover disabled:opacity-50 ml-auto">
                  {loading ? '生成中...' : '下一步：梳理本章细纲 →'}
                </button>
              </div>
            </>
          )}

          {/* Step 2: 大纲草稿 */}
          {step === 2 && (
            <>
              <textarea value={draft} onChange={(e) => setDraft(e.target.value)}
                className="w-full h-40 px-3 py-2 text-sm border border-light-border rounded-lg bg-white dark:bg-dark-bg focus:outline-none focus:ring-1 focus:ring-light-accent resize-y" />
              <div className="flex items-center gap-2">
                <button onClick={() => setStep(1)} className="text-xs px-2 py-1 rounded border border-light-border/50 text-light-text-secondary hover:text-light-accent">← 上一步</button>
                <button onClick={handleGenerateDraft} disabled={loading}
                  className="text-xs px-2 py-1 rounded border border-light-border/50 text-light-text-secondary hover:text-light-accent">
                  {loading ? '生成中...' : '重新生成'}
                </button>
                <button onClick={handleGenerateChapter} disabled={loading || !draft.trim()}
                  className="text-xs px-3 py-1 rounded bg-light-accent text-white hover:bg-light-accent-hover disabled:opacity-50 ml-auto">
                  {loading ? '生成中...' : '下一步：生成本章正式稿件 →'}
                </button>
              </div>
            </>
          )}

          {/* Step 3: 稿件预览 */}
          {step === 3 && (
            <>
              <div className="p-3 border border-light-border rounded-lg bg-white dark:bg-dark-bg text-sm text-light-text min-h-[200px] max-h-[400px] overflow-y-auto whitespace-pre-wrap"
                dangerouslySetInnerHTML={{ __html: preview }} />
              <div className="flex gap-3 items-start pt-1">
                <div className="flex-1">
                  <textarea value={revisionNotes} onChange={(e) => setRevisionNotes(e.target.value)}
                    placeholder="输入修改意见（可选）..."
                    rows={2}
                    className="w-full px-3 py-1.5 text-sm border border-light-border rounded-lg bg-white dark:bg-dark-bg focus:outline-none focus:ring-1 focus:ring-light-accent resize-none" />
                </div>
                <button onClick={handleGenerateChapter} disabled={loading || !draft.trim()}
                  className="text-xs px-3 py-2 rounded bg-light-accent text-white hover:bg-light-accent-hover disabled:opacity-50 shrink-0">
                  {loading ? '生成中...' : '重新生成'}
                </button>
              </div>
              <div className="flex items-center gap-2">
                <button onClick={() => setStep(2)} className="text-xs px-2 py-1 rounded border border-light-border/50 text-light-text-secondary hover:text-light-accent">← 上一步</button>
                <button onClick={handleConfirm}
                  className="text-xs px-3 py-1 rounded bg-green-600 text-white hover:bg-green-700 ml-auto">✅ 确认使用</button>
              </div>
            </>
          )}
        </div>
      )}

      {/* 按要点生成弹窗 */}
      {showPointsInput && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50" onClick={() => setShowPointsInput(false)}>
          <div className="bg-light-surface dark:bg-dark-surface rounded-xl p-5 w-full max-w-lg mx-4 border shadow-xl" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-base font-bold text-light-text mb-3">📝 按要点生成</h3>
            <p className="text-xs text-light-text-secondary mb-3">输入你关注的剧情要点，AI 将围绕这些内容生成灵感</p>
            <textarea
              value={pointsInput}
              onChange={(e) => setPointsInput(e.target.value)}
              placeholder="例如：主角如何突破当前困境、反派的下一个阴谋..."
              className="w-full h-28 px-3 py-2 text-sm border rounded-lg bg-white dark:bg-dark-bg focus:outline-none focus:ring-1 focus:ring-light-accent resize-none"
            />
            <div className="flex gap-2 mt-3">
              <button onClick={async () => {
                if (!pointsInput.trim()) return;
                if (!chapterId) return;
                setLoading(true);
                try {
                  const { data } = await outlineAPI.generateContextInspirations(projectId, chapterId, [pointsInput.trim()]);
                  if (data.inspirations) {
                    setPoints((prev) => {
                      const next = [...prev];
                      data.inspirations.forEach((insp: any, i: number) => {
                        if (next[next.length - 1]?.trim() === '' && i === 0) next[next.length - 1] = insp.content;
                        else next.push(insp.content);
                      });
                      return next;
                    });
                  }
                } catch { /* ignore */ }
                finally { setLoading(false); setShowPointsInput(false); setPointsInput(''); }
              }} disabled={loading || !pointsInput.trim()} className="px-4 py-1.5 bg-light-accent text-white rounded-lg hover:bg-light-accent-hover text-sm disabled:opacity-50">
                {loading ? '生成中...' : '生成'}
              </button>
              <button onClick={() => { setShowPointsInput(false); setPointsInput(''); }} className="px-4 py-1.5 border border-light-border/50 text-light-text-secondary rounded-lg hover:text-light-text text-sm">
                取消
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 灵感选择弹窗 */}
      {showInspirations && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50" onClick={() => setShowInspirations(false)}>
          <div className="bg-light-surface dark:bg-dark-surface rounded-xl p-5 w-full max-w-2xl mx-4 border shadow-xl" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-base font-bold text-light-text mb-3">选择灵感</h3>
            <div className="space-y-2 max-h-80 overflow-y-auto">
              {inspirations.length === 0 ? (
                <div className="text-xs text-light-text-secondary text-center py-4">暂无灵感</div>
              ) : inspirations.map((insp: any) => (
                <div key={insp.id} className="p-2 border border-light-border/30 rounded-lg text-sm text-light-text cursor-pointer hover:bg-light-bg/50"
                  onClick={() => { addInspiration(insp.content); setShowInspirations(false); }}>
                  {insp.content}
                </div>
              ))}
            </div>
            <button onClick={() => setShowInspirations(false)} className="mt-3 text-xs px-3 py-1.5 rounded border border-light-border/50 text-light-text-secondary">关闭</button>
          </div>
        </div>
      )}
    </div>
  );
}
