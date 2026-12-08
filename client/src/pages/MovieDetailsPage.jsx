import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import toast from 'react-hot-toast';
import {
  Calendar,
  Check,
  Clock,
  Film,
  Play,
  Plus,
  Star,
  UserCheck,
  Users,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { movieService } from '../services/movieService';
import { formatDuration, resolveAssetUrl } from '../utils/formatters';
import { LoadingScreen } from '../components/common/LoadingScreen';
import { MovieCarousel } from '../components/movies/MovieCarousel';

export function MovieDetailsPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { isAuthenticated, isInWatchlist, toggleWatchlist } = useAuth();

  const [movie, setMovie] = useState(null);
  const [similarMovies, setSimilarMovies] = useState([]);
  const [loading, setLoading] = useState(true);
  const [creatingParty, setCreatingParty] = useState(false);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        setLoading(true);
        const data = await movieService.getMovieById(id);
        if (!active) return;
        setMovie(data.movie);
        setSimilarMovies(data.similarMovies || []);
      } catch {
        if (active) setMovie(null);
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [id]);

  const handleStartWatchParty = async () => {
    if (!isAuthenticated) {
      toast.error('Please sign in to host a Watch Party');
      navigate('/login');
      return;
    }
    try {
      setCreatingParty(true);
      const room = await movieService.createRoom(movie._id, true);
      toast.success(`Watch Party ${room.roomCode} created!`);
      navigate(`/watch-party/${room.roomCode}`);
    } catch (err) {
      toast.error(err.friendlyMessage || 'Could not create Watch Party');
    } finally {
      setCreatingParty(false);
    }
  };

  if (loading) return <LoadingScreen message="Loading movie details..." />;

  if (!movie) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-24 text-center space-y-4">
        <Film className="w-12 h-12 text-slate-500 mx-auto" />
        <h1 className="text-2xl font-bold">Movie Not Found</h1>
        <Link to="/explore" className="inline-block px-5 py-2.5 rounded-xl cine-gradient-bg text-sm font-semibold">
          Browse Catalog
        </Link>
      </div>
    );
  }

  const inWatchlist = isInWatchlist(movie._id);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="pb-16"
    >
      {/* Backdrop Hero */}
      <div className="relative min-h-[540px] -mt-16 pt-24 pb-12 overflow-hidden">
        <img
          src={resolveAssetUrl(movie.backdropUrl)}
          alt={movie.title}
          className="absolute inset-0 w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#08090D] via-[#08090D]/80 to-[#08090D]/55" />
        <div className="absolute inset-0 bg-gradient-to-r from-[#08090D] via-[#08090D]/70 to-transparent" />

        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col md:flex-row gap-8 items-start md:items-end pt-8">
          <img
            src={resolveAssetUrl(movie.posterUrl)}
            alt={movie.title}
            className="w-48 sm:w-60 rounded-2xl shadow-2xl border border-white/15 shrink-0"
          />

          <div className="space-y-4 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2.5 text-xs">
              {movie.isSampleDemo && (
                <span className="px-2.5 py-1 rounded-full bg-violet-500/20 border border-violet-500/35 text-violet-300 font-semibold">
                  Sample Demo Stream
                </span>
              )}
              <span className="px-2.5 py-1 rounded-full bg-sky-500/20 border border-sky-500/35 text-sky-300 font-semibold uppercase">
                {movie.videoType === 'hls' ? 'Adaptive HLS' : 'HTTP 206 MP4'}
              </span>
              <span className="inline-flex items-center gap-1 text-amber-400 font-semibold">
                <Star className="w-4 h-4 fill-amber-400" /> {Number(movie.rating).toFixed(1)} / 10
              </span>
              <span className="inline-flex items-center gap-1 text-slate-300">
                <Calendar className="w-3.5 h-3.5" /> {movie.releaseYear}
              </span>
              <span className="inline-flex items-center gap-1 text-slate-300">
                <Clock className="w-3.5 h-3.5" /> {formatDuration(movie.duration)}
              </span>
            </div>

            <h1 className="text-3xl sm:text-5xl font-extrabold font-['Space_Grotesk']">
              {movie.title}
            </h1>

            <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
              {movie.description}
            </p>

            <div className="flex flex-wrap gap-2">
              {movie.genres?.map((genre) => (
                <Link
                  key={genre}
                  to={`/explore?genre=${encodeURIComponent(genre)}`}
                  className="px-3 py-1 rounded-lg bg-white/10 hover:bg-white/15 text-xs text-slate-200 transition"
                >
                  {genre}
                </Link>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 text-sm">
              <div className="flex items-center gap-2 text-slate-300">
                <UserCheck className="w-4 h-4 text-violet-400 shrink-0" />
                <span>
                  <strong className="text-white">Director:</strong> {movie.director}
                </span>
              </div>
              {movie.cast?.length > 0 && (
                <div className="text-slate-300">
                  <strong className="text-white">Cast:</strong> {movie.cast.join(', ')}
                </div>
              )}
            </div>

            <div className="flex flex-wrap gap-3 pt-3">
              <Link
                to={`/watch/${movie._id}`}
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl font-semibold text-white cine-gradient-bg cine-glow hover:scale-[1.02] transition"
              >
                <Play className="w-5 h-5 fill-white" />
                Watch Now
              </Link>

              <button
                type="button"
                onClick={handleStartWatchParty}
                disabled={creatingParty}
                className="inline-flex items-center gap-2 px-5 py-3.5 rounded-xl font-semibold text-white bg-white/10 hover:bg-white/15 border border-white/15 transition"
              >
                <Users className="w-4 h-4 text-sky-400" />
                {creatingParty ? 'Creating Room...' : 'Start Watch Party'}
              </button>

              <button
                type="button"
                onClick={() => toggleWatchlist(movie._id)}
                className="inline-flex items-center gap-2 px-5 py-3.5 rounded-xl font-medium text-slate-200 bg-white/5 hover:bg-white/10 border border-white/10 transition"
              >
                {inWatchlist ? (
                  <>
                    <Check className="w-4 h-4 text-emerald-400" />
                    In Watchlist
                  </>
                ) : (
                  <>
                    <Plus className="w-4 h-4" />
                    Add to Watchlist
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>

      {similarMovies.length > 0 && (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-10">
          <MovieCarousel
            title="Similar Titles"
            subtitle="More movies sharing genres with this feature"
            movies={similarMovies}
          />
        </div>
      )}
    </motion.div>
  );
}
