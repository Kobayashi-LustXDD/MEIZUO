import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { projectsAPI } from '../api/client';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';

interface Project {
  id: string;
  name: string;
  description: string | null;
  status: string;
  updatedAt: string;
}

export default function Projects() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [showCreate, setShowCreate] = useState(false);
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [loading, setLoading] = useState(true);
  const { logout } = useAuth();
  const { theme, toggle } = useTheme();
  const navigate = useNavigate();

  const loadProjects = async () => {
    try {
      const { data } = await projectsAPI.list();
      setProjects(data.projects);
    } catch (err) {
      console.error('Failed to load projects', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadProjects(); }, []);

  const createProject = async () => {
    if (!newName.trim()) return;
    try {
      const { data } = await projectsAPI.create({ name: newName.trim(), description: newDesc.trim() || undefined });
      setProjects((prev) => [data.project, ...prev]);
      setShowCreate(false);
      setNewName('');
      setNewDesc('');
    } catch (err) {
      console.error('Failed to create project', err);
    }
  };

  const deleteProject = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!confirm('确定删除此项目？此操作不可恢复。')) return;
    try {
      await projectsAPI.delete(id);
      setProjects((prev) => prev.filter((p) => p.id !== id));
    } catch (err) {
      console.error('Failed to delete project', err);
    }
  };

  return (
    <div className="min-h-screen bg-light-bg dark:bg-dark-bg">
      {/* Header */}
      <header className="border-b border-light-border dark:border-dark-border bg-light-surface dark:bg-dark-surface">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between">
          <h1 className="text-xl font-serif font-bold text-light-accent dark:text-dark-accent">美作</h1>
          <div className="flex items-center gap-3">
            <button onClick={toggle} className="px-3 py-1.5 text-sm text-light-text-secondary dark:text-dark-text-secondary hover:text-light-accent dark:hover:text-dark-accent border border-light-border dark:border-dark-border rounded-lg">
              {theme === 'light' ? '深色' : '浅色'}
            </button>
            <button onClick={() => navigate('/settings')} className="px-3 py-1.5 text-sm text-light-text-secondary dark:text-dark-text-secondary hover:text-light-accent dark:hover:text-dark-accent border border-light-border dark:border-dark-border rounded-lg">
              设置
            </button>
            <button onClick={logout} className="px-3 py-1.5 text-sm text-red-500 hover:text-red-600 border border-red-200 dark:border-red-800 rounded-lg">
              退出
            </button>
          </div>
        </div>
      </header>

      {/* Content */}
      <main className="max-w-6xl mx-auto px-6 py-8">
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-2xl font-bold text-light-text dark:text-dark-text">我的项目</h2>
          <button onClick={() => setShowCreate(true)} className="px-4 py-2 bg-light-accent dark:bg-dark-accent text-white rounded-lg hover:bg-light-accent-hover dark:hover:bg-dark-accent-hover transition-colors">
            + 新建项目
          </button>
        </div>

        {loading ? (
          <div className="text-center py-12 text-light-text-secondary dark:text-dark-text-secondary">加载中...</div>
        ) : projects.length === 0 ? (
          <div className="text-center py-12 text-light-text-secondary dark:text-dark-text-secondary">
            <p className="text-lg mb-2">还没有项目</p>
            <p>点击"新建项目"开始创作</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {projects.map((project) => (
              <div
                key={project.id}
                onClick={() => navigate(`/project/${project.id}`)}
                className="bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-xl p-5 hover:shadow-md hover:border-light-accent dark:hover:border-dark-accent cursor-pointer transition-all group"
              >
                <div className="flex items-start justify-between mb-3">
                  <h3 className="font-bold text-light-text dark:text-dark-text truncate">{project.name}</h3>
                  <button
                    onClick={(e) => deleteProject(project.id, e)}
                    className="opacity-0 group-hover:opacity-100 text-red-400 hover:text-red-600 transition-all text-sm px-1"
                  >
                    ✕
                  </button>
                </div>
                {project.description && (
                  <p className="text-sm text-light-text-secondary dark:text-dark-text-secondary mb-3 line-clamp-2">{project.description}</p>
                )}
                <div className="flex items-center justify-between text-xs text-light-text-secondary dark:text-dark-text-secondary">
                  <span>{project.status === 'draft' ? '草稿' : project.status}</span>
                  <span>{new Date(project.updatedAt).toLocaleDateString('zh-CN')}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>

      {/* Create Modal */}
      {showCreate && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50" onClick={() => setShowCreate(false)}>
          <div className="bg-light-surface dark:bg-dark-surface rounded-xl p-6 w-full max-w-md mx-4 border border-light-border dark:border-dark-border" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-lg font-bold text-light-text dark:text-dark-text mb-4">新建项目</h3>
            <div className="mb-4">
              <label className="block text-sm font-medium text-light-text dark:text-dark-text mb-1">项目名称</label>
              <input
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                className="w-full px-4 py-2 border border-light-border dark:border-dark-border rounded-lg bg-white dark:bg-dark-bg focus:outline-none focus:ring-2 focus:ring-light-accent dark:focus:ring-dark-accent"
                placeholder="输入项目名称"
                autoFocus
              />
            </div>
            <div className="mb-6">
              <label className="block text-sm font-medium text-light-text dark:text-dark-text mb-1">简介（选填）</label>
              <textarea
                value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)}
                className="w-full px-4 py-2 border border-light-border dark:border-dark-border rounded-lg bg-white dark:bg-dark-bg focus:outline-none focus:ring-2 focus:ring-light-accent dark:focus:ring-dark-accent resize-none h-20"
                placeholder="项目简介"
              />
            </div>
            <div className="flex gap-3 justify-end">
              <button onClick={() => setShowCreate(false)} className="px-4 py-2 border border-light-border dark:border-dark-border rounded-lg text-light-text dark:text-dark-text hover:bg-gray-50 dark:hover:bg-gray-800">
                取消
              </button>
              <button onClick={createProject} className="px-4 py-2 bg-light-accent dark:bg-dark-accent text-white rounded-lg hover:bg-light-accent-hover dark:hover:bg-dark-accent-hover" disabled={!newName.trim()}>
                创建
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
