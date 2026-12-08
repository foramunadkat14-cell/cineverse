import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import toast from 'react-hot-toast';
import { Bookmark, History, KeyRound, LogOut, Shield, User } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { movieService } from '../services/movieService';

export function ProfilePage() {
  const { user, updateProfile, changePassword, logout } = useAuth();

  const [name, setName] = useState(user?.name || '');
  const [avatar, setAvatar] = useState(user?.avatar || '');
  const [savingProfile, setSavingProfile] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  const [historyCount, setHistoryCount] = useState(0);

  useEffect(() => {
    setName(user?.name || '');
    setAvatar(user?.avatar || '');
  }, [user]);

  useEffect(() => {
    movieService
      .getHistory()
      .then((list) => setHistoryCount(list.length))
      .catch(() => {});
  }, []);

  const handleProfileSave = async (e) => {
    e.preventDefault();
    try {
      setSavingProfile(true);
      await updateProfile({ name: name.trim(), avatar: avatar.trim() });
      toast.success('Profile updated');
    } catch (err) {
      toast.error(err.friendlyMessage || 'Could not update profile');
    } finally {
      setSavingProfile(false);
    }
  };

  const handlePasswordSave = async (e) => {
    e.preventDefault();
    if (newPassword.length < 6) {
      toast.error('New password must be at least 6 characters');
      return;
    }
    try {
      setSavingPassword(true);
      await changePassword({ currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      toast.success('Password changed successfully');
    } catch (err) {
      toast.error(err.friendlyMessage || 'Failed to change password');
    } finally {
      setSavingPassword(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8"
    >
      {/* Header card */}
      <div className="rounded-3xl glass-panel p-6 sm:p-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
        <div className="flex items-center gap-4">
          <img
            src={
              user?.avatar ||
              `https://api.dicebear.com/9.x/initials/svg?seed=${encodeURIComponent(user?.name || 'U')}`
            }
            alt={user?.name}
            className="w-16 h-16 rounded-2xl object-cover border border-white/15 bg-violet-700"
          />
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-bold font-['Space_Grotesk']">{user?.name}</h1>
              {user?.role === 'admin' && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-500/20 text-amber-300 border border-amber-500/30">
                  <Shield className="w-3 h-3" /> Admin
                </span>
              )}
            </div>
            <p className="text-sm text-slate-400">{user?.email}</p>
          </div>
        </div>

        <button
          type="button"
          onClick={logout}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30 text-sm font-medium transition"
        >
          <LogOut className="w-4 h-4" /> Sign Out
        </button>
      </div>

      {/* Quick stats */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Link
          to="/watchlist"
          className="rounded-2xl glass-panel p-5 flex items-center justify-between hover:border-violet-500/40 transition"
        >
          <div className="flex items-center gap-3">
            <Bookmark className="w-5 h-5 text-violet-400" />
            <div>
              <p className="text-sm font-semibold">Saved Watchlist</p>
              <p className="text-xs text-slate-400">Movies bookmarked to watch later</p>
            </div>
          </div>
          <span className="text-2xl font-bold">{user?.watchlist?.length || 0}</span>
        </Link>

        <Link
          to="/history"
          className="rounded-2xl glass-panel p-5 flex items-center justify-between hover:border-sky-500/40 transition"
        >
          <div className="flex items-center gap-3">
            <History className="w-5 h-5 text-sky-400" />
            <div>
              <p className="text-sm font-semibold">Watch History</p>
              <p className="text-xs text-slate-400">Titles with tracked playback</p>
            </div>
          </div>
          <span className="text-2xl font-bold">{historyCount}</span>
        </Link>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <form onSubmit={handleProfileSave} className="rounded-2xl glass-panel p-6 space-y-4">
          <div className="flex items-center gap-2 text-lg font-bold font-['Space_Grotesk']">
            <User className="w-5 h-5 text-violet-400" />
            Update Profile
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">Display Name</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-white/5 border border-white/10 text-sm text-white focus:outline-none focus:border-violet-500"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">Avatar URL</label>
            <input
              type="url"
              value={avatar}
              onChange={(e) => setAvatar(e.target.value)}
              placeholder="https://..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-white/5 border border-white/10 text-sm text-white focus:outline-none focus:border-violet-500"
            />
          </div>

          <button
            type="submit"
            disabled={savingProfile}
            className="px-5 py-2.5 rounded-xl cine-gradient-bg text-sm font-semibold disabled:opacity-60"
          >
            {savingProfile ? 'Saving...' : 'Save Changes'}
          </button>
        </form>

        <form onSubmit={handlePasswordSave} className="rounded-2xl glass-panel p-6 space-y-4">
          <div className="flex items-center gap-2 text-lg font-bold font-['Space_Grotesk']">
            <KeyRound className="w-5 h-5 text-sky-400" />
            Change Password
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              Current Password
            </label>
            <input
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-white/5 border border-white/10 text-sm text-white focus:outline-none focus:border-violet-500"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              New Password
            </label>
            <input
              type="password"
              required
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-white/5 border border-white/10 text-sm text-white focus:outline-none focus:border-violet-500"
            />
          </div>

          <button
            type="submit"
            disabled={savingPassword}
            className="px-5 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-sm font-semibold disabled:opacity-60"
          >
            {savingPassword ? 'Updating...' : 'Update Password'}
          </button>
        </form>
      </div>
    </motion.div>
  );
}
