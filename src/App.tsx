/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useState } from 'react';
import {
  Bell,
  Bookmark,
  Clapperboard,
  CreditCard,
  Download,
  Film,
  LayoutDashboard,
  Menu,
  Plus,
  Settings,
  Shield,
  Sliders,
  X,
} from 'lucide-react';
import { BrandLogo } from './components/BrandLogo';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ToastContainer, type ToastItem } from './components/Toast';
import { MediaImage } from './components/MediaImage';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { apiFetch } from './lib/apiClient';
import {
  listNotifications,
  listUserJobs,
  listUserMediaAssets,
  listUserProjects,
} from './lib/firestoreStore';
import { AdminDashboard } from './pages/AdminDashboard';
import { DashboardView } from './pages/DashboardView';
import { HomePage, type PublicRoute } from './pages/HomePage';
import { ProductionStudio } from './pages/ProductionStudio';
import { PublicSubpages } from './pages/PublicSubpages';
import { VideoEditorView } from './pages/VideoEditorView';
import {
  BillingView,
  CommunityWorkspaceView,
  DownloadsView,
  MovieLibraryView,
  NotificationsView,
  SettingsView,
} from './pages/WorkspacePages';
import type {
  AppNotification,
  GenerationJob,
  MediaAsset,
  Project,
  PublicMovie,
  SystemCapabilities,
} from './shared/types';

type WorkspaceTab =
  | 'dashboard'
  | 'studio'
  | 'editor'
  | 'library'
  | 'downloads'
  | 'community'
  | 'notifications'
  | 'billing'
  | 'settings'
  | 'admin';

const SIDEBAR_ITEMS: Array<{
  id: WorkspaceTab;
  label: string;
  icon: React.FC<{ className?: string }>;
  section: 'Create' | 'Library' | 'Account';
}> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, section: 'Create' },
  { id: 'studio', label: 'Production Studio', icon: Clapperboard, section: 'Create' },
  { id: 'editor', label: 'Video Editor', icon: Sliders, section: 'Create' },
  { id: 'library', label: 'Movie Library', icon: Film, section: 'Library' },
  { id: 'downloads', label: 'Downloads', icon: Download, section: 'Library' },
  { id: 'community', label: 'Community & Saved', icon: Bookmark, section: 'Library' },
  { id: 'notifications', label: 'Notifications', icon: Bell, section: 'Account' },
  { id: 'billing', label: 'Credits & Billing', icon: CreditCard, section: 'Account' },
  { id: 'settings', label: 'Settings', icon: Settings, section: 'Account' },
];

const TAB_TITLES: Record<WorkspaceTab, string> = {
  dashboard: 'Creator Dashboard',
  studio: 'Production Studio',
  editor: 'Timeline Video Editor',
  library: 'Movie & Asset Library',
  downloads: 'Downloads & Exports',
  community: 'Community & Favorites',
  notifications: 'Notifications',
  billing: 'Credits & Billing',
  settings: 'Studio Settings',
  admin: 'Admin Console',
};

