import React, { useState } from 'react';
import {
  Plus,
  Film,
  Copy,
  Archive,
  Trash2,
  RotateCcw,
  Edit3,
  FolderOpen,
  Sliders,
} from 'lucide-react';
import { MediaImage } from '../components/MediaImage';
import { useAuth } from '../contexts/AuthContext';
import { duplicateProject, updateProjectFields } from '../lib/firestoreStore';
import { SUBSCRIPTION_PLANS } from '../shared/plans';
import type { GenerationJob, Project } from '../shared/types';

export const DashboardView: React.FC<{
  projects: Project[];
  jobs: GenerationJob[];
  loading: boolean;
  onRefresh: () => void;
  onCreateNew: () => void;
  onOpenProject: (project: Project) => void;
  onOpenEditor: (project: Project) => void;
  onNavigateTab: (tab: string) => void;
  notify: (type: 'success' | 'error' | 'info', msg: string) => void;
}> = ({
  projects,
  jobs,
  loading,
  onRefresh,
  onCreateNew,
  onOpenProject,
  onOpenEditor,
  onNavigateTab,
  notify,
}) => {
  const { firebaseUser, profile, availableCredits, activeReservedCredits } = useAuth();
  const [filterMode, setFilterMode] = useState<'active' | 'archived' | 'deleted'>('active');
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');

  const plan = SUBSCRIPTION_PLANS.find((p) => p.id === (profile?.planId || 'free')) || SUBSCRIPTION_PLANS[0];
  const storageUsedMb = ((profile?.storageUsedBytes || 0) / (1024 * 1024)).toFixed(1);
  const storageLimitMb = plan.storageLimitGb * 1024;

  const filteredProjects = projects.filter((p) => {
    if (filterMode === 'deleted') return Boolean(p.deletedAt);
    if (filterMode === 'archived') return !p.deletedAt && p.status === 'archived';
    return !p.deletedAt && p.status !== 'archived';
  });

  const handleRename = async (proj: Project) => {
    if (!renameValue.trim()) return;
    try {
      await updateProjectFields(proj.id, { title: renameValue.trim().slice(0, 160) });
      setRenamingId(null);
      onRefresh();
      notify('success', 'Project renamed.');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Rename failed.');
    }
  };

  const handleDuplicate = async (proj: Project) => {
    if (!firebaseUser) return;
    try {
      await duplicateProject(firebaseUser.uid, proj);
      onRefresh();
      notify('success', `Duplicated "${proj.title}".`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Duplicate failed.');
    }
  };

  const handleArchive = async (proj: Project) => {
    try {
      await updateProjectFields(proj.id, {
        status: proj.status === 'archived' ? 'draft' : 'archived',
      });
      onRefresh();
      notify('info', proj.status === 'archived' ? 'Project unarchived.' : 'Project archived.');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Update failed.');
    }
  };

  const handleSoftDelete = async (proj: Project) => {
    try {
      await updateProjectFields(proj.id, { deletedAt: new Date().toISOString() });
      onRefresh();
      notify('info', `"${proj.title}" moved to Trash. You can restore it anytime.`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  const handleRestore = async (proj: Project) => {
    try {
      await updateProjectFields(proj.id, { deletedAt: null });
      onRefresh();
      notify('success', `"${proj.title}" restored.`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Restore failed.');
    }
  };

  return (
    <div className="space-y-8">
      {/* Welcome & Primary CTA */}
      <div className="bg-[#12183F] border border-white/10 rounded-xl p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div>
          <p className="text-xs font-medium text-[#00E6FF] mb-1">Production Workspace</p>
          <h1 className="font-display text-2xl lg:text-3xl font-bold text-white">
            Welcome back, {profile?.displayName || 'Director'}
          </h1>
          <p className="text-sm text-slate-300 mt-1">
            Launch a new movie pipeline or resume an active screenplay, storyboard, or timeline cut.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => onNavigateTab('billing')}
            className="px-4 py-2.5 rounded-lg border border-white/15 text-xs font-medium text-white hover:bg-white/5 cursor-pointer"
          >
            Credits & Billing
          </button>
          <button
            type="button"
            onClick={onCreateNew}
            className="px-5 py-2.5 rounded-lg bg-gradient-to-r from-[#0066FF] to-[#8A2BE2] text-xs font-semibold text-white inline-flex items-center gap-2 hover:opacity-95 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Create New Movie
          </button>
        </div>
      </div>

      {/* Studio Metrics Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#12183F] border border-white/10 rounded-xl p-5">
          <p className="text-xs text-slate-400 mb-1">Available Credits</p>
          <p className="font-display text-2xl font-bold text-white tabular-nums">
            {availableCredits.toLocaleString()}
          </p>
          <p className="text-xs text-slate-400 mt-1 font-mono tabular-nums">
            {activeReservedCredits > 0 ? `${activeReservedCredits} reserved` : `${plan.name} plan`}
          </p>
        </div>

        <div className="bg-[#12183F] border border-white/10 rounded-xl p-5">
          <p className="text-xs text-slate-400 mb-1">Active Projects</p>
          <p className="font-display text-2xl font-bold text-white tabular-nums">
            {projects.filter((p) => !p.deletedAt).length}
          </p>
          <p className="text-xs text-slate-400 mt-1 tabular-nums">
            {projects.filter((p) => p.status === 'completed' && !p.deletedAt).length} rendered exports
          </p>
        </div>

        <div className="bg-[#12183F] border border-white/10 rounded-xl p-5">
          <p className="text-xs text-slate-400 mb-1">Storage Usage</p>
          <p className="font-display text-2xl font-bold text-white tabular-nums">
            {storageUsedMb} MB
          </p>
          <p className="text-xs text-slate-400 mt-1 font-mono tabular-nums">
            of {storageLimitMb.toLocaleString()} MB quota
          </p>
        </div>

        <div className="bg-[#12183F] border border-white/10 rounded-xl p-5">
          <p className="text-xs text-slate-400 mb-1">Recent AI Jobs</p>
          <p className="font-display text-2xl font-bold text-white tabular-nums">{jobs.length}</p>
          <p className="text-xs text-slate-400 mt-1 tabular-nums">
            {jobs.filter((j) => j.status === 'processing' || j.status === 'queued').length} running
          </p>
        </div>
      </div>

      {/* Projects List */}
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 className="font-display text-xl font-semibold text-white">Your Movie Projects</h2>
          <div className="flex items-center gap-1 bg-[#070A1F] border border-white/10 p-1 rounded-lg self-start">
            {(['active', 'archived', 'deleted'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setFilterMode(mode)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium capitalize cursor-pointer ${
                  filterMode === mode ? 'bg-[#0066FF] text-white' : 'text-slate-300 hover:text-white'
                }`}
              >
                {mode === 'deleted' ? 'Trash' : mode}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-64 bg-[#12183F] border border-white/10 rounded-xl animate-pulse" />
            ))}
          </div>
        ) : filteredProjects.length === 0 ? (
          <div className="bg-[#12183F] border border-white/10 rounded-xl p-10 text-center">
            <Film className="w-8 h-8 text-[#00E6FF] mx-auto mb-3" />
            <h3 className="font-display text-lg font-semibold text-white mb-1">
              {filterMode === 'active'
                ? 'No active movie projects yet'
                : filterMode === 'archived'
                ? 'No archived projects'
                : 'Trash is empty'}
            </h3>
            <p className="text-sm text-slate-400 max-w-md mx-auto mb-5">
              {filterMode === 'active'
                ? 'Start a new project to generate a movie concept, screenplay, characters, storyboards, and rendered MP4.'
                : 'Projects moved here will appear in this view.'}
            </p>
            {filterMode === 'active' && (
              <button
                type="button"
                onClick={onCreateNew}
                className="px-5 py-2.5 rounded-lg bg-[#0066FF] text-xs font-semibold text-white cursor-pointer"
              >
                Create First Movie
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredProjects.map((proj) => (
              <article
                key={proj.id}
                className="bg-[#12183F] border border-white/10 rounded-xl overflow-hidden flex flex-col"
              >
                <div className="aspect-video bg-[#070A1F]">
                  <MediaImage
                    src={proj.posterUrl}
                    alt={proj.title}
                    fallbackLabel={proj.title}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="p-5 flex-1 flex flex-col justify-between">
                  <div>
                    <p className="text-xs text-slate-400 mb-1">
                      {proj.genre} · {proj.aspectRatio} · {proj.status.replace('_', ' ')}
                    </p>
                    {renamingId === proj.id ? (
                      <div className="flex gap-2 mb-2">
                        <input
                          type="text"
                          value={renameValue}
                          onChange={(e) => setRenameValue(e.target.value)}
                          className="flex-1 px-2.5 py-1 bg-[#070A1F] border border-white/20 rounded text-sm text-white"
                        />
                        <button
                          type="button"
                          onClick={() => handleRename(proj)}
                          className="px-2.5 py-1 bg-[#0066FF] rounded text-xs text-white cursor-pointer"
                        >
                          Save
                        </button>
                      </div>
                    ) : (
                      <h3 className="font-display text-lg font-semibold text-white mb-1 truncate">
                        {proj.title}
                      </h3>
                    )}
                    <p className="text-xs text-slate-300 line-clamp-2 mb-4">
                      {proj.synopsis || proj.prompt}
                    </p>
                  </div>

                  <div className="pt-3 border-t border-white/10 flex flex-wrap items-center justify-between gap-2">
                    {!proj.deletedAt ? (
                      <>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onOpenProject(proj)}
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
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            title="Rename"
                            onClick={() => {
                              setRenamingId(proj.id);
                              setRenameValue(proj.title);
                            }}
                            className="p-1.5 rounded text-slate-400 hover:text-white cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            title="Duplicate"
                            onClick={() => handleDuplicate(proj)}
                            className="p-1.5 rounded text-slate-400 hover:text-white cursor-pointer"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            title={proj.status === 'archived' ? 'Unarchive' : 'Archive'}
                            onClick={() => handleArchive(proj)}
                            className="p-1.5 rounded text-slate-400 hover:text-white cursor-pointer"
                          >
                            <Archive className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            title="Move to Trash"
                            onClick={() => handleSoftDelete(proj)}
                            className="p-1.5 rounded text-slate-400 hover:text-rose-400 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleRestore(proj)}
                        className="px-3 py-1.5 rounded-lg bg-emerald-600/80 hover:bg-emerald-600 text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Restore Project
                      </button>
                    )}
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>

      {/* Recent Jobs Table */}
      {jobs.length > 0 && (
        <div className="bg-[#12183F] border border-white/10 rounded-xl p-6">
          <h2 className="font-display text-lg font-semibold text-white mb-4">
            Recent Generation & Render Jobs
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-white/10 text-slate-400">
                  <th className="py-2.5 pr-4 font-medium">Job Type</th>
                  <th className="py-2.5 pr-4 font-medium">Model / Provider</th>
                  <th className="py-2.5 pr-4 font-medium">Status</th>
                  <th className="py-2.5 text-right font-medium">Credits Charged</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {jobs.slice(0, 8).map((j) => (
                  <tr key={j.id} className="hover:bg-white/[0.02]">
                    <td className="py-2.5 pr-4 text-white capitalize">{j.type.replace('_', ' ')}</td>
                    <td className="py-2.5 pr-4 font-mono text-slate-300">{j.model}</td>
                    <td className="py-2.5 pr-4">
                      <span
                        className={
                          j.status === 'completed'
                            ? 'text-emerald-400'
                            : j.status === 'failed'
                            ? 'text-rose-400'
                            : 'text-[#00E6FF]'
                        }
                      >
                        {j.status}
                      </span>
                    </td>
                    <td className="py-2.5 text-right font-mono tabular-nums text-slate-200">
                      {j.creditsCharged}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
