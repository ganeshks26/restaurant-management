import { createContext, useCallback, useContext, useEffect, useMemo, useState, type PropsWithChildren } from 'react';

import { getCurrentEmployee, loginEmployee, logoutEmployee, updateCurrentEmployeeProfile, type UpdateProfileInput } from '@/features/auth/api/authApi';
import { storage } from '@/services/storage/storage';
import type { Employee } from '@/types/auth';

const AUTH_TOKEN_KEY = 'restaurant.auth.token';

type AuthContextValue = {
  employee: Employee | null;
  token: string | null;
  isLoading: boolean;
  isSubmitting: boolean;
  login: (identifier: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  updateProfile: (input: UpdateProfileInput) => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: PropsWithChildren) {
  const [employee, setEmployee] = useState<Employee | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    let isMounted = true;

    async function restoreSession() {
      try {
        const storedToken = await storage.getItem(AUTH_TOKEN_KEY);

        if (!storedToken) {
          return;
        }

        const response = await getCurrentEmployee(storedToken);

        if (isMounted) {
          setToken(storedToken);
          setEmployee(response.employee);
        }
      } catch (_error) {
        await storage.removeItem(AUTH_TOKEN_KEY);
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    }

    restoreSession();

    return () => {
      isMounted = false;
    };
  }, []);

  const login = useCallback(async (identifier: string, password: string) => {
    setIsSubmitting(true);
    try {
      const session = await loginEmployee({ identifier, password });
      await storage.setItem(AUTH_TOKEN_KEY, session.token);
      setToken(session.token);
      setEmployee(session.employee);
    } finally {
      setIsSubmitting(false);
    }
  }, []);

  const updateProfile = useCallback(async (input: UpdateProfileInput) => {
    if (!token) {
      throw new Error('You must be logged in to update your profile');
    }

    const response = await updateCurrentEmployeeProfile(token, input);
    setEmployee(response.employee);
  }, [token]);

  const logout = useCallback(async () => {
    const currentToken = token;
    setToken(null);
    setEmployee(null);
    await storage.removeItem(AUTH_TOKEN_KEY);

    if (currentToken) {
      try {
        await logoutEmployee(currentToken);
      } catch (_error) {
        // The client session is already cleared, so backend logout failure is non-blocking.
      }
    }
  }, [token]);

  const value = useMemo<AuthContextValue>(
    () => ({ employee, token, isLoading, isSubmitting, login, logout, updateProfile }),
    [employee, token, isLoading, isSubmitting, login, logout, updateProfile],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error('useAuth must be used inside AuthProvider');
  }

  return context;
}
