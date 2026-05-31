import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';

export default function Login() {
  const navigate = useNavigate();
  const { login, register } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [isRegister, setIsRegister] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault(); setError('');
    try {
      if (isRegister) await register(email, password, name || undefined);
      else await login(email, password);
      navigate('/projects');
    } catch (err: any) {
      if (!err.response) setError('无法连接到服务器，请确认电脑和手机在同一局域网，且防火墙未拦截端口 3001');
      else setError(err.response?.data?.error || '操作失败');
    }
  };

  return (
    <div className="min-h-screen bg-light-bg flex flex-col items-center justify-center p-6">
      <h1 className="text-3xl font-serif font-bold text-light-accent mb-2">美作</h1>
      <p className="text-sm text-light-text-secondary mb-8">移动创作助手</p>
      <form onSubmit={handleSubmit} className="w-full max-w-sm space-y-4">
        <input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="邮箱" type="email" required
          className="w-full px-4 py-3 text-sm border border-light-border rounded-lg bg-white focus:outline-none focus:ring-1 focus:ring-light-accent" />
        <input value={password} onChange={(e) => setPassword(e.target.value)} placeholder="密码" type="password" required
          className="w-full px-4 py-3 text-sm border border-light-border rounded-lg bg-white focus:outline-none focus:ring-1 focus:ring-light-accent" />
        {isRegister && (
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="昵称（选填）"
            className="w-full px-4 py-3 text-sm border border-light-border rounded-lg bg-white focus:outline-none focus:ring-1 focus:ring-light-accent" />
        )}
        {error && <p className="text-xs text-red-500">{error}</p>}
        <button type="submit" className="w-full py-3 bg-light-accent text-white rounded-lg text-sm font-medium">
          {isRegister ? '注册' : '登录'}
        </button>
        <button type="button" onClick={() => setIsRegister(!isRegister)} className="w-full text-xs text-light-text-secondary underline">
          {isRegister ? '已有账号？去登录' : '没有账号？去注册'}
        </button>
      </form>
    </div>
  );
}
