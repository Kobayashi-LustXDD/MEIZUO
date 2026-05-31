import axios from 'axios';

const API_BASE = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
  ? 'http://localhost:3001/api/v1'
  : '/api/v1';

const api = axios.create({
  baseURL: API_BASE,
  headers: { 'Content-Type': 'application/json' },
});

// Attach JWT token
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  // Detect platform
  config.headers['X-Client-Platform'] = 'web';
  return config;
});

// Handle auth errors
api.interceptors.response.use(
  (res) => res,
  (err) => {
    if (err.response?.status === 401) {
      localStorage.removeItem('token');
      window.location.href = '/login';
    }
    return Promise.reject(err);
  }
);

export default api;

// Auth
export const authAPI = {
  register: (data: { email: string; password: string; name?: string }) =>
    api.post('/auth/register', data),
  login: (data: { email: string; password: string }) =>
    api.post('/auth/login', data),
};

// Projects
export const projectsAPI = {
  list: () => api.get('/projects'),
  create: (data: { name: string; description?: string }) =>
    api.post('/projects', data),
  get: (id: string) => api.get(`/projects/${id}`),
  update: (id: string, data: Record<string, unknown>) =>
    api.put(`/projects/${id}`, data),
  delete: (id: string) => api.delete(`/projects/${id}`),
  getMainLine: (projectId: string) => api.get(`/projects/${projectId}/main-line`),
  updateMainLine: (projectId: string, content: string) => api.put(`/projects/${projectId}/main-line`, { content }),
};

// Chapters
export const chaptersAPI = {
  list: (projectId: string) =>
    api.get(`/projects/${projectId}/chapters`),
  create: (projectId: string, data: { title?: string; content?: string }) =>
    api.post(`/projects/${projectId}/chapters`, data),
  get: (id: string) => api.get(`/chapters/${id}`),
  update: (id: string, data: { title?: string; content?: string; status?: string }) =>
    api.put(`/chapters/${id}`, data),
  delete: (id: string) => api.delete(`/chapters/${id}`),
  reorder: (projectId: string, order: { id: string; sortOrder: number }[]) => api.post(`/projects/${projectId}/chapters/reorder`, { order }),
};

