import React, { useEffect, useState } from 'react';
import {
  Bell,
  Bookmark,
  Check,
  CreditCard,
  Download,
  ExternalLink,
  Film,
  FolderOpen,
  Globe,
  Heart,
  Image as ImageIcon,
  Lock,
  Music,
  Play,
  Sliders,
  Sparkles,
  UserCheck,
  Video,
} from 'lucide-react';
import { MediaImage } from '../components/MediaImage';
import { DEMO_MOVIES } from '../data/demoShowcase';
import { useAuth } from '../contexts/AuthContext';
import { apiFetch } from '../lib/apiClient';
import {
  listCreditTransactions,
  listPublicMovies,
  markNotificationRead,
  publishProjectToCommunity,
  toggleMovieLike,
  unpublishProjectFromCommunity,
  updateUserProfileFields,
} from '../lib/firestoreStore';
import { SUBSCRIPTION_PLANS } from '../shared/plans';
import type {
  AppNotification,
  CreditTransaction,
  MediaAsset,
  Project,
  PublicMovie,
  SystemCapabilities,
} from '../shared/types';

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function getDownloadHref(url: string): string {
  if (!url) return '';
  if (url.startsWith('/api/media/file/')) {
    return url.includes('?') ? `${url}&download=1` : `${url}?download=1`;
  }
  return url;
}

