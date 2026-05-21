import axios, { AxiosError } from 'axios';
import { useAuthStore } from '@/hooks/use-auth-store';

function normalizeApiBaseUrl(raw?: string) {
    const value = String(raw || '').trim() || 'http://127.0.0.1:3100/api';
    return value.endsWith('/api') ? value : `${value.replace(/\/+$/, '')}/api`;
}

const DEFAULT_API_BASE_URL = normalizeApiBaseUrl(process.env.NEXT_PUBLIC_API_URL);

const api = axios.create({
    baseURL: DEFAULT_API_BASE_URL,
    withCredentials: true,
});

export function getApiErrorMessage(error: unknown, fallback = 'Une erreur est survenue.'): string {
    const axiosError = error as AxiosError<any>;
    const data = axiosError?.response?.data;

    if (!axiosError?.response) {
        return `Impossible de joindre l'API. Verifiez que l'API tourne sur ${DEFAULT_API_BASE_URL}.`;
    }

    if (typeof data === 'string' && data.trim()) {
        return data;
    }

    if (typeof data?.error?.message === 'string' && data.error.message.trim()) {
        return data.error.message;
    }

    if (Array.isArray(data?.message) && data.message.length > 0) {
        return data.message.join(', ');
    }

    if (typeof data?.message === 'string' && data.message.trim()) {
        return data.message;
    }

    if (
        typeof axiosError.message === 'string' &&
        axiosError.message.trim() &&
        axiosError.message !== 'Network Error'
    ) {
        return axiosError.message;
    }

    if ((axiosError.response?.status || 0) >= 500) {
        return 'Le serveur a rencontre une erreur. Reessayez dans un instant.';
    }

    return fallback;
}

export function getApiErrorDetails(error: unknown) {
    const axiosError = error as AxiosError<any>;

    return {
        message: getApiErrorMessage(error),
        code: axiosError?.code || null,
        status: axiosError?.response?.status || null,
        data: axiosError?.response?.data || null,
        url: axiosError?.config?.url || null,
        baseURL: axiosError?.config?.baseURL || DEFAULT_API_BASE_URL,
    };
}

api.interceptors.request.use((config) => {
    const token = localStorage.getItem('auth_token');
    if (token) {
        config.headers.Authorization = `Bearer ${token}`;
    }
    console.log('[API Request]', config.method?.toUpperCase(), config.baseURL, config.url, config.data);
    return config;
}, (error) => {
    console.warn('[API Request Error]', error);
    return Promise.reject(error);
});

api.interceptors.response.use(
    (response) => {
        const payload = response.data;
        if (payload && typeof payload === "object" && "success" in payload) {
            if (payload.success === true) {
                if ("data" in payload) {
                    response.data = payload.data;
                } else {
                    const { success, ...rest } = payload;
                    response.data = rest;
                }
                (response as any).apiMessage = payload.message || null;
                (response as any).pagination = payload.pagination || null;
            }
        }
        console.log('[API Response]', response.status, response.data);
        return response;
    },
    async (error) => {
        const details = getApiErrorDetails(error);
        const maintenanceCode = error?.response?.data?.code;
        const requestUrl = String(error?.config?.url || '');
        const hasAuthToken = typeof window !== 'undefined' && !!localStorage.getItem('auth_token');
        const originalRequest = error?.config;

        if (
            typeof window !== 'undefined' &&
            error?.response?.status === 401 &&
            originalRequest &&
            !originalRequest._retry &&
            !requestUrl.startsWith('/auth/login') &&
            !requestUrl.startsWith('/auth/refresh')
        ) {
            const storedRefreshToken = localStorage.getItem('auth_refresh_token');
            if (storedRefreshToken) {
                originalRequest._retry = true;

                try {
                    const refreshResponse = await axios.post(
                        `${DEFAULT_API_BASE_URL}/auth/refresh`,
                        { refreshToken: storedRefreshToken },
                        { withCredentials: true },
                    );
                    const payload = refreshResponse.data?.success === true && 'data' in refreshResponse.data
                        ? refreshResponse.data.data
                        : refreshResponse.data;

                    if (payload?.access_token) {
                        localStorage.setItem('auth_token', payload.access_token);
                    }
                    if (payload?.refresh_token) {
                        localStorage.setItem('auth_refresh_token', payload.refresh_token);
                    }
                    if (payload?.user) {
                        useAuthStore.getState().setAuth(
                            payload.user,
                            payload.access_token,
                            payload.refresh_token || storedRefreshToken,
                        );
                    }

                    originalRequest.headers = originalRequest.headers || {};
                    originalRequest.headers.Authorization = `Bearer ${payload.access_token}`;
                    return api(originalRequest);
                } catch (refreshError) {
                    useAuthStore.getState().logout();
                    if (typeof window !== 'undefined' && window.location.pathname !== '/login') {
                        window.location.href = '/login';
                    }
                    return Promise.reject(refreshError);
                }
            }
        }

        if (
            typeof window !== 'undefined' &&
            error?.response?.status === 503 &&
            maintenanceCode === 'MAINTENANCE_MODE' &&
            hasAuthToken &&
            !requestUrl.startsWith('/auth/login') &&
            window.location.pathname !== '/maintenance'
        ) {
            window.location.href = '/maintenance';
        }

        console.warn('[API Response Error]', details.message, details);
        return Promise.reject(error);
    }
);

export default api;
