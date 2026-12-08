import { api } from './api';

export const movieService = {
  async getMovies(params = {}) {
    const res = await api.get('/movies', { params });
    return res.data;
  },
  async searchMovies(q) {
    const res = await api.get('/movies/search', { params: { q } });
    return res.data.data.movies;
  },
  async getFeatured() {
    const res = await api.get('/movies/featured');
    return res.data.data.movies;
  },
  async getTrending(limit = 12) {
    const res = await api.get('/movies/trending', { params: { limit } });
    return res.data.data.movies;
  },
  async getRecommended(limit = 12) {
    const res = await api.get('/movies/recommended', { params: { limit } });
    return res.data.data.movies;
  },
  async getGenres() {
    const res = await api.get('/movies/genres');
    return res.data.data.genres;
  },
  async getByGenre(genre, limit = 12) {
    const res = await api.get(`/movies/genre/${encodeURIComponent(genre)}`, {
      params: { limit },
    });
    return res.data.data.movies;
  },
  async getMovieById(id) {
    const res = await api.get(`/movies/${id}`);
    return res.data.data;
  },

  // Watchlist
  async getWatchlist() {
    const res = await api.get('/watchlist');
    return res.data.data.watchlist;
  },
  async addToWatchlist(movieId) {
    const res = await api.post(`/watchlist/${movieId}`);
    return res.data.data.watchlist;
  },
  async removeFromWatchlist(movieId) {
    const res = await api.delete(`/watchlist/${movieId}`);
    return res.data.data.watchlist;
  },

  // Watch History
  async getHistory() {
    const res = await api.get('/history');
    return res.data.data.history;
  },
  async upsertHistory(movieId, payload) {
    const res = await api.put(`/history/${movieId}`, payload);
    return res.data.data.entry;
  },
  async deleteHistory(movieId) {
    const res = await api.delete(`/history/${movieId}`);
    return res.data;
  },

  // Watch Party
  async createRoom(movieId, isPrivate = true) {
    const res = await api.post('/rooms', { movieId, isPrivate });
    return res.data.data.room;
  },
  async getRoom(roomCode) {
    const res = await api.get(`/rooms/${roomCode}`);
    return res.data.data;
  },
  async joinRoom(roomCode) {
    const res = await api.post(`/rooms/${roomCode}/join`);
    return res.data.data;
  },

  // Admin
  async getAdminDashboard() {
    const res = await api.get('/admin/dashboard');
    return res.data.data;
  },
  async getAdminUsers() {
    const res = await api.get('/admin/users');
    return res.data.data.users;
  },
  async updateUserRole(id, role) {
    const res = await api.put(`/admin/users/${id}/role`, { role });
    return res.data.data.user;
  },
  async createMovie(payload) {
    const res = await api.post('/admin/movies', payload);
    return res.data.data.movie;
  },
  async updateMovie(id, payload) {
    const res = await api.put(`/admin/movies/${id}`, payload);
    return res.data.data.movie;
  },
  async deleteMovie(id) {
    const res = await api.delete(`/admin/movies/${id}`);
    return res.data;
  },
  async triggerHlsTranscode(id) {
    const res = await api.post(`/admin/movies/${id}/transcode`);
    return res.data;
  },
  async uploadImage(file) {
    const formData = new FormData();
    formData.append('file', file);
    const res = await api.post('/admin/upload/image', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return res.data.data;
  },
  async uploadVideo(file) {
    const formData = new FormData();
    formData.append('file', file);
    const res = await api.post('/admin/upload/video', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 120000,
    });
    return res.data.data;
  },
};
