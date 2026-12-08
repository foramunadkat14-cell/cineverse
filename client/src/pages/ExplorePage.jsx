import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ChevronLeft, ChevronRight, Film, Filter, Search } from 'lucide-react';
import { movieService } from '../services/movieService';
import { MovieCard } from '../components/movies/MovieCard';
import { MovieCardSkeleton } from '../components/common/LoadingScreen';

export function ExplorePage() {
  const [searchParams, setSearchParams] = useSearchParams();

  const [q, setQ] = useState(searchParams.get('q') || '');
  const [genre, setGenre] = useState(searchParams.get('genre') || 'All');
  const [year, setYear] = useState(searchParams.get('year') || 'All');
  const [minRating, setMinRating] = useState(searchParams.get('minRating') || '');
  const [sort, setSort] = useState(searchParams.get('sort') || 'popular');
  const [page, setPage] = useState(Number(searchParams.get('page') || 1));

  const [genres, setGenres] = useState([]);
  const [movies, setMovies] = useState([]);
  const [meta, setMeta] = useState({ page: 1, totalPages: 1, total: 0 });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    movieService.getGenres().then(setGenres).catch(() => setGenres([]));
  }, []);

  useEffect(() => {
    setQ(searchParams.get('q') || '');
    setGenre(searchParams.get('genre') || 'All');
    setSort(searchParams.get('sort') || 'popular');
  }, [searchParams]);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        setLoading(true);
        const res = await movieService.getMovies({
          q: q.trim() || undefined,
          genre: genre !== 'All' ? genre : undefined,
          year: year !== 'All' ? year : undefined,
          minRating: minRating || undefined,
          sort,
          page,
          limit: 12,
        });
        if (!active) return;
        setMovies(res.data?.movies || []);
        setMeta(res.meta || { page: 1, totalPages: 1, total: 0 });
      } catch (err) {
        console.error('Explore fetch error:', err);
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [q, genre, year, minRating, sort, page]);

  const updateFilter = (key, value) => {
    setPage(1);
    const next = new URLSearchParams(searchParams);
    if (!value || value === 'All') {
      next.delete(key);
    } else {
      next.set(key, value);
    }
    setSearchParams(next, { replace: true });
  };

  const years = ['All', '2025', '2024', '2023', '2008'];

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8"
    >
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold font-['Space_Grotesk']">Explore Catalog</h1>
          <p className="text-sm text-slate-400 mt-1">
            Filter across genres, release years, ratings, and streaming formats
          </p>
        </div>
        <p className="text-xs text-slate-400">{meta.total} titles available</p>
      </div>

      {/* Filters bar */}
      <div className="rounded-2xl glass-panel p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="relative lg:col-span-2">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(1);
            }}
            placeholder="Search by title, director, actor..."
            className="w-full pl-10 pr-3 py-2.5 rounded-xl bg-white/5 border border-white/10 text-sm text-white focus:outline-none focus:border-violet-500"
          />
        </div>

        <select
          value={genre}
          onChange={(e) => {
            setGenre(e.target.value);
            updateFilter('genre', e.target.value);
          }}
          className="px-3 py-2.5 rounded-xl bg-[#11141D] border border-white/10 text-sm text-white focus:outline-none focus:border-violet-500"
          aria-label="Filter by genre"
        >
          <option value="All">All Genres</option>
          {genres.map((g) => (
            <option key={g} value={g}>
              {g}
            </option>
          ))}
        </select>

        <div className="flex gap-2">
          <select
            value={year}
            onChange={(e) => {
              setYear(e.target.value);
              setPage(1);
            }}
            className="flex-1 px-3 py-2.5 rounded-xl bg-[#11141D] border border-white/10 text-sm text-white focus:outline-none focus:border-violet-500"
            aria-label="Filter by year"
          >
            {years.map((y) => (
              <option key={y} value={y}>
                {y === 'All' ? 'All Years' : y}
              </option>
            ))}
          </select>

          <select
            value={minRating}
            onChange={(e) => {
              setMinRating(e.target.value);
              setPage(1);
            }}
            className="flex-1 px-3 py-2.5 rounded-xl bg-[#11141D] border border-white/10 text-sm text-white focus:outline-none focus:border-violet-500"
            aria-label="Filter by minimum rating"
          >
            <option value="">Any Rating</option>
            <option value="9">9.0+ Stars</option>
            <option value="8.5">8.5+ Stars</option>
            <option value="8">8.0+ Stars</option>
          </select>
        </div>

        <select
          value={sort}
          onChange={(e) => {
            setSort(e.target.value);
            updateFilter('sort', e.target.value);
          }}
          className="px-3 py-2.5 rounded-xl bg-[#11141D] border border-white/10 text-sm text-white focus:outline-none focus:border-violet-500"
          aria-label="Sort movies"
        >
          <option value="popular">Most Popular</option>
          <option value="rating">Highest Rated</option>
          <option value="newest">Newest Releases</option>
          <option value="oldest">Oldest First</option>
          <option value="title">Title (A–Z)</option>
        </select>
      </div>

      {loading ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
          {Array.from({ length: 10 }).map((_, i) => (
            <MovieCardSkeleton key={i} />
          ))}
        </div>
      ) : movies.length === 0 ? (
        <div className="rounded-3xl glass-panel py-20 text-center space-y-3">
          <Filter className="w-10 h-10 text-slate-500 mx-auto" />
          <h2 className="text-lg font-semibold">No matching titles found</h2>
          <p className="text-sm text-slate-400">Try clearing one or more filters.</p>
          <button
            type="button"
            onClick={() => {
              setQ('');
              setGenre('All');
              setYear('All');
              setMinRating('');
              setSort('popular');
              setPage(1);
              setSearchParams({});
            }}
            className="px-4 py-2 rounded-xl cine-gradient-bg text-xs font-semibold"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
            {movies.map((movie) => (
              <MovieCard key={movie._id} movie={movie} />
            ))}
          </div>

          {meta.totalPages > 1 && (
            <div className="flex items-center justify-center gap-3 pt-4">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 disabled:opacity-40 border border-white/10 text-sm"
              >
                <ChevronLeft className="w-4 h-4" /> Prev
              </button>
              <span className="text-sm text-slate-300">
                Page {meta.page} of {meta.totalPages}
              </span>
              <button
                type="button"
                disabled={page >= meta.totalPages}
                onClick={() => setPage((p) => Math.min(meta.totalPages, p + 1))}
                className="inline-flex items-center gap-1 px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 disabled:opacity-40 border border-white/10 text-sm"
              >
                Next <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </>
      )}
    </motion.div>
  );
}
