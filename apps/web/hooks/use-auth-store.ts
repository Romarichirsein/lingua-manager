import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface User {
    id: string;
    email: string;
    name: string;
    role: 'SUPER_ADMIN' | 'SCHOOL_ADMIN' | 'SECRETARY' | 'READER';
    permissions?: string[];
    schoolId?: string | null;
    schoolName?: string | null;
    school?: {
        id?: string;
        name?: string;
    } | null;
    firstName?: string;
    lastName?: string;
    isImpersonating?: boolean;
}

interface AuthState {
    user: User | null;
    token: string | null;
    refreshToken: string | null;
    isAuthenticated: boolean;
    hasHydrated: boolean;
    setHasHydrated: (state: boolean) => void;
    setAuth: (user: User, token: string, refreshToken?: string | null) => void;
    updateUser: (partial: Partial<User>) => void;
    logout: () => void;
}

export const useAuthStore = create<AuthState>()(
    persist(
        (set) => ({
            user: null,
            token: null,
            refreshToken: null,
            isAuthenticated: false,
            hasHydrated: false,
            setHasHydrated: (state) => set({ hasHydrated: state }),
            setAuth: (user, token, refreshToken) => {
                const normalizedUser: User = {
                    ...user,
                    name: user.name || [user.firstName, user.lastName].filter(Boolean).join(' ').trim() || user.email,
                    schoolId: user.schoolId ?? user.school?.id ?? null,
                    schoolName: user.schoolName ?? user.school?.name ?? null,
                };
                localStorage.setItem('auth_token', token);
                if (refreshToken) {
                    localStorage.setItem('auth_refresh_token', refreshToken);
                }
                set({ user: normalizedUser, token, refreshToken: refreshToken || null, isAuthenticated: true });
            },
            updateUser: (partial) =>
                set((state) => ({
                    user: state.user ? { ...state.user, ...partial } : state.user,
                })),
            logout: () => {
                localStorage.removeItem('auth_token');
                localStorage.removeItem('auth_refresh_token');
                set({ user: null, token: null, refreshToken: null, isAuthenticated: false });
            },
        }),
        {
            name: 'auth-storage',
            onRehydrateStorage: () => (state) => {
                state?.setHasHydrated(true);
            },
        }
    )
);
