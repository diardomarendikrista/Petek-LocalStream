import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Folder,
  Film,
  ChevronRight,
  ArrowLeft,
  Search,
  X,
  Play,
  RefreshCw,
  LayoutGrid,
  List,
} from "lucide-react";
import VideoPlayer, { type PlayerVideo } from "../components/VideoPlayer";

interface VideoItem {
  id: string;
  name: string;
}
interface FolderItem {
  name: string;
  folders?: FolderItem[];
  videos?: VideoItem[];
}

function countVideos(f: FolderItem): number {
  return (
    (f.videos?.length ?? 0) +
    (f.folders?.reduce((n, s) => n + countVideos(s), 0) ?? 0)
  );
}

function flatten(f: FolderItem, out: VideoItem[] = []): VideoItem[] {
  f.videos?.forEach((v) => out.push(v));
  f.folders?.forEach((s) => flatten(s, out));
  return out;
}

const stripExt = (n: string) => n.replace(/\.[^.]+$/, "");

type ViewMode = "list" | "thumb";

// Lazy thumbnail: browser decodes frame at ~1s once card scrolls into view.
function Thumb({ id }: { id: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) {
          setVisible(true);
          io.disconnect();
        }
      },
      { rootMargin: "200px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <div ref={ref} className="relative h-full w-full bg-gray-900">
      {visible && (
        <video
          src={`/stream/${id}#t=1`}
          preload="metadata"
          muted
          playsInline
          tabIndex={-1}
          onLoadedData={() => setReady(true)}
          className={`h-full w-full object-cover transition-opacity ${ready ? "opacity-100" : "opacity-0"}`}
        />
      )}
      <span className="absolute inset-0 flex items-center justify-center">
        <span className="flex h-10 w-10 items-center justify-center rounded-full bg-black/55 text-white">
          <Play size={20} className="ml-0.5" />
        </span>
      </span>
    </div>
  );
}

function Videos({
  list,
  view,
  onOpen,
}: {
  list: VideoItem[];
  view: ViewMode;
  onOpen: (list: VideoItem[], id: string) => void;
}) {
  if (view === "thumb") {
    return (
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {list.map((v) => (
          <button
            key={v.id}
            onClick={() => onOpen(list, v.id)}
            className="overflow-hidden rounded-xl bg-gray-800 text-left active:opacity-80"
          >
            <div className="aspect-video w-full">
              <Thumb id={v.id} />
            </div>
            <div className="line-clamp-2 break-words px-2 py-2 text-xs font-medium leading-snug text-gray-100">
              {stripExt(v.name)}
            </div>
          </button>
        ))}
      </div>
    );
  }
  return (
    <div className="space-y-2">
      {list.map((v) => (
        <button
          key={v.id}
          onClick={() => onOpen(list, v.id)}
          className="flex w-full items-center gap-3 rounded-xl bg-gray-800 px-3 py-3 text-left transition-colors hover:bg-gray-700 active:bg-gray-700"
        >
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-blue-600/20 text-blue-400">
            <Play size={22} />
          </span>
          <span className="line-clamp-2 min-w-0 flex-1 break-words text-sm font-medium leading-snug text-gray-100">
            {stripExt(v.name)}
          </span>
        </button>
      ))}
    </div>
  );
}

