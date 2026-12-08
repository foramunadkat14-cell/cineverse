import { useCallback, useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import toast from 'react-hot-toast';
import {
  Activity,
  Film,
  Layers,
  Pencil,
  Plus,
  Radio,
  Shield,
  Trash2,
  Upload,
  Users,
  Video,
  X,
} from 'lucide-react';
import { movieService } from '../services/movieService';
import { LoadingScreen } from '../components/common/LoadingScreen';
import { formatDuration, resolveAssetUrl } from '../utils/formatters';

const EMPTY_FORM = {
  title: '',
  description: '',
  posterUrl: '/uploads/posters/orbital-horizon-demo.svg',
  backdropUrl: '/uploads/backdrops/orbital-horizon-demo.svg',
  genres: 'Sci-Fi, Action',
  releaseYear: 2025,
  duration: 120,
  rating: 8.5,
  cast: '',
  director: 'CineVerse Studio',
  videoType: 'mp4',
  videoStorageKey: 'samples/sample-orbital.mp4',
  hlsManifestUrl: '',
  isFeatured: false,
  isPublished: true,
};

export function AdminDashboardPage() {
  const [tab, setTab] = useState('movies');
  const [loading, setLoading] = useState(true);
  const [dashboard, setDashboard] = useState(null);
  const [movies, setMovies] = useState([]);
  const [users, setUsers] = useState([]);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [uploadingAsset, setUploadingAsset] = useState(false);

  const loadAll = useCallback(async () => {
    try {
      setLoading(true);
      const [dash, moviesRes, usersList] = await Promise.all([
        movieService.getAdminDashboard(),
        movieService.getMovies({ limit: 50, includeUnpublished: true }),
        movieService.getAdminUsers(),
      ]);
      setDashboard(dash);
      setMovies(moviesRes.data?.movies || []);
      setUsers(usersList);
    } catch (err) {
      toast.error(err.friendlyMessage || 'Failed to load admin data');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const openCreateModal = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setModalOpen(true);
  };

  const openEditModal = (movie) => {
    setEditingId(movie._id);
    setForm({
      title: movie.title,
      description: movie.description,
      posterUrl: movie.posterUrl,
      backdropUrl: movie.backdropUrl,
      genres: (movie.genres || []).join(', '),
      releaseYear: movie.releaseYear,
      duration: movie.duration,
      rating: movie.rating,
      cast: (movie.cast || []).join(', '),
      director: movie.director || '',
      videoType: movie.videoType || 'mp4',
      videoStorageKey: movie.videoStorageKey || '',
      hlsManifestUrl: movie.hlsManifestUrl || '',
      isFeatured: Boolean(movie.isFeatured),
      isPublished: Boolean(movie.isPublished),
    });
    setModalOpen(true);
  };

  const handleImageUpload = async (field, file) => {
    if (!file) return;
    try {
      setUploadingAsset(true);
      const res = await movieService.uploadImage(file);
      setForm((prev) => ({ ...prev, [field]: res.url }));
      toast.success('Asset uploaded');
    } catch (err) {
      toast.error(err.friendlyMessage || 'Image upload failed');
    } finally {
      setUploadingAsset(false);
    }
  };

  const handleVideoUpload = async (file) => {
    if (!file) return;
    try {
      setUploadingAsset(true);
      const res = await movieService.uploadVideo(file);
      setForm((prev) => ({ ...prev, videoStorageKey: res.storageKey }));
      toast.success(`Video uploaded: ${res.storageKey}`);
    } catch (err) {
      toast.error(err.friendlyMessage || 'Video upload failed');
    } finally {
      setUploadingAsset(false);
    }
  };

  const handleSaveMovie = async (e) => {
    e.preventDefault();
    try {
      setSaving(true);
      const payload = {
        ...form,
        releaseYear: Number(form.releaseYear),
        duration: Number(form.duration),
        rating: Number(form.rating),
      };
      if (editingId) {
        await movieService.updateMovie(editingId, payload);
        toast.success('Movie updated');
      } else {
        await movieService.createMovie(payload);
        toast.success('Movie added to catalog');
      }
      setModalOpen(false);
      await loadAll();
    } catch (err) {
      toast.error(err.friendlyMessage || 'Could not save movie');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteMovie = async (movie) => {
    if (!window.confirm(`Delete "${movie.title}"?`)) return;
    try {
      await movieService.deleteMovie(movie._id);
      toast.success('Movie deleted');
      await loadAll();
    } catch (err) {
      toast.error(err.friendlyMessage || 'Delete failed');
    }
  };

  const handleTranscodeHLS = async (movie) => {
    try {
      await movieService.triggerHlsTranscode(movie._id);
      toast.success(`HLS transcoding started for ${movie.title}`);
      setTimeout(loadAll, 2500);
    } catch (err) {
      toast.error(err.friendlyMessage || 'Could not start HLS transcoding');
    }
  };

  const handleRoleToggle = async (u) => {
    const nextRole = u.role === 'admin' ? 'user' : 'admin';
    try {
      await movieService.updateUserRole(u._id, nextRole);
      toast.success(`Updated ${u.name} to ${nextRole}`);
      await loadAll();
    } catch (err) {
      toast.error(err.friendlyMessage || 'Could not update role');
    }
  };

  if (loading || !dashboard) {
    return <LoadingScreen message="Loading Admin Control Center..." />;
  }

  const statCards = [
    {
      label: 'Total Users',
      value: dashboard.stats.totalUsers,
      icon: Users,
      color: 'text-violet-400',
    },
    {
      label: 'Total Movies',
      value: dashboard.stats.totalMovies,
      icon: Film,
      color: 'text-sky-400',
    },
    {
      label: 'Watch Sessions',
      value: dashboard.stats.totalWatchSessions,
      icon: Activity,
      color: 'text-emerald-400',
    },
    {
      label: 'Active Watch Parties',
      value: dashboard.stats.activeWatchParties,
      icon: Radio,
      color: 'text-amber-400',
    },
  ];

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8"
    >
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold font-['Space_Grotesk'] flex items-center gap-2.5">
            <Shield className="w-7 h-7 text-amber-400" />
            Admin Dashboard
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Manage catalog, HLS transcoding pipelines, users, and live streaming telemetry
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl cine-gradient-bg cine-glow text-sm font-semibold"
        >
          <Plus className="w-4 h-4" /> Add Movie
        </button>
      </div>

      {/* Stat Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {statCards.map((card) => (
          <div key={card.label} className="rounded-2xl glass-panel p-5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-400 font-medium">{card.label}</span>
              <card.icon className={`w-5 h-5 ${card.color}`} />
            </div>
            <p className="text-3xl font-extrabold font-['Space_Grotesk']">{card.value}</p>
          </div>
        ))}
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-white/10 pb-3">
        {[
          { id: 'movies', label: 'Catalog & HLS', icon: Video },
          { id: 'users', label: 'Users & Roles', icon: Users },
          { id: 'activity', label: 'Streaming Activity', icon: Activity },
          { id: 'genres', label: 'Genre Distribution', icon: Layers },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium transition ${
              tab === t.id
                ? 'cine-gradient-bg text-white'
                : 'bg-white/5 hover:bg-white/10 text-slate-300'
            }`}
          >
            <t.icon className="w-4 h-4" />
            {t.label}
          </button>
        ))}
      </div>

      {/* Movies Tab */}
      {tab === 'movies' && (
        <div className="rounded-2xl glass-panel overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-white/10 text-xs uppercase text-slate-400">
              <tr>
                <th className="p-4">Movie</th>
                <th className="p-4">Genres</th>
                <th className="p-4">Stream</th>
                <th className="p-4">HLS Status</th>
                <th className="p-4">Views</th>
                <th className="p-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {movies.map((m) => (
                <tr key={m._id} className="hover:bg-white/[0.02]">
                  <td className="p-4">
                    <div className="flex items-center gap-3">
                      <img
                        src={resolveAssetUrl(m.posterUrl)}
                        alt={m.title}
                        className="w-10 h-14 object-cover rounded-lg bg-slate-800 shrink-0"
                      />
                      <div>
                        <p className="font-semibold text-white">{m.title}</p>
                        <p className="text-xs text-slate-400">
                          {m.releaseYear} • {formatDuration(m.duration)} •{' '}
                          {m.isPublished ? 'Published' : 'Draft'}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="p-4 text-xs text-slate-300">{m.genres?.join(', ')}</td>
                  <td className="p-4">
                    <span className="px-2 py-0.5 rounded bg-white/10 text-xs font-semibold uppercase text-sky-300">
                      {m.videoType}
                    </span>
                  </td>
                  <td className="p-4 text-xs">
                    <span
                      className={`px-2 py-0.5 rounded font-medium ${
                        m.transcodingStatus === 'ready'
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : m.transcodingStatus === 'processing' || m.transcodingStatus === 'pending'
                          ? 'bg-amber-500/20 text-amber-300'
                          : 'bg-white/5 text-slate-400'
                      }`}
                    >
                      {m.transcodingStatus || 'none'}
                    </span>
                  </td>
                  <td className="p-4 text-slate-300">{m.viewsCount || 0}</td>
                  <td className="p-4 text-right space-x-2 whitespace-nowrap">
                    {m.videoStorageKey && (
                      <button
                        type="button"
                        onClick={() => handleTranscodeHLS(m)}
                        className="px-2.5 py-1.5 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 text-sky-300 text-xs font-medium"
                      >
                        Transcode HLS
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => openEditModal(m)}
                      className="p-1.5 rounded-lg bg-white/5 hover:bg-white/15 text-slate-300"
                      aria-label={`Edit ${m.title}`}
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteMovie(m)}
                      className="p-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-300"
                      aria-label={`Delete ${m.title}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Users Tab */}
      {tab === 'users' && (
        <div className="rounded-2xl glass-panel overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-white/10 text-xs uppercase text-slate-400">
              <tr>
                <th className="p-4">User</th>
                <th className="p-4">Email</th>
                <th className="p-4">Role</th>
                <th className="p-4 text-right">Manage</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {users.map((u) => (
                <tr key={u._id}>
                  <td className="p-4 font-medium text-white">{u.name}</td>
                  <td className="p-4 text-slate-300">{u.email}</td>
                  <td className="p-4">
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                        u.role === 'admin'
                          ? 'bg-amber-500/20 text-amber-300'
                          : 'bg-white/10 text-slate-300'
                      }`}
                    >
                      {u.role}
                    </span>
                  </td>
                  <td className="p-4 text-right">
                    <button
                      type="button"
                      onClick={() => handleRoleToggle(u)}
                      className="px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs"
                    >
                      Switch to {u.role === 'admin' ? 'User' : 'Admin'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Activity Tab */}
      {tab === 'activity' && (
        <div className="rounded-2xl glass-panel p-5 space-y-3">
          <h2 className="text-lg font-bold font-['Space_Grotesk']">Recent Streaming Sessions</h2>
          {dashboard.recentActivity.length === 0 ? (
            <p className="text-sm text-slate-400">No watch sessions recorded yet.</p>
          ) : (
            <div className="space-y-2.5">
              {dashboard.recentActivity.map((act) => (
                <div
                  key={act._id}
                  className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl bg-white/5 border border-white/5 text-sm"
                >
                  <div>
                    <span className="font-semibold text-white">
                      {act.userId?.name || 'User'}
                    </span>{' '}
                    <span className="text-slate-400">watched</span>{' '}
                    <span className="text-sky-300 font-medium">
                      {act.movieId?.title || 'Deleted Movie'}
                    </span>
                  </div>
                  <span className="text-xs text-slate-400">
                    {act.progressPercentage}% • {new Date(act.updatedAt).toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Genres Tab */}
      {tab === 'genres' && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          {dashboard.genreStats.map((g) => (
            <div key={g.genre} className="rounded-2xl glass-panel p-5">
              <p className="text-sm text-slate-400">{g.genre}</p>
              <p className="text-2xl font-bold mt-1">{g.count} movies</p>
            </div>
          ))}
        </div>
      )}

      {/* Add / Edit Movie Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="w-full max-w-2xl rounded-3xl glass-panel p-6 sm:p-8 space-y-5 my-8">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-bold font-['Space_Grotesk']">
                {editingId ? 'Edit Movie' : 'Add New Movie'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-2 rounded-xl bg-white/5 hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveMovie} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Title</label>
                  <input
                    required
                    value={form.title}
                    onChange={(e) => setForm({ ...form, title: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">
                    Genres (comma-separated)
                  </label>
                  <input
                    required
                    value={form.genres}
                    onChange={(e) => setForm({ ...form, genres: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs text-slate-300 mb-1">Description</label>
                <textarea
                  required
                  rows={3}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Release Year</label>
                  <input
                    type="number"
                    required
                    value={form.releaseYear}
                    onChange={(e) => setForm({ ...form, releaseYear: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Duration (sec)</label>
                  <input
                    type="number"
                    required
                    value={form.duration}
                    onChange={(e) => setForm({ ...form, duration: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Rating (0–10)</label>
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    max="10"
                    value={form.rating}
                    onChange={(e) => setForm({ ...form, rating: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Poster URL / Upload</label>
                  <div className="flex gap-2">
                    <input
                      required
                      value={form.posterUrl}
                      onChange={(e) => setForm({ ...form, posterUrl: e.target.value })}
                      className="flex-1 px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-xs"
                    />
                    <label className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 cursor-pointer text-xs flex items-center gap-1 shrink-0">
                      <Upload className="w-3.5 h-3.5" />
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => handleImageUpload('posterUrl', e.target.files?.[0])}
                      />
                    </label>
                  </div>
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Backdrop URL / Upload</label>
                  <div className="flex gap-2">
                    <input
                      required
                      value={form.backdropUrl}
                      onChange={(e) => setForm({ ...form, backdropUrl: e.target.value })}
                      className="flex-1 px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-xs"
                    />
                    <label className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 cursor-pointer text-xs flex items-center gap-1 shrink-0">
                      <Upload className="w-3.5 h-3.5" />
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => handleImageUpload('backdropUrl', e.target.files?.[0])}
                      />
                    </label>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Video Type</label>
                  <select
                    value={form.videoType}
                    onChange={(e) => setForm({ ...form, videoType: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-[#11141D] border border-white/10 text-sm"
                  >
                    <option value="mp4">MP4 (HTTP 206)</option>
                    <option value="hls">Adaptive HLS</option>
                    <option value="live">Live Channel</option>
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs text-slate-300 mb-1">
                    Storage Key / Upload MP4
                  </label>
                  <div className="flex gap-2">
                    <input
                      value={form.videoStorageKey}
                      onChange={(e) => setForm({ ...form, videoStorageKey: e.target.value })}
                      placeholder="samples/sample-orbital.mp4"
                      className="flex-1 px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-xs"
                    />
                    <label className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 cursor-pointer text-xs flex items-center gap-1 shrink-0">
                      <Upload className="w-3.5 h-3.5" /> MP4
                      <input
                        type="file"
                        accept="video/*"
                        className="hidden"
                        onChange={(e) => handleVideoUpload(e.target.files?.[0])}
                      />
                    </label>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Director</label>
                  <input
                    value={form.director}
                    onChange={(e) => setForm({ ...form, director: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">
                    Cast (comma-separated)
                  </label>
                  <input
                    value={form.cast}
                    onChange={(e) => setForm({ ...form, cast: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-sm"
                  />
                </div>
              </div>

              <div className="flex items-center gap-6 pt-1">
                <label className="flex items-center gap-2 text-xs text-slate-300">
                  <input
                    type="checkbox"
                    checked={form.isFeatured}
                    onChange={(e) => setForm({ ...form, isFeatured: e.target.checked })}
                  />
                  Featured on Hero Banner
                </label>
                <label className="flex items-center gap-2 text-xs text-slate-300">
                  <input
                    type="checkbox"
                    checked={form.isPublished}
                    onChange={(e) => setForm({ ...form, isPublished: e.target.checked })}
                  />
                  Published
                </label>
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl bg-white/5 text-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving || uploadingAsset}
                  className="px-6 py-2.5 rounded-xl cine-gradient-bg text-sm font-semibold disabled:opacity-60"
                >
                  {saving ? 'Saving...' : editingId ? 'Save Changes' : 'Create Movie'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </motion.div>
  );
}
