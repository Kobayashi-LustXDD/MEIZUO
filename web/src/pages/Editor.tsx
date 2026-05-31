import { useState, useEffect, useCallback, useRef } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { projectsAPI, chaptersAPI, knowledgeAPI, foreshadowingAPI } from '../api/client';
import Toolbar from '../components/Toolbar';
import OutlineTree from '../components/OutlineTree';
import TipTapEditor from '../components/TipTapEditor';
import RightPanel from '../components/RightPanel';
import UploadModal from '../components/UploadModal';
import SplitModal from '../components/SplitModal';
import ReviewModal from '../components/ReviewModal';
import KnowledgePanel from '../components/KnowledgePanel';
import AnalysisStatusModal from '../components/AnalysisStatusModal';

interface Chapter {
  id: string;
  title: string;
  sortOrder: number;
  status: string;
  wordCount: number;
}

export default function Editor() {
  const { id: projectId } = useParams();
  const navigate = useNavigate();
  const [projectName, setProjectName] = useState('');
  const [chapters, setChapters] = useState<Chapter[]>([]);
  const [activeChapterId, setActiveChapterId] = useState<string | null>(null);
  const [editorContent, setEditorContent] = useState('');

  // Convert plain text to HTML if needed (for legacy imported content)
  const toHtml = (text: string) => {
    if (!text || text.startsWith('<')) return text;
    return text.split(/\n\s*\n/).map((p) => `<p>${p.trim().replace(/\n/g, '<br>')}</p>`).join('\n');
  };
  const [rightCollapsed, setRightCollapsed] = useState(false);
  const [searchParams] = useSearchParams();
  const [showUpload, setShowUpload] = useState(false);
  const [showSplit, setShowSplit] = useState(false);
  const [showReview, setShowReview] = useState(false);
  const [showKnowledge, setShowKnowledge] = useState(false);
  const [showAnalysisStatus, setShowAnalysisStatus] = useState(false);
  const [loading, setLoading] = useState(true);
  const [indexedChapterIds, setIndexedChapterIds] = useState<string[]>([]);
  const [chapterStatus, setChapterStatus] = useState<string>('draft');
  const [foreshadowForm, setForeshadowForm] = useState<{ title: string; description: string; selectedText: string; chapterId: string } | null>(null);
  const loadChapters = useCallback(async () => {
    if (!projectId) return;
    try {
      const { data: cData } = await chaptersAPI.list(projectId);
      setChapters(cData.chapters);
      if (cData.chapters.length > 0) {
        const focusId = searchParams.get('focus');
        setActiveChapterId((prev) => focusId && cData.chapters.find((c: Chapter) => c.id === focusId) ? focusId : prev && cData.chapters.find((c: Chapter) => c.id === prev) ? prev : cData.chapters[0].id);
      }
    } catch (err) {
      console.error('Failed to load chapters', err);
    }
  }, [projectId]);
  const saveTimer = useRef<ReturnType<typeof setTimeout>>();

  // Load project info
  useEffect(() => {
    if (!projectId) return;
    (async () => {
      try {
        const { data: pData } = await projectsAPI.get(projectId);
        setProjectName(pData.project.name);
        await loadChapters();
        // Load indexed chapter status
        try {
          const { data: kbData } = await knowledgeAPI.status(projectId);
          setIndexedChapterIds(kbData.indexedChapterIds || []);
        } catch { /* ignore */ }
      } catch (err) {
        console.error('Failed to load project', err);
      } finally {
        setLoading(false);
      }
    })();
  }, [projectId, loadChapters]);

  // Load chapter content when active chapter changes
  useEffect(() => {
    if (!activeChapterId) return;
    (async () => {
      try {
        const { data } = await chaptersAPI.get(activeChapterId);
        setEditorContent(toHtml(data.chapter.content || ''));
        setChapterStatus(data.chapter.status || 'draft');
      } catch (err) {
        console.error('Failed to load chapter', err);
      }
    })();
  }, [activeChapterId]);

  // Auto-save with debounce
  const saveChapter = useCallback(async (html: string) => {
    if (!activeChapterId) return;
    // Protect against saving empty content
    const cleaned = html.replace(/<[^>]*>/g, '').trim();
    if (!cleaned) return;
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(async () => {
      try {
        await chaptersAPI.update(activeChapterId, { content: html });
      } catch (err) {
        console.error('Failed to save', err);
      }
    }, 1000);
  }, [activeChapterId]);

  const handleEditorChange = (html: string) => {
    setEditorContent(html);
    saveChapter(html);
  };

  const createChapter = async (title?: string) => {
    if (!projectId) return;
    try {
      const { data } = await chaptersAPI.create(projectId, { title });
      setChapters((prev) => [...prev, {
        id: data.chapter.id,
        title: data.chapter.title,
        sortOrder: data.chapter.sortOrder,
        status: data.chapter.status,
        wordCount: data.chapter.wordCount,
      }]);
      setActiveChapterId(data.chapter.id);
    } catch (err) {
      console.error('Failed to create chapter', err);
    }
  };

  const deleteChapter = async (chapterId: string) => {
    if (!confirm('确定删除此章节？')) return;
    try {
      await chaptersAPI.delete(chapterId);
      setChapters((prev) => prev.filter((c) => c.id !== chapterId));
      if (activeChapterId === chapterId) {
        setActiveChapterId(chapters.find((c) => c.id !== chapterId)?.id || null);
      }
    } catch (err) {
      console.error('Failed to delete chapter', err);
    }
  };

  const renameChapter = async (chapterId: string, title: string) => {
    try {
      await chaptersAPI.update(chapterId, { title });
      setChapters((prev) => prev.map((c) => c.id === chapterId ? { ...c, title } : c));
    } catch (err) {
      console.error('Failed to rename chapter', err);
    }
  };

  const refreshIndexStatus = async () => {
    if (!projectId) return;
    try {
      const { data } = await knowledgeAPI.status(projectId);
      setIndexedChapterIds(data.indexedChapterIds || []);
    } catch { /* ignore */ }
  };

  const handleMarkForeshadow = (data: { title: string; description?: string; selectedText: string; chapterId: string }) => {
    setForeshadowForm({ title: data.title, description: data.description || '', selectedText: data.selectedText, chapterId: data.chapterId });
  };

  const confirmForeshadow = async () => {
    if (!foreshadowForm || !projectId) return;
    try {
      await foreshadowingAPI.create(projectId, foreshadowForm);
      setForeshadowForm(null);
    } catch (err) {
      console.error('Failed to create foreshadowing', err);
    }
  };

  const reindexChapter = async (chapterId: string) => {
    if (!projectId) return;
    try {
      await knowledgeAPI.reindex(projectId, chapterId);
      await refreshIndexStatus();
    } catch (err: any) {
      alert(err.response?.data?.error || '索引失败');
    }
  };

  const handleFinalize = async () => {
    if (!activeChapterId || !projectId) return;
    const newStatus = chapterStatus === 'finalized' ? 'draft' : 'finalized';
    try {
      await chaptersAPI.update(activeChapterId, { status: newStatus });
      setChapterStatus(newStatus);
      loadChapters();
    } catch (err) { console.error('Failed', err); }
  };

  const handleChapterFinalize = async (chapterId: string, status: string) => {
    try {
      await chaptersAPI.update(chapterId, { status });
      loadChapters();
    } catch (err) { console.error('Failed', err); }
  };

  const handleBatchFinalize = async (ids: string[], status: string) => {
    if (!projectId) return;
    try {
      for (const id of ids) await chaptersAPI.update(id, { status });
      loadChapters();
    } catch (err) { console.error('Batch finalize failed', err); }
  };

  const handleBatchReindex = async (ids: string[]) => {
    if (!projectId) return;
    try {
      for (const id of ids) await knowledgeAPI.reindex(projectId, id);
    } catch (err) { console.error('Batch reindex failed', err); }
  };

  const reindexAllChapters = async () => {
    if (!projectId) return;
    if (!confirm('确定重建所有章节的索引？')) return;
    try {
      await knowledgeAPI.reindexAll(projectId);
      await refreshIndexStatus();
      alert('全部章节索引重建完成');
    } catch (err: any) {
      alert(err.response?.data?.error || '批量索引失败');
    }
  };

  const handleNavigateChapter = (chapterId: string) => {
    setActiveChapterId(chapterId);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-light-bg dark:bg-dark-bg flex items-center justify-center">
        <div className="text-light-text-secondary dark:text-dark-text-secondary">加载中...</div>
      </div>
    );
  }

  return (
    <div className="h-screen flex flex-col bg-light-bg dark:bg-dark-bg">
      <Toolbar
        projectName={projectName}
        onCompose={() => navigate(`/project/${projectId}/compose`)}
        onUpload={() => setShowUpload(true)}
        onInspiration={() => navigate(`/project/${projectId}/inspiration`)}
        onReview={() => setShowReview(true)}
        onKnowledge={() => setShowKnowledge(true)}
        onAnalysisStatus={() => setShowAnalysisStatus(true)}
        onOutline={() => navigate(`/project/${projectId}/outline`)}
        onForeshadow={() => navigate(`/project/${projectId}/foreshadow`)}
      />
      <div className="flex flex-1 overflow-hidden">
        <OutlineTree
          projectId={projectId || ''}
          onSelectChapter={handleNavigateChapter}
          onFinalizeChapter={handleChapterFinalize}
          onDeleteChapter={(id: string) => { chaptersAPI.delete(id); loadChapters(); }}
          onCreateChapter={() => chaptersAPI.create(projectId || '', {}).then(() => loadChapters())}
          onBatchFinalize={handleBatchFinalize}
        />
        <main className="flex-1 overflow-y-auto bg-light-surface dark:bg-dark-surface m-2 rounded-lg border border-light-border dark:border-dark-border flex flex-col">
          {activeChapterId && chapters.find((c) => c.id === activeChapterId) && (() => {
            const activeCh = chapters.find((c) => c.id === activeChapterId)!;
            return (
            <div className="flex items-center justify-between gap-2 px-4 pt-2">
              <input
                key={'title_' + activeCh.id}
                defaultValue={activeCh.title}
                onBlur={async (e) => {
                  const v = e.target.value.trim();
                  if (v && v !== activeCh.title) {
                    await chaptersAPI.update(activeCh.id, { title: v }).catch(() => {});
                    loadChapters();
                  }
                }}
                onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }}
                className="text-base font-bold text-light-text bg-transparent border-b border-transparent focus:border-light-accent focus:outline-none flex-1 min-w-0"
              />
              <div className="flex gap-2 shrink-0">
                <button onClick={async () => {
                  if (!activeChapterId || !editorContent) return;
                  await chaptersAPI.update(activeChapterId, { content: editorContent }).catch(() => {});
                  loadChapters();
                }} className="text-xs px-2 py-1 rounded bg-light-accent text-white hover:bg-light-accent-hover">💾 保存</button>
                <button onClick={handleFinalize} className={`text-xs px-2 py-1 rounded border ${chapterStatus === 'finalized' ? 'bg-green-100 dark:bg-green-900/20 border-green-500 text-green-700 dark:text-green-400' : 'border-light-border dark:border-dark-border text-light-text-secondary dark:text-dark-text-secondary hover:text-light-accent'}`}>
                  {chapterStatus === 'finalized' ? '✅ 已定稿' : '📋 定稿'}
                </button>
                <button onClick={() => setShowSplit(true)} className="text-xs px-2 py-1 rounded border border-light-border dark:border-dark-border text-light-text-secondary dark:text-dark-text-secondary hover:text-light-accent">✂ 分章</button>
              </div>
            </div>
            );
          })()}
          <div className="flex-1 flex flex-col">
          {activeChapterId ? (<>
            {chapterStatus === 'finalized' && (
              <div className="px-4 py-2 bg-yellow-50 dark:bg-yellow-900/10 border-b border-yellow-200 dark:border-yellow-800 text-xs text-yellow-700 dark:text-yellow-400 flex items-center gap-2">
                <span>🔒 已定稿，只读模式</span>
                <button onClick={handleFinalize} className="underline hover:text-yellow-800">取消定稿后可编辑</button>
              </div>
            )}
            <TipTapEditor
              content={editorContent}
              onChange={handleEditorChange}
              projectId={projectId}
              activeChapterId={activeChapterId}
              editable={chapterStatus !== 'finalized'}
              onMarkForeshadow={handleMarkForeshadow}
            />
          </>) : (
            <div className="flex items-center justify-center h-full text-light-text-secondary dark:text-dark-text-secondary">
              <div className="text-center">
                <p className="text-lg mb-2">暂无章节</p>
                <button onClick={() => createChapter()} className="px-4 py-2 bg-light-accent dark:bg-dark-accent text-white rounded-lg hover:bg-light-accent-hover dark:hover:bg-dark-accent-hover text-sm">+ 创建第一章</button>
              </div>
            </div>
          )}
          </div>
        </main>
        <RightPanel
          collapsed={rightCollapsed}
          onToggle={() => setRightCollapsed(!rightCollapsed)}
          projectId={projectId}
          onNavigateChapter={handleNavigateChapter}
        />
      </div>
      {projectId && (
        <UploadModal
          projectId={projectId}
          isOpen={showUpload}
          onClose={() => setShowUpload(false)}
          onSuccess={() => {
            loadChapters();
          }}
        />
      )}
      {showKnowledge && <KnowledgePanel onClose={() => setShowKnowledge(false)} />}
      {activeChapterId && (
        <ReviewModal
          chapterId={activeChapterId}
          isOpen={showReview}
          onClose={() => setShowReview(false)}
        />
      )}
      {projectId && activeChapterId && (
        <SplitModal
          projectId={projectId}
          chapterId={activeChapterId}
          isOpen={showSplit}
          onClose={() => setShowSplit(false)}
          onChapterUpdated={() => { loadChapters(); }}
        />
      )}
      {projectId && (
        <AnalysisStatusModal projectId={projectId} isOpen={showAnalysisStatus} onClose={() => setShowAnalysisStatus(false)} />
      )}
      {/* Foreshadow form dialog */}
      {foreshadowForm && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50" onClick={() => setForeshadowForm(null)}>
          <div className="bg-light-surface dark:bg-dark-surface rounded-xl p-5 w-full max-w-sm mx-4 border" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-base font-bold text-light-text dark:text-dark-text mb-4">标记为伏笔</h3>
            <div className="space-y-3">
              <div>
                <label className="text-xs text-light-text-secondary block mb-1">选中文本</label>
                <div className="px-3 py-2 text-sm bg-light-sidebar dark:bg-dark-sidebar rounded italic text-light-text-secondary">"{foreshadowForm.selectedText}"</div>
              </div>
              <input placeholder="伏笔名称" value={foreshadowForm.title} onChange={(e) => setForeshadowForm({ ...foreshadowForm, title: e.target.value })} className="w-full px-3 py-2 text-sm border rounded-lg bg-white dark:bg-dark-bg focus:outline-none focus:ring-1 focus:ring-light-accent" />
              <textarea placeholder="伏笔说明（选填）" value={foreshadowForm.description} onChange={(e) => setForeshadowForm({ ...foreshadowForm, description: e.target.value })} className="w-full px-3 py-2 text-sm border rounded-lg bg-white dark:bg-dark-bg focus:outline-none focus:ring-1 focus:ring-light-accent resize-none h-20" />
            </div>
            <div className="flex gap-2 justify-end mt-4">
              <button onClick={() => setForeshadowForm(null)} className="px-4 py-2 text-sm border rounded-lg">取消</button>
              <button onClick={confirmForeshadow} className="px-4 py-2 text-sm bg-light-accent dark:bg-dark-accent text-white rounded-lg" disabled={!foreshadowForm.title.trim()}>保存伏笔</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