export default function WebUI() {
  const {
    data: tree,
    isLoading,
    isError,
    refetch,
    isFetching,
  } = useQuery<FolderItem[]>({
    queryKey: ["tree"],
    queryFn: async () => {
      const res = await fetch("/api/tree");
      if (!res.ok) throw new Error("Failed to load");
      return res.json();
    },
  });

  // path of folder indexes from root
  const [path, setPath] = useState<number[]>([]);
  const [query, setQuery] = useState("");
  const [view, setView] = useState<ViewMode>(() =>
    localStorage.getItem("ls-view") === "thumb" ? "thumb" : "list",
  );
  const changeView = (m: ViewMode) => {
    setView(m);
    localStorage.setItem("ls-view", m);
  };
  const [player, setPlayer] = useState<{
    playlist: PlayerVideo[];
    index: number;
  } | null>(null);

  const root = tree?.[0];

  const crumbs = useMemo(() => {
    if (!root) return [];
    const list: FolderItem[] = [root];
    let cur = root;
    for (const i of path) {
      const next = cur.folders?.[i];
      if (!next) break;
      list.push(next);
      cur = next;
    }
    return list;
  }, [root, path]);

  const current = crumbs[crumbs.length - 1];

  const searchResults = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q || !root) return null;
    return flatten(root).filter((v) => v.name.toLowerCase().includes(q));
  }, [query, root]);

  const open = (list: VideoItem[], id: string) =>
    setPlayer({
      playlist: list,
      index: Math.max(
        0,
        list.findIndex((v) => v.id === id),
      ),
    });

  return (
    <div className="mx-auto flex min-h-full max-w-3xl flex-col">
      {/* sticky header */}
      <div className="sticky top-0 z-10 border-b border-gray-800 bg-gray-900/95 px-3 pb-3 pt-3 backdrop-blur">
        <div className="flex items-center gap-2">
          {path.length > 0 && !searchResults ? (
            <button
              onClick={() => setPath((p) => p.slice(0, -1))}
              aria-label="Back"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-gray-800 active:bg-gray-700"
            >
              <ArrowLeft size={20} />
            </button>
          ) : null}
          <div className="relative flex-1">
            <Search
              size={18}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
            />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search videos…"
              className="h-11 w-full rounded-full bg-gray-800 pl-10 pr-10 text-base text-white placeholder-gray-500 outline-none focus:ring-2 focus:ring-blue-500"
            />
            {query && (
              <button
                onClick={() => setQuery("")}
                aria-label="Clear search"
                className="absolute right-1 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center text-gray-400"
              >
                <X size={18} />
              </button>
            )}
          </div>
          <button
            onClick={() => changeView(view === "list" ? "thumb" : "list")}
            aria-label={view === "list" ? "Thumbnail view" : "List view"}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-gray-800 active:bg-gray-700"
          >
            {view === "list" ? <LayoutGrid size={18} /> : <List size={18} />}
          </button>
          <button
            onClick={() => refetch()}
            aria-label="Refresh"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-gray-800 active:bg-gray-700"
          >
            <RefreshCw size={18} className={isFetching ? "animate-spin" : ""} />
          </button>
        </div>

        {!searchResults && crumbs.length > 1 && (
          <nav className="mt-2 flex items-center gap-1 overflow-x-auto whitespace-nowrap text-sm text-gray-400">
            {crumbs.map((c, i) => (
              <span key={i} className="flex items-center gap-1">
                {i > 0 && <ChevronRight size={14} />}
                <button
                  onClick={() => setPath((p) => p.slice(0, i))}
                  className={`rounded px-1 py-1 ${i === crumbs.length - 1 ? "font-semibold text-white" : "hover:text-white"}`}
                >
                  {i === 0 ? "Home" : c.name}
                </button>
              </span>
            ))}
          </nav>
        )}
      </div>

      {/* content */}
      <div className="flex-1 space-y-2 px-3 py-3 pb-6">
        {isLoading && <p className="py-10 text-center text-gray-400">Loading…</p>}
        {isError && (
          <p className="py-10 text-center text-red-400">
            Could not load library. Tap refresh.
          </p>
        )}

        {searchResults ? (
          searchResults.length ? (
            <>
              <p className="px-1 text-xs text-gray-400">
                {searchResults.length} result{searchResults.length > 1 && "s"}
              </p>
              <Videos list={searchResults} view={view} onOpen={open} />
            </>
          ) : (
            <p className="py-10 text-center text-gray-400">No match.</p>
          )
        ) : current ? (
          <>
            {current.folders?.map((f, i) => (
              <button
                key={`f-${i}`}
                onClick={() => setPath((p) => [...p, i])}
                className="flex w-full items-center gap-3 rounded-xl bg-gray-800 px-3 py-3 text-left active:bg-gray-700"
              >
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-amber-500/20 text-amber-400">
                  <Folder size={22} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold text-gray-100">
                    {f.name}
                  </span>
                  <span className="text-xs text-gray-400">
                    {countVideos(f)} video{countVideos(f) !== 1 && "s"}
                  </span>
                </span>
                <ChevronRight size={20} className="text-gray-500" />
              </button>
            ))}

            {!!current.videos?.length && (
              <Videos list={current.videos} view={view} onOpen={open} />
            )}

            {!current.folders?.length && !current.videos?.length && (
              <div className="flex flex-col items-center gap-2 py-16 text-gray-500">
                <Film size={40} />
                <p>Nothing here.</p>
              </div>
            )}
          </>
        ) : (
          !isLoading &&
          !isError && (
            <p className="py-10 text-center text-gray-400">
              No videos found. Set a folder in Settings.
            </p>
          )
        )}
      </div>

      {player && (
        <VideoPlayer
          playlist={player.playlist}
          index={player.index}
          onIndexChange={(i) => setPlayer((p) => p && { ...p, index: i })}
          onClose={() => setPlayer(null)}
        />
      )}
    </div>
  );
}
