import { useState, useRef, useEffect } from 'react';
import { knowledgeAPI } from '../api/client';

interface Source {
  chapterId: string;
  title: string;
  excerpt: string;
  score: number;
}

interface Message {
  role: 'user' | 'assistant';
  content: string;
  sources?: Source[];
}

interface Props {
  projectId: string;
  onNavigateChapter?: (chapterId: string) => void;
}

export default function QAPanel({ projectId, onNavigateChapter }: Props) {
  const [messages, setMessages] = useState<Message[]>([
    { role: 'assistant', content: '你好！我是叙事大脑问答助手。请对章节建立索引后，向我提问小说相关内容。' },
  ]);
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [kbStatus, setKbStatus] = useState<{ chunkCount: number; indexedChapterCount: number; totalChapters: number; isIndexed: boolean } | null>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [messages]);

  // Load KB status
  useEffect(() => {
    (async () => {
      try {
        const { data } = await knowledgeAPI.status(projectId);
        setKbStatus(data);
      } catch {
        // Ignore
      }
    })();
  }, [projectId]);

  const handleSubmit = async () => {
    if (!question.trim() || loading) return;

    const q = question.trim();
    setQuestion('');
    setMessages((prev) => [...prev, { role: 'user', content: q }]);
    setLoading(true);

    try {
      const { data } = await knowledgeAPI.ask(projectId, q);
      setMessages((prev) => [
        ...prev,
        { role: 'assistant', content: data.answer, sources: data.sources || [] },
      ]);
    } catch (err: any) {
      setMessages((prev) => [
        ...prev,
        { role: 'assistant', content: err.response?.data?.error || '问答请求失败，请重试' },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  return (
    <div className="flex flex-col h-full">
      {/* KB Status */}
      {kbStatus && (
        <div className="px-3 py-2 border-b border-light-border/50 dark:border-dark-border/50">
          <div className="flex items-center gap-2 text-xs text-light-text-secondary dark:text-dark-text-secondary">
            <span className={`w-2 h-2 rounded-full ${kbStatus.isIndexed ? 'bg-green-500' : 'bg-yellow-500'}`} />
            {kbStatus.isIndexed
              ? `${kbStatus.chunkCount} 个片段 / ${kbStatus.indexedChapterCount} 章已索引`
              : '尚未建立索引'}
          </div>
        </div>
      )}

      {/* Messages */}
      <div ref={listRef} className="flex-1 overflow-y-auto px-3 py-2 space-y-3">
        {messages.map((msg, i) => (
          <div key={i} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            <div
              className={`max-w-[85%] rounded-xl px-3 py-2 text-sm ${
                msg.role === 'user'
                  ? 'bg-light-accent/20 dark:bg-dark-accent/20 text-light-text dark:text-dark-text'
                  : 'bg-light-surface dark:bg-dark-surface border border-light-border/50 dark:border-dark-border/50 text-light-text dark:text-dark-text'
              }`}
            >
              <p className="whitespace-pre-wrap leading-relaxed">{msg.content}</p>
              {msg.sources && msg.sources.length > 0 && (
                <div className="mt-2 pt-2 border-t border-light-border/30 dark:border-dark-border/30">
                  <p className="text-xs text-light-text-secondary dark:text-dark-text-secondary mb-1">来源：</p>
                  {msg.sources.map((src, j) => (
                    <button
                      key={j}
                      onClick={() => onNavigateChapter?.(src.chapterId)}
                      className="block text-xs text-light-accent dark:text-dark-accent hover:underline mb-1 truncate max-w-full text-left"
                    >
                      📖 {src.title} ({(src.score * 100).toFixed(0)}%)
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        ))}
        {loading && (
          <div className="flex justify-start">
            <div className="bg-light-surface dark:bg-dark-surface border border-light-border/50 dark:border-dark-border/50 rounded-xl px-3 py-2 text-sm text-light-text-secondary dark:text-dark-text-secondary">
              思考中...
            </div>
          </div>
        )}
      </div>

      {/* Input */}
      <div className="p-3 border-t border-light-border/50 dark:border-dark-border/50">
        <div className="flex gap-2">
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="输入关于小说的问题..."
            disabled={loading}
            className="flex-1 px-3 py-2 text-sm border border-light-border dark:border-dark-border rounded-lg bg-white dark:bg-dark-bg focus:outline-none focus:ring-1 focus:ring-light-accent dark:focus:ring-dark-accent disabled:opacity-50"
          />
          <button
            onClick={handleSubmit}
            disabled={loading || !question.trim()}
            className="px-3 py-2 bg-light-accent dark:bg-dark-accent text-white rounded-lg hover:bg-light-accent-hover dark:hover:bg-dark-accent-hover disabled:opacity-50 text-sm"
          >
            发送
          </button>
        </div>
      </div>
    </div>
  );
}
