import axios from 'axios';

const API_BASE = '/api/v1';

const api = axios.create({ baseURL: API_BASE, headers: { 'Content-Type': 'application/json' } });

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (res) => res,
  (err) => {
    if (err.response?.status === 401) { localStorage.removeItem('token'); window.location.href = '/login'; }
    return Promise.reject(err);
  }
);

export default api;

export const authAPI = {
  register: (data: { email: string; password: string; name?: string }) => api.post('/auth/register', data),
  login: (data: { email: string; password: string }) => api.post('/auth/login', data),
};

export const projectsAPI = {
  list: () => api.get('/projects'),
  get: (id: string) => api.get(`/projects/${id}`),
};

export const chaptersAPI = {
  list: (projectId: string) => api.get(`/projects/${projectId}/chapters`),
  get: (id: string) => api.get(`/chapters/${id}`),
  create: (projectId: string, data: Record<string, unknown>) => api.post(`/projects/${projectId}/chapters`, data),
  update: (id: string, data: Record<string, unknown>) => api.put(`/chapters/${id}`, data),
  delete: (id: string) => api.delete(`/chapters/${id}`),
};

export const inspirationAPI = {
  generate: (projectId: string) => api.post(`/projects/${projectId}/inspirations/generate`),
  generateWithPoints: (projectId: string, points: string) => api.post(`/projects/${projectId}/inspirations/generate-with-points`, { points }),
};

export const outlineAPI = {
  generateDraftFromPoints: (projectId: string, chapterId: string, points: string[]) =>
    api.post(`/projects/${projectId}/outlines/generate-draft-from-points`, { chapterId, points }),
};

export const expandAPI = {
  expand: (projectId: string, chapterId: string, outlinePoints: string[], revisionNotes?: string, originalContent?: string) =>
    api.post(`/projects/${projectId}/chapters/${chapterId}/expand`, { outlinePoints, revisionNotes, originalContent }),
};

export const analysisAPI = {
  reindex: (projectId: string, chapterId: string) => api.post(`/projects/${projectId}/knowledge/${chapterId}/reindex`),
  characterExtract: (projectId: string, chapterIds?: string[]) =>
    api.post(`/projects/${projectId}/characters/extract`, { chapterIds }),
  analyzeOutline: (projectId: string, chapterIds?: string[]) =>
    api.post(`/projects/${projectId}/outlines/generate-from-chapters`, { chapterIds }),
};
