import { useState, useEffect } from 'react';
import { inspirationAPI } from '../api/client';

interface Inspiration {
  id: string;
  content: string;
  source: string | null;
  notes: string | null;
  status: string;
  createdAt: string;
}

interface Props {
  projectId: string;
}

export default function InspirationPanel({ projectId }: Props) {
  const [items, setItems] = useState<Inspiration[]>([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    try {
      const { data } = await inspirationAPI.list(projectId, 'collected');
      setItems(data.inspirations || []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, [projectId]);

  const handleDelete = async (id: string) => {
    if (!confirm('确定删除此灵感？')) return;
    try {
      await inspirationAPI.delete(id);
      setItems((prev) => prev.filter((i) => i.id !== id));
    } catch (err) { console.error(err); }
  };

  if (loading) return <div className="p-4 text-sm text-light-text-secondary">加载中...</div>;

  return (
    <div className="flex flex-col h-full">
      <div className="px-3 py-2 border-b shrink-0 flex items-center justify-between">
        <span className="text-xs text-light-text-secondary">{items.length} 条收藏</span>
      </div>
      <div className="flex-1 overflow-y-auto p-2 space-y-2">
        {items.length === 0 ? (
          <div className="p-4 text-sm text-center text-light-text-secondary">暂无收藏的灵感</div>
        ) : items.map((item) => (
          <div key={item.id} className="bg-light-surface dark:bg-dark-surface border border-light-border/50 rounded-lg p-3 text-sm">
            <p className="text-light-text leading-relaxed">{item.content}</p>
            {item.notes && <p className="text-xs text-light-text-secondary mt-1 italic">备注：{item.notes}</p>}
            <div className="flex items-center justify-between mt-2 text-xs text-light-text-secondary">
              <span>{new Date(item.createdAt).toLocaleDateString('zh-CN')}</span>
              <button onClick={() => handleDelete(item.id)} className="text-red-400 hover:text-red-600">删除</button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
