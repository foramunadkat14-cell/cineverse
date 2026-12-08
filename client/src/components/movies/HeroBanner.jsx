import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Check, Info, Play, Plus, Sparkles, Star, Users } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { formatDuration, resolveAssetUrl } from '../../utils/formatters';

export function HeroBanner({ movies = [] }) {
  const [activeIndex, setActiveIndex] = useState(0);
  const { isInWatchlist, toggleWatchlist } = useAuth();

  useEffect(() => {
    if (movies.length <= 1) return undefined;
    const timer = setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % movies.length);
    }, 8000);
    return () => clearInterval(timer);
  }, [movies.length]);

  if (!movies.length) return null;

  const movie = movies[activeIndex] || movies[0];
  const inWatchlist = isInWatchlist(movie._id);

  return (
    <section className="relative h-[76vh] min-h-[520px] max-h-[820px] w-full overflow-hidden -mt-16">
      <AnimatePresence mode="wait">
        <motion.div
          key={movie._id}
          initial={{ opacity: 0, scale: 1.03 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.7, ease: 'easeOut' }}
          className="absolute inset-0"
        >
          <img
            src={resolveAssetUrl(movie.backdropUrl)}
            alt={movie.title}
            className="w-full h-full object-cover object-center"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#08090D] via-[#08090D]/75 to-transparent" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#08090D] via-[#08090D]/25 to-[#08090D]/50" />
        </motion.div>
      </AnimatePresence>

      <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-full flex flex-col justify-end pb-14 sm:pb-20">
        <motion.div
          key={`meta-${movie._id}`}
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45 }}
          className="max-w-2xl space-y-4"
        >
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold uppercase tracking-wider bg-violet-500/20 text-violet-300 border border-violet-500/30">
              <Sparkles className="w-3.5 h-3.5" /> Featured Premiere
            </span>
            {movie.videoType === 'hls' && (
              <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-sky-500/20 text-sky-300 border border-sky-500/30">
                Adaptive HLS 1080p
              </span>
            )}
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-400">
              <Star className="w-3.5 h-3.5 fill-amber-400" /> {movie.rating?.toFixed(1)}
            </span>
            <span className="text-xs text-slate-300">
              {movie.releaseYear} • {formatDuration(movie.duration)}
            </span>
          </div>

          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-white font-['Space_Grotesk']">
            {movie.title}
          </h1>

          <p className="text-sm sm:text-base text-slate-300 line-clamp-3 leading-relaxed">
            {movie.description}
          </p>

          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300">
            {movie.genres?.map((genre) => (
              <span
                key={genre}
                className="px-2.5 py-1 rounded-lg bg-white/10 backdrop-blur-sm"
              >
                {genre}
              </span>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <Link
              to={`/watch/${movie._id}`}
              className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl font-semibold text-white cine-gradient-bg cine-glow hover:scale-[1.02] active:scale-[0.98] transition"
            >
              <Play className="w-5 h-5 fill-white" />
              Watch Now
            </Link>

            <Link
              to={`/watch-party?movie=${movie._id}`}
              className="inline-flex items-center gap-2 px-5 py-3.5 rounded-xl font-semibold text-white bg-white/10 hover:bg-white/15 border border-white/15 backdrop-blur-md transition"
            >
              <Users className="w-4 h-4 text-sky-400" />
              Watch Party
            </Link>

            <button
              type="button"
              onClick={() => toggleWatchlist(movie._id)}
              className="inline-flex items-center gap-2 px-4 py-3.5 rounded-xl font-medium text-slate-200 bg-white/5 hover:bg-white/10 border border-white/10 transition"
            >
              {inWatchlist ? (
                <>
                  <Check className="w-4 h-4 text-emerald-400" />
                  In Watchlist
                </>
              ) : (
                <>
                  <Plus className="w-4 h-4" />
                  Watchlist
                </>
              )}
            </button>

            <Link
              to={`/movies/${movie._id}`}
              className="inline-flex items-center gap-2 px-4 py-3.5 rounded-xl font-medium text-slate-300 hover:text-white bg-white/5 hover:bg-white/10 border border-white/10 transition"
            >
              <Info className="w-4 h-4" />
              Details
            </Link>
          </div>
        </motion.div>

        {movies.length > 1 && (
          <div className="flex items-center gap-2 mt-8">
            {movies.map((m, idx) => (
              <button
                key={m._id}
                type="button"
                onClick={() => setActiveIndex(idx)}
                aria-label={`Show featured movie ${m.title}`}
                className={`h-1.5 rounded-full transition-all duration-300 ${
                  idx === activeIndex
                    ? 'w-10 bg-gradient-to-r from-violet-500 to-sky-400'
                    : 'w-3 bg-white/25 hover:bg-white/40'
                }`}
              />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
