import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import toast from 'react-hot-toast';
import { Compass, History, Play, Trash2 } from 'lucide-react';
import { movieService } from '../services/movieService';
import { LoadingScreen } from '../components/common/LoadingScreen';
import { formatTimecode, resolveAssetUrl } from '../utils/formatters';

export function WatchHistoryPage() {
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    movieService
      .getHistory()
      .then((list) => active && setHistory(list))
      .catch(() => active && setHistory([]))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, []);

  const handleRemove = async (movieId) => {
    try {
      await movieService.deleteHistory(movieId);
      setHistory((prev) => prev.filter((item) => item.movieId?._id !== movieId));
      toast.success('Removed from Watch History');
    } catch (err) {
      toast.error(err.friendlyMessage || 'Could not remove history item');
    }
  };

  if (loading) return <LoadingScreen message="Loading Watch History..." />;

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6"
    >
      <div>
        <h1 className="text-3xl font-bold font-['Space_Grotesk']">Watch History</h1>
        <p className="text-sm text-slate-400 mt-1">
          Resume playback exactly where you stopped across any device
        </p>
      </div>

      {history.length === 0 ? (
        <div className="rounded-3xl glass-panel py-20 px-4 text-center space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-sky-500/15 border border-sky-500/30 flex items-center justify-center mx-auto">
            <History className="w-7 h-7 text-sky-400" />
          </div>
          <h2 className="text-xl font-semibold">No watch history yet</h2>
          <p className="text-sm text-slate-400 max-w-md mx-auto">
            Start watching any title and CineVerse will automatically track your progress.
          </p>
          <Link
            to="/explore"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl cine-gradient-bg text-sm font-semibold"
          >
            <Compass className="w-4 h-4" /> Browse Catalog
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          {history.map((entry) => {
            const movie = entry.movieId;
            if (!movie) return null;
            return (
              <div
                key={entry._id}
                className="rounded-2xl glass-panel p-4 flex flex-col sm:flex-row items-start sm:items-center gap-4"
              >
                <Link to={`/movies/${movie._id}`} className="shrink-0">
                  <img
                    src={resolveAssetUrl(movie.backdropUrl)}
                    alt={movie.title}
                    className="w-full sm:w-44 aspect-video object-cover rounded-xl bg-slate-900"
                  />
                </Link>

                <div className="flex-1 min-w-0 space-y-2 w-full">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <Link
                        to={`/movies/${movie._id}`}
                        className="text-lg font-bold text-white hover:text-violet-300 transition"
                      >
                        {movie.title}
                      </Link>
                      <p className="text-xs text-slate-400">
                        {movie.genres?.join(' • ')} • Stopped at{' '}
                        {formatTimecode(entry.currentTime)} / {formatTimecode(entry.duration)}
                      </p>
                    </div>
                    <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-white/5 border border-white/10 text-sky-300 shrink-0">
                      {entry.completed ? 'Completed' : `${entry.progressPercentage}%`}
                    </span>
                  </div>

                  <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-violet-500 to-sky-400"
                      style={{ width: `${entry.progressPercentage}%` }}
                    />
                  </div>

                  <div className="flex items-center gap-3 pt-1">
                    <Link
                      to={`/watch/${movie._id}?t=${Math.floor(entry.currentTime)}`}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl cine-gradient-bg text-xs font-semibold"
                    >
                      <Play className="w-3.5 h-3.5 fill-white" />
                      {entry.completed ? 'Watch Again' : 'Resume Playback'}
                    </Link>
                    <button
                      type="button"
                      onClick={() => handleRemove(movie._id)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/5 hover:bg-rose-500/20 text-slate-300 hover:text-rose-300 border border-white/10 text-xs transition"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Remove
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </motion.div>
  );
}
