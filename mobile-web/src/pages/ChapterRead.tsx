import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { chaptersAPI, analysisAPI } from '../api/client';

export default function ChapterRead() {
  const { projectId, chapterId } = useParams();
  const navigate = useNavigate();
  const [chapter, setChapter] = useState<any>(null);
  const [editing, setEditing] = useState(false);
  const [editText, setEditText] = useState('');
  const [processing, setProcessing] = useState(false);

  const load = () => {
    if (!chapterId) return;
    chaptersAPI.get(chapterId).then(({ data }) => {
      setChapter(data.chapter);
      setEditText((data.chapter.content || '').replace(/<[^>]*>/g, '').trim());
    }).catch(() => {});
  };

  useEffect(() => { load(); }, [chapterId]);

  const handleSave = async () => {
    if (!chapterId) return;
    setProcessing(true);
    try {
      const html = editText.split(/\n\s*\n/).map((p) => `<p>${p.trim().replace(/\n/g, '<br>')}</p>`).join('\n');
      await chaptersAPI.update(chapterId, { content: html });
      setEditing(false);
      load();
    } catch { alert('保存失败'); }
    finally { setProcessing(false); }
  };

  const handleFinalize = async () => {
    if (!chapterId) return;
    const newStatus = chapter.status === 'finalized' ? 'draft' : 'finalized';
    try { await chaptersAPI.update(chapterId, { status: newStatus }); load(); } catch { alert('操作失败'); }
  };

  const handleAction = async (action: string) => {
    if (!projectId || !chapterId) return;
    setProcessing(true);
    try {
      if (action === 'index') await analysisAPI.reindex(projectId, chapterId);
      else if (action === 'character') await analysisAPI.characterExtract(projectId, [chapterId]);
      else if (action === 'outline') await analysisAPI.analyzeOutline(projectId, [chapterId]);
      alert('操作完成');
    } catch { alert('操作失败'); }
    finally { setProcessing(false); }
  };

  if (!chapter) return <div className="min-h-screen bg-light-bg p-4 text-sm text-light-text-secondary">加载中...</div>;

  return (
    <div className="min-h-screen bg-light-bg flex flex-col">
      <header className="sticky top-0 bg-light-surface border-b border-light-border px-4 py-3 flex items-center justify-between z-10">
        <div className="flex items-center gap-3">
          <button onClick={() => navigate(`/projects/${projectId}/chapters`)} className="text-light-text-secondary text-lg">←</button>
          <h1 className="text-sm font-medium text-light-text truncate max-w-[180px]">{chapter.title}</h1>
        </div>
        <div className="flex gap-2">
          <button onClick={handleFinalize}
            className={`text-sm font-bold px-5 py-3 rounded-lg border ${chapter.status === 'finalized' ? 'bg-green-100 text-green-700 border-green-300' : 'border-light-border text-light-text-secondary'}`}>
            {chapter.status === 'finalized' ? '已定稿' : '定稿'}
          </button>
          <button onClick={() => { if (editing) handleSave(); else setEditing(true); }} disabled={processing}
            className="text-sm font-bold px-5 py-3 rounded-lg bg-light-accent text-white disabled:opacity-50">
            {processing ? '处理中...' : editing ? '保存' : '编辑'}
          </button>
        </div>
      </header>

      <div className="flex-1 p-4">
        {editing ? (
          <textarea value={editText} onChange={(e) => setEditText(e.target.value)}
            className="w-full h-[calc(100vh-140px)] px-3 py-2 text-sm border border-light-border rounded-lg bg-white resize-none focus:outline-none focus:ring-1 focus:ring-light-accent leading-relaxed" />
        ) : (
          <div className="text-sm text-light-text leading-relaxed whitespace-pre-wrap"
            dangerouslySetInnerHTML={{ __html: chapter.content || '' }} />
        )}
      </div>

      {/* Bottom actions for non-edit mode */}
      {!editing && (
        <div className="sticky bottom-0 bg-light-surface border-t border-light-border px-4 py-3 flex gap-2 justify-center">
          <button onClick={() => handleAction('index')} disabled={processing}
            className="text-sm font-bold flex-1 py-3 rounded-lg border border-light-border text-light-text-secondary">索引</button>
          <button onClick={() => handleAction('character')} disabled={processing}
            className="text-sm font-bold flex-1 py-3 rounded-lg border border-light-border text-light-text-secondary">人物</button>
          <button onClick={() => handleAction('outline')} disabled={processing}
            className="text-sm font-bold flex-1 py-3 rounded-lg border border-light-border text-light-text-secondary">大纲</button>
        </div>
      )}
    </div>
  );
}
