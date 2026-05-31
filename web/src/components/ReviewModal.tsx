import { useState } from 'react';
import { reviewAPI } from '../api/client';
import { Radar, RadarChart, PolarGrid, PolarAngleAxis, ResponsiveContainer } from 'recharts';

interface HardIssue {
  type: string; description: string; location: string; severity: 'high' | 'medium' | 'low';
}
interface SoftEval {
  dimension: string; score: number; comment: string;
}

interface Props {
  chapterId: string;
  isOpen: boolean;
  onClose: () => void;
}

const TYPE_LABELS: Record<string, string> = {
  typo: '错别字', character: '人设冲突', timeline: '时间矛盾', setting: '设定违背',
  detail: '细节穿帮', grammar: '语法', '错别字': '错别字', '人设冲突': '人设冲突',
  '时间矛盾': '时间矛盾', '设定违背': '设定违背', '细节穿帮': '细节穿帮', '语法': '语法',
};

const SEV_COLORS: Record<string, string> = {
  high: 'text-red-600 bg-red-50 dark:bg-red-900/20',
  medium: 'text-yellow-600 bg-yellow-50 dark:bg-yellow-900/20',
  low: 'text-blue-600 bg-blue-50 dark:bg-blue-900/20',
};

export default function ReviewModal({ chapterId, isOpen, onClose }: Props) {
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{
    hardIssues: HardIssue[]; softEvaluation: SoftEval[]; overallScore: number; summary: string;
  } | null>(null);
  const [error, setError] = useState('');

  if (!isOpen) return null;

  const handleReview = async () => {
    setLoading(true); setError('');
    try {
      const { data } = await reviewAPI.review(chapterId);
      setResult(data);
    } catch (err: any) {
      setError(err.response?.data?.error || '审查失败');
    } finally { setLoading(false); }
  };

  const radarData = result?.softEvaluation?.map((s) => ({
    dimension: s.dimension,
    score: s.score,
  })) || [];

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50" onClick={onClose}>
      <div className="bg-light-surface dark:bg-dark-surface rounded-xl w-full max-w-3xl max-h-[85vh] flex flex-col mx-4 border shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between px-6 py-4 border-b shrink-0">
          <h2 className="text-lg font-bold text-light-text dark:text-dark-text">品控审查</h2>
          <button onClick={onClose} className="text-xl leading-none text-light-text-secondary">&times;</button>
        </div>

        <div className="flex-1 overflow-y-auto p-6">
          {error && <div className="mb-4 p-3 bg-red-50 dark:bg-red-900/20 text-red-600 rounded-lg text-sm">{error}</div>}

          {!result && !loading && (
            <div className="text-center py-12">
              <p className="text-light-text-secondary mb-4">AI 将从硬伤、软性评估、综合评分三个维度进行审查</p>
              <button onClick={handleReview} className="px-6 py-2.5 bg-light-accent dark:bg-dark-accent text-white rounded-lg hover:bg-light-accent-hover">🎯 开始审查</button>
            </div>
          )}

          {loading && <div className="text-center py-12 text-light-text-secondary">AI 正在审查中...</div>}

          {result && (
            <div className="space-y-6">
              {/* Overall Score */}
              <div className="text-center">
                <div className="text-5xl font-bold text-light-accent dark:text-dark-accent">{result.overallScore}</div>
                <div className="text-sm text-light-text-secondary mt-1">/10 综合评分</div>
                <p className="text-sm text-light-text dark:text-dark-text mt-2 max-w-lg mx-auto">{result.summary}</p>
              </div>

              {/* Hard Issues */}
              <div>
                <h3 className="text-sm font-bold text-light-text dark:text-dark-text mb-3">硬伤清单 ({result.hardIssues.length})</h3>
                {result.hardIssues.length === 0 ? (
                  <p className="text-sm text-green-600">未发现明显硬伤</p>
                ) : (
                  <div className="space-y-2">
                    {result.hardIssues.map((issue, i) => (
                      <div key={i} className="p-3 border border-light-border/50 dark:border-dark-border/50 rounded-lg text-sm">
                        <div className="flex items-center gap-2 mb-1">
                          <span className={`text-xs px-1.5 py-0.5 rounded ${SEV_COLORS[issue.severity] || ''}`}>
                            {issue.severity === 'high' ? '严重' : issue.severity === 'medium' ? '中等' : '轻微'}
                          </span>
                          <span className="font-medium text-light-text">{TYPE_LABELS[issue.type] || issue.type}</span>
                        </div>
                        <p className="text-xs text-light-text-secondary">{issue.description}</p>
                        {issue.location && (
                          <p className="text-xs text-light-accent mt-1 italic">"{issue.location}"</p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Soft Evaluation */}
              <div>
                <h3 className="text-sm font-bold text-light-text dark:text-dark-text mb-3">软性评估</h3>
                <div className="flex flex-col md:flex-row items-center gap-6">
                  {radarData.length > 0 && (
                    <div className="w-64 h-64 shrink-0">
                      <ResponsiveContainer width="100%" height="100%">
                        <RadarChart data={radarData}>
                          <PolarGrid stroke="#E8E0D0" />
                          <PolarAngleAxis dataKey="dimension" tick={{ fontSize: 10, fill: '#8A8378' }} />
                          <Radar name="评分" dataKey="score" stroke="#C9A96E" fill="#C9A96E" fillOpacity={0.2} />
                        </RadarChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                  <div className="flex-1 space-y-2">
                    {result.softEvaluation.map((ev, i) => (
                      <div key={i} className="flex items-center gap-3 text-sm">
                        <span className="w-20 text-light-text shrink-0">{ev.dimension}</span>
                        <div className="flex-1 h-2 bg-light-border dark:bg-dark-border rounded-full overflow-hidden">
                          <div className="h-full bg-light-accent dark:bg-dark-accent rounded-full" style={{ width: `${ev.score * 10}%` }} />
                        </div>
                        <span className="text-light-accent font-mono w-6 text-right">{ev.score}</span>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="mt-3 space-y-1">
                  {result.softEvaluation.map((ev, i) => (
                    <p key={i} className="text-xs text-light-text-secondary"><strong>{ev.dimension}：</strong>{ev.comment}</p>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        {result && (
          <div className="flex items-center gap-3 px-6 py-4 border-t shrink-0 justify-end">
            <button onClick={onClose} className="px-4 py-2 text-sm border border-light-border rounded-lg text-light-text hover:bg-gray-50">去修改</button>
            <button onClick={handleReview} className="px-4 py-2 text-sm border border-light-border rounded-lg text-light-text hover:bg-gray-50">重审</button>
            <button onClick={onClose} className="px-4 py-2 text-sm bg-light-accent dark:bg-dark-accent text-white rounded-lg hover:bg-light-accent-hover">忽略并定稿</button>
          </div>
        )}
      </div>
    </div>
  );
}
