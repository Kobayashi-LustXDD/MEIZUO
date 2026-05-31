import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';

const BASE_URL = 'http://192.168.0.188:3001/api/v1'; // Change to your server IP

const api = axios.create({
  baseURL: BASE_URL,
  headers: { 'Content-Type': 'application/json', 'X-Client-Platform': 'mobile' },
});

api.interceptors.request.use(async (config) => {
  const token = await AsyncStorage.getItem('token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

export default api;

// Auth
export const authAPI = {
  login: (email: string, password: string) => api.post('/auth/login', { email, password }),
  register: (email: string, password: string, name?: string) => api.post('/auth/register', { email, password, name }),
};

// Projects
export const projectsAPI = {
  list: () => api.get('/projects'),
  create: (name: string, description?: string) => api.post('/projects', { name, description }),
  delete: (id: string) => api.delete(`/projects/${id}`),
};

// Chapters
export const chaptersAPI = {
  list: (projectId: string) => api.get(`/projects/${projectId}/chapters`),
  get: (id: string) => api.get(`/chapters/${id}`),
  update: (id: string, data: any) => api.put(`/chapters/${id}`, data),
};

// Characters
export const characterAPI = {
  list: (projectId: string) => api.get(`/projects/${projectId}/characters`),
};

// Foreshadowings
export const foreshadowingAPI = {
  list: (projectId: string) => api.get(`/projects/${projectId}/foreshadowings`),
};

// Knowledge
export const knowledgeAPI = {
  ask: (projectId: string, question: string) => api.post(`/projects/${projectId}/qa`, { question }),
};

// Knowledge Base (general)
export const knowledgeBaseAPI = {
  query: (question: string) => api.post('/knowledge/query', { question }),
  history: () => api.get('/knowledge/history'),
};

// Review
export const reviewAPI = {
  review: (chapterId: string) => api.post(`/chapters/${chapterId}/review`),
};

// Inspiration
export const inspirationAPI = {
  create: (projectId: string, data: any) => api.post(`/projects/${projectId}/inspirations`, data),
  list: (projectId: string) => api.get(`/projects/${projectId}/inspirations`),
};
