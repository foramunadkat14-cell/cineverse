import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Bookmark, Check, Play, Star } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { formatDuration, resolveAssetUrl } from '../../utils/formatters';

export function MovieCard({ movie, progressPercentage = null, resumeTime = null }) {
  const { isInWatchlist, toggleWatchlist } = useAuth();
  const inWatchlist = isInWatchlist(movie._id);

  const watchTarget =
    resumeTime !== null
      ? `/watch/${movie._id}?t=${Math.floor(resumeTime)}`
      : `/watch/${movie._id}`;

  return (
    <motion.div
      whileHover={{ y: -6 }}
      transition={{ duration: 0.22, ease: 'easeOut' }}
      className="group relative rounded-2xl overflow-hidden bg-[#11141D] border border-white/10 hover:border-violet-500/50 shadow-lg shadow-black/40 hover:shadow-violet-900/20 transition-colors"
    >
      <Link to={`/movies/${movie._id}`} className="block relative aspect-[2/3] overflow-hidden bg-slate-900">
        <img
          src={resolveAssetUrl(movie.posterUrl)}
          alt={movie.title}
          loading="lazy"
          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#08090D] via-transparent to-transparent opacity-80" />

        {/* Badges */}
        <div className="absolute top-2.5 left-2.5 right-2.5 flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-semibold bg-black/70 backdrop-blur-md text-amber-400 border border-white/10">
            <Star className="w-3 h-3 fill-amber-400" />
            {Number(movie.rating || 0).toFixed(1)}
          </span>
          <span className="px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider bg-black/70 backdrop-blur-md text-sky-300 border border-white/10">
            {movie.videoType === 'hls' ? 'HLS' : movie.videoType === 'live' ? 'LIVE' : 'HD'}
          </span>
        </div>

        {/* Play overlay */}
        <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-200 bg-black/30">
          <Link
            to={watchTarget}
            onClick={(e) => e.stopPropagation()}
            className="w-12 h-12 rounded-full cine-gradient-bg flex items-center justify-center shadow-xl cine-glow hover:scale-110 transition-transform"
            aria-label={`Play ${movie.title}`}
          >
            <Play className="w-5 h-5 text-white fill-white ml-0.5" />
          </Link>
        </div>

        {progressPercentage !== null && (
          <div className="absolute bottom-0 inset-x-0 h-1.5 bg-white/15">
            <div
              className="h-full bg-gradient-to-r from-violet-500 to-sky-400"
              style={{ width: `${Math.min(100, Math.max(4, progressPercentage))}%` }}
            />
          </div>
        )}
      </Link>

      <div className="p-3.5 space-y-1.5">
        <div className="flex items-start justify-between gap-2">
          <Link to={`/movies/${movie._id}`} className="min-w-0 flex-1">
            <h3 className="text-sm font-semibold text-white truncate group-hover:text-violet-300 transition-colors">
              {movie.title}
            </h3>
          </Link>
          <button
            type="button"
            onClick={() => toggleWatchlist(movie._id)}
            className={`p-1.5 rounded-lg border transition shrink-0 ${
              inWatchlist
                ? 'bg-violet-500/20 border-violet-500/40 text-violet-300'
                : 'bg-white/5 border-white/10 text-slate-400 hover:text-white'
            }`}
            aria-label={inWatchlist ? 'Remove from watchlist' : 'Add to watchlist'}
          >
            {inWatchlist ? <Check className="w-3.5 h-3.5" /> : <Bookmark className="w-3.5 h-3.5" />}
          </button>
        </div>
        <div className="flex items-center justify-between text-xs text-slate-400">
          <span className="truncate">{movie.genres?.slice(0, 2).join(' • ')}</span>
          <span className="shrink-0 ml-2">
            {movie.releaseYear} • {formatDuration(movie.duration)}
          </span>
        </div>
      </div>
    </motion.div>
  );
}
