import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { ArrowLeft, Bookmark, Check, Play, Star, Users } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { movieService } from '../services/movieService';
import { VideoPlayer } from '../components/player/VideoPlayer';
import { LoadingScreen } from '../components/common/LoadingScreen';
import { formatDuration, resolveAssetUrl } from '../utils/formatters';

export function WatchPage() {
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { isInWatchlist, toggleWatchlist } = useAuth();

  const [movie, setMovie] = useState(null);
  const [similarMovies, setSimilarMovies] = useState([]);
  const [initialTime, setInitialTime] = useState(Number(searchParams.get('t') || 0));
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        setLoading(true);
        const [{ movie: m, similarMovies: sim }, historyList] = await Promise.all([
          movieService.getMovieById(id),
          movieService.getHistory().catch(() => []),
        ]);
        if (!active) return;
        setMovie(m);
        setSimilarMovies(sim || []);

        const paramTime = Number(searchParams.get('t') || 0);
        if (paramTime > 0) {
          setInitialTime(paramTime);
        } else {
          const histMatch = historyList.find((h) => h.movieId?._id === m._id);
          if (histMatch && !histMatch.completed) {
            setInitialTime(histMatch.currentTime || 0);
          } else {
            setInitialTime(0);
          }
        }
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
  }, [id, searchParams]);

  const handleProgressUpdate = useCallback(
    async ({ currentTime, duration }) => {
      if (!movie?._id) return;
      try {
        await movieService.upsertHistory(movie._id, { currentTime, duration });
      } catch {
        // non-blocking progress save
      }
    },
    [movie?._id]
  );

  const handleStartParty = async () => {
    try {
      const room = await movieService.createRoom(movie._id, true);
      toast.success(`Room ${room.roomCode} created`);
      navigate(`/watch-party/${room.roomCode}`);
    } catch (err) {
      toast.error(err.friendlyMessage || 'Could not start Watch Party');
    }
  };

  if (loading) return <LoadingScreen message="Preparing your stream..." />;

  if (!movie) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-24 text-center space-y-4">
        <h1 className="text-2xl font-bold">Stream Unavailable</h1>
        <Link to="/explore" className="inline-block px-5 py-2.5 rounded-xl cine-gradient-bg text-sm font-semibold">
          Back to Catalog
        </Link>
      </div>
    );
  }

  const nextMovie = similarMovies[0];
  const inWatchlist = isInWatchlist(movie._id);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <Link
          to={`/movies/${movie._id}`}
          className="inline-flex items-center gap-2 text-sm text-slate-300 hover:text-white transition"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to {movie.title}
        </Link>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => toggleWatchlist(movie._id)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-medium transition"
          >
            {inWatchlist ? (
              <>
                <Check className="w-4 h-4 text-emerald-400" /> Saved
              </>
            ) : (
              <>
                <Bookmark className="w-4 h-4" /> Watchlist
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleStartParty}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl cine-gradient-bg text-xs font-semibold transition"
          >
            <Users className="w-4 h-4" />
            Watch Together
          </button>
        </div>
      </div>

      <VideoPlayer
        movie={movie}
        initialTime={initialTime}
        onProgressUpdate={handleProgressUpdate}
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 rounded-2xl glass-panel p-6 space-y-3">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-bold font-['Space_Grotesk']">{movie.title}</h1>
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-400">
              <Star className="w-3.5 h-3.5 fill-amber-400" /> {Number(movie.rating).toFixed(1)}
            </span>
            <span className="text-xs text-slate-400">
              {movie.releaseYear} • {formatDuration(movie.duration)}
            </span>
          </div>
          <p className="text-sm text-slate-300 leading-relaxed">{movie.description}</p>
          <p className="text-xs text-slate-400">
            Shortcuts: <kbd className="px-1.5 py-0.5 rounded bg-white/10">Space</kbd> Play/Pause •{' '}
            <kbd className="px-1.5 py-0.5 rounded bg-white/10">←/→</kbd> Seek ±10s •{' '}
            <kbd className="px-1.5 py-0.5 rounded bg-white/10">M</kbd> Mute •{' '}
            <kbd className="px-1.5 py-0.5 rounded bg-white/10">F</kbd> Fullscreen
          </p>
        </div>

        {nextMovie && (
          <div className="rounded-2xl glass-panel p-5 space-y-3">
            <p className="text-xs font-semibold uppercase tracking-wider text-sky-400">
              Up Next Recommendation
            </p>
            <div className="flex gap-3 items-center">
              <img
                src={resolveAssetUrl(nextMovie.posterUrl)}
                alt={nextMovie.title}
                className="w-16 h-24 rounded-xl object-cover shrink-0"
              />
              <div className="min-w-0 space-y-1">
                <h3 className="font-semibold text-white truncate">{nextMovie.title}</h3>
                <p className="text-xs text-slate-400">
                  {nextMovie.genres?.slice(0, 2).join(' • ')}
                </p>
                <Link
                  to={`/watch/${nextMovie._id}`}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg cine-gradient-bg text-xs font-semibold mt-1"
                >
                  <Play className="w-3.5 h-3.5 fill-white" /> Play Next
                </Link>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
