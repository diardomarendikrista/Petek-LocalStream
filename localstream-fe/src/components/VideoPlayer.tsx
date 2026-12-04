import { useCallback, useEffect, useRef, useState } from "react";
import {
  X,
  Play,
  Pause,
  Repeat,
  Repeat1,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
  Maximize,
  Rewind,
  FastForward,
} from "lucide-react";

export interface PlayerVideo {
  id: string;
  name: string;
}

type LoopMode = "off" | "one" | "all";

interface Props {
  playlist: PlayerVideo[];
  index: number;
  onIndexChange: (i: number) => void;
  onClose: () => void;
}

const SEEK_SECONDS_PER_PX = 0.15; // swipe horizontal: 1px = 0.15s
const VOLUME_PER_PX = 1 / 250; // swipe vertical: 250px = 100%
const DIRECTION_LOCK_PX = 12;

function fmt(t: number) {
  if (!isFinite(t) || t < 0) t = 0;
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const s = Math.floor(t % 60);
  const mm = h > 0 ? String(m).padStart(2, "0") : String(m);
  return `${h > 0 ? h + ":" : ""}${mm}:${String(s).padStart(2, "0")}`;
}

export default function VideoPlayer({
  playlist,
  index,
  onIndexChange,
  onClose,
}: Props) {
  const video = playlist[index];
  const containerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const hideTimer = useRef<number | undefined>(undefined);
  const toastTimer = useRef<number | undefined>(undefined);

  const [playing, setPlaying] = useState(false);
  const [current, setCurrent] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(() => {
    const n = parseFloat(localStorage.getItem("ls-volume") ?? "1");
    return isNaN(n) ? 1 : Math.max(0, Math.min(1, n));
  });
  const [muted, setMuted] = useState(
    () => localStorage.getItem("ls-muted") === "1",
  );
  const [loop, setLoop] = useState<LoopMode>(() => {
    const l = localStorage.getItem("ls-loop");
    return l === "one" || l === "all" ? l : "off";
  });
  const [showControls, setShowControls] = useState(true);
  const [toast, setToast] = useState<string | null>(null);
  const [seeking, setSeeking] = useState<number | null>(null);
  const controlsRef = useRef(true);
  controlsRef.current = showControls;

  // gesture state
  const gesture = useRef<{
    startX: number;
    startY: number;
    startTime: number;
    startVolume: number;
    mode: "none" | "seek" | "volume";
    side: "left" | "right";
    moved: boolean;
    seekTarget: number;
  } | null>(null);
  const lastTap = useRef<{ t: number; x: number }>({ t: 0, x: 0 });

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 700);
  }, []);

  const poke = useCallback(() => {
    setShowControls(true);
    window.clearTimeout(hideTimer.current);
    hideTimer.current = window.setTimeout(() => {
      if (videoRef.current && !videoRef.current.paused) setShowControls(false);
    }, 3000);
  }, []);

  const togglePlay = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) v.play().catch(() => {});
    else v.pause();
  }, []);

  const seekBy = useCallback(
    (delta: number) => {
      const v = videoRef.current;
      if (!v) return;
      v.currentTime = Math.max(0, Math.min(v.duration || 0, v.currentTime + delta));
      showToast(`${delta > 0 ? "+" : ""}${delta}s`);
    },
    [showToast],
  );

  const goNext = useCallback(() => {
    if (index < playlist.length - 1) onIndexChange(index + 1);
    else if (loop === "all") onIndexChange(0);
  }, [index, playlist.length, loop, onIndexChange]);

  const goPrev = useCallback(() => {
    const v = videoRef.current;
    if (v && v.currentTime > 3) v.currentTime = 0;
    else if (index > 0) onIndexChange(index - 1);
    else if (loop === "all") onIndexChange(playlist.length - 1);
  }, [index, playlist.length, loop, onIndexChange]);

  const cycleLoop = () => {
    const next: LoopMode = loop === "off" ? "one" : loop === "one" ? "all" : "off";
    setLoop(next);
    localStorage.setItem("ls-loop", next);
    showToast(
      next === "off" ? "Loop off" : next === "one" ? "Loop: this video" : "Loop: playlist",
    );
  };

  const toggleFullscreen = () => {
    const el = containerRef.current;
    if (!el) return;
    if (document.fullscreenElement) document.exitFullscreen();
    else el.requestFullscreen?.().catch(() => {});
  };

  const requestClose = useCallback(() => {
    if (history.state?.lsPlayer) history.back(); // popstate -> onClose
    else onClose();
  }, [onClose]);

  // reset on video change
  useEffect(() => {
    setCurrent(0);
    setDuration(0);
    setSeeking(null);
    const v = videoRef.current;
    if (v) v.play().catch(() => {});
  }, [video?.id]);

  // keyboard
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const v = videoRef.current;
      if (!v) return;
      switch (e.key) {
        case " ":
        case "k":
          e.preventDefault();
          togglePlay();
          break;
        case "ArrowRight":
          seekBy(10);
          break;
        case "ArrowLeft":
          seekBy(-10);
          break;
        case "ArrowUp":
          e.preventDefault();
          v.volume = Math.min(1, v.volume + 0.05);
          showToast(`Volume ${Math.round(v.volume * 100)}%`);
          break;
        case "ArrowDown":
          e.preventDefault();
          v.volume = Math.max(0, v.volume - 0.05);
          showToast(`Volume ${Math.round(v.volume * 100)}%`);
          break;
        case "f":
          toggleFullscreen();
          break;
        case "m":
          v.muted = !v.muted;
          break;
        case "l":
          cycleLoop();
          break;
        case "Escape":
          if (!document.fullscreenElement) requestClose();
          break;
      }
      poke();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loop, togglePlay, seekBy, poke, requestClose]);

  // Back button / swipe-back closes the player instead of leaving the page
  useEffect(() => {
    if (!history.state?.lsPlayer) history.pushState({ lsPlayer: true }, "");
    const onPop = () => onClose();
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // lock body scroll while open
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
      window.clearTimeout(hideTimer.current);
      window.clearTimeout(toastTimer.current);
    };
  }, []);

  const onEnded = () => {
    if (loop === "one") {
      const v = videoRef.current;
      if (v) {
        v.currentTime = 0;
        v.play().catch(() => {});
      }
    } else if (index < playlist.length - 1) onIndexChange(index + 1);
    else if (loop === "all") {
      if (playlist.length === 1) {
        const v = videoRef.current;
        if (v) {
          v.currentTime = 0;
          v.play().catch(() => {});
        }
      } else onIndexChange(0);
    }
  };

  // ---- gestures on the touch surface ----
  const onPointerDown = (e: React.PointerEvent) => {
    const v = videoRef.current;
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    if (!v) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    gesture.current = {
      startX: e.clientX,
      startY: e.clientY,
      startTime: v.currentTime,
      startVolume: v.volume,
      mode: "none",
      side: e.clientX - rect.left > rect.width / 2 ? "right" : "left",
      moved: false,
      seekTarget: v.currentTime,
    };
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const g = gesture.current;
    const v = videoRef.current;
    if (!g || !v) return;
    const dx = e.clientX - g.startX;
    const dy = e.clientY - g.startY;

    if (g.mode === "none") {
      if (Math.abs(dx) < DIRECTION_LOCK_PX && Math.abs(dy) < DIRECTION_LOCK_PX)
        return;
      g.moved = true;
      // horizontal swipe => seek, vertical swipe => volume (right half) / nothing special on left
      g.mode = Math.abs(dx) > Math.abs(dy) ? "seek" : "volume";
    }

    if (g.mode === "seek") {
      const target = Math.max(
        0,
        Math.min(v.duration || 0, g.startTime + dx * SEEK_SECONDS_PER_PX),
      );
      g.seekTarget = target;
      setSeeking(target);
      const diff = target - g.startTime;
      showToast(`${diff >= 0 ? "+" : "-"}${fmt(Math.abs(diff))}  (${fmt(target)})`);
    } else if (g.mode === "volume") {
      const nv = Math.max(0, Math.min(1, g.startVolume - dy * VOLUME_PER_PX));
      v.volume = nv;
      v.muted = false;
      showToast(`Volume ${Math.round(nv * 100)}%`);
    }
  };

  const onPointerUp = (e: React.PointerEvent) => {
    const g = gesture.current;
    const v = videoRef.current;
    gesture.current = null;
    if (!g || !v) return;

    if (g.mode === "seek") {
      v.currentTime = g.seekTarget;
      setSeeking(null);
      poke();
      return;
    }
    if (g.moved) {
      poke();
      return;
    }

    // tap
    const now = Date.now();
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const x = e.clientX - rect.left;
    if (now - lastTap.current.t < 300 && Math.abs(x - lastTap.current.x) < 80) {
      // double tap: left third = -10s, right third = +10s, middle = play/pause
      lastTap.current = { t: 0, x: 0 };
      if (x < rect.width / 3) seekBy(-10);
      else if (x > (rect.width * 2) / 3) seekBy(10);
      else togglePlay();
      poke();
    } else {
      lastTap.current = { t: now, x };
      if (!controlsRef.current) {
        // hidden -> show instantly
        poke();
      } else {
        // visible -> hide, but wait to rule out a double-tap
        window.setTimeout(() => {
          if (lastTap.current.t === now) {
            lastTap.current = { t: 0, x: 0 };
            window.clearTimeout(hideTimer.current);
            setShowControls(false);
          }
        }, 300);
      }
    }
  };

  if (!video) return null;
  const shown = seeking ?? current;
  const pct = duration ? (shown / duration) * 100 : 0;

  return (
    <div
      ref={containerRef}
      className="fixed inset-0 z-50 bg-black select-none flex items-center justify-center"
      onPointerMove={(e) => {
        // real mouse only: touch taps emit emulated mouse events that re-show controls
        if (e.pointerType === "mouse") poke();
      }}
    >
      <video
        ref={videoRef}
        key={video.id}
        src={`/stream/${video.id}`}
        className="w-full h-full object-contain"
        autoPlay
        playsInline
        onPlay={() => {
          setPlaying(true);
          poke();
        }}
        onPause={() => {
          setPlaying(false);
          setShowControls(true);
        }}
        onTimeUpdate={(e) => setCurrent(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => setDuration(e.currentTarget.duration)}
        onLoadStart={(e) => {
          // restore saved volume on every (re)mount
          e.currentTarget.volume = volume;
          e.currentTarget.muted = muted;
        }}
        onVolumeChange={(e) => {
          setVolume(e.currentTarget.volume);
          setMuted(e.currentTarget.muted);
          localStorage.setItem("ls-volume", String(e.currentTarget.volume));
          localStorage.setItem("ls-muted", e.currentTarget.muted ? "1" : "0");
        }}
        onEnded={onEnded}
      />

      {/* gesture surface */}
      <div
        className="absolute inset-0 touch-none"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={() => {
          gesture.current = null;
          setSeeking(null);
        }}
      />

      {/* toast */}
      {toast && (
        <div className="pointer-events-none absolute top-1/3 left-1/2 -translate-x-1/2 rounded-xl bg-black/70 px-5 py-3 text-lg font-semibold text-white backdrop-blur">
          {toast}
        </div>
      )}

      {/* top bar */}
      <div
        onPointerDown={poke}
        className={`absolute top-0 inset-x-0 flex items-center gap-3 bg-gradient-to-b from-black/80 to-transparent px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-8 transition-opacity ${showControls ? "opacity-100" : "pointer-events-none opacity-0"}`}
      >
        <button
          onClick={requestClose}
          aria-label="Close player"
          className="flex h-11 w-11 items-center justify-center rounded-full bg-white/10 active:bg-white/25"
        >
          <X size={22} />
        </button>
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-medium text-white">{video.name}</div>
          {playlist.length > 1 && (
            <div className="text-xs text-gray-300">
              {index + 1} / {playlist.length}
            </div>
          )}
        </div>
      </div>

      {/* bottom controls */}
      <div
        onPointerDown={poke}
        className={`absolute bottom-0 inset-x-0 bg-gradient-to-t from-black/85 to-transparent px-3 pt-10 pb-[max(0.75rem,env(safe-area-inset-bottom))] transition-opacity ${showControls ? "opacity-100" : "pointer-events-none opacity-0"}`}
      >
        {/* seek bar */}
        <div className="flex items-center gap-3 text-xs text-gray-200">
          <span className="w-12 text-right tabular-nums">{fmt(shown)}</span>
          <input
            type="range"
            min={0}
            max={duration || 0}
            step={0.1}
            value={shown}
            onChange={(e) => {
              const t = parseFloat(e.target.value);
              setSeeking(t);
              if (videoRef.current) videoRef.current.currentTime = t;
            }}
            onPointerUp={() => setSeeking(null)}
            onPointerDown={poke}
            aria-label="Seek"
            className="h-8 flex-1 cursor-pointer accent-blue-500"
            style={{
              background: `linear-gradient(to right, #3b82f6 ${pct}%, rgba(255,255,255,.25) ${pct}%)`,
              height: 4,
              borderRadius: 2,
              appearance: "none",
              WebkitAppearance: "none",
            }}
          />
          <span className="w-12 tabular-nums">{fmt(duration)}</span>
        </div>

        <div className="mt-2 flex items-center justify-between">
          <div className="flex items-center gap-1">
            <button
              onClick={cycleLoop}
              aria-label="Loop mode"
              className={`flex h-11 w-11 items-center justify-center rounded-full active:bg-white/25 ${loop !== "off" ? "text-blue-400" : "text-white"}`}
            >
              {loop === "one" ? <Repeat1 size={22} /> : <Repeat size={22} />}
            </button>
            <button
              onClick={() => {
                const v = videoRef.current;
                if (v) v.muted = !v.muted;
              }}
              aria-label="Mute"
              className="hidden h-11 w-11 items-center justify-center rounded-full active:bg-white/25 sm:flex"
            >
              {muted || volume === 0 ? <VolumeX size={22} /> : <Volume2 size={22} />}
            </button>
          </div>

          <div className="flex items-center gap-1">
            <button
              onClick={goPrev}
              aria-label="Previous"
              className="flex h-11 w-11 items-center justify-center rounded-full active:bg-white/25"
            >
              <SkipBack size={22} />
            </button>
            <button
              onClick={() => seekBy(-10)}
              aria-label="Rewind 10 seconds"
              className="flex h-11 w-11 items-center justify-center rounded-full active:bg-white/25"
            >
              <Rewind size={22} />
            </button>
            <button
              onClick={togglePlay}
              aria-label={playing ? "Pause" : "Play"}
              className="flex h-14 w-14 items-center justify-center rounded-full bg-white text-black active:scale-95"
            >
              {playing ? <Pause size={26} /> : <Play size={26} className="ml-0.5" />}
            </button>
            <button
              onClick={() => seekBy(10)}
              aria-label="Forward 10 seconds"
              className="flex h-11 w-11 items-center justify-center rounded-full active:bg-white/25"
            >
              <FastForward size={22} />
            </button>
            <button
              onClick={goNext}
              aria-label="Next"
              className="flex h-11 w-11 items-center justify-center rounded-full active:bg-white/25"
            >
              <SkipForward size={22} />
            </button>
          </div>

          <button
            onClick={toggleFullscreen}
            aria-label="Fullscreen"
            className="flex h-11 w-11 items-center justify-center rounded-full active:bg-white/25"
          >
            <Maximize size={22} />
          </button>
        </div>
      </div>
    </div>
  );
}
