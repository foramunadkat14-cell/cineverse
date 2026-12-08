import { Link } from 'react-router-dom';
import { Film, Radio, ShieldCheck, Users } from 'lucide-react';

export function Footer() {
  return (
    <footer className="border-t border-white/10 bg-[#08090D] mt-20">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
          <div className="space-y-3 md:col-span-2">
            <Link to="/" className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl cine-gradient-bg flex items-center justify-center">
                <Film className="w-4 h-4 text-white" />
              </div>
              <span className="font-bold text-lg font-['Space_Grotesk']">
                Cine<span className="cine-gradient-text">Verse</span>
              </span>
            </Link>
            <p className="text-sm text-slate-400 max-w-md leading-relaxed">
              Low-latency movie streaming engineered with HTTP 206 byte-range chunking,
              adaptive HLS bitrate switching (480p/720p/1080p), and real-time Socket.IO
              Watch Party synchronization.
            </p>
            <div className="flex flex-wrap gap-3 pt-1 text-xs text-slate-400">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/5 border border-white/10">
                <Radio className="w-3.5 h-3.5 text-sky-400" /> HTTP 206 &amp; Adaptive HLS
              </span>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/5 border border-white/10">
                <Users className="w-3.5 h-3.5 text-violet-400" /> Real-Time Watch Party
              </span>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/5 border border-white/10">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" /> JWT Protected Streams
              </span>
            </div>
          </div>

          <div>
            <h4 className="text-sm font-semibold text-white mb-3">Platform</h4>
            <ul className="space-y-2 text-sm text-slate-400">
              <li>
                <Link to="/" className="hover:text-white transition">
                  Home
                </Link>
              </li>
              <li>
                <Link to="/explore" className="hover:text-white transition">
                  Explore Catalog
                </Link>
              </li>
              <li>
                <Link to="/watch-party" className="hover:text-white transition">
                  Watch Party Rooms
                </Link>
              </li>
              <li>
                <Link to="/watchlist" className="hover:text-white transition">
                  My Watchlist
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h4 className="text-sm font-semibold text-white mb-3">Browse Genres</h4>
            <ul className="space-y-2 text-sm text-slate-400">
              {['Action', 'Sci-Fi', 'Thriller', 'Drama', 'Comedy', 'Adventure'].map((g) => (
                <li key={g}>
                  <Link
                    to={`/explore?genre=${encodeURIComponent(g)}`}
                    className="hover:text-white transition"
                  >
                    {g}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="border-t border-white/10 mt-10 pt-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
          <p>© {new Date().getFullYear()} CineVerse Streaming Platform. Built with React &amp; Node.js.</p>
          <p>Demo catalog contains original synthetic &amp; Creative Commons test streams.</p>
        </div>
      </div>
    </footer>
  );
}
