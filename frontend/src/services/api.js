import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api/v1';

// Held strictly in JS memory (never localStorage)
let inMemoryCsrfToken = null;
let refreshPromise = null;

export function setCsrfToken(token) {
  inMemoryCsrfToken = token || null;
}

export function getCsrfTokenValue() {
  return inMemoryCsrfToken;
}

export const api = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  timeout: 20000,
});

export async function ensureCsrfToken() {
  if (inMemoryCsrfToken) return inMemoryCsrfToken;
  const response = await api.get('/auth/csrf-token');
  const token = response.data?.data?.csrfToken;
  if (token) setCsrfToken(token);
  return token;
}

api.interceptors.request.use(async (config) => {
  const method = (config.method || 'get').toUpperCase();
  const isMutating = !['GET', 'HEAD', 'OPTIONS'].includes(method);

  if (isMutating) {
    if (!inMemoryCsrfToken && !config.url?.includes('/auth/csrf-token')) {
      try {
        const res = await axios.get(`${API_BASE_URL}/auth/csrf-token`, { withCredentials: true });
        if (res.data?.data?.csrfToken) {
          inMemoryCsrfToken = res.data.data.csrfToken;
        }
      } catch {
        // Let backend enforce CSRF
      }
    }
    if (inMemoryCsrfToken) {
      config.headers['X-CSRF-Token'] = inMemoryCsrfToken;
    }
  }
  return config;
});

api.interceptors.response.use(
  (response) => {
    const newCsrf = response.data?.data?.csrfToken;
    if (newCsrf) {
      setCsrfToken(newCsrf);
    }
    return response;
  },
  async (error) => {
    const originalRequest = error.config;
    const status = error.response?.status;

    const skipRefresh =
      !originalRequest ||
      originalRequest._retry ||
      originalRequest.url?.includes('/auth/login') ||
      originalRequest.url?.includes('/auth/register') ||
      originalRequest.url?.includes('/auth/refresh') ||
      originalRequest.url?.includes('/auth/logout') ||
      originalRequest.url?.includes('/auth/me');

    if (status === 401 && !skipRefresh) {
      originalRequest._retry = true;
      try {
        if (!refreshPromise) {
          refreshPromise = api.post('/auth/refresh').finally(() => {
            refreshPromise = null;
          });
        }
        await refreshPromise;
        return api(originalRequest);
      } catch (refreshError) {
        return Promise.reject(refreshError);
      }
    }

    return Promise.reject(error);
  }
);

export function getApiErrorMessage(err, fallback = 'Something went wrong. Please try again.') {
  if (axios.isCancel(err)) return null;
  return (
    err?.response?.data?.message ||
    err?.message ||
    fallback
  );
}

export function buildImageUrl(complaintId, imageId) {
  return `${API_BASE_URL}/complaints/${complaintId}/images/${imageId}`;
}

export { API_BASE_URL };
