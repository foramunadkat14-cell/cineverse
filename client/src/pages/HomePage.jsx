import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Compass, Film, Sparkles } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { movieService } from '../services/movieService';
import { HeroBanner } from '../components/movies/HeroBanner';
import { MovieCarousel } from '../components/movies/MovieCarousel';
import { HeroSkeleton, MovieCardSkeleton } from '../components/common/LoadingScreen';

export function HomePage() {
  const { isAuthenticated } = useAuth();
  const [loading, setLoading] = useState(true);
  const [featured, setFeatured] = useState([]);
  const [trending, setTrending] = useState([]);
  const [recommended, setRecommended] = useState([]);
  const [recentMovies, setRecentMovies] = useState([]);
  const [genres, setGenres] = useState([]);
  const [genreMovies, setGenreMovies] = useState({});
  const [history, setHistory] = useState([]);
  const [apiUnavailable, setApiUnavailable] = useState(false);

  useEffect(() => {
    let active = true;
    async function loadHome() {
      try {
        setLoading(true);
        setApiUnavailable(false);
        const [featRes, trendRes, recRes, recentRes, genresRes] = await Promise.all([
          movieService.getFeatured(),
          movieService.getTrending(12),
          movieService.getRecommended(12),
          movieService.getMovies({ sort: 'newest', limit: 12 }),
          movieService.getGenres(),
        ]);

        if (!active) return;
        setFeatured(featRes || []);
        setTrending(trendRes || []);
        setRecommended(recRes || []);
        setRecentMovies(recentRes.data?.movies || []);
        setGenres(genresRes || []);

        // Fetch top 3 genres for genre carousels
        const topGenres = (genresRes || []).slice(0, 3);
        const genrePairs = await Promise.all(
          topGenres.map(async (g) => [g, await movieService.getByGenre(g, 10)])
        );
        if (!active) return;
        setGenreMovies(Object.fromEntries(genrePairs));
      } catch (err) {
        console.error('Failed to load home catalog:', err);
        if (active) setApiUnavailable(true);
      } finally {
        if (active) setLoading(false);
      }
    }
    loadHome();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!isAuthenticated) {
      setHistory([]);
      return;
    }
    movieService
      .getHistory()
      .then(setHistory)
      .catch(() => setHistory([]));
  }, [isAuthenticated]);

  const historyMap = useMemo(() => {
    const map = new Map();
    history.forEach((h) => {
      if (h.movieId?._id) {
        map.set(h.movieId._id, h);
      }
    });
    return map;
  }, [history]);

  const continueWatchingMovies = useMemo(
    () => history.filter((h) => h.movieId && !h.completed).map((h) => h.movieId),
    [history]
  );

  if (loading) {
    return (
      <div>
        <HeroSkeleton />
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-4">
          {Array.from({ length: 5 }).map((_, i) => (
            <MovieCardSkeleton key={i} />
          ))}
        </div>
      </div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.35 }}
      className="pb-10"
    >
      {apiUnavailable && (
        <div className="max-w-4xl mx-auto px-4 pt-10">
          <div className="rounded-3xl glass-panel border border-amber-500/30 p-6 sm:p-8 space-y-3">
            <h2 className="text-xl font-bold text-amber-300 font-['Space_Grotesk']">
              Backend API Not Connected Yet
            </h2>
            <p className="text-sm text-slate-300 leading-relaxed">
              The CineVerse frontend is live, but the Node.js backend API is not reachable yet.
              Deploy <code className="px-1.5 py-0.5 rounded bg-white/10">server/</code> on Render
              with your MongoDB Atlas <code className="px-1.5 py-0.5 rounded bg-white/10">MONGODB_URI</code>,
              then set <code className="px-1.5 py-0.5 rounded bg-white/10">VITE_API_URL</code> and{' '}
              <code className="px-1.5 py-0.5 rounded bg-white/10">VITE_SOCKET_URL</code> in Vercel.
            </p>
          </div>
        </div>
      )}

      <HeroBanner movies={featured} />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12 mt-8">
        {/* Genre quick pills */}
        {genres.length > 0 && (
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-1">
            <Link
              to="/explore"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold bg-white/10 text-white border border-white/15 shrink-0 hover:bg-white/15 transition"
            >
              <Compass className="w-3.5 h-3.5 text-sky-400" />
              All Genres
            </Link>
            {genres.map((genre) => (
              <Link
                key={genre}
                to={`/explore?genre=${encodeURIComponent(genre)}`}
                className="px-4 py-2 rounded-full text-xs font-medium bg-[#11141D] hover:bg-violet-600/25 border border-white/10 hover:border-violet-500/40 text-slate-300 hover:text-white shrink-0 transition"
              >
                {genre}
              </Link>
            ))}
          </div>
        )}

        {continueWatchingMovies.length > 0 && (
          <MovieCarousel
            title="Continue Watching"
            subtitle="Pick up right where you left off"
            movies={continueWatchingMovies}
            historyMap={historyMap}
            viewAllTo="/history"
          />
        )}

        <MovieCarousel
          title="Trending Now"
          subtitle="Most watched titles across CineVerse"
          movies={trending}
          viewAllTo="/explore?sort=popular"
        />

        <MovieCarousel
          title="Top Rated & Recommended"
          subtitle="Critically acclaimed picks curated for you"
          movies={recommended}
          viewAllTo="/explore?sort=rating"
        />

        <MovieCarousel
          title="Recently Added"
          subtitle="Fresh releases and demo showcases"
          movies={recentMovies}
          viewAllTo="/explore?sort=newest"
        />

        {Object.entries(genreMovies).map(([genre, list]) => (
          <MovieCarousel
            key={genre}
            title={`${genre} Spotlight`}
            subtitle={`Explore top ${genre.toLowerCase()} titles`}
            movies={list}
            viewAllTo={`/explore?genre=${encodeURIComponent(genre)}`}
          />
        ))}

        {/* Watch Party CTA */}
        <section
          data-aos="fade-up"
          className="rounded-3xl glass-panel p-6 sm:p-10 relative overflow-hidden"
        >
          <div className="absolute -right-16 -top-16 w-72 h-72 rounded-full bg-violet-600/20 blur-3xl pointer-events-none" />
          <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="space-y-2 max-w-xl">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-sky-400">
                <Sparkles className="w-3.5 h-3.5" /> Synchronized Screening Rooms
              </span>
              <h3 className="text-2xl sm:text-3xl font-bold font-['Space_Grotesk']">
                Host a Live Watch Party
              </h3>
              <p className="text-sm text-slate-300 leading-relaxed">
                Create a private room, share an invite code, and watch in lockstep sync with
                real-time chat, emoji reactions, and automatic playback drift correction.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link
                to="/watch-party"
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl font-semibold text-white cine-gradient-bg cine-glow hover:opacity-95 transition"
              >
                <Film className="w-4 h-4" />
                Open Watch Party
              </Link>
            </div>
          </div>
        </section>
      </div>
    </motion.div>
  );
}
