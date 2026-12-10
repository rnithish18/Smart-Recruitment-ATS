import React, { createContext, useContext } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { AuthUser, ChangePasswordInput, LoginInput, RegisterInput } from '@ats/shared';
import { ApiClientError, apiRequest, clearCsrfToken } from '../lib/api';

interface AuthContextValue {
  user: AuthUser | null;
  isLoading: boolean;
  isError: boolean;
  retryAuth: () => void;
  login: (input: LoginInput) => Promise<AuthUser>;
  register: (input: RegisterInput) => Promise<AuthUser>;
  logout: () => Promise<void>;
  changePassword: (input: ChangePasswordInput) => Promise<AuthUser>;
  refreshUser: () => Promise<AuthUser | null>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();

  const {
    data: user = null,
    isLoading,
    isError,
    refetch,
  } = useQuery<AuthUser | null>({
    queryKey: ['auth', 'me'],
    queryFn: async () => {
      try {
        const res = await apiRequest<{ user: AuthUser }>('/api/auth/me');
        return res.user;
      } catch (err) {
        if (err instanceof ApiClientError && err.status === 401) {
          return null;
        }
        throw err;
      }
    },
    retry: false,
    staleTime: 60_000,
  });

  const retryAuth = () => {
    void refetch();
  };

  const login = async (input: LoginInput) => {
    const res = await apiRequest<{ user: AuthUser }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    clearCsrfToken();
    queryClient.setQueryData(['auth', 'me'], res.user);
    return res.user;
  };

  const register = async (input: RegisterInput) => {
    const res = await apiRequest<{ user: AuthUser }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    clearCsrfToken();
    queryClient.setQueryData(['auth', 'me'], res.user);
    return res.user;
  };

  const logout = async () => {
    await apiRequest<void>('/api/auth/logout', { method: 'POST' });
    clearCsrfToken();
    queryClient.setQueryData(['auth', 'me'], null);
    queryClient.clear();
  };

  const changePassword = async (input: ChangePasswordInput) => {
    const res = await apiRequest<{ user: AuthUser }>('/api/auth/change-password', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    queryClient.setQueryData(['auth', 'me'], res.user);
    return res.user;
  };

  const refreshUser = async (): Promise<AuthUser | null> => {
    try {
      const res = await apiRequest<{ user: AuthUser }>('/api/auth/me');
      queryClient.setQueryData(['auth', 'me'], res.user);
      return res.user;
    } catch {
      queryClient.setQueryData(['auth', 'me'], null);
      return null;
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isLoading,
        isError,
        retryAuth,
        login,
        register,
        logout,
        changePassword,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}
