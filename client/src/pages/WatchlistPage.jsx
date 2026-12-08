import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Bookmark, Compass } from 'lucide-react';
import { movieService } from '../services/movieService';
import { MovieCard } from '../components/movies/MovieCard';
import { LoadingScreen } from '../components/common/LoadingScreen';
import { useAuth } from '../context/AuthContext';

export function WatchlistPage() {
  const { user } = useAuth();
  const [watchlist, setWatchlist] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    movieService
      .getWatchlist()
      .then((list) => active && setWatchlist(list))
      .catch(() => active && setWatchlist([]))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [user?.watchlist?.length]);

  if (loading) return <LoadingScreen message="Loading your Watchlist..." />;

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6"
    >
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold font-['Space_Grotesk']">My Watchlist</h1>
          <p className="text-sm text-slate-400 mt-1">
            Movies saved for your next screening session
          </p>
        </div>
        <span className="px-3 py-1 rounded-full bg-white/5 border border-white/10 text-xs text-slate-300">
          {watchlist.length} saved
        </span>
      </div>

      {watchlist.length === 0 ? (
        <div className="rounded-3xl glass-panel py-20 px-4 text-center space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-violet-500/15 border border-violet-500/30 flex items-center justify-center mx-auto">
            <Bookmark className="w-7 h-7 text-violet-400" />
          </div>
          <h2 className="text-xl font-semibold">Your Watchlist is empty</h2>
          <p className="text-sm text-slate-400 max-w-md mx-auto">
            Bookmark movies while browsing to build your personal queue.
          </p>
          <Link
            to="/explore"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl cine-gradient-bg text-sm font-semibold"
          >
            <Compass className="w-4 h-4" /> Explore Movies
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
          {watchlist.map((movie) => (
            <MovieCard key={movie._id} movie={movie} />
          ))}
        </div>
      )}
    </motion.div>
  );
}
