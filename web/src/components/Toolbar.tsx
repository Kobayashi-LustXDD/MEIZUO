import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';

interface Props {
  projectName: string;
  onUpload?: () => void;
  onCompose?: () => void;
  onInspiration?: () => void;
  onReview?: () => void;
  onKnowledge?: () => void;
  onAnalysisStatus?: () => void;
  onOutline?: () => void;
  onForeshadow?: () => void;
}

export default function Toolbar({ projectName, onUpload, onCompose, onInspiration, onReview, onKnowledge, onAnalysisStatus, onOutline, onForeshadow }: Props) {
  const { logout } = useAuth();
  const { theme, toggle } = useTheme();
  const navigate = useNavigate();

  return (
    <header className="h-12 border-b border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface flex items-center px-4 gap-3 shrink-0">
      <button
        onClick={() => navigate('/projects')}
        className="text-light-accent dark:text-dark-accent hover:text-light-accent-hover dark:hover:text-dark-accent-hover font-serif font-bold text-lg"
      >
        美作
      </button>
      <span className="text-light-border dark:border-dark-border">|</span>
      <span className="text-sm font-medium text-light-text dark:text-dark-text truncate">{projectName}</span>

      <div className="flex-1" />

      {onCompose && (
        <button onClick={onCompose} className="text-xs px-2 py-1 rounded bg-light-accent text-white hover:bg-light-accent-hover">📝 创作</button>
      )}
      {onUpload && (
        <button onClick={onUpload} className="text-xs px-2 py-1 rounded border border-light-accent/50 dark:border-dark-accent/50 text-light-accent dark:text-dark-accent hover:bg-light-accent/10 dark:hover:bg-dark-accent/10">📄 导入</button>
      )}
      {onInspiration && (
        <button onClick={onInspiration} className="text-xs px-2 py-1 rounded border border-purple-400/50 text-purple-500 hover:bg-purple-50 dark:hover:bg-purple-900/20">✨ 灵感</button>
      )}
      {onOutline && (
        <button onClick={onOutline} className="text-xs px-2 py-1 rounded border border-orange-400/50 text-orange-600 hover:bg-orange-50 dark:hover:bg-orange-900/20">📋 大纲</button>
      )}
      {onReview && (
        <button onClick={onReview} className="text-xs px-2 py-1 rounded border border-light-border dark:border-dark-border text-light-text-secondary dark:text-dark-text-secondary hover:text-light-accent dark:hover:text-dark-accent">🎯 品控</button>
      )}
      {onAnalysisStatus && (
        <button onClick={onAnalysisStatus} className="text-xs px-2 py-1 rounded border border-light-border dark:border-dark-border text-light-text-secondary dark:text-dark-text-secondary hover:text-light-accent dark:hover:text-dark-accent">📊 状态</button>
      )}
      {onForeshadow && (
        <button onClick={onForeshadow} className="text-xs px-2 py-1 rounded border border-blue-400/50 text-blue-500 hover:bg-blue-50 dark:hover:bg-blue-900/20">🔍 伏笔</button>
      )}
  {onKnowledge && (
        <button onClick={onKnowledge} className="text-xs px-2 py-1 rounded border border-light-border dark:border-dark-border text-light-text-secondary dark:text-dark-text-secondary hover:text-light-accent dark:hover:text-dark-accent">💡 常识</button>
      )}

      <div className="flex items-center gap-2 ml-2">
        <button
          onClick={toggle}
          className="text-xs px-2 py-1 rounded border border-light-border dark:border-dark-border text-light-text-secondary dark:text-dark-text-secondary hover:text-light-accent dark:hover:text-dark-accent"
        >
          {theme === 'light' ? '🌙' : '☀️'}
        </button>
        <button
          onClick={() => navigate('/settings')}
          className="text-xs px-2 py-1 rounded border border-light-border dark:border-dark-border text-light-text-secondary dark:text-dark-text-secondary hover:text-light-accent dark:hover:text-dark-accent"
        >
          设置
        </button>
        <button
          onClick={logout}
          className="text-xs px-2 py-1 rounded border border-red-200 dark:border-red-800 text-red-500 hover:text-red-600"
        >
          退出
        </button>
      </div>
    </header>
  );
}