const CineGenAppShell: React.FC = () => {
  const {
    firebaseUser,
    profile,
    availableCredits,
    loading: authLoading,
    isAdmin,
  } = useAuth();

  const [mode, setMode] = useState<'public' | 'workspace'>('public');
  const [publicRoute, setPublicRoute] = useState<PublicRoute>('home');
  const [workspaceTab, setWorkspaceTab] = useState<WorkspaceTab>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [projects, setProjects] = useState<Project[]>([]);
  const [jobs, setJobs] = useState<GenerationJob[]>([]);
  const [assets, setAssets] = useState<MediaAsset[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [loadingWorkspace, setLoadingWorkspace] = useState(false);
  const [capabilities, setCapabilities] = useState<SystemCapabilities | null>(null);

  const [activeProject, setActiveProject] = useState<Project | null>(null);
  const [initialPromptDraft, setInitialPromptDraft] = useState<{
    prompt: string;
    genre?: string;
    style?: string;
  } | null>(null);
  const [pendingEnterStudio, setPendingEnterStudio] = useState(false);
  const [previewMovie, setPreviewMovie] = useState<PublicMovie | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const notify = useCallback((type: 'success' | 'error' | 'info', message: string) => {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-3), { id, type, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 5200);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Fetch public server capability descriptors
  useEffect(() => {
    apiFetch<SystemCapabilities>('/api/system/capabilities')
      .then((cap) => setCapabilities(cap))
      .catch(() => {});
  }, []);

  const refreshWorkspaceData = useCallback(async () => {
    if (!firebaseUser) return;
    setLoadingWorkspace(true);
    try {
      const [projList, jobList, assetList, notifList] = await Promise.all([
        listUserProjects(firebaseUser.uid),
        listUserJobs(firebaseUser.uid),
        listUserMediaAssets(firebaseUser.uid),
        listNotifications(firebaseUser.uid),
      ]);
      setProjects(projList);
      setJobs(jobList);
      setAssets(assetList);
      setNotifications(notifList);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to load workspace data.');
    } finally {
      setLoadingWorkspace(false);
    }
  }, [firebaseUser, notify]);

  useEffect(() => {
    if (firebaseUser) {
      refreshWorkspaceData();
      if (pendingEnterStudio) {
        setPendingEnterStudio(false);
        setMode('workspace');
        setWorkspaceTab(initialPromptDraft ? 'studio' : 'dashboard');
      } else if (
        mode === 'public' &&
        (publicRoute === 'login' || publicRoute === 'register')
      ) {
        setMode('workspace');
        setWorkspaceTab('dashboard');
      }
    } else {
      setProjects([]);
      setJobs([]);
      setAssets([]);
      setNotifications([]);
      setActiveProject(null);
      if (mode === 'workspace') {
        setMode('public');
        setPublicRoute('home');
      }
    }
  }, [firebaseUser]);

  const navigatePublic = (route: PublicRoute) => {
    setPublicRoute(route);
    setMode('public');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleStartWithPrompt = (prompt: string, genre?: string, style?: string) => {
    setInitialPromptDraft({ prompt, genre, style });
    setActiveProject(null);
    if (firebaseUser) {
      setMode('workspace');
      setWorkspaceTab('studio');
      window.scrollTo({ top: 0 });
    } else {
      setPendingEnterStudio(true);
      navigatePublic('login');
      notify('info', 'Sign in with Google to launch your movie in the Production Studio.');
    }
  };

  const enterWorkspaceTab = (tab: WorkspaceTab) => {
    if (!firebaseUser) {
      setPendingEnterStudio(true);
      navigatePublic('login');
      return;
    }
    setMode('workspace');
    setWorkspaceTab(tab);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0 });
  };

  const openProjectInStudio = (proj: Project) => {
    setInitialPromptDraft(null);
    setActiveProject(proj);
    setMode('workspace');
    setWorkspaceTab('studio');
  };

  const openProjectInEditor = (proj: Project) => {
    setActiveProject(proj);
    setMode('workspace');
    setWorkspaceTab('editor');
  };

  const openProjectById = (projectId: string) => {
    const found = projects.find((p) => p.id === projectId);
    if (found) {
      openProjectInStudio(found);
    } else {
      setWorkspaceTab('dashboard');
    }
  };

  const unreadNotifications = notifications.filter((n) => !n.read).length;

  // PUBLIC SITE SHELL
  if (mode === 'public') {
    return (
      <div className="min-h-screen bg-[#0B0F2D] text-white flex flex-col">
        {/* Strictly 3-Zone Top Navigation Bar */}
        <header className="sticky top-0 z-40 h-16 bg-[#0B0F2D]/90 backdrop-blur-md border-b border-white/10">
          <div className="max-w-7xl mx-auto h-full px-6 flex items-center justify-between gap-8">
            <BrandLogo onClick={() => navigatePublic('home')} />

            <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-300">
              <button
                type="button"
                onClick={() => navigatePublic('features')}
                className={`whitespace-nowrap shrink-0 hover:text-white cursor-pointer ${
                  publicRoute === 'features' ? 'text-white' : ''
                }`}
              >
                Features
              </button>
              <button
                type="button"
                onClick={() => navigatePublic('explore')}
                className={`whitespace-nowrap shrink-0 hover:text-white cursor-pointer ${
                  publicRoute === 'explore' ? 'text-white' : ''
                }`}
              >
                Explore
              </button>
              <button
                type="button"
                onClick={() => navigatePublic('templates')}
                className={`whitespace-nowrap shrink-0 hover:text-white cursor-pointer ${
                  publicRoute === 'templates' ? 'text-white' : ''
                }`}
              >
                Templates
              </button>
              <button
                type="button"
                onClick={() => navigatePublic('pricing')}
                className={`whitespace-nowrap shrink-0 hover:text-white cursor-pointer ${
                  publicRoute === 'pricing' ? 'text-white' : ''
                }`}
              >
                Pricing
              </button>
              <button
                type="button"
                onClick={() => navigatePublic('help')}
                className={`whitespace-nowrap shrink-0 hover:text-white cursor-pointer ${
                  publicRoute === 'help' ? 'text-white' : ''
                }`}
              >
                Help
              </button>
            </nav>

            <div className="flex items-center gap-3 shrink-0">
              {firebaseUser ? (
                <button
                  type="button"
                  onClick={() => enterWorkspaceTab('dashboard')}
                  className="px-4 py-2 rounded-lg bg-gradient-to-r from-[#0066FF] to-[#8A2BE2] text-xs font-semibold text-white whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Open Studio
                </button>
              ) : (
                <button
                  type="button"
                  disabled={authLoading}
                  onClick={() => navigatePublic('login')}
                  className="px-4 py-2 rounded-lg bg-gradient-to-r from-[#0066FF] to-[#8A2BE2] text-xs font-semibold text-white whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {authLoading ? 'Loading...' : 'Sign In'}
                </button>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1">
          {publicRoute === 'home' ? (
            <HomePage
              onNavigate={navigatePublic}
              onStartWithPrompt={handleStartWithPrompt}
              onOpenMovieModal={(movie) => setPreviewMovie(movie)}
            />
          ) : (
            <PublicSubpages
              route={publicRoute}
              onNavigate={navigatePublic}
              onStartWithPrompt={handleStartWithPrompt}
              onEnterStudio={() => enterWorkspaceTab('dashboard')}
              notify={notify}
            />
          )}
        </main>

        {/* Comprehensive Footer */}
        <footer className="bg-[#070A1F] border-t border-white/10 py-14 px-6">
          <div className="max-w-7xl mx-auto grid grid-cols-2 md:grid-cols-5 gap-8 text-xs">
            <div className="col-span-2 md:col-span-2 space-y-3">
              <BrandLogo onClick={() => navigatePublic('home')} />
              <p className="text-slate-400 leading-relaxed max-w-sm">
                Imagine. Create. Direct. CineGen AI combines Gemini narrative generation, visual
                storyboarding, TTS voice acting, Lyria scoring, and FFmpeg video assembly.
              </p>
            </div>

            <div className="space-y-2.5">
              <p className="font-semibold text-white">Product</p>
              <ul className="space-y-2 text-slate-400">
                <li>
                  <button type="button" onClick={() => navigatePublic('features')} className="hover:text-white cursor-pointer">
                    Features
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => navigatePublic('how-it-works')} className="hover:text-white cursor-pointer">
                    How It Works
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => navigatePublic('ai-movie-generator')} className="hover:text-white cursor-pointer">
                    AI Movie Generator
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => navigatePublic('ai-animation-generator')} className="hover:text-white cursor-pointer">
                    AI Animation Generator
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => navigatePublic('ai-video-editor')} className="hover:text-white cursor-pointer">
                    AI Video Editor
                  </button>
                </li>
              </ul>
            </div>

            <div className="space-y-2.5">
              <p className="font-semibold text-white">Resources</p>
              <ul className="space-y-2 text-slate-400">
                <li>
                  <button type="button" onClick={() => navigatePublic('explore')} className="hover:text-white cursor-pointer">
                    Explore Movies
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => navigatePublic('templates')} className="hover:text-white cursor-pointer">
                    Prompt Templates
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => navigatePublic('pricing')} className="hover:text-white cursor-pointer">
                    Pricing
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => navigatePublic('docs')} className="hover:text-white cursor-pointer">
                    Documentation
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => navigatePublic('help')} className="hover:text-white cursor-pointer">
                    Help & Contact
                  </button>
                </li>
              </ul>
            </div>

            <div className="space-y-2.5">
              <p className="font-semibold text-white">Company & Legal</p>
              <ul className="space-y-2 text-slate-400">
                <li>
                  <button type="button" onClick={() => navigatePublic('about')} className="hover:text-white cursor-pointer">
                    About
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => navigatePublic('privacy')} className="hover:text-white cursor-pointer">
                    Privacy Policy
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => navigatePublic('terms')} className="hover:text-white cursor-pointer">
                    Terms of Service
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => navigatePublic('refund')} className="hover:text-white cursor-pointer">
                    Refund Policy
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => navigatePublic('forgot-password')} className="hover:text-white cursor-pointer">
                    Account Recovery
                  </button>
                </li>
              </ul>
            </div>
          </div>
          <div className="max-w-7xl mx-auto mt-10 pt-6 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
            <p>© {new Date().getFullYear()} CineGen AI. All rights reserved.</p>
            <p>Imagine. Create. Direct.</p>
          </div>
        </footer>

        {previewMovie && (
          <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-[#12183F] border border-white/15 rounded-xl max-w-2xl w-full p-6 space-y-4">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-xs text-slate-400">
                    {previewMovie.genre} · {previewMovie.creatorName} {previewMovie.isDemo ? '· Demo Production' : ''}
                  </p>
                  <h2 className="font-display text-xl font-bold text-white mt-1">
                    {previewMovie.title}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setPreviewMovie(null)}
                  className="px-3 py-1.5 rounded-lg bg-white/10 text-xs text-white hover:bg-white/20 cursor-pointer"
                >
                  Close
                </button>
              </div>
              <div className="aspect-video bg-[#070A1F] rounded-lg overflow-hidden">
                {previewMovie.videoUrl ? (
                  <video
                    src={previewMovie.videoUrl}
                    controls
                    poster={previewMovie.posterUrl}
                    className="w-full h-full object-contain"
                  />
                ) : (
                  <MediaImage
                    src={previewMovie.posterUrl}
                    alt={previewMovie.title}
                    className="w-full h-full object-cover"
                  />
                )}
              </div>
              <p className="text-sm text-slate-300 leading-relaxed">{previewMovie.synopsis}</p>
              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    const target = previewMovie;
                    setPreviewMovie(null);
                    handleStartWithPrompt(
                      target.synopsis || target.title,
                      target.genre,
                      target.visualStyle
                    );
                  }}
                  className="px-5 py-2.5 rounded-lg bg-[#0066FF] hover:bg-[#0055DD] text-xs font-semibold text-white cursor-pointer"
                >
                  Create Similar Movie
                </button>
              </div>
            </div>
          </div>
        )}

        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      </div>
    );
  }

  // AUTHENTICATED WORKSPACE SHELL (260px Sidebar + Top Header)
  const renderSidebarContent = () => (
    <div className="h-full flex flex-col justify-between p-4">
      <div className="space-y-6">
        <div className="flex items-center justify-between px-2 pt-1">
          <BrandLogo onClick={() => navigatePublic('home')} />
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden p-1.5 text-slate-400 hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <button
          type="button"
          onClick={() => {
            setInitialPromptDraft(null);
            setActiveProject(null);
            setWorkspaceTab('studio');
            setMobileMenuOpen(false);
          }}
          className="w-full py-2.5 px-3 rounded-lg bg-gradient-to-r from-[#0066FF] to-[#8A2BE2] text-xs font-semibold text-white flex items-center justify-center gap-2 hover:opacity-95 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          New Movie Project
        </button>

        {(['Create', 'Library', 'Account'] as const).map((section) => (
          <div key={section} className="space-y-1">
            <p className="px-3 text-xs font-medium text-slate-400 mb-1.5">{section}</p>
            {SIDEBAR_ITEMS.filter((i) => i.section === section).map((item) => {
              const Icon = item.icon;
              const active = workspaceTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => enterWorkspaceTab(item.id)}
                  className={`w-full px-3 py-2 rounded-lg text-xs font-medium flex items-center justify-between cursor-pointer ${
                    active
                      ? 'bg-[#0066FF] text-white'
                      : 'text-slate-300 hover:bg-white/5 hover:text-white'
                  }`}
                >
                  <span className="flex items-center gap-2.5 whitespace-nowrap">
                    <Icon className="w-4 h-4 shrink-0" />
                    {item.label}
                  </span>
                  {item.id === 'notifications' && unreadNotifications > 0 && (
                    <span className="font-mono text-[11px] bg-[#FF2D9B] text-white px-1.5 py-0.5 rounded tabular-nums">
                      {unreadNotifications}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        ))}

        {isAdmin && (
          <div className="space-y-1 pt-2 border-t border-white/10">
            <p className="px-3 text-xs font-medium text-[#FF2D9B] mb-1.5">Administration</p>
            <button
              type="button"
              onClick={() => enterWorkspaceTab('admin')}
              className={`w-full px-3 py-2 rounded-lg text-xs font-medium flex items-center gap-2.5 cursor-pointer ${
                workspaceTab === 'admin'
                  ? 'bg-[#FF2D9B] text-white'
                  : 'text-slate-200 hover:bg-white/5'
              }`}
            >
              <Shield className="w-4 h-4 shrink-0" />
              Admin Console
            </button>
          </div>
        )}
      </div>

      <div className="pt-4 border-t border-white/10 space-y-2 px-2">
        <button
          type="button"
          onClick={() => navigatePublic('home')}
          className="w-full text-left text-xs text-slate-400 hover:text-white cursor-pointer"
        >
          View Public Site
        </button>
        <p className="text-xs text-slate-500 truncate">{profile?.displayName || 'Creator'}</p>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#0B0F2D] text-white flex">
      {/* Desktop Fixed Sidebar (260px) */}
      <aside className="hidden lg:flex w-[260px] shrink-0 bg-[#070A1F] border-r border-white/10 sticky top-0 h-screen">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden bg-black/60 backdrop-blur-sm flex">
          <aside className="w-[260px] bg-[#070A1F] border-r border-white/10 h-full">
            {renderSidebarContent()}
          </aside>
          <div className="flex-1" onClick={() => setMobileMenuOpen(false)} />
        </div>
      )}

      {/* Main Workspace Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-16 bg-[#0B0F2D]/90 backdrop-blur-md border-b border-white/10 px-6 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-lg bg-[#12183F] text-white"
              aria-label="Open menu"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <p className="text-xs text-slate-400 truncate">
                Workspace / <span className="text-white">{TAB_TITLES[workspaceTab]}</span>
                {activeProject && (workspaceTab === 'studio' || workspaceTab === 'editor')
                  ? ` / ${activeProject.title}`
                  : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => enterWorkspaceTab('billing')}
              className="px-3 py-1.5 rounded-lg bg-[#12183F] border border-white/10 text-xs font-mono text-[#00E6FF] tabular-nums hover:border-[#00E6FF] cursor-pointer whitespace-nowrap"
            >
              {availableCredits.toLocaleString()} credits
            </button>

            <button
              type="button"
              onClick={() => enterWorkspaceTab('notifications')}
              className="relative p-2 rounded-lg bg-[#12183F] border border-white/10 text-slate-300 hover:text-white cursor-pointer"
              aria-label="Notifications"
            >
              <Bell className="w-4 h-4" />
              {unreadNotifications > 0 && (
                <span className="absolute -top-1 -right-1 px-1 min-w-[16px] h-4 rounded-full bg-[#FF2D9B] text-[10px] font-bold text-white flex items-center justify-center tabular-nums">
                  {unreadNotifications}
                </span>
              )}
            </button>
          </div>
        </header>

        <main className="flex-1 p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {workspaceTab === 'dashboard' && (
            <DashboardView
              projects={projects}
              jobs={jobs}
              loading={loadingWorkspace}
              onRefresh={refreshWorkspaceData}
              onCreateNew={() => {
                setInitialPromptDraft(null);
                setActiveProject(null);
                setWorkspaceTab('studio');
              }}
              onOpenProject={openProjectInStudio}
              onOpenEditor={openProjectInEditor}
              onNavigateTab={(t) => enterWorkspaceTab(t as WorkspaceTab)}
              notify={notify}
            />
          )}

          {workspaceTab === 'studio' && (
            <ProductionStudio
              activeProject={activeProject}
              initialPromptDraft={initialPromptDraft}
              onProjectChange={(proj) => {
                setActiveProject(proj);
                refreshWorkspaceData();
              }}
              onOpenEditor={openProjectInEditor}
              notify={notify}
            />
          )}

          {workspaceTab === 'editor' && (
            <VideoEditorView
              project={activeProject || projects.find((p) => !p.deletedAt) || null}
              userAssets={assets}
              onRefreshAssets={refreshWorkspaceData}
              onBackToStudio={() => setWorkspaceTab('studio')}
              notify={notify}
            />
          )}

          {workspaceTab === 'library' && (
            <MovieLibraryView
              projects={projects}
              assets={assets}
              onRefresh={refreshWorkspaceData}
              onOpenStudio={openProjectInStudio}
              onOpenEditor={openProjectInEditor}
              notify={notify}
            />
          )}

          {workspaceTab === 'downloads' && (
            <DownloadsView projects={projects} assets={assets} />
          )}

          {workspaceTab === 'community' && (
            <CommunityWorkspaceView
              projects={projects}
              onRefreshProjects={refreshWorkspaceData}
              onCreateSimilar={handleStartWithPrompt}
              notify={notify}
            />
          )}

          {workspaceTab === 'notifications' && (
            <NotificationsView
              notifications={notifications}
              onRefresh={refreshWorkspaceData}
              onOpenProjectById={openProjectById}
            />
          )}

          {workspaceTab === 'billing' && (
            <BillingView capabilities={capabilities} notify={notify} />
          )}

          {workspaceTab === 'settings' && <SettingsView notify={notify} />}

          {workspaceTab === 'admin' && (
            <AdminDashboard capabilities={capabilities} notify={notify} />
          )}
        </main>
      </div>

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <CineGenAppShell />
      </AuthProvider>
    </ErrorBoundary>
  );
}
