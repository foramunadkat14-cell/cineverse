import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { api, TOKEN_STORAGE_KEY } from '../services/api';
import { movieService } from '../services/movieService';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(() => localStorage.getItem(TOKEN_STORAGE_KEY));
  const [loading, setLoading] = useState(true);

  const refreshUser = useCallback(async () => {
    const storedToken = localStorage.getItem(TOKEN_STORAGE_KEY);
    if (!storedToken) {
      setUser(null);
      setLoading(false);
      return null;
    }
    try {
      const res = await api.get('/auth/me');
      setUser(res.data.data.user);
      setToken(storedToken);
      return res.data.data.user;
    } catch {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
      setUser(null);
      setToken(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  const login = useCallback(async ({ email, password, remember = true }) => {
    const res = await api.post('/auth/login', { email, password });
    const { user: loggedInUser, token: newToken } = res.data.data;
    if (remember) {
      localStorage.setItem(TOKEN_STORAGE_KEY, newToken);
    } else {
      localStorage.setItem(TOKEN_STORAGE_KEY, newToken);
    }
    setToken(newToken);
    setUser(loggedInUser);
    return loggedInUser;
  }, []);

  const register = useCallback(async ({ name, email, password }) => {
    const res = await api.post('/auth/register', { name, email, password });
    const { user: createdUser, token: newToken } = res.data.data;
    localStorage.setItem(TOKEN_STORAGE_KEY, newToken);
    setToken(newToken);
    setUser(createdUser);
    return createdUser;
  }, []);

  const logout = useCallback(async () => {
    try {
      await api.post('/auth/logout');
    } catch {
      // ignore
    }
    localStorage.removeItem(TOKEN_STORAGE_KEY);
    setToken(null);
    setUser(null);
    toast.success('Signed out of CineVerse');
  }, []);

  const updateProfile = useCallback(async (payload) => {
    const res = await api.put('/auth/profile', payload);
    setUser((prev) => ({ ...prev, ...res.data.data.user }));
    return res.data.data.user;
  }, []);

  const changePassword = useCallback(async (payload) => {
    const res = await api.put('/auth/password', payload);
    if (res.data.data?.token) {
      localStorage.setItem(TOKEN_STORAGE_KEY, res.data.data.token);
      setToken(res.data.data.token);
    }
    return res.data;
  }, []);

  const isInWatchlist = useCallback(
    (movieId) => {
      if (!user?.watchlist) return false;
      return user.watchlist.some((item) =>
        typeof item === 'string' ? item === movieId : item._id === movieId
      );
    },
    [user]
  );

  const toggleWatchlist = useCallback(
    async (movieId) => {
      if (!user) {
        toast.error('Please sign in to save movies to your watchlist');
        return false;
      }
      const exists = isInWatchlist(movieId);
      const updated = exists
        ? await movieService.removeFromWatchlist(movieId)
        : await movieService.addToWatchlist(movieId);
      setUser((prev) => (prev ? { ...prev, watchlist: updated } : prev));
      toast.success(exists ? 'Removed from Watchlist' : 'Added to Watchlist');
      return !exists;
    },
    [user, isInWatchlist]
  );

  const value = useMemo(
    () => ({
      user,
      token,
      loading,
      isAuthenticated: Boolean(user),
      isAdmin: user?.role === 'admin',
      login,
      register,
      logout,
      refreshUser,
      updateProfile,
      changePassword,
      isInWatchlist,
      toggleWatchlist,
    }),
    [
      user,
      token,
      loading,
      login,
      register,
      logout,
      refreshUser,
      updateProfile,
      changePassword,
      isInWatchlist,
      toggleWatchlist,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
