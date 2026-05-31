import { Routes, Route, Navigate, useParams } from 'react-router-dom';
import { AuthProvider } from './contexts/AuthContext';
import { ProtectedRoute } from './components/ProtectedRoute';
import Login from './pages/Login';
import Register from './pages/Register';
import Projects from './pages/Projects';
import Editor from './pages/Editor';
import Settings from './pages/Settings';
import OutlineView from './pages/OutlineView';
import ForeshadowingView from './pages/ForeshadowingView';
import InspirationView from './pages/InspirationView';
import ComposeView from './pages/ComposeView';
export default function App() {
  return (
    <AuthProvider>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/projects" element={<ProtectedRoute><Projects /></ProtectedRoute>} />
        <Route path="/project/:id" element={<ProtectedRoute><Editor /></ProtectedRoute>} />
        <Route path="/project/:id/outline" element={<ProtectedRoute><OutlineView /></ProtectedRoute>} />
        <Route path="/project/:id/foreshadow" element={<ProtectedRoute><ForeshadowingView /></ProtectedRoute>} />
        <Route path="/project/:id/inspiration" element={<ProtectedRoute><InspirationView /></ProtectedRoute>} />
        <Route path="/project/:id/compose" element={<ProtectedRoute><ComposeView /></ProtectedRoute>} />
        <Route path="/settings" element={<ProtectedRoute><Settings /></ProtectedRoute>} />
        <Route path="*" element={<Navigate to="/projects" replace />} />
      </Routes>
    </AuthProvider>
  );
}
