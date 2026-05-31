import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { projectsAPI, chaptersAPI, analysisAPI } from '../api/client';

export default function Chapters() {
  const { projectId } = useParams();
  const navigate = useNavigate();
  const [chapters, setChapters] = useState<any[]>([]);
  const [projectName, setProjectName] = useState('');
  const [menuChapter, setMenuChapter] = useState<any>(null);
  const [processing, setProcessing] = useState(false);

  const load = () => {
    if (!projectId) return;
    projectsAPI.get(projectId).then(({ data }) => setProjectName(data.project?.name || '')).catch(() => {});
    chaptersAPI.list(projectId).then(({ data }) => setChapters(data.chapters || [])).catch(() => {});
  };

  useEffect(() => { load(); }, [projectId]);

  const handleCreate = async () => {
    if (!projectId) return;
    navigate(`/projects/${projectId}/compose`);
  };

  const handleAction = async (action: string, ch: any) => {
    setProcessing(true);
    try {
      if (action === 'finalize') {
        await chaptersAPI.update(ch.id, { status: ch.status === 'finalized' ? 'draft' : 'finalized' });
      } else if (action === 'delete') {
        if (!confirm('确认删除此章节？')) return;
        await chaptersAPI.delete(ch.id);
      } else if (action === 'index') {
        await analysisAPI.reindex(projectId!, ch.id);
      } else if (action === 'character') {
        await analysisAPI.characterExtract(projectId!, [ch.id]);
      } else if (action === 'outline') {
        await analysisAPI.analyzeOutline(projectId!, [ch.id]);
      }
      load();
    } catch { alert('操作失败'); }
    finally { setProcessing(false); setMenuChapter(null); }
  };

  return (
    <div className="min-h-screen bg-light-bg">
      <header className="sticky top-0 bg-light-surface border-b border-light-border px-4 py-3 flex items-center justify-between z-10">
        <div className="flex items-center gap-3">
          <button onClick={() => navigate('/projects')} className="text-light-text-secondary text-lg">←</button>
          <h1 className="text-sm font-medium text-light-text truncate max-w-[200px]">{projectName}</h1>
        </div>
        <button onClick={handleCreate} className="text-light-accent text-xl font-bold">+</button>
      </header>

      <div className="divide-y divide-light-border/50">
        {chapters.length === 0 ? (
          <p className="text-sm text-light-text-secondary text-center py-10">暂无章节</p>
        ) : chapters.map((ch) => (
          <div key={ch.id} className="flex items-center px-4 py-3 bg-white">
            <div className="flex-1 min-w-0" onClick={() => navigate(`/projects/${projectId}/chapters/${ch.id}`)}>
              <div className="flex items-center gap-2">
                <span className="text-xs text-light-text-secondary w-6 shrink-0">{ch.sortOrder + 1}</span>
                <span className="text-sm text-light-text truncate">{ch.title}</span>
                {ch.status === 'finalized' && <span className="text-green-600 text-xs shrink-0">✅</span>}
              </div>
              <div className="flex gap-1 ml-8 mt-1">
                {ch.analysisStatus?.indexed && <span className="text-xs text-green-600">✅索引</span>}
                {ch.analysisStatus?.characters && <span className="text-xs text-green-600">👤人物</span>}
                {ch.analysisStatus?.outline && <span className="text-xs text-green-600">📋大纲</span>}
              </div>
            </div>
            <button onClick={() => setMenuChapter(ch)} className="text-light-text-secondary text-lg px-2">⋯</button>
          </div>
        ))}
      </div>

      {/* Action menu */}
      {menuChapter && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-end" onClick={() => setMenuChapter(null)}>
          <div className="w-full bg-white rounded-t-xl p-4 space-y-1" onClick={(e) => e.stopPropagation()}>
            <p className="text-xs text-light-text-secondary text-center pb-2 border-b">{menuChapter.title}</p>
            <button onClick={() => handleAction('finalize', menuChapter)} disabled={processing}
              className="w-full py-4 text-sm font-bold text-left">{menuChapter.status === 'finalized' ? '取消定稿' : '定稿'}</button>
            <button onClick={() => handleAction('index', menuChapter)} disabled={processing}
              className="w-full py-4 text-sm font-bold text-left">建立索引</button>
            <button onClick={() => handleAction('character', menuChapter)} disabled={processing}
              className="w-full py-4 text-sm font-bold text-left">分析人物</button>
            <button onClick={() => handleAction('outline', menuChapter)} disabled={processing}
              className="w-full py-4 text-sm font-bold text-left">生成大纲</button>
            <button onClick={() => handleAction('delete', menuChapter)} disabled={processing}
              className="w-full py-4 text-sm font-bold text-left text-red-500">删除</button>
            <button onClick={() => setMenuChapter(null)} className="w-full py-4 text-sm font-bold text-light-text-secondary text-center border-t mt-1">取消</button>
          </div>
        </div>
      )}
    </div>
  );
}
