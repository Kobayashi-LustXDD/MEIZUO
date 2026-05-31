import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { projectsAPI } from '../api/client';
import { useAuth } from '../contexts/AuthContext';

export default function Projects() {
  const navigate = useNavigate();
  const { logout } = useAuth();
  const [projects, setProjects] = useState<any[]>([]);

  useEffect(() => {
    projectsAPI.list().then(({ data }) => setProjects(data.projects || [])).catch(() => {});
  }, []);

  return (
    <div className="min-h-screen bg-light-bg">
      <header className="sticky top-0 bg-light-surface border-b border-light-border px-4 py-3 flex items-center justify-between z-10">
        <h1 className="text-lg font-serif font-bold text-light-accent">美作</h1>
        <button onClick={logout} className="text-xs text-red-500">退出</button>
      </header>
      <div className="p-4 space-y-3">
        {projects.length === 0 ? (
          <p className="text-sm text-light-text-secondary text-center py-10">暂无项目</p>
        ) : projects.map((p) => (
          <div key={p.id} onClick={() => navigate(`/projects/${p.id}/chapters`)}
            className="bg-white border border-light-border rounded-xl p-4 cursor-pointer hover:border-light-accent/50">
            <h3 className="text-sm font-medium text-light-text">{p.name}</h3>
            {p.description && <p className="text-xs text-light-text-secondary mt-1 line-clamp-2">{p.description}</p>}
          </div>
        ))}
      </div>
    </div>
  );
}
