import { useState } from 'react';
import { inspirationAPI, chaptersAPI } from '../api/client';

interface Inspiration {
  id: string;
  content: string;
  status: string;
}

interface Props {
  projectId: string;
  activeChapterId: string | null;
  isOpen: boolean;
  onClose: () => void;
}

export default function InspirationModal({ projectId, activeChapterId, isOpen, onClose }: Props) {
  const [inspirations, setInspirations] = useState<Inspiration[]>([]);
  const [loading, setLoading] = useState(false);
  const [mode, setMode] = useState<'free' | 'points' | null>(null);
  const [points, setPoints] = useState('');
  const [notes, setNotes] = useState<string>('');
  const [notesFor, setNotesFor] = useState<string | null>(null);
  const [error, setError] = useState('');

  if (!isOpen) return null;

  const handleGenerate = async () => {
    setLoading(true);
    setError('');
    try {
      const { data } = await inspirationAPI.generate(projectId);
      setInspirations(data.suggestions || []);
      setMode('free');
    } catch (err: any) {
      setError(err.response?.data?.error || '生成失败');
    } finally {
      setLoading(false);
    }
  };

  const handleGenerateWithPoints = async () => {
    if (!points.trim()) { setError('请输入要点'); return; }
    setLoading(true);
    setError('');
    try {
      const { data } = await inspirationAPI.generateWithPoints(projectId, points.trim());
      setInspirations(data.suggestions || []);
      setMode('points');
    } catch (err: any) {
      setError(err.response?.data?.error || '生成失败');
    } finally {
      setLoading(false);
    }
  };

  const handleAdopt = async (item: Inspiration) => {
    if (!activeChapterId) return;
    try {
      const { data } = await chaptersAPI.get(activeChapterId);
      const existingContent = data.chapter.content || '';
      const newContent = existingContent + `<p>【灵感】${item.content}</p>`;
      await chaptersAPI.update(activeChapterId, { content: newContent });
      await inspirationAPI.update(item.id, { status: 'adopted' });
      setInspirations((prev) => prev.filter((i) => i.id !== item.id));
    } catch (err) {
      console.error('Failed to adopt', err);
    }
  };

  const handleCollect = async (item: Inspiration) => {
    try {
      await inspirationAPI.update(item.id, { status: 'collected', notes: notes || undefined });
      setInspirations((prev) => prev.filter((i) => i.id !== item.id));
      setNotesFor(null);
      setNotes('');
    } catch (err) {
      console.error('Failed to collect', err);
    }
  };

  const handleDiscard = async (item: Inspiration) => {
    try {
      await inspirationAPI.update(item.id, { status: 'discarded' });
      setInspirations((prev) => prev.filter((i) => i.id !== item.id));
    } catch (err) {
      console.error('Failed to discard', err);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50" onClick={onClose}>
      <div className="bg-light-surface dark:bg-dark-surface rounded-xl w-full max-w-2xl max-h-[80vh] flex flex-col mx-4 border shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between px-6 py-4 border-b shrink-0">
          <h2 className="text-lg font-bold text-light-text dark:text-dark-text">灵感生成</h2>
          <button onClick={onClose} className="text-xl leading-none text-light-text-secondary hover:text-light-text">&times;</button>
        </div>

        <div className="flex-1 overflow-y-auto p-6">
          {error && <div className="mb-4 p-3 bg-red-50 dark:bg-red-900/20 text-red-600 rounded-lg text-sm">{error}</div>}

          {/* Mode selection screen */}
          {!mode && !loading && inspirations.length === 0 && (
            <div className="text-center py-8 space-y-4">
              <p className="text-light-text-secondary text-sm">AI 会根据全书大纲、最近章节、人物和伏笔生成情节建议</p>
              <div className="flex gap-3 justify-center">
                <button onClick={handleGenerate} className="px-6 py-2.5 bg-light-accent dark:bg-dark-accent text-white rounded-lg hover:bg-light-accent-hover">
                  ✨ 自由生成
                </button>
                <button onClick={() => setMode('points')} className="px-6 py-2.5 border border-light-border dark:border-dark-border text-light-text rounded-lg hover:bg-light-bg">
                  📝 按要点生成
                </button>
              </div>
            </div>
          )}

          {/* Points input screen */}
          {mode === 'points' && inspirations.length === 0 && !loading && (
            <div className="space-y-3">
              <p className="text-sm text-light-text-secondary">输入你关注的剧情要点，AI 将围绕这些内容生成灵感</p>
              <textarea
                value={points}
                onChange={(e) => setPoints(e.target.value)}
                placeholder="例如：主角如何突破当前困境、反派的下一个阴谋、伏笔何时回收..."
                className="w-full h-32 px-4 py-3 text-sm border rounded-lg bg-white dark:bg-dark-bg focus:outline-none focus:ring-1 focus:ring-light-accent resize-none"
              />
              <div className="flex gap-2">
                <button onClick={handleGenerateWithPoints} className="px-4 py-2 bg-light-accent text-white rounded-lg hover:bg-light-accent-hover text-sm">
                  生成
                </button>
                <button onClick={() => { setMode(null); setPoints(''); setError(''); }} className="px-4 py-2 border border-light-border/50 text-light-text-secondary rounded-lg hover:text-light-text text-sm">
                  取消
                </button>
              </div>
            </div>
          )}

          {loading && (
            <div className="text-center py-12 text-light-text-secondary">AI 正在思考中...</div>
          )}

          {/* Results */}
          {inspirations.length > 0 && (
            <div className="space-y-3">
              {inspirations.map((item, i) => (
                <div key={item.id} className="bg-light-bg dark:bg-dark-bg border border-light-border/50 dark:border-dark-border/50 rounded-xl p-4">
                  <div className="flex gap-3">
                    <span className="text-light-accent dark:text-dark-accent font-bold text-sm shrink-0 w-5 text-right">{i + 1}</span>
                    <div className="flex-1">
                      <p className="text-sm text-light-text dark:text-dark-text leading-relaxed">{item.content}</p>

                      {notesFor === item.id ? (
                        <div className="mt-3 space-y-2">
                          <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="添加备注..." className="w-full px-3 py-1.5 text-sm border rounded-lg bg-white dark:bg-dark-bg focus:outline-none focus:ring-1 focus:ring-light-accent" autoFocus />
                          <div className="flex gap-2">
                            <button onClick={() => handleCollect(item)} className="px-3 py-1 text-xs rounded bg-green-600 text-white hover:bg-green-700">确认收藏</button>
                            <button onClick={() => setNotesFor(null)} className="px-3 py-1 text-xs rounded border">取消</button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex gap-2 mt-3">
                          <button onClick={() => handleAdopt(item)} className="px-3 py-1.5 text-xs rounded bg-light-accent dark:bg-dark-accent text-white hover:bg-light-accent-hover">📝 采纳</button>
                          <button onClick={() => setNotesFor(item.id)} className="px-3 py-1.5 text-xs rounded border border-light-border dark:border-dark-border text-light-text hover:bg-gray-50 dark:hover:bg-gray-800">⭐ 收藏</button>
                          <button onClick={() => handleDiscard(item)} className="px-3 py-1.5 text-xs rounded border border-red-200 dark:border-red-800 text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20">🗑 废弃</button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              ))}
              <div className="flex gap-2 pt-2">
                <button onClick={handleGenerate} disabled={loading} className="flex-1 py-2 text-sm text-light-accent dark:text-dark-accent border border-dashed border-light-accent/30 rounded-lg hover:bg-light-accent/5">
                  ⟳ 自由生成
                </button>
                <button onClick={() => { setMode('points'); setInspirations([]); }} className="flex-1 py-2 text-sm text-light-text-secondary border border-dashed border-light-border/50 rounded-lg hover:text-light-accent">
                  📝 按要点生成
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
