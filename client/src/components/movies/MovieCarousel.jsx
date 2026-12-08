import { useRef } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { MovieCard } from './MovieCard';

export function MovieCarousel({ title, subtitle, movies = [], viewAllTo = null, historyMap = null }) {
  const scrollRef = useRef(null);

  if (!movies.length) return null;

  const scrollByAmount = (direction) => {
    if (!scrollRef.current) return;
    const distance = scrollRef.current.clientWidth * 0.78;
    scrollRef.current.scrollBy({
      left: direction === 'left' ? -distance : distance,
      behavior: 'smooth',
    });
  };

  return (
    <section className="space-y-4" data-aos="fade-up">
      <div className="flex items-end justify-between gap-4">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-white font-['Space_Grotesk']">
            {title}
          </h2>
          {subtitle && <p className="text-xs sm:text-sm text-slate-400 mt-0.5">{subtitle}</p>}
        </div>

        <div className="flex items-center gap-2">
          {viewAllTo && (
            <Link
              to={viewAllTo}
              className="text-xs sm:text-sm font-medium text-sky-400 hover:text-sky-300 mr-2 transition"
            >
              View All
            </Link>
          )}
          <button
            type="button"
            onClick={() => scrollByAmount('left')}
            className="p-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 transition hidden sm:inline-flex"
            aria-label={`Scroll ${title} left`}
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => scrollByAmount('right')}
            className="p-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 transition hidden sm:inline-flex"
            aria-label={`Scroll ${title} right`}
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div
        ref={scrollRef}
        className="flex gap-4 overflow-x-auto no-scrollbar pb-2 scroll-smooth snap-x"
      >
        {movies.map((movie) => {
          const hist = historyMap?.get(movie._id);
          return (
            <div
              key={movie._id}
              className="w-[168px] sm:w-[196px] md:w-[216px] shrink-0 snap-start"
            >
              <MovieCard
                movie={movie}
                progressPercentage={hist ? hist.progressPercentage : null}
                resumeTime={hist ? hist.currentTime : null}
              />
            </div>
          );
        })}
      </div>
    </section>
  );
}
