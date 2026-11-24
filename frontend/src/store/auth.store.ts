import { create } from 'zustand';

export interface UserSession {
  id: string;
  email: string;
  fullName: string;
  role: 'ADMIN' | 'SELLER';
  devicePrefix: string;
}

interface AuthState {
  token: string | null;
  user: UserSession | null;
  isAuthenticated: boolean;
  setSession: (token: string, user: UserSession) => void;
  clearSession: () => void;
}

const STORAGE_KEY = 'almeriabeauty_auth';

export const useAuthStore = create<AuthState>((set) => {
  const saved = localStorage.getItem(STORAGE_KEY);
  let initial = { token: null, user: null, isAuthenticated: false };
  if (saved) {
    try {
      const parsed = JSON.parse(saved);
      if (parsed.token && parsed.user) {
        initial = { token: parsed.token, user: parsed.user, isAuthenticated: true };
      }
    } catch {}
  }

  return {
    ...initial,
    setSession: (token, user) => {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ token, user }));
      set({ token, user, isAuthenticated: true });
    },
    clearSession: () => {
      localStorage.removeItem(STORAGE_KEY);
      set({ token: null, user: null, isAuthenticated: false });
    },
  };
});