// Upload
export const uploadAPI = {
  upload: (projectId: string, file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    return api.post(`/projects/${projectId}/upload`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  },
  confirmUpload: (projectId: string, chapters: { title: string; content: string; orderNum: number }[]) =>
    api.post(`/projects/${projectId}/confirm-upload`, { chapters }),
};

// Characters
export const characterAPI = {
  list: (projectId: string, showHidden?: boolean) => api.get(`/projects/${projectId}/characters${showHidden ? '?showHidden=true' : ''}`),
  create: (projectId: string, data: Record<string, unknown>) => api.post(`/projects/${projectId}/characters`, data),
  update: (id: string, data: Record<string, unknown>) => api.put(`/characters/${id}`, data),
  delete: (id: string) => api.delete(`/characters/${id}`),
  hide: (id: string, hidden: boolean) => api.patch(`/characters/${id}/hide`, { hidden }),
  resolveRelationships: (projectId: string) => api.post(`/projects/${projectId}/characters/resolve-relationships`),
  merge: (targetId: string, sourceId: string, mergedData?: any) => api.post(`/characters/${targetId}/merge`, { sourceId, mergedData }),
  mergePreview: (targetId: string, sourceId: string) => api.post(`/characters/${targetId}/merge-preview`, { sourceId }),
  reorder: (projectId: string, order: { id: string; sortOrder: number }[], categoryOrder?: string[]) => api.post(`/projects/${projectId}/characters/reorder`, { order, categoryOrder }),
  aiGenerate: (projectId: string, name: string) => api.post(`/projects/${projectId}/characters/ai-generate`, { name }),
  analyze: (id: string) => api.post(`/characters/${id}/analyze`),
};

// Knowledge Base / RAG
export const knowledgeAPI = {
  reindex: (projectId: string, chapterId: string) =>
    api.post(`/projects/${projectId}/chapters/${chapterId}/reindex`),
  reindexAll: (projectId: string) =>
    api.post(`/projects/${projectId}/reindex-all`),
  characterAutoUpdate: (projectId: string) =>
    api.post(`/projects/${projectId}/characters/auto-update`),
  characterExtract: (projectId: string, chapterIds?: string[]) =>
    api.post(`/projects/${projectId}/characters/extract`, { chapterIds }),
  ask: (projectId: string, question: string) =>
    api.post(`/projects/${projectId}/qa`, { question }),
  status: (projectId: string) =>
    api.get(`/projects/${projectId}/knowledge-base/status`),
  delete: (projectId: string) =>
    api.delete(`/projects/${projectId}/knowledge-base`),
  aiDetectForeshadowings: (projectId: string, chapterIds?: string[]) =>
    api.post(`/projects/${projectId}/ai-detect-foreshadowings`, { chapterIds }),
};

// Analysis Status
export const analysisAPI = {
  status: (projectId: string) => api.get(`/projects/${projectId}/analysis-status`),
};

// Foreshadowings
export const foreshadowingAPI = {
  list: (projectId: string) => api.get(`/projects/${projectId}/foreshadowings`),
  create: (projectId: string, data: Record<string, unknown>) => api.post(`/projects/${projectId}/foreshadowings`, data),
  update: (id: string, data: Record<string, unknown>) => api.put(`/foreshadowings/${id}`, data),
  delete: (id: string) => api.delete(`/foreshadowings/${id}`),
  analyze: (id: string) => api.post(`/foreshadowings/${id}/analyze`),
};

// Inspirations
export const inspirationAPI = {
  list: (projectId: string, status?: string) => api.get(`/projects/${projectId}/inspirations${status ? `?status=${status}` : ''}`),
  generate: (projectId: string) => api.post(`/projects/${projectId}/inspirations/generate`),
  generateWithPoints: (projectId: string, points: string) => api.post(`/projects/${projectId}/inspirations/generate-with-points`, { points }),
  create: (projectId: string, data: Record<string, unknown>) => api.post(`/projects/${projectId}/inspirations`, data),
  update: (id: string, data: Record<string, unknown>) => api.put(`/inspirations/${id}`, data),
  delete: (id: string) => api.delete(`/inspirations/${id}`),
};

// Outlines
export const outlineAPI = {
  list: (projectId: string) => api.get(`/projects/${projectId}/outlines`),
  context: (projectId: string) => api.get(`/projects/${projectId}/outlines/context`),
  generateFromChapters: (projectId: string, chapterIds?: string[]) => api.post(`/projects/${projectId}/outlines/generate-from-chapters`, { chapterIds }),
  generateDraftFromPoints: (projectId: string, chapterId: string, points: string[]) => api.post(`/projects/${projectId}/outlines/generate-draft-from-points`, { chapterId, points }),
  generateContextInspirations: (projectId: string, chapterId: string, points?: string[]) => api.post(`/projects/${projectId}/outlines/generate-inspirations-from-context`, { chapterId, points }),
};

// Expand & Split
export const expandAPI = {
  expand: (projectId: string, chapterId: string, outlinePoints: string[], revisionNotes?: string, originalContent?: string) =>
    api.post(`/projects/${projectId}/chapters/${chapterId}/expand`, { outlinePoints, revisionNotes, originalContent }),
  split: (projectId: string, chapterId: string, splitPosition: number) =>
    api.post(`/projects/${projectId}/chapters/${chapterId}/split`, { splitPosition }),
};

// Style
export const styleAPI = {
  getProfile: (projectId: string) => api.get(`/projects/${projectId}/style-profile`),
  updateProfile: (projectId: string) => api.post(`/projects/${projectId}/style-profile/update`),
  setInstruction: (projectId: string, styleInstruction: string) => api.put(`/projects/${projectId}/style-instruction`, { styleInstruction }),
};

// Review
export const reviewAPI = {
  review: (chapterId: string) => api.post(`/chapters/${chapterId}/review`),
};

// Knowledge Base
export const knowledgeBaseAPI = {
  query: (question: string) => api.post('/knowledge/query', { question }),
  history: () => api.get('/knowledge/history'),
};

// User
export const userAPI = {
  getAIConfig: () => api.get('/user/ai-config'),
  updateAIConfig: (data: { provider?: string; apiKey?: string; model?: string; baseUrl?: string }) =>
    api.put('/user/ai-config', data),
};
