import { useState, useEffect } from 'react';
import { styleAPI } from '../api/client';

interface Props {
  projectId: string;
}

export default function StyleProfilePanel({ projectId }: Props) {
  const [summary, setSummary] = useState('');
  const [instruction, setInstruction] = useState('');
  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState(false);
  const [saved, setSaved] = useState(false);

  const load = async () => {
    try {
      const { data } = await styleAPI.getProfile(projectId);
      setSummary(data.styleProfile?.summary || data.styleProfile?.description || '暂无风格档案');
      setInstruction(data.styleInstruction || '');
    } catch { /* ignore */ }
    finally { setLoading(false); }
  };

  useEffect(() => { load(); }, [projectId]);

  const handleUpdate = async () => {
    setUpdating(true);
    try {
      const { data } = await styleAPI.updateProfile(projectId);
      setSummary(data.summary || '分析完成');
    } catch { /* ignore */ }
    finally { setUpdating(false); }
  };

  const handleSaveInstruction = async () => {
    try {
      await styleAPI.setInstruction(projectId, instruction);
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch { /* ignore */ }
  };

  if (loading) return <div className="p-4 text-sm text-light-text-secondary">加载中...</div>;

  return (
    <div className="flex flex-col h-full p-3 space-y-3 text-sm">
      <div className="flex items-center justify-between">
        <span className="font-medium text-light-text">风格档案</span>
        <button onClick={handleUpdate} disabled={updating} className="text-xs px-2 py-1 rounded border border-light-border/50 text-light-text-secondary hover:text-light-accent">
          {updating ? '分析中...' : '⟳ 更新'}
        </button>
      </div>

      <div className="p-3 bg-light-bg dark:bg-dark-bg border border-light-border/50 rounded-lg text-xs text-light-text leading-relaxed">
        {summary || '点击"更新"分析已定稿章节的风格特征'}
      </div>

      <div className="border-t border-light-border/50 pt-3">
        <label className="text-xs font-medium text-light-text block mb-2">文风指令（优先级高于自动分析）</label>
        <textarea
          value={instruction}
          onChange={(e) => setInstruction(e.target.value)}
          placeholder='例如：多用短句，对话占比高，描写简洁，喜欢用感叹号...'
          className="w-full px-3 py-2 text-xs border border-light-border dark:border-dark-border rounded-lg bg-white dark:bg-dark-bg focus:outline-none focus:ring-1 focus:ring-light-accent resize-none h-20"
        />
        <button onClick={handleSaveInstruction} className="mt-2 text-xs px-3 py-1.5 bg-light-accent text-white rounded-lg hover:bg-light-accent-hover">
          {saved ? '已保存' : '保存指令'}
        </button>
      </div>
    </div>
  );
}
