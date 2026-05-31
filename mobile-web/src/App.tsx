import { Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './contexts/AuthContext';
import Login from './pages/Login';
import Projects from './pages/Projects';
import Chapters from './pages/Chapters';
import ChapterRead from './pages/ChapterRead';
import Compose from './pages/Compose';

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const token = localStorage.getItem('token');
  if (!token) return <Navigate to="/login" replace />;
  return <>{children}</>;
}

export default function App() {
  return (
    <AuthProvider>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/projects" element={<ProtectedRoute><Projects /></ProtectedRoute>} />
        <Route path="/projects/:projectId/chapters" element={<ProtectedRoute><Chapters /></ProtectedRoute>} />
        <Route path="/projects/:projectId/chapters/:chapterId" element={<ProtectedRoute><ChapterRead /></ProtectedRoute>} />
        <Route path="/projects/:projectId/compose" element={<ProtectedRoute><Compose /></ProtectedRoute>} />
        <Route path="*" element={<Navigate to="/projects" replace />} />
      </Routes>
    </AuthProvider>
  );
}
