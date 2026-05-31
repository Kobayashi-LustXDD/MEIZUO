import { useState, useEffect, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { outlineAPI, projectsAPI } from '../api/client';

interface OutlineItem {
  id: string; title: string; content: string; orderNum: number;
  chapterId: string | null; volumeName: string | null; arcName: string | null;
  type: string;
}

const PAGE_SIZE = 20;

export default function OutlineView() {
  const { id: projectId } = useParams();
  const navigate = useNavigate();
  const [outlines, setOutlines] = useState<OutlineItem[]>([]);
  const [projectName, setProjectName] = useState('');
  const [expandedVolumes, setExpandedVolumes] = useState<Record<string, boolean>>({});
  const [currentPage, setCurrentPage] = useState(0);

  useEffect(() => {
    if (!projectId) return;
    projectsAPI.get(projectId).then(({ data }) => setProjectName(data.project?.name || '')).catch(() => {});
    outlineAPI.list(projectId).then(({ data }) => setOutlines(data.outlines || [])).catch(() => {});
  }, [projectId]);

  // Reset to page 0 when outlines change (e.g. regenerated)
  useEffect(() => { setCurrentPage(0); }, [outlines.length]);

  const { volumesMap, summaryItems, totalPages } = useMemo(() => {
    const vm = new Map<string, OutlineItem[]>();
    const arcs: OutlineItem[] = [];
    const summaries: OutlineItem[] = [];
    for (const item of outlines) {
      if (item.type === 'volume') vm.set(item.title, []);
      else if (item.type === 'arc') arcs.push(item);
      else if (item.type === 'summary') summaries.push(item);
    }
    summaries.sort((a, b) => a.orderNum - b.orderNum);
    return { volumesMap: vm, arcItems: arcs, summaryItems: summaries, totalPages: Math.ceil(summaries.length / PAGE_SIZE) || 1 };
  }, [outlines]);

  // Summaries for current page
  const pageSummaries = useMemo(() => {
    const start = currentPage * PAGE_SIZE;
    return summaryItems.slice(start, start + PAGE_SIZE);
  }, [summaryItems, currentPage]);

  // Volumes that have summaries in the current page
  const pageVolumeNames = useMemo(() => {
    const volSet = new Set<string>();
    for (const s of pageSummaries) {
      if (s.volumeName) volSet.add(s.volumeName);
    }
    return volSet;
  }, [pageSummaries]);

  return (
    <div className="min-h-screen bg-light-bg dark:bg-dark-bg flex flex-col">
      <header className="h-12 border-b border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface flex items-center px-4 gap-3 shrink-0">
        <button onClick={() => navigate(-1)} className="text-xs px-2 py-1 rounded border border-light-border/50 text-light-text-secondary hover:text-light-accent">← 返回</button>
        <span className="text-light-border">|</span>
        <span className="text-sm font-medium text-light-text">{projectName}</span>
        <span className="text-xs text-light-text-secondary">/ 大纲</span>
      </header>

      <div className="flex-1 max-w-5xl mx-auto p-6 space-y-4">
        {outlines.length === 0 ? (
          <div className="text-sm text-light-text-secondary text-center py-10">暂无大纲，请先生成大纲</div>
        ) : (
          <>
            {Array.from(pageVolumeNames).map((volName) => {
              const isVolExpanded = expandedVolumes[volName] !== false;
              const volSummaries = pageSummaries.filter((s) => s.volumeName === volName);
              const totalInVol = summaryItems.filter((s) => s.volumeName === volName).length;
              return (
                <div key={volName} className="border border-light-border/50 rounded-xl overflow-hidden bg-white dark:bg-dark-surface shadow-sm">
                  <div className="flex items-center gap-2 px-5 py-3 bg-light-bg/50 dark:bg-dark-bg/50 cursor-pointer text-base font-bold text-light-text"
                    onClick={() => setExpandedVolumes({ ...expandedVolumes, [volName]: !isVolExpanded })}>
                    <span className="text-sm">{isVolExpanded ? '▼' : '▶'}</span>
                    <span>{volName}</span>
                    <span className="text-sm font-normal text-light-text-secondary">（{totalInVol}章）</span>
                  </div>
                  {isVolExpanded && (
                    <div className="p-4 space-y-3">
                      {volSummaries.map((s) => (
                        <div key={s.id} className="px-3 py-2 text-sm text-light-text border-l-2 border-light-accent/30 ml-2">
                          <span className="text-xs text-light-text-secondary font-medium">第{s.orderNum}章 </span>
                          {s.title}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}

            {/* Pagination */}
            {totalPages > 1 && (
              <div className="flex items-center justify-center gap-2 pt-4 pb-2">
                <button
                  onClick={() => setCurrentPage(Math.max(0, currentPage - 1))}
                  disabled={currentPage === 0}
                  className="text-xs px-3 py-1.5 rounded border border-light-border/50 text-light-text-secondary hover:text-light-accent disabled:opacity-30 disabled:cursor-not-allowed"
                >
                  ← 上一页
                </button>
                {Array.from({ length: totalPages }, (_, i) => (
                  <button
                    key={i}
                    onClick={() => setCurrentPage(i)}
                    className={`text-xs px-2.5 py-1.5 rounded border min-w-[28px] text-center ${
                      i === currentPage
                        ? 'bg-light-accent text-white border-light-accent'
                        : 'border-light-border/50 text-light-text-secondary hover:text-light-accent'
                    }`}
                  >
                    {i + 1}
                  </button>
                ))}
                <button
                  onClick={() => setCurrentPage(Math.min(totalPages - 1, currentPage + 1))}
                  disabled={currentPage >= totalPages - 1}
                  className="text-xs px-3 py-1.5 rounded border border-light-border/50 text-light-text-secondary hover:text-light-accent disabled:opacity-30 disabled:cursor-not-allowed"
                >
                  下一页 →
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
