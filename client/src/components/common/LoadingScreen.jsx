import { Film } from 'lucide-react';

export function LoadingScreen({ message = 'Loading CineVerse...' }) {
  return (
    <div className="min-h-[70vh] flex flex-col items-center justify-center gap-4 px-4">
      <div className="relative flex items-center justify-center w-16 h-16 rounded-2xl cine-gradient-bg cine-glow animate-pulse">
        <Film className="w-8 h-8 text-white" />
      </div>
      <p className="text-sm font-medium text-slate-300 tracking-wide">{message}</p>
    </div>
  );
}

export function MovieCardSkeleton() {
  return (
    <div className="rounded-2xl overflow-hidden bg-[#11141D] border border-white/5 animate-pulse">
      <div className="aspect-[2/3] bg-slate-800/70" />
      <div className="p-3.5 space-y-2">
        <div className="h-4 bg-slate-800 rounded w-3/4" />
        <div className="h-3 bg-slate-800/70 rounded w-1/2" />
      </div>
    </div>
  );
}

export function HeroSkeleton() {
  return (
    <div className="relative h-[78vh] min-h-[520px] w-full bg-[#11141D] animate-pulse overflow-hidden">
      <div className="absolute inset-0 bg-gradient-to-t from-[#08090D] via-[#08090D]/50 to-transparent" />
      <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-full flex flex-col justify-end pb-16 space-y-4">
        <div className="h-5 w-36 bg-slate-800 rounded-full" />
        <div className="h-12 w-2/3 max-w-lg bg-slate-800 rounded-xl" />
        <div className="h-4 w-full max-w-xl bg-slate-800/80 rounded" />
        <div className="h-4 w-4/5 max-w-md bg-slate-800/80 rounded" />
        <div className="flex gap-3 pt-2">
          <div className="h-12 w-36 bg-slate-700 rounded-xl" />
          <div className="h-12 w-36 bg-slate-800 rounded-xl" />
        </div>
      </div>
    </div>
  );
}
