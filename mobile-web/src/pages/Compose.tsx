import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { chaptersAPI, inspirationAPI, outlineAPI, expandAPI } from '../api/client';

export default function Compose() {
  const { projectId } = useParams();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [chapterId, setChapterId] = useState<string | null>(null);
  const [step, setStep] = useState(1);

  // Step 1
  const [points, setPoints] = useState<string[]>(['']);
  const [genResults, setGenResults] = useState<any[]>([]);
  const [showGenModal, setShowGenModal] = useState(false);
  const [genMode, setGenMode] = useState<'free' | 'points' | null>(null);
  const [genInput, setGenInput] = useState('');

  // Step 2
  const [draft, setDraft] = useState('');

  // Step 3
  const [preview, setPreview] = useState('');
  const [previewText, setPreviewText] = useState('');
  const [revisionNotes, setRevisionNotes] = useState('');

  useEffect(() => {
    if (!projectId) return;
    chaptersAPI.create(projectId, { title: '新章节' }).then(({ data }) => {
      setChapterId(data.chapter.id);
    }).catch(() => setError('创建章节失败'));
  }, [projectId]);

  const addPoint = () => setPoints((prev) => [...prev, '']);
  const updatePoint = (i: number, v: string) => setPoints((prev) => prev.map((p, idx) => idx === i ? v : p));

  const stripHtml = (html: string) => html.replace(/<[^>]*>/g, '').trim();
  const toHtml = (text: string) => text.split(/\n\s*\n/).map((p) => `<p>${p.trim().replace(/\n/g, '<br>')}</p>`).join('\n');

  const handleFreeGen = async () => {
    if (!projectId) return;
    setLoading(true);
    try {
      const { data } = await inspirationAPI.generate(projectId);
      setGenResults(data.suggestions || []);
      setShowGenModal(true);
    } catch { /* ignore */ }
    finally { setLoading(false); }
  };

  const handlePointsGen = async () => {
    if (!projectId || !genInput.trim()) return;
    setLoading(true);
    try {
      const { data } = await inspirationAPI.generateWithPoints(projectId, genInput.trim());
      setGenResults(data.suggestions || []);
      setShowGenModal(true);
    } catch { /* ignore */ }
    finally { setLoading(false); }
  };

  const adoptPoints = () => {
    for (const item of genResults) {
      setPoints((prev) => {
        const next = [...prev];
        const last = next.length - 1;
        if (next[last]?.trim() === '') { next[last] = item.content; return next; }
        return [...next, item.content];
      });
    }
    setShowGenModal(false);
    setGenResults([]);
  };

  const handleGenerateDraft = async () => {
    const valid = points.filter((p) => p.trim());
    if (valid.length < 1 || !chapterId) return;
    setLoading(true); setError('');
    try {
      const { data } = await outlineAPI.generateDraftFromPoints(projectId!, chapterId, valid);
      if (data.draft) { setDraft(data.draft); setStep(2); }
      else setError(data.message || '生成失败');
    } catch { setError('生成失败'); }
    finally { setLoading(false); }
  };

  const handleGenerateChapter = async () => {
    if (!draft.trim() || !chapterId) return;
    setLoading(true); setError('');
    try {
      const { data } = await expandAPI.expand(projectId!, chapterId, [draft], revisionNotes || undefined, preview || undefined);
      if (data.content) { setPreview(data.content); setPreviewText(stripHtml(data.content)); setStep(3); setRevisionNotes(''); }
      else setError('生成失败');
    } catch { setError('扩写失败'); }
    finally { setLoading(false); }
  };

  const handleConfirm = async () => {
    if (!chapterId || !previewText) return;
    setLoading(true);
    try {
      await chaptersAPI.update(chapterId, { content: toHtml(previewText) });
      navigate(`/projects/${projectId}/chapters/${chapterId}`);
    } catch { setError('保存失败'); }
    finally { setLoading(false); }
  };

  return (
    <div className="min-h-screen bg-light-bg flex flex-col">
      <header className="sticky top-0 bg-light-surface border-b border-light-border px-4 py-3 flex items-center gap-3 z-10">
        <button onClick={() => navigate(-1)} className="text-light-text-secondary text-lg">←</button>
        <h1 className="text-sm font-bold text-light-text">
          {['', '灵感收集', '大纲草稿', '稿件预览'][step]}
        </h1>
      </header>

      <div className="flex-1 p-4 space-y-3 overflow-y-auto">
        {error && <div className="text-xs text-red-500 bg-red-50 p-3 rounded-lg">{error}</div>}

        {/* Step 1 */}
        {step === 1 && (
          <>
            <div className="space-y-2">
              {points.map((p, i) => (
                <textarea key={i} value={p} onChange={(e) => updatePoint(i, e.target.value)}
                  placeholder={`梗概 ${i + 1}`} rows={2}
                  className="w-full px-3 py-2 text-sm border border-light-border rounded-lg bg-white resize-none focus:outline-none focus:ring-1 focus:ring-light-accent" />
              ))}
            </div>
            <div className="flex flex-wrap gap-2">
              <button onClick={addPoint} className="text-sm font-bold px-5 py-3 rounded-lg border border-light-border text-light-text-secondary">+ 添加</button>
              <button onClick={handleFreeGen} disabled={loading} className="text-sm font-bold px-5 py-3 rounded-lg border border-yellow-400 text-yellow-600">自由生成</button>
              <button onClick={() => setGenMode('points')} className="text-sm font-bold px-5 py-3 rounded-lg border border-green-400 text-green-600">按要点</button>
              <button onClick={handleGenerateDraft} disabled={loading || !chapterId}
                className="text-sm font-bold px-6 py-3 rounded-lg bg-light-accent text-white ml-auto">生成细纲</button>
            </div>

            {genMode === 'points' && (
              <div className="bg-white border border-light-border rounded-xl p-4 space-y-2">
                <textarea value={genInput} onChange={(e) => setGenInput(e.target.value)}
                  placeholder="输入要点..." rows={3}
                  className="w-full px-3 py-2 text-sm border rounded-lg bg-white resize-none focus:outline-none focus:ring-1 focus:ring-light-accent" />
                <div className="flex gap-2">
                  <button onClick={handlePointsGen} disabled={!genInput.trim()} className="flex-1 py-3 bg-light-accent text-white rounded-lg text-sm font-bold">生成</button>
                  <button onClick={() => setGenMode(null)} className="flex-1 py-3 border rounded-lg text-sm font-bold text-light-text-secondary">取消</button>
                </div>
              </div>
            )}
          </>
        )}

        {/* Step 2 */}
        {step === 2 && (
          <>
            <textarea value={draft} onChange={(e) => setDraft(e.target.value)}
              className="w-full h-[400px] px-3 py-2 text-sm border border-light-border rounded-lg bg-white resize-y focus:outline-none focus:ring-1 focus:ring-light-accent" />
            <div className="flex gap-2">
              <button onClick={() => setStep(1)} className="text-sm font-bold px-5 py-3 rounded-lg border border-light-border text-light-text-secondary">上一步</button>
              <button onClick={handleGenerateDraft} disabled={loading} className="text-sm font-bold px-5 py-3 rounded-lg border border-light-border text-light-text-secondary">重新生成</button>
              <button onClick={handleGenerateChapter} disabled={loading || !draft.trim()}
                className="text-sm font-bold px-6 py-3 rounded-lg bg-light-accent text-white ml-auto">生成正文</button>
            </div>
          </>
        )}

        {/* Step 3 */}
        {step === 3 && (
          <>
            <textarea value={previewText} onChange={(e) => setPreviewText(e.target.value)}
              className="w-full h-[400px] px-3 py-2 text-sm border border-light-border rounded-lg bg-white resize-y focus:outline-none focus:ring-1 focus:ring-light-accent leading-relaxed" />
            <textarea value={revisionNotes} onChange={(e) => setRevisionNotes(e.target.value)}
              placeholder="修改意见（可选）..." rows={2}
              className="w-full px-3 py-2 text-sm border border-light-border rounded-lg bg-white resize-none focus:outline-none focus:ring-1 focus:ring-light-accent" />
            <div className="flex gap-2">
              <button onClick={() => setStep(2)} className="text-sm font-bold px-5 py-3 rounded-lg border border-light-border text-light-text-secondary">上一步</button>
              <button onClick={handleGenerateChapter} disabled={loading || !draft.trim()}
                className="text-sm font-bold px-5 py-3 rounded-lg bg-light-accent text-white">重新生成</button>
              <button onClick={handleConfirm} disabled={loading || !previewText}
                className="text-sm font-bold px-6 py-3 rounded-lg bg-green-600 text-white ml-auto">确认</button>
            </div>
          </>
        )}
      </div>

      {/* Generation results modal */}
      {showGenModal && genResults.length > 0 && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-end" onClick={() => setShowGenModal(false)}>
          <div className="w-full bg-white rounded-t-xl max-h-[70vh] flex flex-col" onClick={(e) => e.stopPropagation()}>
            <div className="px-4 py-3 border-b shrink-0 flex items-center justify-between">
              <h3 className="text-sm font-medium">生成结果</h3>
              <button onClick={() => setShowGenModal(false)} className="text-light-text-secondary text-lg">✕</button>
            </div>
            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {genResults.map((item, i) => (
                <div key={item.id || i} className="bg-light-bg rounded-xl p-3 text-sm text-light-text">
                  {item.content}
                </div>
              ))}
            </div>
            <div className="px-4 py-3 border-t shrink-0 flex gap-2">
              <button onClick={adoptPoints} className="flex-1 py-3 bg-light-accent text-white rounded-lg text-sm font-bold">全部选入梗概</button>
              <button onClick={() => setShowGenModal(false)} className="px-6 py-3 border rounded-lg text-sm font-bold text-light-text-secondary">关闭</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
