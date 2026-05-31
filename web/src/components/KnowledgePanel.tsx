import { useState, useRef, useEffect } from 'react';
import { knowledgeBaseAPI } from '../api/client';

interface Entry {
  question: string;
  answer: string;
  timestamp: string;
}

export default function KnowledgePanel({ onClose }: { onClose: () => void }) {
  const [question, setQuestion] = useState('');
  const [messages, setMessages] = useState<{ role: 'user' | 'assistant'; content: string }[]>([]);
  const [loading, setLoading] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [history, setHistory] = useState<Entry[]>([]);
  const listRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ x: number; y: number; dragging: boolean }>({ x: 0, y: 0, dragging: false });
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight;
  }, [messages]);

  const handleSubmit = async () => {
    if (!question.trim() || loading) return;
    const q = question.trim();
    setQuestion('');
    setMessages((prev) => [...prev, { role: 'user', content: q }]);
    setLoading(true);
    try {
      const { data } = await knowledgeBaseAPI.query(q);
      setMessages((prev) => [...prev, { role: 'assistant', content: data.answer }]);
    } catch (err: any) {
      setMessages((prev) => [...prev, { role: 'assistant', content: err.response?.data?.error || '查询失败' }]);
    } finally { setLoading(false); }
  };

  const loadHistory = async () => {
    try {
      const { data } = await knowledgeBaseAPI.history();
      setHistory(data.history || []);
    } catch { /* ignore */ }
    setShowHistory(!showHistory);
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    dragRef.current = { x: e.clientX, y: e.clientY, dragging: true };
  };

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (!dragRef.current.dragging || !panelRef.current) return;
      const dx = e.clientX - dragRef.current.x;
      const dy = e.clientY - dragRef.current.y;
      panelRef.current.style.left = `${panelRef.current.offsetLeft + dx}px`;
      panelRef.current.style.top = `${panelRef.current.offsetTop + dy}px`;
      dragRef.current = { x: e.clientX, y: e.clientY, dragging: true };
    };
    const handleMouseUp = () => { dragRef.current.dragging = false; };
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => { window.removeEventListener('mousemove', handleMouseMove); window.removeEventListener('mouseup', handleMouseUp); };
  }, []);

  return (
    <div ref={panelRef} className="fixed z-50 w-96 bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-xl shadow-2xl" style={{ top: 80, right: 20 }}>
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-light-border dark:border-dark-border cursor-move" onMouseDown={handleMouseDown}>
        <span className="text-sm font-medium text-light-text dark:text-dark-text">💡 常识助手</span>
        <div className="flex items-center gap-2">
          <button onClick={loadHistory} className="text-xs text-light-text-secondary hover:text-light-accent">{showHistory ? '关闭历史' : '历史'}</button>
          <button onClick={onClose} className="text-lg leading-none text-light-text-secondary hover:text-light-text">&times;</button>
        </div>
      </div>

      {/* History panel */}
      {showHistory && (
        <div className="max-h-40 overflow-y-auto border-b border-light-border/50 p-2 space-y-1">
          {history.length === 0 ? (
            <p className="text-xs text-light-text-secondary text-center py-2">暂无历史记录</p>
          ) : history.map((entry, i) => (
            <button key={i} onClick={() => { setMessages([{ role: 'user', content: entry.question }, { role: 'assistant', content: entry.answer }]); setShowHistory(false); }} className="block w-full text-left p-2 rounded hover:bg-light-bg dark:hover:bg-dark-bg text-xs">
              <span className="text-light-text truncate block">{entry.question}</span>
              <span className="text-light-text-secondary truncate block">{entry.answer.slice(0, 60)}</span>
            </button>
          ))}
        </div>
      )}

      {/* Messages */}
      <div ref={listRef} className="h-72 overflow-y-auto p-3 space-y-3">
        {messages.length === 0 && (
          <div className="text-center py-8 text-sm text-light-text-secondary">
            <p className="mb-2">常识查询</p>
            <p className="text-xs">不携带小说上下文，独立回答通用知识问题</p>
          </div>
        )}
        {messages.map((msg, i) => (
          <div key={i} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            <div className={`max-w-[85%] rounded-xl px-3 py-2 text-sm ${msg.role === 'user' ? 'bg-light-accent/20 text-light-text' : 'bg-light-bg dark:bg-dark-bg border border-light-border/50 text-light-text'}`}>
              <p className="whitespace-pre-wrap leading-relaxed">{msg.content}</p>
            </div>
          </div>
        ))}
        {loading && <div className="text-center text-xs text-light-text-secondary">查询中...</div>}
      </div>

      {/* Input */}
      <div className="p-3 border-t border-light-border/50">
        <div className="flex gap-2">
          <input value={question} onChange={(e) => setQuestion(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && handleSubmit()} placeholder="输入常识问题..." disabled={loading} className="flex-1 px-3 py-2 text-sm border border-light-border dark:border-dark-border rounded-lg bg-white dark:bg-dark-bg focus:outline-none focus:ring-1 focus:ring-light-accent" />
          <button onClick={handleSubmit} disabled={loading || !question.trim()} className="px-3 py-2 bg-light-accent text-white rounded-lg text-sm hover:bg-light-accent-hover disabled:opacity-50">发送</button>
        </div>
      </div>
    </div>
  );
}
