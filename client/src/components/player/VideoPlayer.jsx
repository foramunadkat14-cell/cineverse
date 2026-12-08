import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import Hls from 'hls.js';
import {
  AlertTriangle,
  Captions,
  Loader2,
  Maximize,
  Minimize,
  Pause,
  PictureInPicture2,
  Play,
  RotateCcw,
  Settings,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  buildHlsUrl,
  buildStreamUrl,
  formatTimecode,
  resolveAssetUrl,
} from '../../utils/formatters';

const PLAYBACK_SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2];

export const VideoPlayer = forwardRef(function VideoPlayer(
  {
    movie,
    initialTime = 0,
    onProgressUpdate = null,
    readOnlyControls = false,
    onHostPlay = null,
    onHostPause = null,
    onHostSeek = null,
    onEnded = null,
  },
  ref
) {
  const { token } = useAuth();
  const containerRef = useRef(null);
  const videoRef = useRef(null);
  const hlsRef = useRef(null);
  const progressBarRef = useRef(null);
  const timeDisplayRef = useRef(null);
  const lastSavedAtRef = useRef(0);
  const hideControlsTimerRef = useRef(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [isBuffering, setIsBuffering] = useState(true);
  const [duration, setDuration] = useState(movie?.duration || 0);
  const [volume, setVolume] = useState(0.9);
  const [isMuted, setIsMuted] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState(1);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [subtitlesEnabled, setSubtitlesEnabled] = useState(false);
  const [qualities, setQualities] = useState([]);
  const [selectedQuality, setSelectedQuality] = useState(-1); // -1 = Auto
  const [activeQualityLabel, setActiveQualityLabel] = useState('Auto');
  const [showSettingsMenu, setShowSettingsMenu] = useState(false);
  const [playerError, setPlayerError] = useState('');
  const [sourceMode, setSourceMode] = useState(movie?.videoType === 'hls' ? 'hls' : 'mp4');

  const pipSupported = typeof document !== 'undefined' && document.pictureInPictureEnabled;

  // Expose imperative methods for Watch Party synchronization
  useImperativeHandle(ref, () => ({
    getCurrentTime: () => videoRef.current?.currentTime || 0,
    isPaused: () => (videoRef.current ? videoRef.current.paused : true),
    syncPlay: async (targetTime) => {
      const video = videoRef.current;
      if (!video) return;
      if (typeof targetTime === 'number' && Math.abs(video.currentTime - targetTime) > 1.5) {
        video.currentTime = targetTime;
      }
      try {
        await video.play();
      } catch {
        // Autoplay restriction fallback: mute and retry
        video.muted = true;
        setIsMuted(true);
        await video.play().catch(() => {});
      }
    },
    syncPause: (targetTime) => {
      const video = videoRef.current;
      if (!video) return;
      video.pause();
      if (typeof targetTime === 'number' && Math.abs(video.currentTime - targetTime) > 0.5) {
        video.currentTime = targetTime;
      }
    },
    syncSeek: (targetTime) => {
      const video = videoRef.current;
      if (!video || typeof targetTime !== 'number') return;
      video.currentTime = Math.max(0, targetTime);
    },
    setPlaybackRate: (rate) => {
      const video = videoRef.current;
      if (!video) return;
      video.playbackRate = rate;
    },
  }));

  const saveProgressIfNeeded = useCallback(
    (force = false) => {
      const video = videoRef.current;
      if (!video || !onProgressUpdate) return;
      const now = Date.now();
      if (!force && now - lastSavedAtRef.current < 15000) {
        return;
      }
      lastSavedAtRef.current = now;
      onProgressUpdate({
        currentTime: video.currentTime || 0,
        duration: video.duration || movie?.duration || 1,
      });
    },
    [onProgressUpdate, movie?.duration]
  );

  // Initialize HLS or MP4 byte-range source
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !movie) return undefined;

    setPlayerError('');
    setIsBuffering(true);
    setQualities([]);
    setSelectedQuality(-1);

    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }

    const useHls =
      (movie.videoType === 'hls' || movie.videoType === 'live') &&
      (movie.hlsManifestUrl || movie.transcodingStatus === 'ready');

    const mp4Url = buildStreamUrl(movie._id, token);
    const hlsUrl = buildHlsUrl(movie, token);

    if (useHls && Hls.isSupported()) {
      setSourceMode('hls');
      const hls = new Hls({
        enableWorker: true,
        lowLatencyMode: movie.videoType === 'live',
        backBufferLength: 30,
        maxBufferLength: 30,
        fragLoadingMaxRetry: 4,
        manifestLoadingMaxRetry: 3,
      });
      hlsRef.current = hls;

      hls.loadSource(hlsUrl);
      hls.attachMedia(video);

      hls.on(Hls.Events.MANIFEST_PARSED, (_event, data) => {
        const levels = (data.levels || []).map((lvl, idx) => ({
          index: idx,
          height: lvl.height || 0,
          label: lvl.height ? `${lvl.height}p` : `Level ${idx + 1}`,
          bitrate: lvl.bitrate,
        }));
        setQualities(levels);
        setActiveQualityLabel('Auto');
        setIsBuffering(false);
      });

      hls.on(Hls.Events.LEVEL_SWITCHED, (_event, data) => {
        const lvl = hls.levels?.[data.level];
        if (hls.autoLevelEnabled && lvl?.height) {
          setActiveQualityLabel(`Auto (${lvl.height}p)`);
        }
      });

      hls.on(Hls.Events.ERROR, (_event, data) => {
        if (!data.fatal) return;
        if (data.type === Hls.ErrorTypes.NETWORK_ERROR) {
          hls.startLoad();
        } else if (data.type === Hls.ErrorTypes.MEDIA_ERROR) {
          hls.recoverMediaError();
        } else {
          // Fallback to MP4 byte-range stream if available
          if (movie.videoStorageKey) {
            hls.destroy();
            hlsRef.current = null;
            setSourceMode('mp4');
            video.src = mp4Url;
          } else {
            setPlayerError('HLS stream encountered a fatal playback error.');
            setIsBuffering(false);
          }
        }
      });
    } else if (useHls && video.canPlayType('application/vnd.apple.mpegurl')) {
      setSourceMode('hls');
      video.src = hlsUrl;
    } else {
      setSourceMode('mp4');
      video.src = mp4Url;
    }

    return () => {
      saveProgressIfNeeded(true);
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
      video.removeAttribute('src');
      video.load();
    };
  }, [movie, token, saveProgressIfNeeded]);

  // Attach HTML5 video event listeners without causing per-frame React re-renders
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return undefined;

    const handleLoadedMetadata = () => {
      setDuration(video.duration || movie?.duration || 0);
      setIsBuffering(false);
      if (initialTime > 0 && initialTime < (video.duration || Infinity) - 2) {
        video.currentTime = initialTime;
      }
    };

    const handleTimeUpdate = () => {
      const cur = video.currentTime || 0;
      const dur = video.duration || movie?.duration || 1;
      if (progressBarRef.current) {
        progressBarRef.current.style.width = `${Math.min(100, (cur / dur) * 100)}%`;
      }
      if (timeDisplayRef.current) {
        timeDisplayRef.current.textContent = `${formatTimecode(cur)} / ${formatTimecode(dur)}`;
      }
      saveProgressIfNeeded(false);
    };

    const handlePlay = () => {
      setIsPlaying(true);
      setIsBuffering(false);
    };
    const handlePause = () => {
      setIsPlaying(false);
      saveProgressIfNeeded(true);
    };
    const handleWaiting = () => setIsBuffering(true);
    const handleCanPlay = () => setIsBuffering(false);
    const handleError = () => {
      setIsBuffering(false);
      setPlayerError('Unable to decode or fetch this video stream. Try retrying.');
    };
    const handleVideoEnded = () => {
      setIsPlaying(false);
      saveProgressIfNeeded(true);
      if (onEnded) onEnded();
    };

    video.addEventListener('loadedmetadata', handleLoadedMetadata);
    video.addEventListener('timeupdate', handleTimeUpdate);
    video.addEventListener('play', handlePlay);
    video.addEventListener('pause', handlePause);
    video.addEventListener('waiting', handleWaiting);
    video.addEventListener('canplay', handleCanPlay);
    video.addEventListener('error', handleError);
    video.addEventListener('ended', handleVideoEnded);

    return () => {
      video.removeEventListener('loadedmetadata', handleLoadedMetadata);
      video.removeEventListener('timeupdate', handleTimeUpdate);
      video.removeEventListener('play', handlePlay);
      video.removeEventListener('pause', handlePause);
      video.removeEventListener('waiting', handleWaiting);
      video.removeEventListener('canplay', handleCanPlay);
      video.removeEventListener('error', handleError);
      video.removeEventListener('ended', handleVideoEnded);
    };
  }, [initialTime, movie?.duration, onEnded, saveProgressIfNeeded]);

  // Toggle subtitles track mode cleanly
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !video.textTracks) return;
    for (let i = 0; i < video.textTracks.length; i += 1) {
      video.textTracks[i].mode = subtitlesEnabled ? 'showing' : 'hidden';
    }
  }, [subtitlesEnabled]);

  useEffect(() => {
    const onFullscreenChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', onFullscreenChange);
  }, []);

  const togglePlay = useCallback(async () => {
    const video = videoRef.current;
    if (!video || readOnlyControls) return;
    if (video.paused) {
      await video.play().catch(() => {});
      if (onHostPlay) onHostPlay(video.currentTime);
    } else {
      video.pause();
      if (onHostPause) onHostPause(video.currentTime);
    }
  }, [onHostPause, onHostPlay, readOnlyControls]);

  const toggleMute = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    const next = !video.muted;
    video.muted = next;
    setIsMuted(next);
  }, []);

  const toggleFullscreen = useCallback(() => {
    const container = containerRef.current;
    if (!container) return;
    if (!document.fullscreenElement) {
      container.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  }, []);

  const togglePiP = useCallback(async () => {
    const video = videoRef.current;
    if (!video || !pipSupported) return;
    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
      } else {
        await video.requestPictureInPicture();
      }
    } catch {
      // ignore PiP rejection
    }
  }, [pipSupported]);

  const seekToRatio = useCallback(
    (e) => {
      if (readOnlyControls) return;
      const video = videoRef.current;
      if (!video) return;
      const rect = e.currentTarget.getBoundingClientRect();
      const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
      const target = ratio * (video.duration || duration || 1);
      video.currentTime = target;
      if (onHostSeek) onHostSeek(target);
    },
    [duration, onHostSeek, readOnlyControls]
  );

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e) => {
      const tag = document.activeElement?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;

      const video = videoRef.current;
      if (!video) return;

      switch (e.key.toLowerCase()) {
        case ' ':
        case 'k':
          e.preventDefault();
          togglePlay();
          break;
        case 'm':
          e.preventDefault();
          toggleMute();
          break;
        case 'f':
          e.preventDefault();
          toggleFullscreen();
          break;
        case 'arrowright':
          if (!readOnlyControls) {
            e.preventDefault();
            const target = Math.min(video.duration || duration, video.currentTime + 10);
            video.currentTime = target;
            if (onHostSeek) onHostSeek(target);
          }
          break;
        case 'arrowleft':
          if (!readOnlyControls) {
            e.preventDefault();
            const target = Math.max(0, video.currentTime - 10);
            video.currentTime = target;
            if (onHostSeek) onHostSeek(target);
          }
          break;
        case 'arrowup':
          e.preventDefault();
          video.volume = Math.min(1, video.volume + 0.1);
          video.muted = false;
          setVolume(video.volume);
          setIsMuted(false);
          break;
        case 'arrowdown':
          e.preventDefault();
          video.volume = Math.max(0, video.volume - 0.1);
          setVolume(video.volume);
          break;
        default:
          break;
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [duration, onHostSeek, readOnlyControls, toggleFullscreen, toggleMute, togglePlay]);

  const handleQualityChange = (levelIndex) => {
    setSelectedQuality(levelIndex);
    if (hlsRef.current) {
      hlsRef.current.currentLevel = levelIndex;
      if (levelIndex === -1) {
        setActiveQualityLabel('Auto');
      } else {
        const match = qualities.find((q) => q.index === levelIndex);
        setActiveQualityLabel(match?.label || 'Custom');
      }
    }
    setShowSettingsMenu(false);
  };

  const handleSpeedChange = (speed) => {
    if (videoRef.current) {
      videoRef.current.playbackRate = speed;
    }
    setPlaybackSpeed(speed);
    setShowSettingsMenu(false);
  };

  const handleMouseMove = () => {
    setControlsVisible(true);
    clearTimeout(hideControlsTimerRef.current);
    hideControlsTimerRef.current = setTimeout(() => {
      if (isPlaying) setControlsVisible(false);
    }, 3000);
  };

  const retryPlayback = () => {
    setPlayerError('');
    setIsBuffering(true);
    const video = videoRef.current;
    if (!video) return;
    if (hlsRef.current) {
      hlsRef.current.startLoad();
    } else {
      video.load();
    }
    video.play().catch(() => {});
  };

  return (
    <div
      ref={containerRef}
      onMouseMove={handleMouseMove}
      onMouseLeave={() => isPlaying && setControlsVisible(false)}
      className="relative w-full aspect-video bg-black rounded-2xl overflow-hidden border border-white/10 shadow-2xl group select-none"
    >
      <video
        ref={videoRef}
        onClick={togglePlay}
        poster={resolveAssetUrl(movie?.backdropUrl)}
        playsInline
        crossOrigin="anonymous"
        className="w-full h-full object-contain bg-black cursor-pointer"
      >
        {movie?.subtitles?.map((sub) => (
          <track
            key={sub.language}
            kind="subtitles"
            srcLang={sub.language}
            label={sub.label}
            src={resolveAssetUrl(sub.url)}
          />
        ))}
      </video>

      {/* Top info bar */}
      <div
        className={`absolute top-0 inset-x-0 p-4 bg-gradient-to-b from-black/80 to-transparent flex items-center justify-between transition-opacity duration-300 ${
          controlsVisible ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      >
        <div className="flex items-center gap-2.5">
          <span className="px-2.5 py-1 rounded-lg text-[11px] font-bold uppercase tracking-wider bg-white/10 backdrop-blur-md text-sky-300 border border-white/10">
            {sourceMode === 'hls' ? `HLS • ${activeQualityLabel}` : 'HTTP 206 Range'}
          </span>
          {readOnlyControls && (
            <span className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-violet-500/25 text-violet-200 border border-violet-500/40">
              Host Controlled
            </span>
          )}
        </div>
      </div>

      {/* Buffering spinner */}
      {isBuffering && !playerError && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/40 pointer-events-none">
          <Loader2 className="w-12 h-12 text-violet-400 animate-spin" />
        </div>
      )}

      {/* Error overlay */}
      {playerError && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/85 p-6 text-center gap-3 z-20">
          <AlertTriangle className="w-10 h-10 text-amber-400" />
          <p className="text-sm text-slate-200 max-w-md">{playerError}</p>
          <button
            type="button"
            onClick={retryPlayback}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl cine-gradient-bg text-sm font-semibold"
          >
            <RotateCcw className="w-4 h-4" />
            Retry Stream
          </button>
        </div>
      )}

      {/* Bottom Controls */}
      <div
        className={`absolute bottom-0 inset-x-0 p-4 pt-10 bg-gradient-to-t from-black/95 via-black/70 to-transparent transition-opacity duration-300 ${
          controlsVisible || !isPlaying ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      >
        {/* Seek Bar */}
        <div
          onClick={seekToRatio}
          className={`w-full h-2 rounded-full bg-white/20 mb-4 overflow-hidden group/seek ${
            readOnlyControls ? 'cursor-not-allowed' : 'cursor-pointer hover:h-2.5'
          } transition-all`}
        >
          <div
            ref={progressBarRef}
            className="h-full bg-gradient-to-r from-violet-500 to-sky-400 rounded-full"
            style={{ width: '0%' }}
          />
        </div>

        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={togglePlay}
              disabled={readOnlyControls}
              className="p-2 rounded-xl bg-white/10 hover:bg-white/20 disabled:opacity-40 transition"
              aria-label={isPlaying ? 'Pause' : 'Play'}
            >
              {isPlaying ? (
                <Pause className="w-5 h-5 text-white" />
              ) : (
                <Play className="w-5 h-5 text-white fill-white" />
              )}
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={toggleMute}
                className="p-2 rounded-xl hover:bg-white/10 transition text-slate-200"
                aria-label={isMuted ? 'Unmute' : 'Mute'}
              >
                {isMuted || volume === 0 ? (
                  <VolumeX className="w-5 h-5" />
                ) : (
                  <Volume2 className="w-5 h-5" />
                )}
              </button>
              <input
                type="range"
                min="0"
                max="1"
                step="0.05"
                value={isMuted ? 0 : volume}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setVolume(val);
                  if (videoRef.current) {
                    videoRef.current.volume = val;
                    videoRef.current.muted = val === 0;
                  }
                  setIsMuted(val === 0);
                }}
                className="hidden sm:block w-20 accent-violet-500 cursor-pointer"
                aria-label="Volume"
              />
            </div>

            <span
              ref={timeDisplayRef}
              className="text-xs sm:text-sm font-mono text-slate-300 ml-1"
            >
              00:00 / {formatTimecode(duration)}
            </span>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 relative">
            {movie?.subtitles?.length > 0 && (
              <button
                type="button"
                onClick={() => setSubtitlesEnabled((s) => !s)}
                className={`p-2 rounded-xl transition ${
                  subtitlesEnabled
                    ? 'bg-violet-500/30 text-violet-200'
                    : 'hover:bg-white/10 text-slate-300'
                }`}
                aria-label="Toggle Subtitles"
                title="Subtitles"
              >
                <Captions className="w-5 h-5" />
              </button>
            )}

            <div className="relative">
              <button
                type="button"
                onClick={() => setShowSettingsMenu((s) => !s)}
                className="p-2 rounded-xl hover:bg-white/10 text-slate-200 transition flex items-center gap-1 text-xs font-medium"
                aria-label="Quality and Speed Settings"
              >
                <Settings className="w-5 h-5" />
                <span className="hidden md:inline">{playbackSpeed}x</span>
              </button>

              {showSettingsMenu && (
                <div className="absolute bottom-full right-0 mb-2 w-52 rounded-2xl glass-panel shadow-2xl p-3 space-y-3 z-30">
                  {qualities.length > 0 && (
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                        HLS Quality
                      </p>
                      <div className="grid grid-cols-2 gap-1">
                        <button
                          type="button"
                          onClick={() => handleQualityChange(-1)}
                          className={`px-2 py-1 rounded-lg text-xs text-left ${
                            selectedQuality === -1
                              ? 'bg-violet-600 text-white'
                              : 'bg-white/5 text-slate-300 hover:bg-white/10'
                          }`}
                        >
                          Auto
                        </button>
                        {qualities.map((q) => (
                          <button
                            key={q.index}
                            type="button"
                            onClick={() => handleQualityChange(q.index)}
                            className={`px-2 py-1 rounded-lg text-xs text-left ${
                              selectedQuality === q.index
                                ? 'bg-violet-600 text-white'
                                : 'bg-white/5 text-slate-300 hover:bg-white/10'
                            }`}
                          >
                            {q.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {!readOnlyControls && (
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                        Playback Speed
                      </p>
                      <div className="grid grid-cols-3 gap-1">
                        {PLAYBACK_SPEEDS.map((spd) => (
                          <button
                            key={spd}
                            type="button"
                            onClick={() => handleSpeedChange(spd)}
                            className={`px-2 py-1 rounded-lg text-xs ${
                              playbackSpeed === spd
                                ? 'bg-sky-600 text-white'
                                : 'bg-white/5 text-slate-300 hover:bg-white/10'
                            }`}
                          >
                            {spd}x
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {pipSupported && (
              <button
                type="button"
                onClick={togglePiP}
                className="p-2 rounded-xl hover:bg-white/10 text-slate-200 transition hidden sm:inline-flex"
                aria-label="Picture in Picture"
                title="Picture in Picture"
              >
                <PictureInPicture2 className="w-5 h-5" />
              </button>
            )}

            <button
              type="button"
              onClick={toggleFullscreen}
              className="p-2 rounded-xl hover:bg-white/10 text-slate-200 transition"
              aria-label={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
            >
              {isFullscreen ? (
                <Minimize className="w-5 h-5" />
              ) : (
                <Maximize className="w-5 h-5" />
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
});
