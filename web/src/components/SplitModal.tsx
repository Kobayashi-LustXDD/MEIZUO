import { useState } from 'react';
import { expandAPI, chaptersAPI } from '../api/client';

interface Props {
  projectId: string;
  chapterId: string;
  isOpen: boolean;
  onClose: () => void;
  onChapterUpdated: () => void;
}

export default function SplitModal({ projectId, chapterId, isOpen, onClose, onChapterUpdated }: Props) {
  const [position, setPosition] = useState('');
  const [result, setResult] = useState<{ remainingText: string; suggestions: string[] } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  if (!isOpen) return null;

  const handleSplit = async () => {
    const pos = parseInt(position);
    if (isNaN(pos) || pos <= 0) { setError('请输入有效的字符位置'); return; }
    setError('');
    setLoading(true);
    try {
      const { data } = await expandAPI.split(projectId, chapterId, pos);
      setResult(data);
      onChapterUpdated();
    } catch (err: any) {
      setError(err.response?.data?.error || '分章失败');
    } finally {
      setLoading(false);
    }
  };

  const handleUseAsDraft = async () => {
    if (!result) return;
    try {
      await chaptersAPI.create(projectId, { title: '续章', content: result.remainingText });
      onChapterUpdated();
      handleClose();
    } catch { console.error('Failed'); }
  };

  const handleUseSuggestion = async (suggestion: string) => {
    try {
      await chaptersAPI.create(projectId, { title: '续章', content: `<p>${suggestion}</p>` });
      onChapterUpdated();
      handleClose();
    } catch { console.error('Failed'); }
  };

  const handleManualLater = () => handleClose();

  const handleClose = () => {
    setResult(null);
    setPosition('');
    setError('');
    onClose();
  };

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50" onClick={handleClose}>
      <div className="bg-light-surface dark:bg-dark-surface rounded-xl w-full max-w-lg mx-4 border shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between px-6 py-4 border-b">
          <h2 className="text-lg font-bold text-light-text dark:text-dark-text">智能分章</h2>
          <button onClick={handleClose} className="text-xl leading-none text-light-text-secondary">&times;</button>
        </div>

        <div className="p-6">
          {error && <div className="mb-4 p-3 bg-red-50 text-red-600 rounded-lg text-sm">{error}</div>}

          {!result ? (
            <div className="space-y-4">
              <p className="text-sm text-light-text-secondary">输入截取字符位置（纯文本中的字符数），系统将在最近的段落边界处分割。</p>
              <input
                type="number"
                value={position}
                onChange={(e) => setPosition(e.target.value)}
                placeholder="例如：5000"
                className="w-full px-4 py-2 text-sm border rounded-lg bg-white dark:bg-dark-bg focus:outline-none focus:ring-1 focus:ring-light-accent"
                min={1}
              />
              <button onClick={handleSplit} disabled={loading} className="w-full py-2 bg-light-accent text-white rounded-lg hover:bg-light-accent-hover disabled:opacity-50 text-sm">
                {loading ? '处理中...' : '✂ 执行分章'}
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              <div>
                <p className="text-sm font-medium text-light-text mb-2">剩余内容预览</p>
                <div className="p-3 bg-light-bg dark:bg-dark-bg border rounded-lg text-sm text-light-text-secondary max-h-32 overflow-y-auto">
                  {(result.remainingText || '').slice(0, 500) || '(无剩余内容)'}
                </div>
              </div>

              <div>
                <p className="text-sm font-medium text-light-text mb-2">衔接建议</p>
                <div className="space-y-2">
                  {result.suggestions.map((s, i) => (
                    <div key={i} className="p-3 bg-light-accent/5 border border-light-accent/20 rounded-lg flex items-center justify-between">
                      <span className="text-sm text-light-text">{s}</span>
                      <button onClick={() => handleUseSuggestion(s)} className="shrink-0 text-xs px-2 py-1 rounded bg-light-accent text-white hover:bg-light-accent-hover ml-2">采纳</button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex gap-2 pt-2">
                <button onClick={handleUseAsDraft} className="flex-1 py-2 text-sm bg-light-accent text-white rounded-lg hover:bg-light-accent-hover">直接作为下章草稿</button>
                <button onClick={handleManualLater} className="flex-1 py-2 text-sm border border-light-border rounded-lg text-light-text hover:bg-gray-50">稍后手动处理</button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