export const MovieLibraryView: React.FC<{
  projects: Project[];
  assets: MediaAsset[];
  onRefresh: () => void;
  onOpenStudio: (proj: Project) => void;
  onOpenEditor: (proj: Project) => void;
  notify: (type: 'success' | 'error' | 'info', msg: string) => void;
}> = ({ projects, assets, onRefresh, onOpenStudio, onOpenEditor, notify }) => {
  const { profile } = useAuth();
  const [tab, setTab] = useState<'movies' | 'assets'>('movies');
  const [assetFilter, setAssetFilter] = useState<'all' | 'video' | 'image' | 'audio' | 'render'>('all');
  const [search, setSearch] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  const activeProjects = projects.filter((p) => !p.deletedAt);
  const filteredProjects = activeProjects.filter((p) => {
    const q = search.trim().toLowerCase();
    return (
      !q ||
      p.title.toLowerCase().includes(q) ||
      p.genre.toLowerCase().includes(q) ||
      (p.synopsis || p.prompt).toLowerCase().includes(q)
    );
  });

  const filteredAssets = assets.filter((a) => {
    const matchKind = assetFilter === 'all' || a.kind === assetFilter;
    const q = search.trim().toLowerCase();
    return matchKind && (!q || a.title.toLowerCase().includes(q));
  });

  const handleTogglePublish = async (proj: Project) => {
    setBusyId(proj.id);
    try {
      if (proj.visibility === 'public') {
        await unpublishProjectFromCommunity(proj.id);
        notify('info', `"${proj.title}" is now private.`);
      } else {
        await publishProjectToCommunity(proj, profile?.displayName || 'Creator');
        notify('success', `"${proj.title}" published to Community Explore.`);
      }
      onRefresh();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to update visibility.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#00E6FF] mb-1">Catalog & Vault</p>
          <h1 className="font-display text-2xl font-bold text-white">Movie & Asset Library</h1>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter library..."
            className="px-3.5 py-2 bg-[#12183F] border border-white/10 rounded-lg text-xs text-white placeholder:text-slate-400 focus:outline-none focus:border-[#00E6FF]"
          />
          <div className="flex items-center gap-1 bg-[#070A1F] border border-white/10 p-1 rounded-lg">
            <button
              type="button"
              onClick={() => setTab('movies')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer ${
                tab === 'movies' ? 'bg-[#0066FF] text-white' : 'text-slate-300'
              }`}
            >
              Movies ({activeProjects.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('assets')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer ${
                tab === 'assets' ? 'bg-[#0066FF] text-white' : 'text-slate-300'
              }`}
            >
              Media Assets ({assets.length})
            </button>
          </div>
        </div>
      </div>

      {tab === 'movies' ? (
        filteredProjects.length === 0 ? (
          <div className="bg-[#12183F] border border-white/10 rounded-xl p-10 text-center">
            <Film className="w-8 h-8 text-[#00E6FF] mx-auto mb-3" />
            <p className="text-sm text-slate-300">No matching movie projects found.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredProjects.map((proj) => (
              <article
                key={proj.id}
                className="bg-[#12183F] border border-white/10 rounded-xl overflow-hidden flex flex-col"
              >
                <div className="aspect-video bg-[#070A1F] relative">
                  {proj.finalVideoUrl ? (
                    <video
                      src={proj.finalVideoUrl}
                      controls
                      poster={proj.posterUrl || undefined}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <MediaImage
                      src={proj.posterUrl}
                      alt={proj.title}
                      fallbackLabel={proj.title}
                      className="w-full h-full object-cover"
                    />
                  )}
                </div>

                <div className="p-5 flex-1 flex flex-col justify-between">
                  <div>
                    <p className="text-xs text-slate-400 mb-1">
                      {proj.genre} · {proj.resolution} ·{' '}
                      {proj.visibility === 'public' ? 'Public' : 'Private'}
                    </p>
                    <h2 className="font-display text-lg font-semibold text-white truncate mb-1">
                      {proj.title}
                    </h2>
                    <p className="text-xs text-slate-300 line-clamp-2 mb-4">
                      {proj.synopsis || proj.prompt}
                    </p>
                  </div>

                  <div className="pt-3 border-t border-white/10 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onOpenStudio(proj)}
                        className="px-3 py-1.5 rounded-lg bg-[#0066FF] hover:bg-[#0055DD] text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <FolderOpen className="w-3.5 h-3.5" />
                        Studio
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenEditor(proj)}
                        className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-medium text-white inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Sliders className="w-3.5 h-3.5" />
                        Editor
                      </button>
                    </div>

                    <button
                      type="button"
                      disabled={busyId === proj.id}
                      onClick={() => handleTogglePublish(proj)}
                      className="px-3 py-1.5 rounded-lg border border-white/15 text-xs text-slate-200 hover:bg-white/5 inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                    >
                      {proj.visibility === 'public' ? (
                        <>
                          <Lock className="w-3.5 h-3.5 text-amber-400" />
                          Make Private
                        </>
                      ) : (
                        <>
                          <Globe className="w-3.5 h-3.5 text-[#00E6FF]" />
                          Publish
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {(['all', 'render', 'video', 'image', 'audio'] as const).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setAssetFilter(k)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium capitalize cursor-pointer ${
                  assetFilter === k
                    ? 'bg-[#0066FF] text-white'
                    : 'bg-[#12183F] text-slate-300 border border-white/10'
                }`}
              >
                {k}
              </button>
            ))}
          </div>

          {filteredAssets.length === 0 ? (
            <div className="bg-[#12183F] border border-white/10 rounded-xl p-10 text-center">
              <p className="text-sm text-slate-300">
                No generated or uploaded media assets match this filter yet.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {filteredAssets.map((a) => (
                <div
                  key={a.id}
                  className="bg-[#12183F] border border-white/10 rounded-xl overflow-hidden flex flex-col"
                >
                  <div className="aspect-video bg-[#070A1F] flex items-center justify-center">
                    {a.kind === 'image' ? (
                      <MediaImage src={a.url} alt={a.title} className="w-full h-full object-cover" />
                    ) : a.kind === 'video' || a.kind === 'render' ? (
                      <video src={a.url} controls className="w-full h-full object-contain" />
                    ) : (
                      <div className="p-4 w-full">
                        <Music className="w-6 h-6 text-[#00E6FF] mx-auto mb-3" />
                        <audio src={a.url} controls className="w-full" />
                      </div>
                    )}
                  </div>
                  <div className="p-4 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs text-slate-400 uppercase font-mono">
                        {a.kind} · {formatBytes(a.sizeBytes)}
                      </p>
                      <h3 className="text-sm font-semibold text-white truncate">{a.title}</h3>
                    </div>
                    <a
                      href={getDownloadHref(a.url)}
                      download
                      className="p-2 rounded-lg bg-white/10 hover:bg-white/20 text-white shrink-0"
                      title="Download Asset"
                    >
                      <Download className="w-4 h-4" />
                    </a>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export const DownloadsView: React.FC<{
  projects: Project[];
  assets: MediaAsset[];
}> = ({ projects, assets }) => {
  const renderedProjects = projects.filter((p) => !p.deletedAt && Boolean(p.finalVideoUrl));

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-medium text-[#00E6FF] mb-1">Deliverables</p>
        <h1 className="font-display text-2xl font-bold text-white">Downloads & Exports</h1>
        <p className="text-sm text-slate-300 mt-1">
          Download rendered MP4/WebM movies, scene clips, voiceover WAVs, and high-resolution posters.
        </p>
      </div>

      {renderedProjects.length > 0 && (
        <div className="bg-[#12183F] border border-white/10 rounded-xl p-6 space-y-4">
          <h2 className="font-display text-lg font-semibold text-white">Final Rendered Movies</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {renderedProjects.map((p) => (
              <div
                key={p.id}
                className="bg-[#070A1F] border border-white/10 rounded-xl p-4 flex items-center justify-between gap-4"
              >
                <div className="min-w-0">
                  <p className="text-xs text-slate-400">
                    {p.genre} · {p.resolution} · {p.aspectRatio}
                  </p>
                  <p className="text-sm font-semibold text-white truncate">{p.title}</p>
                </div>
                <a
                  href={getDownloadHref(p.finalVideoUrl || '')}
                  download
                  className="px-4 py-2 rounded-lg bg-[#0066FF] hover:bg-[#0055DD] text-xs font-semibold text-white inline-flex items-center gap-1.5 shrink-0"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download
                </a>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="bg-[#12183F] border border-white/10 rounded-xl p-6">
        <h2 className="font-display text-lg font-semibold text-white mb-4">
          All Generated & Uploaded Files ({assets.length})
        </h2>
        {assets.length === 0 ? (
          <p className="text-sm text-slate-400">
            No exported or generated files recorded yet. Render a timeline or generate assets in the Studio.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-white/10 text-slate-400">
                  <th className="py-2.5 pr-4 font-medium">Title</th>
                  <th className="py-2.5 pr-4 font-medium">Type</th>
                  <th className="py-2.5 pr-4 font-medium">MIME</th>
                  <th className="py-2.5 pr-4 font-medium">Size</th>
                  <th className="py-2.5 text-right font-medium">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {assets.map((a) => (
                  <tr key={a.id} className="hover:bg-white/[0.02]">
                    <td className="py-3 pr-4 text-white font-medium flex items-center gap-2">
                      {a.kind === 'image' ? (
                        <ImageIcon className="w-3.5 h-3.5 text-[#00E6FF]" />
                      ) : a.kind === 'audio' ? (
                        <Music className="w-3.5 h-3.5 text-[#FF2D9B]" />
                      ) : (
                        <Video className="w-3.5 h-3.5 text-[#8A2BE2]" />
                      )}
                      <span className="truncate max-w-[260px]">{a.title}</span>
                    </td>
                    <td className="py-3 pr-4 capitalize text-slate-300">{a.kind}</td>
                    <td className="py-3 pr-4 font-mono text-slate-400">{a.mimeType}</td>
                    <td className="py-3 pr-4 font-mono tabular-nums text-slate-300">
                      {formatBytes(a.sizeBytes)}
                    </td>
                    <td className="py-3 text-right">
                      <a
                        href={getDownloadHref(a.url)}
                        download
                        className="inline-flex items-center gap-1 text-[#00E6FF] hover:text-white font-semibold"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Download
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

export const CommunityWorkspaceView: React.FC<{
  projects: Project[];
  onRefreshProjects: () => void;
  onCreateSimilar: (prompt: string, genre?: string, style?: string) => void;
  notify: (type: 'success' | 'error' | 'info', msg: string) => void;
}> = ({ projects, onRefreshProjects, onCreateSimilar, notify }) => {
  const { firebaseUser, profile } = useAuth();
  const [movies, setMovies] = useState<PublicMovie[]>([]);
  const [loading, setLoading] = useState(true);
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [favoriteIds, setFavoriteIds] = useState<string[]>([]);
  const [selectedToPublish, setSelectedToPublish] = useState('');

  useEffect(() => {
    const key = firebaseUser ? `cinegen_favs_${firebaseUser.uid}` : 'cinegen_favs';
    try {
      const stored = JSON.parse(localStorage.getItem(key) || '[]');
      if (Array.isArray(stored)) setFavoriteIds(stored);
    } catch {
      setFavoriteIds([]);
    }
  }, [firebaseUser]);

  const loadMovies = async () => {
    setLoading(true);
    try {
      const list = await listPublicMovies();
      setMovies(list);
    } catch {
      setMovies([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadMovies();
  }, []);

  const toggleFavorite = (id: string) => {
    const next = favoriteIds.includes(id)
      ? favoriteIds.filter((x) => x !== id)
      : [...favoriteIds, id];
    setFavoriteIds(next);
    const key = firebaseUser ? `cinegen_favs_${firebaseUser.uid}` : 'cinegen_favs';
    localStorage.setItem(key, JSON.stringify(next));
  };

  const handlePublishSelected = async () => {
    const target = projects.find((p) => p.id === selectedToPublish && !p.deletedAt);
    if (!target) return;
    try {
      await publishProjectToCommunity(target, profile?.displayName || 'Creator');
      notify('success', `"${target.title}" is now live in the Community Showcase.`);
      setSelectedToPublish('');
      onRefreshProjects();
      loadMovies();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Publish failed.');
    }
  };

  const handleLike = async (movie: PublicMovie) => {
    if (movie.isDemo || !firebaseUser) {
      notify('info', movie.isDemo ? 'Demo productions are read-only.' : 'Sign in required.');
      return;
    }
    try {
      const liked = await toggleMovieLike(movie.id, firebaseUser.uid);
      setMovies((prev) =>
        prev.map((m) =>
          m.id === movie.id ? { ...m, likesCount: Math.max(0, m.likesCount + (liked ? 1 : -1)) } : m
        )
      );
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Like update failed.');
    }
  };

  const privatePublishable = projects.filter((p) => !p.deletedAt && p.visibility !== 'public');
  const combined = [...movies, ...DEMO_MOVIES];
  const displayed = favoritesOnly
    ? combined.filter((m) => favoriteIds.includes(m.id))
    : combined;

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#FF2D9B] mb-1">Showcase & Bookmarks</p>
          <h1 className="font-display text-2xl font-bold text-white">Community & Favorites</h1>
          <p className="text-sm text-slate-300 mt-1">
            Publish your finished movies, bookmark inspirational works, or remix a public premise.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {privatePublishable.length > 0 && (
            <div className="flex items-center gap-2">
              <select
                value={selectedToPublish}
                onChange={(e) => setSelectedToPublish(e.target.value)}
                className="px-3 py-2 bg-[#12183F] border border-white/10 rounded-lg text-xs text-white"
              >
                <option value="">Select project to publish...</option>
                {privatePublishable.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title}
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={!selectedToPublish}
                onClick={handlePublishSelected}
                className="px-3.5 py-2 rounded-lg bg-[#0066FF] text-xs font-semibold text-white disabled:opacity-40 cursor-pointer"
              >
                Publish
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => setFavoritesOnly((v) => !v)}
            className={`px-3.5 py-2 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 border cursor-pointer ${
              favoritesOnly
                ? 'bg-[#FF2D9B]/20 border-[#FF2D9B] text-white'
                : 'bg-[#12183F] border-white/10 text-slate-300'
            }`}
          >
            <Bookmark className="w-3.5 h-3.5" />
            Favorites ({favoriteIds.length})
          </button>
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-64 rounded-xl bg-[#12183F] border border-white/10 animate-pulse" />
          ))}
        </div>
      ) : displayed.length === 0 ? (
        <div className="bg-[#12183F] border border-white/10 rounded-xl p-10 text-center">
          <p className="text-sm text-slate-300">
            {favoritesOnly ? 'No favorite movies bookmarked yet.' : 'No public movies available.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {displayed.map((m) => {
            const isFav = favoriteIds.includes(m.id);
            return (
              <article
                key={m.id}
                className="bg-[#12183F] border border-white/10 rounded-xl overflow-hidden flex flex-col"
              >
                <div className="aspect-video bg-[#070A1F]">
                  {m.videoUrl ? (
                    <video
                      src={m.videoUrl}
                      controls
                      poster={m.posterUrl}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <MediaImage src={m.posterUrl} alt={m.title} className="w-full h-full object-cover" />
                  )}
                </div>
                <div className="p-5 flex-1 flex flex-col justify-between">
                  <div>
                    <p className="text-xs text-slate-400 mb-1">
                      {m.genre} · {m.creatorName} {m.isDemo ? '· Demo' : ''}
                    </p>
                    <h2 className="font-display text-lg font-semibold text-white mb-1">{m.title}</h2>
                    <p className="text-xs text-slate-300 line-clamp-2 mb-4">{m.synopsis}</p>
                  </div>
                  <div className="pt-3 border-t border-white/10 flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => handleLike(m)}
                        className="inline-flex items-center gap-1 text-slate-300 hover:text-[#FF2D9B] cursor-pointer tabular-nums"
                      >
                        <Heart className="w-3.5 h-3.5" />
                        {m.likesCount}
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleFavorite(m.id)}
                        className={`inline-flex items-center gap-1 cursor-pointer ${
                          isFav ? 'text-[#00E6FF]' : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        <Bookmark className="w-3.5 h-3.5" />
                        {isFav ? 'Saved' : 'Save'}
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => onCreateSimilar(m.synopsis || m.title, m.genre, m.visualStyle)}
                      className="text-[#00E6FF] hover:text-white font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Play className="w-3 h-3" />
                      Remix
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};

export const NotificationsView: React.FC<{
  notifications: AppNotification[];
  onRefresh: () => void;
  onOpenProjectById: (projectId: string) => void;
}> = ({ notifications, onRefresh, onOpenProjectById }) => {
  const [markingAll, setMarkingAll] = useState(false);

  const handleMarkOne = async (id: string) => {
    await markNotificationRead(id);
    onRefresh();
  };

  const handleMarkAll = async () => {
    setMarkingAll(true);
    try {
      const unread = notifications.filter((n) => !n.read);
      await Promise.all(unread.map((n) => markNotificationRead(n.id)));
      onRefresh();
    } finally {
      setMarkingAll(false);
    }
  };

  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex items-center justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#00E6FF] mb-1">Activity Feed</p>
          <h1 className="font-display text-2xl font-bold text-white">Notifications</h1>
        </div>
        {unreadCount > 0 && (
          <button
            type="button"
            disabled={markingAll}
            onClick={handleMarkAll}
            className="px-4 py-2 rounded-lg bg-[#0066FF] text-xs font-semibold text-white inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
          >
            <Check className="w-3.5 h-3.5" />
            Mark All Read ({unreadCount})
          </button>
        )}
      </div>

      {notifications.length === 0 ? (
        <div className="bg-[#12183F] border border-white/10 rounded-xl p-10 text-center">
          <Bell className="w-8 h-8 text-slate-400 mx-auto mb-3" />
          <p className="text-sm text-slate-300">You have no notifications yet.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {notifications.map((n) => (
            <div
              key={n.id}
              className={`bg-[#12183F] border rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                n.read ? 'border-white/10 opacity-75' : 'border-[#00E6FF]/50'
              }`}
            >
              <div>
                <p className="text-xs text-[#00E6FF] capitalize mb-1">
                  {n.category} {!n.read ? '· Unread' : ''}
                </p>
                <h2 className="text-sm font-semibold text-white">{n.title}</h2>
                <p className="text-xs text-slate-300 mt-1">{n.message}</p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {n.projectId && (
                  <button
                    type="button"
                    onClick={() => onOpenProjectById(n.projectId!)}
                    className="px-3 py-1.5 rounded-lg bg-white/10 text-xs text-white hover:bg-white/15 cursor-pointer"
                  >
                    Open Project
                  </button>
                )}
                {!n.read && (
                  <button
                    type="button"
                    onClick={() => handleMarkOne(n.id)}
                    className="px-3 py-1.5 rounded-lg border border-white/15 text-xs text-slate-200 hover:bg-white/5 cursor-pointer"
                  >
                    Mark Read
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export const BillingView: React.FC<{
  capabilities: SystemCapabilities | null;
  notify: (type: 'success' | 'error' | 'info', msg: string) => void;
}> = ({ capabilities, notify }) => {
  const { firebaseUser, profile, privateAccount, availableCredits, activeReservedCredits } = useAuth();
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'yearly'>(
    privateAccount?.billingCycle || 'monthly'
  );
  const [transactions, setTransactions] = useState<CreditTransaction[]>([]);
  const [loadingTx, setLoadingTx] = useState(true);
  const [checkoutBusy, setCheckoutBusy] = useState<string | null>(null);
  const [stripeNotice, setStripeNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!firebaseUser) return;
    setLoadingTx(true);
    listCreditTransactions(firebaseUser.uid)
      .then((list) => setTransactions(list))
      .catch(() => setTransactions([]))
      .finally(() => setLoadingTx(false));
  }, [firebaseUser]);

  const currentPlan =
    SUBSCRIPTION_PLANS.find((p) => p.id === (profile?.planId || 'free')) || SUBSCRIPTION_PLANS[0];

  const handleCheckout = async (planId: 'starter' | 'pro' | 'studio' | 'enterprise') => {
    setCheckoutBusy(planId);
    setStripeNotice(null);
    try {
      const res = await apiFetch<{ configured: boolean; checkoutUrl?: string; message?: string }>(
        '/api/billing/checkout',
        {
          method: 'POST',
          body: JSON.stringify({ planId, billingCycle }),
        }
      );
      if (res.checkoutUrl) {
        window.location.assign(res.checkoutUrl);
      } else {
        setStripeNotice(res.message || 'Stripe checkout session initialized.');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Checkout unavailable.';
      setStripeNotice(msg);
      notify('info', msg);
    } finally {
      setCheckoutBusy(null);
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#FF2D9B] mb-1">Subscription & Ledger</p>
          <h1 className="font-display text-2xl font-bold text-white">Credits & Billing</h1>
        </div>
        <div className="flex items-center gap-1 bg-[#070A1F] border border-white/10 p-1 rounded-lg self-start">
          <button
            type="button"
            onClick={() => setBillingCycle('monthly')}
            className={`px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer ${
              billingCycle === 'monthly' ? 'bg-[#0066FF] text-white' : 'text-slate-300'
            }`}
          >
            Monthly
          </button>
          <button
            type="button"
            onClick={() => setBillingCycle('yearly')}
            className={`px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer ${
              billingCycle === 'yearly' ? 'bg-[#0066FF] text-white' : 'text-slate-300'
            }`}
          >
            Yearly (Save 20%)
          </button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-[#12183F] border border-white/10 rounded-xl p-5">
          <p className="text-xs text-slate-400 mb-1">Current Plan</p>
          <p className="font-display text-2xl font-bold text-white">{currentPlan.name}</p>
          <p className="text-xs text-slate-400 mt-1 capitalize">
            Status: {privateAccount?.subscriptionStatus || 'active'}
          </p>
        </div>

        <div className="bg-[#12183F] border border-white/10 rounded-xl p-5">
          <p className="text-xs text-slate-400 mb-1">Available Credits</p>
          <p className="font-display text-2xl font-bold text-white tabular-nums">
            {availableCredits.toLocaleString()}
          </p>
          <p className="text-xs text-slate-400 mt-1 font-mono tabular-nums">
            Balance: {(profile?.creditsBalance ?? 0).toLocaleString()} · Reserved: {activeReservedCredits}
          </p>
        </div>

        <div className="bg-[#12183F] border border-white/10 rounded-xl p-5">
          <p className="text-xs text-slate-400 mb-1">Payment Integration</p>
          <p className="font-display text-xl font-bold text-white">
            {capabilities?.stripeConfigured ? 'Stripe Connected' : 'Stripe Not Configured'}
          </p>
          <p className="text-xs text-slate-400 mt-1">
            {capabilities?.stripeConfigured
              ? 'Live Stripe Checkout sessions active.'
              : 'Configure STRIPE_SECRET_KEY in server secrets to enable upgrades.'}
          </p>
        </div>
      </div>

      {stripeNotice && (
        <div className="bg-[#12183F] border border-amber-400/40 rounded-xl p-4 text-xs text-amber-200">
          {stripeNotice}
        </div>
      )}

      {/* Plans */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
        {SUBSCRIPTION_PLANS.filter((p) => p.id !== 'free').map((plan) => {
          const isCurrent = profile?.planId === plan.id;
          const price =
            plan.monthlyPriceUsd === null
              ? 'Custom'
              : billingCycle === 'yearly'
              ? `$${Math.round((plan.yearlyPriceUsd ?? 0) / 12)}/mo`
              : `$${plan.monthlyPriceUsd}/mo`;

          return (
            <div
              key={plan.id}
              className={`bg-[#12183F] border rounded-xl p-5 flex flex-col justify-between ${
                isCurrent ? 'border-[#00E6FF]' : 'border-white/10'
              }`}
            >
              <div>
                <h2 className="font-display text-lg font-bold text-white">{plan.name}</h2>
                <p className="font-display text-2xl font-bold text-white tabular-nums mt-2">
                  {price}
                </p>
                <p className="text-xs font-mono text-[#00E6FF] mt-1 mb-4 tabular-nums">
                  {plan.monthlyCredits.toLocaleString()} credits · {plan.storageLimitGb} GB
                </p>
                <ul className="space-y-1.5 text-xs text-slate-300 mb-5">
                  {plan.highlights.map((h) => (
                    <li key={h}>· {h}</li>
                  ))}
                </ul>
              </div>
              <button
                type="button"
                disabled={isCurrent || checkoutBusy === plan.id}
                onClick={() =>
                  handleCheckout(plan.id as 'starter' | 'pro' | 'studio' | 'enterprise')
                }
                className="w-full py-2.5 rounded-lg bg-[#0066FF] hover:bg-[#0055DD] text-xs font-semibold text-white inline-flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                <CreditCard className="w-3.5 h-3.5" />
                {isCurrent
                  ? 'Current Plan'
                  : checkoutBusy === plan.id
                  ? 'Connecting...'
                  : 'Upgrade via Stripe'}
              </button>
            </div>
          );
        })}
      </div>

      {/* Credit Transaction Ledger */}
      <div className="bg-[#12183F] border border-white/10 rounded-xl p-6">
        <h2 className="font-display text-lg font-semibold text-white mb-4">
          Credit Transaction History
        </h2>
        {loadingTx ? (
          <p className="text-xs text-slate-400">Loading ledger...</p>
        ) : transactions.length === 0 ? (
          <p className="text-xs text-slate-400">
            No credit transactions recorded yet. Transactions appear automatically as jobs complete.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-white/10 text-slate-400">
                  <th className="py-2.5 pr-4 font-medium">Type</th>
                  <th className="py-2.5 pr-4 font-medium">Description</th>
                  <th className="py-2.5 pr-4 text-right font-medium">Delta</th>
                  <th className="py-2.5 text-right font-medium">Balance After</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {transactions.map((tx) => (
                  <tr key={tx.id}>
                    <td className="py-2.5 pr-4 capitalize text-slate-300">{tx.type}</td>
                    <td className="py-2.5 pr-4 text-white">{tx.description}</td>
                    <td
                      className={`py-2.5 pr-4 text-right font-mono tabular-nums ${
                        tx.amount > 0
                          ? 'text-emerald-400'
                          : tx.amount < 0
                          ? 'text-rose-300'
                          : 'text-slate-400'
                      }`}
                    >
                      {tx.amount > 0 ? `+${tx.amount}` : tx.amount}
                    </td>
                    <td className="py-2.5 text-right font-mono tabular-nums text-slate-200">
                      {tx.balanceAfter}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

export const SettingsView: React.FC<{
  notify: (type: 'success' | 'error' | 'info', msg: string) => void;
}> = ({ notify }) => {
  const { firebaseUser, profile, privateAccount, isAdmin, signOutUser } = useAuth();
  const [displayName, setDisplayName] = useState(profile?.displayName || '');
  const [bio, setBio] = useState(profile?.bio || '');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (profile) {
      setDisplayName(profile.displayName || '');
      setBio(profile.bio || '');
    }
  }, [profile]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !displayName.trim()) return;
    setSaving(true);
    try {
      await updateUserProfileFields(firebaseUser.uid, {
        displayName: displayName.trim(),
        bio: bio.trim(),
      });
      notify('success', 'Profile settings updated.');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to save settings.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <p className="text-xs font-medium text-[#00E6FF] mb-1">Account & Preferences</p>
        <h1 className="font-display text-2xl font-bold text-white">Studio Settings</h1>
      </div>

      <form
        onSubmit={handleSave}
        className="bg-[#12183F] border border-white/10 rounded-xl p-6 space-y-5"
      >
        <div>
          <label className="block text-xs font-medium text-slate-300 mb-1.5">Creator Display Name</label>
          <input
            type="text"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            maxLength={80}
            required
            className="w-full px-3.5 py-2.5 bg-[#070A1F] border border-white/10 rounded-lg text-sm text-white"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-300 mb-1.5">Director Bio</label>
          <textarea
            rows={4}
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            maxLength={500}
            placeholder="Share your filmmaking focus, preferred genres, or studio background..."
            className="w-full px-3.5 py-2.5 bg-[#070A1F] border border-white/10 rounded-lg text-sm text-white"
          />
        </div>

        <button
          type="submit"
          disabled={saving}
          className="px-5 py-2.5 rounded-lg bg-[#0066FF] hover:bg-[#0055DD] text-xs font-semibold text-white disabled:opacity-50 cursor-pointer"
        >
          {saving ? 'Saving...' : 'Save Profile'}
        </button>
      </form>

      <div className="bg-[#12183F] border border-white/10 rounded-xl p-6 space-y-3">
        <div className="flex items-center gap-2 text-xs font-semibold text-white">
          <UserCheck className="w-4 h-4 text-[#00E6FF]" />
          Verified Authentication Details
        </div>
        <p className="text-xs text-slate-300">
          Email: <span className="font-mono text-white">{privateAccount?.email || firebaseUser?.email}</span>
        </p>
        <p className="text-xs text-slate-300">
          Workspace Role:{' '}
          <span className="font-mono text-[#00E6FF]">{isAdmin ? 'Administrator' : 'Creator'}</span>
        </p>
        <div className="pt-2">
          <button
            type="button"
            onClick={signOutUser}
            className="px-4 py-2 rounded-lg border border-rose-500/40 text-xs font-medium text-rose-300 hover:bg-rose-500/10 cursor-pointer"
          >
            Sign Out of CineGen AI
          </button>
        </div>
      </div>
    </div>
  );
};
