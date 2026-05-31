import { useState } from 'react';
import QAPanel from './QAPanel';
import CharactersPanel from './CharactersPanel';
import ForeshadowingPanel from './ForeshadowingPanel';
import InspirationPanel from './InspirationPanel';
import StyleProfilePanel from './StyleProfilePanel';

const TABS = [
  { key: 'qa', label: '问答' },
  { key: 'characters', label: '人物' },
  { key: 'foreshadowing', label: '伏笔' },
  { key: 'inspiration', label: '灵感' },
  { key: 'style', label: '风格' },
];

interface Props {
  collapsed: boolean;
  onToggle: () => void;
  projectId?: string;
  onNavigateChapter?: (chapterId: string) => void;
}

export default function RightPanel({ collapsed, onToggle, projectId, onNavigateChapter }: Props) {
  const [activeTab, setActiveTab] = useState('qa');

  if (collapsed) {
    return (
      <div className="w-10 bg-light-sidebar dark:bg-dark-sidebar border-l border-light-border dark:border-dark-border flex flex-col items-center py-2">
        <button onClick={onToggle} className="text-light-text-secondary dark:text-dark-text-secondary hover:text-light-accent dark:hover:text-dark-accent text-xs p-1">
          ◀
        </button>
      </div>
    );
  }

  return (
    <div className="w-80 bg-light-sidebar dark:bg-dark-sidebar border-l border-light-border dark:border-dark-border flex flex-col h-full">
      <div className="flex items-center justify-between p-3 border-b border-light-border dark:border-dark-border shrink-0">
        <span className="text-sm font-medium text-light-text dark:text-dark-text">叙事大脑</span>
        <button onClick={onToggle} className="text-light-text-secondary dark:text-dark-text-secondary hover:text-light-accent dark:hover:text-dark-accent text-xs">
          ▶
        </button>
      </div>
      <div className="flex border-b border-light-border dark:border-dark-border shrink-0">
        {TABS.map((tab) => (
          <button
            key={tab.key}
            onClick={() => setActiveTab(tab.key)}
            className={`flex-1 py-2 text-xs font-medium transition-colors ${
              activeTab === tab.key
                ? 'text-light-accent dark:text-dark-accent border-b-2 border-light-accent dark:border-dark-accent'
                : 'text-light-text-secondary dark:text-dark-text-secondary hover:text-light-text dark:hover:text-dark-text'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>
      <div className="flex-1 overflow-hidden">
        {activeTab === 'qa' && projectId ? (
          <QAPanel projectId={projectId} onNavigateChapter={onNavigateChapter} />
        ) : activeTab === 'characters' && projectId ? (
          <CharactersPanel projectId={projectId} />
        ) : activeTab === 'foreshadowing' && projectId ? (
          <ForeshadowingPanel projectId={projectId} onNavigateChapter={onNavigateChapter} />
        ) : activeTab === 'inspiration' && projectId ? (
          <InspirationPanel projectId={projectId} />
        ) : activeTab === 'style' && projectId ? (
          <StyleProfilePanel projectId={projectId} />
        ) : null}
      </div>
    </div>
  );
}
