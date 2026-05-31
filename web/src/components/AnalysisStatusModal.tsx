import { useState, useEffect } from 'react';
import { analysisAPI, knowledgeAPI, outlineAPI, chaptersAPI } from '../api/client';

interface ChapterStatus {
  id: string; title: string; sortOrder: number; status: string;
  indexed: boolean | null; hasCharacterData: boolean | null;
  hasForeshadowingData: boolean | null; hasOutlineData: boolean | null;
}

interface Props { projectId: string; isOpen: boolean; onClose: () => void; }

export default function AnalysisStatusModal({ projectId, isOpen, onClose }: Props) {
  const [chapters, setChapters] = useState<ChapterStatus[]>([]);
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [processingMsg, setProcessingMsg] = useState('');

  const load = async () => {
    setLoading(true);
    try {
      const { data } = await analysisAPI.status(projectId);
      setChapters(data.chapters || []);
    } catch { /* ignore */ }
    finally { setLoading(false); }
  };

  useEffect(() => { if (isOpen) { load(); setSelectedIds(new Set()); } }, [projectId, isOpen]);

  if (!isOpen) return null;

  const finalizedChapters = chapters.filter((c) => c.status === 'finalized');
  const allFinalizedIds = finalizedChapters.map((c) => c.id);
  const allSelected = allFinalizedIds.length > 0 && allFinalizedIds.every((id) => selectedIds.has(id));

  const toggleAll = () => {
    if (allSelected) { setSelectedIds(new Set()); }
    else { setSelectedIds(new Set(allFinalizedIds)); }
  };

  const runBatch = async (label: string, action: (ids: string[]) => Promise<void>) => {
    const ids = Array.from(selectedIds);
    if (ids.length === 0) { alert('请先勾选章节'); return; }
    setProcessing(label);
    setProcessingMsg(`正在处理 ${ids.length} 章...`);
    try {
      await action(ids);
      load();
    } catch { alert('操作失败'); }
    finally { setProcessing(null); setProcessingMsg(''); }
  };

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50" onClick={onClose}>
      <div className="bg-light-surface dark:bg-dark-surface rounded-xl w-full max-w-4xl max-h-[90vh] flex flex-col mx-4 border shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between px-5 py-4 border-b shrink-0">
          <h2 className="text-lg font-bold text-light-text">分析状态</h2>
          <button onClick={onClose} className="text-xl leading-none text-light-text-secondary hover:text-light-text">&times;</button>
        </div>

        {/* Batch buttons */}
        <div className="px-4 py-3 border-b flex items-center gap-2 shrink-0 flex-wrap bg-light-bg/30">
          <button onClick={() => runBatch('finalize', async (ids) => { for (const id of ids) await chaptersAPI.update(id, { status: 'finalized' }); })} disabled={processing !== null} className="text-xs px-3 py-1.5 rounded bg-green-600 text-white hover:bg-green-700 disabled:opacity-50">
            批量定稿
          </button>
          <button onClick={() => runBatch('unfinalize', async (ids) => { for (const id of ids) await chaptersAPI.update(id, { status: 'draft' }); })} disabled={processing !== null} className="text-xs px-3 py-1.5 rounded border border-yellow-400 text-yellow-600 hover:bg-yellow-50 disabled:opacity-50">
            批量取消定稿
          </button>
          <span className="w-px h-5 bg-light-border/50 mx-1" />
          <button onClick={() => runBatch('index', async (ids) => { for (const id of ids) await knowledgeAPI.reindex(projectId, id); })} disabled={processing !== null} className="text-xs px-3 py-1.5 rounded bg-light-accent text-white hover:bg-light-accent-hover disabled:opacity-50">
            批量索引
          </button>
          <button onClick={() => runBatch('characters', async (ids) => { await knowledgeAPI.characterExtract(projectId, ids); })} disabled={processing !== null} className="text-xs px-3 py-1.5 rounded border border-light-border text-light-text-secondary hover:text-light-accent disabled:opacity-50">
            批量分析人物
          </button>
          <button onClick={() => runBatch('foreshadowings', async (ids) => { await knowledgeAPI.aiDetectForeshadowings(projectId, ids); })} disabled={processing !== null} className="text-xs px-3 py-1.5 rounded border border-light-border text-light-text-secondary hover:text-light-accent disabled:opacity-50">
            批量识别伏笔
          </button>
          <button onClick={() => runBatch('outline', async (ids) => { await outlineAPI.generateFromChapters(projectId, ids); })} disabled={processing !== null} className="text-xs px-3 py-1.5 rounded border border-orange-400/50 text-orange-600 hover:bg-orange-50 disabled:opacity-50">
            批量生成大纲
          </button>
          {processing && <span className="text-xs text-light-accent ml-2 animate-pulse">{processingMsg}</span>}
        </div>

        {/* Table */}
        <div className="flex-1 overflow-y-auto">
          {loading ? (
            <div className="p-8 text-center text-sm text-light-text-secondary">加载中...</div>
          ) : (
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-light-surface dark:bg-dark-surface z-10">
                <tr className="text-xs text-light-text-secondary border-b border-light-border/50">
                  <th className="px-3 py-2 w-8">
                    <input type="checkbox" checked={allSelected} onChange={toggleAll}
                      disabled={finalizedChapters.length === 0} className="shrink-0" />
                  </th>
                  <th className="text-left px-2 py-2 w-8">#</th>
                  <th className="text-left px-2 py-2">章节</th>
                  <th className="text-center px-2 py-2 w-12">定稿</th>
                  <th className="text-center px-2 py-2 w-12">索引</th>
                  <th className="text-center px-2 py-2 w-12">人物</th>
                  <th className="text-center px-2 py-2 w-12">伏笔</th>
                  <th className="text-center px-2 py-2 w-12">大纲</th>
                </tr>
              </thead>
              <tbody>
                {chapters.map((ch) => {
                  const isFinalized = ch.status === 'finalized';
                  return (
                    <tr key={ch.id} className={`border-b border-light-border/30 hover:bg-light-bg/30 ${!isFinalized ? 'opacity-50' : ''}`}>
                      <td className="px-3 py-2 text-center">
                        {isFinalized ? (
                          <input type="checkbox" checked={selectedIds.has(ch.id)}
                            onChange={() => { const next = new Set(selectedIds); if (next.has(ch.id)) next.delete(ch.id); else next.add(ch.id); setSelectedIds(next); }}
                            className="shrink-0" />
                        ) : <span className="text-light-text-secondary text-xs">-</span>}
                      </td>
                      <td className="px-2 py-2 text-xs text-light-text-secondary text-right">{ch.sortOrder + 1}</td>
                      <td className="px-2 py-2">
                        <span className={isFinalized ? 'text-green-700 font-medium' : 'text-light-text'}>{ch.title}</span>
                      </td>
                      <td className="text-center px-2 py-2">{isFinalized ? <span className="text-green-600">✓</span> : <span className="text-light-text-secondary">-</span>}</td>
                      <td className="text-center px-2 py-2">{ch.indexed === true ? <span className="text-green-600">✅</span> : ch.indexed === false ? <span className="text-yellow-500 text-xs">待分析</span> : <span className="text-light-text-secondary">-</span>}</td>
                      <td className="text-center px-2 py-2">{ch.hasCharacterData === true ? <span className="text-green-600">✅</span> : ch.hasCharacterData === false ? <span className="text-yellow-500 text-xs">待分析</span> : <span className="text-light-text-secondary">-</span>}</td>
                      <td className="text-center px-2 py-2">{ch.hasForeshadowingData === true ? <span className="text-green-600">✅</span> : ch.hasForeshadowingData === false ? <span className="text-yellow-500 text-xs">待分析</span> : <span className="text-light-text-secondary">-</span>}</td>
                      <td className="text-center px-2 py-2">{ch.hasOutlineData === true ? <span className="text-green-600">✅</span> : ch.hasOutlineData === false ? <span className="text-yellow-500 text-xs">待分析</span> : <span className="text-light-text-secondary">-</span>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
