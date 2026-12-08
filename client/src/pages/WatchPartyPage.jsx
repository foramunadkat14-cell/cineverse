import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { io } from 'socket.io-client';
import { motion, AnimatePresence } from 'framer-motion';
import toast from 'react-hot-toast';
import {
  Copy,
  Crown,
  Film,
  LogOut,
  MessageSquare,
  Plus,
  Radio,
  Send,
  Users,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { movieService } from '../services/movieService';
import { VideoPlayer } from '../components/player/VideoPlayer';
import { LoadingScreen } from '../components/common/LoadingScreen';
import { SOCKET_URL } from '../utils/formatters';

const REACTION_EMOJIS = ['🔥', '😂', '😮', '❤️', '👏', '🍿'];

export function WatchPartyPage() {
  const { roomCode: routeRoomCode } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user, token } = useAuth();

  // Lobby state
  const [movies, setMovies] = useState([]);
  const [selectedMovieId, setSelectedMovieId] = useState(searchParams.get('movie') || '');
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [lobbyLoading, setLobbyLoading] = useState(!routeRoomCode);
  const [creating, setCreating] = useState(false);

  // Active room state
  const [room, setRoom] = useState(null);
  const [participants, setParticipants] = useState([]);
  const [messages, setMessages] = useState([]);
  const [chatInput, setChatInput] = useState('');
  const [floatingReactions, setFloatingReactions] = useState([]);
  const [syncStatus, setSyncStatus] = useState('Connecting...');
  const [roomLoading, setRoomLoading] = useState(Boolean(routeRoomCode));

  const socketRef = useRef(null);
  const playerRef = useRef(null);
  const chatEndRef = useRef(null);

  const isHost =
    Boolean(room && user) &&
    (room.hostId?._id === user._id || room.hostId === user._id);

  // Load movie options for lobby
  useEffect(() => {
    if (routeRoomCode) return;
    setLobbyLoading(true);
    movieService
      .getMovies({ limit: 30 })
      .then((res) => {
        const list = res.data?.movies || [];
        setMovies(list);
        if (!selectedMovieId && list.length > 0) {
          setSelectedMovieId(list[0]._id);
        }
      })
      .catch(() => {})
      .finally(() => setLobbyLoading(false));
  }, [routeRoomCode, selectedMovieId]);

  const spawnFloatingEmoji = useCallback((emoji, senderName) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const left = 12 + Math.floor(Math.random() * 72);
    setFloatingReactions((prev) => [...prev.slice(-12), { id, emoji, senderName, left }]);
    setTimeout(() => {
      setFloatingReactions((prev) => prev.filter((item) => item.id !== id));
    }, 2200);
  }, []);

  // Drift correction helper for non-host participants
  const applyRemoteSync = useCallback(
    (payload, forceState = null) => {
      if (!playerRef.current) return;
      const elapsed =
        payload.playbackStatus === 'playing' && payload.serverTimestamp
          ? Math.max(0, (Date.now() - payload.serverTimestamp) / 1000)
          : 0;
      const expectedTime = (payload.currentTime || 0) + elapsed;
      const localTime = playerRef.current.getCurrentTime();
      const drift = localTime - expectedTime;

      if (forceState === 'play' || payload.playbackStatus === 'playing') {
        if (Math.abs(drift) > 1.5) {
          playerRef.current.syncSeek(expectedTime);
          playerRef.current.setPlaybackRate(1);
          setSyncStatus(`Resynced (${drift > 0 ? '-' : '+'}${Math.abs(drift).toFixed(1)}s)`);
        } else if (Math.abs(drift) > 0.4) {
          // Smooth minor drift adjustment via playbackRate
          playerRef.current.setPlaybackRate(drift < 0 ? 1.06 : 0.94);
          setSyncStatus(`Catching up (${Math.abs(drift).toFixed(1)}s drift)`);
        } else {
          playerRef.current.setPlaybackRate(1);
          setSyncStatus('In Sync');
        }
        if (playerRef.current.isPaused()) {
          playerRef.current.syncPlay(expectedTime);
        }
      } else if (forceState === 'pause' || payload.playbackStatus === 'paused') {
        playerRef.current.setPlaybackRate(1);
        playerRef.current.syncPause(expectedTime);
        setSyncStatus('Paused by Host');
      }
    },
    []
  );

  // Join room & connect Socket.IO when routeRoomCode is present
  useEffect(() => {
    if (!routeRoomCode || !token) return undefined;

    let active = true;
    const code = routeRoomCode.toUpperCase().trim();

    async function initRoom() {
      try {
        setRoomLoading(true);
        const data = await movieService.joinRoom(code);
        if (!active) return;
        setRoom(data.room);
        setParticipants(data.room.participants || []);
        setMessages(data.messages || []);
      } catch (err) {
        toast.error(err.friendlyMessage || 'Could not join Watch Party room');
        navigate('/watch-party', { replace: true });
      } finally {
        if (active) setRoomLoading(false);
      }
    }

    initRoom();

    const socket = io(SOCKET_URL, {
      auth: { token },
      withCredentials: true,
      reconnection: true,
      reconnectionAttempts: 10,
    });
    socketRef.current = socket;

    socket.on('connect', () => {
      setSyncStatus('Connected');
      socket.emit('room:join', { roomCode: code });
    });

    socket.on('disconnect', () => {
      setSyncStatus('Reconnecting...');
    });

    socket.on('room:state', (state) => {
      setParticipants(state.participants || []);
      applyRemoteSync(state);
    });

    socket.on('participant:joined', ({ participant, participants: list }) => {
      setParticipants(list || []);
      if (participant?.name) {
        toast(`${participant.name} joined the Watch Party`, { icon: '🍿' });
      }
    });

    socket.on('participant:left', ({ name, participants: list }) => {
      setParticipants(list || []);
      if (name) {
        toast(`${name} left the room`);
      }
    });

    socket.on('playback:play', (payload) => {
      if (!isHost) {
        applyRemoteSync({ ...payload, playbackStatus: 'playing' }, 'play');
      }
    });

    socket.on('playback:pause', (payload) => {
      if (!isHost) {
        applyRemoteSync({ ...payload, playbackStatus: 'paused' }, 'pause');
      }
    });

    socket.on('playback:seek', (payload) => {
      if (!isHost && playerRef.current) {
        playerRef.current.syncSeek(payload.currentTime);
        setSyncStatus('Seeked by Host');
      }
    });

    socket.on('playback:heartbeat', (payload) => {
      if (!isHost) {
        applyRemoteSync(payload);
      }
    });

    socket.on('chat:message', (msg) => {
      setMessages((prev) => [...prev, msg]);
    });

    socket.on('reaction:send', (reaction) => {
      spawnFloatingEmoji(reaction.emoji, reaction.senderName);
    });

    socket.on('party:error', ({ message }) => {
      if (message) toast.error(message);
    });

    return () => {
      active = false;
      socket.emit('room:leave', { roomCode: code });
      socket.disconnect();
      socketRef.current = null;
    };
  }, [routeRoomCode, token, navigate, applyRemoteSync, spawnFloatingEmoji, isHost]);

  // Host periodic playback heartbeat every 3s
  useEffect(() => {
    if (!routeRoomCode || !isHost) return undefined;
    const code = routeRoomCode.toUpperCase().trim();
    const timer = setInterval(() => {
      if (!socketRef.current || !playerRef.current) return;
      socketRef.current.emit('playback:heartbeat', {
        roomCode: code,
        currentTime: playerRef.current.getCurrentTime(),
        playbackStatus: playerRef.current.isPaused() ? 'paused' : 'playing',
      });
    }, 3000);
    return () => clearInterval(timer);
  }, [routeRoomCode, isHost]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const handleCreateRoom = async (e) => {
    e.preventDefault();
    if (!selectedMovieId) {
      toast.error('Please select a movie');
      return;
    }
    try {
      setCreating(true);
      const created = await movieService.createRoom(selectedMovieId, true);
      toast.success(`Room ${created.roomCode} ready!`);
      navigate(`/watch-party/${created.roomCode}`);
    } catch (err) {
      toast.error(err.friendlyMessage || 'Failed to create room');
    } finally {
      setCreating(false);
    }
  };

  const handleJoinByCode = (e) => {
    e.preventDefault();
    const code = joinCodeInput.trim().toUpperCase();
    if (!code) {
      toast.error('Enter a room code');
      return;
    }
    navigate(`/watch-party/${code}`);
  };

  const handleCopyInviteLink = async () => {
    const shareUrl = `${window.location.origin}/watch-party/${room.roomCode}`;
    await navigator.clipboard.writeText(shareUrl);
    toast.success('Invite link copied to clipboard!');
  };

  const handleSendChat = (e) => {
    e.preventDefault();
    const text = chatInput.trim();
    if (!text || !socketRef.current || !room) return;
    socketRef.current.emit('chat:message', {
      roomCode: room.roomCode,
      message: text,
    });
    setChatInput('');
  };

  const handleSendReaction = (emoji) => {
    if (!socketRef.current || !room) return;
    socketRef.current.emit('reaction:send', {
      roomCode: room.roomCode,
      emoji,
    });
  };

  // Lobby View
  if (!routeRoomCode) {
    if (lobbyLoading) return <LoadingScreen message="Loading Watch Party Lobby..." />;
    return (
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8"
      >
        <div className="text-center space-y-3">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-violet-500/15 border border-violet-500/30 text-violet-300 text-xs font-semibold">
            <Radio className="w-3.5 h-3.5" /> Socket.IO Real-Time Sync
          </span>
          <h1 className="text-3xl sm:text-5xl font-extrabold font-['Space_Grotesk']">
            CineVerse Watch Party
          </h1>
          <p className="text-sm sm:text-base text-slate-400 max-w-2xl mx-auto">
            Create a private screening room or enter an invite code to watch together in
            frame-accurate synchronization with live chat and emoji reactions.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Create Room */}
          <form onSubmit={handleCreateRoom} className="rounded-3xl glass-panel p-6 sm:p-7 space-y-5">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-xl cine-gradient-bg flex items-center justify-center">
                <Plus className="w-5 h-5 text-white" />
              </div>
              <div>
                <h2 className="text-lg font-bold font-['Space_Grotesk']">Host a Watch Party</h2>
                <p className="text-xs text-slate-400">You control play, pause, and seek</p>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-2">
                Choose Feature Film
              </label>
              <select
                value={selectedMovieId}
                onChange={(e) => setSelectedMovieId(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#11141D] border border-white/10 text-sm text-white focus:outline-none focus:border-violet-500"
              >
                {movies.map((m) => (
                  <option key={m._id} value={m._id}>
                    {m.title} ({m.releaseYear}) — {m.videoType.toUpperCase()}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="submit"
              disabled={creating || !movies.length}
              className="w-full py-3 rounded-xl font-semibold text-sm text-white cine-gradient-bg cine-glow hover:opacity-95 disabled:opacity-60 transition"
            >
              {creating ? 'Creating Room...' : 'Create Private Room'}
            </button>
          </form>

          {/* Join Room */}
          <form onSubmit={handleJoinByCode} className="rounded-3xl glass-panel p-6 sm:p-7 space-y-5">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-xl bg-sky-500/20 border border-sky-500/30 flex items-center justify-center">
                <Users className="w-5 h-5 text-sky-400" />
              </div>
              <div>
                <h2 className="text-lg font-bold font-['Space_Grotesk']">Join with Room Code</h2>
                <p className="text-xs text-slate-400">Enter a 6-character code from your host</p>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-2">Room Code</label>
              <input
                type="text"
                value={joinCodeInput}
                onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                placeholder="e.g. A7K9PX"
                maxLength={10}
                className="w-full px-3.5 py-2.5 rounded-xl bg-white/5 border border-white/10 text-sm text-white font-mono tracking-widest uppercase focus:outline-none focus:border-sky-500"
              />
            </div>

            <button
              type="submit"
              className="w-full py-3 rounded-xl font-semibold text-sm text-white bg-white/10 hover:bg-white/15 border border-white/15 transition"
            >
              Join Screening Room
            </button>
          </form>
        </div>
      </motion.div>
    );
  }

  if (roomLoading || !room) {
    return <LoadingScreen message="Entering Watch Party room..." />;
  }

  const movie = room.movieId;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5">
      {/* Room Header */}
      <div className="rounded-2xl glass-panel p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl cine-gradient-bg flex items-center justify-center shrink-0">
            <Film className="w-5 h-5 text-white" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg sm:text-xl font-bold font-['Space_Grotesk']">
                {movie?.title}
              </h1>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-mono font-bold bg-violet-500/20 text-violet-300 border border-violet-500/35">
                ROOM: {room.roomCode}
              </span>
              {isHost && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-500/20 text-amber-300 border border-amber-500/30">
                  <Crown className="w-3 h-3" /> You are Host
                </span>
              )}
            </div>
            <p className="text-xs text-slate-400">
              Sync Status: <span className="text-emerald-400 font-medium">{syncStatus}</span> •{' '}
              {participants.filter((p) => p.isOnline).length} watching now
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleCopyInviteLink}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-semibold transition"
          >
            <Copy className="w-3.5 h-3.5 text-sky-400" />
            Copy Invite Link
          </button>
          <button
            type="button"
            onClick={() => navigate('/watch-party')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30 text-xs font-semibold transition"
          >
            <LogOut className="w-3.5 h-3.5" />
            Leave
          </button>
        </div>
      </div>

      {/* Main Theater Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Video + Reactions */}
        <div className="lg:col-span-2 space-y-4">
          <div className="relative">
            <VideoPlayer
              ref={playerRef}
              movie={movie}
              readOnlyControls={!isHost}
              onHostPlay={(t) =>
                socketRef.current?.emit('playback:play', {
                  roomCode: room.roomCode,
                  currentTime: t,
                })
              }
              onHostPause={(t) =>
                socketRef.current?.emit('playback:pause', {
                  roomCode: room.roomCode,
                  currentTime: t,
                })
              }
              onHostSeek={(t) =>
                socketRef.current?.emit('playback:seek', {
                  roomCode: room.roomCode,
                  currentTime: t,
                })
              }
            />

            {/* Floating Emoji Reactions */}
            <div className="absolute inset-0 pointer-events-none overflow-hidden rounded-2xl">
              <AnimatePresence>
                {floatingReactions.map((r) => (
                  <motion.div
                    key={r.id}
                    initial={{ opacity: 0, y: 20, scale: 0.7 }}
                    animate={{ opacity: 1, y: -180, scale: 1.2 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 2.1, ease: 'easeOut' }}
                    style={{ left: `${r.left}%` }}
                    className="absolute bottom-16 flex flex-col items-center"
                  >
                    <span className="text-3xl drop-shadow-lg">{r.emoji}</span>
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-black/70 text-slate-200">
                      {r.senderName}
                    </span>
                  </motion.div>
                ))}
              </AnimatePresence>
            </div>
          </div>

          {/* Reaction Bar */}
          <div className="rounded-2xl glass-panel px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs text-slate-400">
              {isHost
                ? 'Host Controls Active — Play, pause, or seek syncs everyone in real time.'
                : 'Synced to Host — Volume, quality, subtitles & fullscreen remain personal.'}
            </span>
            <div className="flex items-center gap-1.5">
              {REACTION_EMOJIS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => handleSendReaction(emoji)}
                  className="w-9 h-9 rounded-xl bg-white/5 hover:bg-white/15 border border-white/10 text-lg hover:scale-110 transition"
                  aria-label={`Send reaction ${emoji}`}
                >
                  {emoji}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Participants + Live Chat */}
        <div className="rounded-2xl glass-panel flex flex-col h-[540px] overflow-hidden">
          {/* Participants strip */}
          <div className="p-4 border-b border-white/10 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-sky-400" />
                Participants ({participants.filter((p) => p.isOnline).length})
              </span>
            </div>
            <div className="flex flex-wrap gap-2 max-h-24 overflow-y-auto">
              {participants.map((p) => {
                const pId = p.userId?._id || p.userId;
                const hostId = room.hostId?._id || room.hostId;
                const pIsHost = String(pId) === String(hostId);
                return (
                  <span
                    key={String(pId)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs border ${
                      p.isOnline
                        ? 'bg-white/5 border-white/15 text-slate-200'
                        : 'bg-white/[0.02] border-white/5 text-slate-500'
                    }`}
                  >
                    <span
                      className={`w-2 h-2 rounded-full ${
                        p.isOnline ? 'bg-emerald-400' : 'bg-slate-600'
                      }`}
                    />
                    {p.name}
                    {pIsHost && <Crown className="w-3 h-3 text-amber-400" />}
                  </span>
                );
              })}
            </div>
          </div>

          {/* Chat messages */}
          <div className="flex-1 p-4 overflow-y-auto space-y-3">
            <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
              <MessageSquare className="w-3.5 h-3.5 text-violet-400" /> Live Chat
            </div>

            {messages.filter((m) => m.messageType !== 'reaction').length === 0 && (
              <p className="text-xs text-slate-500 text-center py-8">
                Say hello to start the conversation!
              </p>
            )}

            {messages
              .filter((m) => m.messageType !== 'reaction')
              .map((msg) => {
                const mine = String(msg.senderId) === String(user?._id);
                return (
                  <div
                    key={msg._id}
                    className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}
                  >
                    <span className="text-[11px] text-slate-400 mb-0.5 px-1">
                      {msg.senderName}
                    </span>
                    <div
                      className={`max-w-[85%] px-3.5 py-2 rounded-2xl text-sm ${
                        mine
                          ? 'cine-gradient-bg text-white rounded-br-sm'
                          : 'bg-white/10 text-slate-100 rounded-bl-sm'
                      }`}
                    >
                      {msg.message}
                    </div>
                  </div>
                );
              })}
            <div ref={chatEndRef} />
          </div>

          {/* Chat input */}
          <form onSubmit={handleSendChat} className="p-3 border-t border-white/10 flex gap-2">
            <input
              type="text"
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              placeholder="Send a message..."
              maxLength={500}
              className="flex-1 px-3.5 py-2 rounded-xl bg-white/5 border border-white/10 text-sm text-white focus:outline-none focus:border-violet-500"
            />
            <button
              type="submit"
              className="p-2.5 rounded-xl cine-gradient-bg text-white hover:opacity-95 transition"
              aria-label="Send message"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
