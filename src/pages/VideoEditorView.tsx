import React, { useEffect, useState } from 'react';
import {
  Play,
  Plus,
  Trash2,
  ArrowLeft,
  ArrowRight,
  Download,
  Upload,
  Film,
  Volume2,
  Save,
} from 'lucide-react';
import { MediaImage } from '../components/MediaImage';
import { useAuth } from '../contexts/AuthContext';
import { apiFetch } from '../lib/apiClient';
import {
  completeJobAndDeductCredits,
  createGenerationJobRecord,
  failJobAndReleaseCredits,
  getProjectBundle,
  makeId,
  pushNotification,
  recordMediaAsset,
  saveTimeline,
  updateProjectFields,
} from '../lib/firestoreStore';
import { CREDIT_COSTS } from '../shared/plans';
import type {
  AspectRatio,
  MediaAsset,
  Project,
  SceneDoc,
  SubtitleCue,
  TimelineClip,
  VideoResolution,
} from '../shared/types';

export const VideoEditorView: React.FC<{
  project: Project | null;
  userAssets: MediaAsset[];
  onRefreshAssets: () => void;
  onBackToStudio: () => void;
  notify: (type: 'success' | 'error' | 'info', msg: string) => void;
}> = ({ project, userAssets, onRefreshAssets, onBackToStudio, notify }) => {
  const { firebaseUser, profile, availableCredits } = useAuth();
  const [scenes, setScenes] = useState<SceneDoc[]>([]);
  const [clips, setClips] = useState<TimelineClip[]>([]);
  const [subtitles, setSubtitles] = useState<SubtitleCue[]>([]);
  const [musicUrl, setMusicUrl] = useState('');
  const [musicTitle, setMusicTitle] = useState('');
  const [sfxUrl, setSfxUrl] = useState('');
  const [sfxTitle, setSfxTitle] = useState('');
  const [selectedClipId, setSelectedClipId] = useState<string | null>(null);

  const [exportFormat, setExportFormat] = useState<'mp4' | 'webm'>('mp4');
  const [exportResolution, setExportResolution] = useState<VideoResolution>(
    project?.resolution || '720p'
  );
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>(project?.aspectRatio || '16:9');
  const [burnSubtitles, setBurnSubtitles] = useState(false);

  const [renderJob, setRenderJob] = useState<{
    jobId: string;
    dbJobId: string;
    progress: number;
    status: string;
  } | null>(null);
  const [finalOutputUrl, setFinalOutputUrl] = useState(project?.finalVideoUrl || '');

  useEffect(() => {
    if (!project || !firebaseUser) return;
    setFinalOutputUrl(project.finalVideoUrl || '');
    getProjectBundle(project.id, firebaseUser.uid)
      .then((bundle) => {
        setScenes(bundle.scenes);
        if (bundle.timeline) {
          setClips(bundle.timeline.clips || []);
          setSubtitles(bundle.timeline.subtitles || []);
          setMusicUrl(bundle.timeline.musicUrl || '');
          setMusicTitle(bundle.timeline.musicTitle || '');
          setSfxUrl(bundle.timeline.sfxUrl || '');
          setSfxTitle(bundle.timeline.sfxTitle || '');
          if (bundle.timeline.exportFormat) setExportFormat(bundle.timeline.exportFormat);
          if (bundle.timeline.exportResolution) setExportResolution(bundle.timeline.exportResolution);
          if (typeof bundle.timeline.burnSubtitles === 'boolean') {
            setBurnSubtitles(bundle.timeline.burnSubtitles);
          }
          if (bundle.timeline.clips?.[0]) setSelectedClipId(bundle.timeline.clips[0].id);
        }
      })
      .catch(() => {});
  }, [project?.id, firebaseUser?.uid]);

  const selectedClip = clips.find((c) => c.id === selectedClipId) || clips[0] || null;

  const handleSaveTimeline = async () => {
    if (!project || !firebaseUser) return;
    try {
      await saveTimeline(project.id, firebaseUser.uid, {
        clips,
        subtitles,
        musicUrl,
        musicTitle,
        sfxUrl,
        sfxTitle,
        exportFormat,
        exportResolution,
        burnSubtitles,
      });
      notify('success', 'Timeline state saved.');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to save timeline.');
    }
  };

  const handleAddMediaClip = (item: {
    type: 'video' | 'image';
    label: string;
    url: string;
    durationSec?: number;
    sceneId?: string;
  }) => {
    const newClip: TimelineClip = {
      id: makeId('clip'),
      sceneId: item.sceneId,
      type: item.type,
      label: item.label,
      url: item.url,
      durationSec: item.durationSec || 5,
      trimStartSec: 0,
      volume: 1,
      transition: 'fade',
      brightness: 0,
      contrast: 1,
      saturation: 1,
      textOverlay: '',
    };
    setClips((prev) => [...prev, newClip]);
    setSelectedClipId(newClip.id);
  };

  const handleUploadMedia = (file: File) => {
    if (!firebaseUser) return;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const res = await apiFetch<{
          url: string;
          sizeBytes: number;
          mimeType: string;
          kind: 'image' | 'video' | 'audio';
          title: string;
        }>('/api/media/upload', {
          method: 'POST',
          body: JSON.stringify({ title: file.name.slice(0, 120), dataUrl: reader.result }),
        });
        await recordMediaAsset(firebaseUser.uid, {
          projectId: project?.id,
          kind: res.kind,
          title: res.title,
          mimeType: res.mimeType,
          url: res.url,
          sizeBytes: res.sizeBytes,
        });
        onRefreshAssets();
        if (res.kind === 'image' || res.kind === 'video') {
          handleAddMediaClip({ type: res.kind, label: res.title, url: res.url, durationSec: 5 });
        } else {
          setMusicUrl(res.url);
          setMusicTitle(res.title);
        }
        notify('success', `Uploaded "${file.name}" to Media Library.`);
      } catch (err) {
        notify('error', err instanceof Error ? err.message : 'Upload failed.');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleStartExport = async () => {
    if (!project || !firebaseUser || !profile) return;
    if (clips.length === 0) {
      notify('info', 'Add at least one image or video clip to the timeline before exporting.');
      return;
    }
    if (availableCredits < CREDIT_COSTS.renderMovie) {
      notify('error', `FFmpeg rendering requires ${CREDIT_COSTS.renderMovie} credits.`);
      return;
    }

    await handleSaveTimeline();
    const dbJob = await createGenerationJobRecord(firebaseUser.uid, {
      projectId: project.id,
      type: 'render',
      provider: 'ffmpeg-local',
      model: `ffmpeg-${exportFormat}-${exportResolution}`,
      creditsReserved: CREDIT_COSTS.renderMovie,
    });

    try {
      const voiceUrls = scenes.map((s) => s.voiceAudioUrl).filter((u): u is string => Boolean(u));
      const res = await apiFetch<{ jobId: string; status: string }>('/api/render/start', {
        method: 'POST',
        body: JSON.stringify({
          projectId: project.id,
          title: project.title,
          aspectRatio,
          resolution: exportResolution,
          format: exportFormat,
          clips,
          voiceAudioUrls: voiceUrls,
          musicUrl: musicUrl || undefined,
          sfxUrl: sfxUrl || undefined,
          subtitles,
          burnSubtitles,
        }),
      });
      await updateProjectFields(project.id, { status: 'rendering' });
      setRenderJob({ jobId: res.jobId, dbJobId: dbJob.id, progress: 10, status: 'queued' });
      notify('info', 'FFmpeg render started in background.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Render failed to start.';
      await failJobAndReleaseCredits({
        uid: firebaseUser.uid,
        jobId: dbJob.id,
        currentBalance: profile.creditsBalance,
        errorMessage: msg,
      });
      notify('error', msg);
    }
  };

  // Poll FFmpeg render job
  useEffect(() => {
    if (!renderJob || !project || !firebaseUser || !profile) return;
    const timer = setInterval(async () => {
      try {
        const res = await apiFetch<{
          status: string;
          progress: number;
          outputUrl?: string;
          thumbnailUrl?: string;
          sizeBytes?: number;
          errorMessage?: string;
        }>(`/api/jobs/${renderJob.jobId}`);

        setRenderJob((prev) =>
          prev ? { ...prev, progress: res.progress, status: res.status } : null
        );

        if (res.status === 'completed' && res.outputUrl) {
          await completeJobAndDeductCredits({
            uid: firebaseUser.uid,
            jobId: renderJob.dbJobId,
            creditsToDeduct: CREDIT_COSTS.renderMovie,
            currentBalance: profile.creditsBalance,
            description: `Render "${project.title}" (${exportFormat.toUpperCase()} ${exportResolution})`,
            outputUrl: res.outputUrl,
          });
          await updateProjectFields(project.id, {
            status: 'completed',
            finalVideoUrl: res.outputUrl,
            ...(res.thumbnailUrl && !project.posterUrl ? { posterUrl: res.thumbnailUrl } : {}),
          });
          await recordMediaAsset(firebaseUser.uid, {
            projectId: project.id,
            kind: 'render',
            title: `${project.title} (${exportFormat.toUpperCase()} ${exportResolution})`,
            mimeType: exportFormat === 'webm' ? 'video/webm' : 'video/mp4',
            url: res.outputUrl,
            sizeBytes: res.sizeBytes || 0,
            durationSec: clips.reduce((acc, c) => acc + c.durationSec, 0),
          });
          await pushNotification(firebaseUser.uid, {
            title: 'Movie Render Complete',
            message: `"${project.title}" finished rendering and is ready to download.`,
            category: 'render',
            projectId: project.id,
          });
          setFinalOutputUrl(res.outputUrl);
          setRenderJob(null);
          onRefreshAssets();
          notify('success', 'Final movie rendered and saved to your Library!');
        } else if (res.status === 'failed' || res.status === 'cancelled') {
          await failJobAndReleaseCredits({
            uid: firebaseUser.uid,
            jobId: renderJob.dbJobId,
            currentBalance: profile.creditsBalance,
            errorMessage: res.errorMessage || 'Render failed.',
            cancelled: res.status === 'cancelled',
          });
          await updateProjectFields(project.id, { status: 'in_production' });
          setRenderJob(null);
          notify('error', res.errorMessage || 'Render failed; reserved credits released.');
        }
      } catch {
        // transient poll retry
      }
    }, 2000);
    return () => clearInterval(timer);
  }, [renderJob?.jobId, project?.id, firebaseUser?.uid, profile?.creditsBalance]);

  if (!project) {
    return (
      <div className="bg-[#12183F] border border-white/10 rounded-xl p-10 text-center">
        <Film className="w-8 h-8 text-[#00E6FF] mx-auto mb-3" />
        <h2 className="font-display text-xl font-semibold text-white mb-2">
          Select a Project to Edit
        </h2>
        <p className="text-sm text-slate-400 mb-5">
          Open any project from your Dashboard or Library to assemble its scenes and render MP4/WebM.
        </p>
        <button
          type="button"
          onClick={onBackToStudio}
          className="px-5 py-2.5 rounded-lg bg-[#0066FF] text-xs font-semibold text-white cursor-pointer"
        >
          Go to Production Studio
        </button>
      </div>
    );
  }

  const totalSec = clips.reduce((acc, c) => acc + (c.durationSec || 0), 0);

  return (
    <div className="space-y-5">
      {/* Editor Header */}
      <div className="bg-[#12183F] border border-white/10 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs text-slate-400">
            Video Editor · {project.title} · {clips.length} clips · {totalSec}s total
          </p>
          <h1 className="font-display text-xl font-bold text-white">Timeline & FFmpeg Export</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onBackToStudio}
            className="px-3.5 py-2 rounded-lg border border-white/15 text-xs text-white hover:bg-white/5 cursor-pointer"
          >
            Back to Studio
          </button>
          <button
            type="button"
            onClick={handleSaveTimeline}
            className="px-3.5 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-medium text-white inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            Save Timeline
          </button>
          {finalOutputUrl && (
            <a
              href={`${finalOutputUrl}?download=1`}
              download
              className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white inline-flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              Download Export
            </a>
          )}
        </div>
      </div>

      {/* Main 3-Pane Editor Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: Media Library Panel */}
        <div className="lg:col-span-3 bg-[#12183F] border border-white/10 rounded-xl p-4 space-y-4 max-h-[540px] overflow-y-auto">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-white">Media Library</h2>
            <label className="px-2.5 py-1 rounded bg-[#0066FF] text-[11px] font-semibold text-white inline-flex items-center gap-1 cursor-pointer">
              <Upload className="w-3 h-3" />
              Upload
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp,video/mp4,video/webm,audio/wav,audio/mpeg"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleUploadMedia(f);
                }}
              />
            </label>
          </div>

          <div className="space-y-2">
            <p className="text-[11px] font-medium text-slate-400">Project Scenes</p>
            {scenes.map((s) => (
              <div
                key={s.id}
                className="bg-[#070A1F] border border-white/10 rounded-lg p-2.5 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <p className="text-xs font-medium text-white truncate">{s.title}</p>
                  <p className="text-[11px] text-slate-400">
                    {s.videoUrl ? 'Video clip' : s.storyboardImageUrl ? 'Storyboard' : 'No media'} · {s.durationSec}s
                  </p>
                </div>
                {(s.videoUrl || s.storyboardImageUrl) && (
                  <button
                    type="button"
                    onClick={() =>
                      handleAddMediaClip({
                        type: s.videoUrl ? 'video' : 'image',
                        label: s.title,
                        url: s.videoUrl || s.storyboardImageUrl || '',
                        durationSec: s.durationSec,
                        sceneId: s.id,
                      })
                    }
                    className="p-1.5 rounded bg-white/10 hover:bg-[#0066FF] text-white cursor-pointer shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>

          <div className="space-y-2 pt-2 border-t border-white/10">
            <p className="text-[11px] font-medium text-slate-400">Uploaded & Generated Assets</p>
            {userAssets.slice(0, 12).map((a) => (
              <div
                key={a.id}
                className="bg-[#070A1F] border border-white/10 rounded-lg p-2.5 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <p className="text-xs font-medium text-white truncate">{a.title}</p>
                  <p className="text-[11px] text-slate-400">{a.kind}</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (a.kind === 'audio') {
                      setMusicUrl(a.url);
                      setMusicTitle(a.title);
                      notify('info', `Assigned "${a.title}" to music track.`);
                    } else {
                      handleAddMediaClip({
                        type: a.kind === 'video' || a.kind === 'render' ? 'video' : 'image',
                        label: a.title,
                        url: a.url,
                        durationSec: a.durationSec || 5,
                      });
                    }
                  }}
                  className="p-1.5 rounded bg-white/10 hover:bg-[#0066FF] text-white cursor-pointer shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Center: Live Monitor */}
        <div className="lg:col-span-5 bg-[#12183F] border border-white/10 rounded-xl p-4 flex flex-col justify-between space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-white">Preview Monitor</h2>
            {finalOutputUrl && (
              <button
                type="button"
                onClick={() => setSelectedClipId(null)}
                className="text-xs text-[#00E6FF] hover:underline cursor-pointer"
              >
                View Latest Export
              </button>
            )}
          </div>

          <div className="aspect-video bg-black rounded-lg overflow-hidden border border-white/10 relative flex items-center justify-center">
            {selectedClip ? (
              selectedClip.type === 'video' ? (
                <video
                  key={selectedClip.id}
                  src={selectedClip.url}
                  controls
                  style={{
                    filter: `brightness(${1 + selectedClip.brightness}) contrast(${selectedClip.contrast}) saturate(${selectedClip.saturation})`,
                  }}
                  className="w-full h-full object-contain"
                />
              ) : (
                <img
                  src={selectedClip.url}
                  alt={selectedClip.label}
                  referrerPolicy="no-referrer"
                  style={{
                    filter: `brightness(${1 + selectedClip.brightness}) contrast(${selectedClip.contrast}) saturate(${selectedClip.saturation})`,
                  }}
                  className="w-full h-full object-contain"
                />
              )
            ) : finalOutputUrl ? (
              <video src={finalOutputUrl} controls className="w-full h-full object-contain" />
            ) : (
              <div className="text-center p-6 text-slate-400 text-xs">
                <Play className="w-7 h-7 mx-auto mb-2 text-[#00E6FF]/60" />
                Add a clip from the Media Library to preview and grade it.
              </div>
            )}
            {selectedClip?.textOverlay && (
              <div className="absolute bottom-4 inset-x-4 text-center pointer-events-none">
                <span className="bg-black/70 px-3 py-1 rounded text-sm font-semibold text-white">
                  {selectedClip.textOverlay}
                </span>
              </div>
            )}
          </div>

          {renderJob && (
            <div className="bg-[#070A1F] border border-[#00E6FF]/40 rounded-lg p-3 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#00E6FF] font-medium">
                  FFmpeg Rendering ({renderJob.status})
                </span>
                <div className="flex items-center gap-3">
                  <span className="font-mono tabular-nums text-white">{renderJob.progress}%</span>
                  <button
                    type="button"
                    onClick={() => apiFetch(`/api/jobs/${renderJob.jobId}/cancel`, { method: 'POST' })}
                    className="text-rose-400 hover:underline cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </div>
              <div className="h-1.5 bg-white/10 rounded-full overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-[#0066FF] to-[#00E6FF] transition-all"
                  style={{ width: `${renderJob.progress}%` }}
                />
              </div>
            </div>
          )}
        </div>

        {/* Right: Properties & FFmpeg Export Controls */}
        <div className="lg:col-span-4 bg-[#12183F] border border-white/10 rounded-xl p-4 space-y-4">
          <h2 className="text-sm font-semibold text-white">Clip Properties & Color Grade</h2>
          {selectedClip ? (
            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-slate-400 mb-1">Duration (sec)</label>
                  <input
                    type="number"
                    min={1}
                    max={30}
                    value={selectedClip.durationSec}
                    onChange={(e) =>
                      setClips((prev) =>
                        prev.map((c) =>
                          c.id === selectedClip.id
                            ? { ...c, durationSec: Math.max(1, Number(e.target.value) || 5) }
                            : c
                        )
                      )
                    }
                    className="w-full px-2.5 py-1.5 bg-[#070A1F] border border-white/10 rounded text-white tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Transition</label>
                  <select
                    value={selectedClip.transition}
                    onChange={(e) =>
                      setClips((prev) =>
                        prev.map((c) =>
                          c.id === selectedClip.id
                            ? { ...c, transition: e.target.value as 'none' | 'fade' }
                            : c
                        )
                      )
                    }
                    className="w-full px-2.5 py-1.5 bg-[#070A1F] border border-white/10 rounded text-white"
                  >
                    <option value="fade">Crossfade</option>
                    <option value="none">Hard Cut</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="flex justify-between text-slate-400 mb-1">
                  <span>Brightness</span>
                  <span className="font-mono tabular-nums">{selectedClip.brightness}</span>
                </label>
                <input
                  type="range"
                  min={-0.4}
                  max={0.4}
                  step={0.05}
                  value={selectedClip.brightness}
                  onChange={(e) =>
                    setClips((prev) =>
                      prev.map((c) =>
                        c.id === selectedClip.id
                          ? { ...c, brightness: Number(e.target.value) }
                          : c
                      )
                    )
                  }
                  className="w-full"
                />
              </div>

              <div>
                <label className="flex justify-between text-slate-400 mb-1">
                  <span>Contrast</span>
                  <span className="font-mono tabular-nums">{selectedClip.contrast}</span>
                </label>
                <input
                  type="range"
                  min={0.6}
                  max={1.6}
                  step={0.05}
                  value={selectedClip.contrast}
                  onChange={(e) =>
                    setClips((prev) =>
                      prev.map((c) =>
                        c.id === selectedClip.id ? { ...c, contrast: Number(e.target.value) } : c
                      )
                    )
                  }
                  className="w-full"
                />
              </div>

              <div>
                <label className="flex justify-between text-slate-400 mb-1">
                  <span>Saturation</span>
                  <span className="font-mono tabular-nums">{selectedClip.saturation}</span>
                </label>
                <input
                  type="range"
                  min={0}
                  max={1.8}
                  step={0.05}
                  value={selectedClip.saturation}
                  onChange={(e) =>
                    setClips((prev) =>
                      prev.map((c) =>
                        c.id === selectedClip.id
                          ? { ...c, saturation: Number(e.target.value) }
                          : c
                      )
                    )
                  }
                  className="w-full"
                />
              </div>

              <div>
                <label className="block text-slate-400 mb-1">Title Overlay Preview</label>
                <input
                  type="text"
                  value={selectedClip.textOverlay || ''}
                  onChange={(e) =>
                    setClips((prev) =>
                      prev.map((c) =>
                        c.id === selectedClip.id ? { ...c, textOverlay: e.target.value } : c
                      )
                    )
                  }
                  placeholder="Optional caption..."
                  className="w-full px-2.5 py-1.5 bg-[#070A1F] border border-white/10 rounded text-white"
                />
              </div>
            </div>
          ) : (
            <p className="text-xs text-slate-400">Select a clip on the timeline to adjust grading.</p>
          )}

          {/* Export Settings */}
          <div className="pt-4 border-t border-white/10 space-y-3 text-xs">
            <h3 className="text-sm font-semibold text-white">FFmpeg Export Pipeline</h3>
            <div className="grid grid-cols-3 gap-2">
              <select
                value={exportFormat}
                onChange={(e) => setExportFormat(e.target.value as 'mp4' | 'webm')}
                className="px-2 py-1.5 bg-[#070A1F] border border-white/10 rounded text-white"
              >
                <option value="mp4">MP4 (H.264)</option>
                <option value="webm">WebM (VP9)</option>
              </select>
              <select
                value={exportResolution}
                onChange={(e) => setExportResolution(e.target.value as VideoResolution)}
                className="px-2 py-1.5 bg-[#070A1F] border border-white/10 rounded text-white"
              >
                <option value="480p">480p</option>
                <option value="720p">720p</option>
                <option value="1080p">1080p</option>
              </select>
              <select
                value={aspectRatio}
                onChange={(e) => setAspectRatio(e.target.value as AspectRatio)}
                className="px-2 py-1.5 bg-[#070A1F] border border-white/10 rounded text-white"
              >
                <option value="16:9">16:9</option>
                <option value="9:16">9:16</option>
                <option value="1:1">1:1</option>
              </select>
            </div>
            <label className="flex items-center gap-2 text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={burnSubtitles}
                onChange={(e) => setBurnSubtitles(e.target.checked)}
              />
              Burn SRT subtitles into video ({subtitles.length} cues)
            </label>
            <button
              type="button"
              disabled={renderJob !== null}
              onClick={handleStartExport}
              className="w-full py-2.5 rounded-lg bg-gradient-to-r from-[#0066FF] to-[#8A2BE2] text-xs font-semibold text-white hover:opacity-95 disabled:opacity-50 cursor-pointer"
            >
              {renderJob
                ? `Rendering (${renderJob.progress}%)...`
                : `Export Final Movie (${CREDIT_COSTS.renderMovie} cr)`}
            </button>
          </div>
        </div>
      </div>

      {/* Bottom: Multi-Track Timeline */}
      <div className="bg-[#12183F] border border-white/10 rounded-xl p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-white">Multi-Track Timeline</h2>
          <span className="text-xs font-mono text-slate-400 tabular-nums">
            Total Runtime: {totalSec}s
          </span>
        </div>

        {/* Video Track */}
        <div className="bg-[#070A1F] border border-white/10 rounded-lg p-3">
          <p className="text-[11px] text-slate-400 mb-2">V1 · Video & Storyboard Track</p>
          {clips.length === 0 ? (
            <p className="text-xs text-slate-500 py-2">
              Empty track. Click + on any scene or asset in the Media Library to add clips.
            </p>
          ) : (
            <div className="flex gap-2 overflow-x-auto pb-1">
              {clips.map((clip, idx) => (
                <div
                  key={clip.id}
                  onClick={() => setSelectedClipId(clip.id)}
                  className={`min-w-[170px] rounded-lg p-2.5 border cursor-pointer transition-colors ${
                    selectedClip?.id === clip.id
                      ? 'bg-[#0066FF]/25 border-[#00E6FF]'
                      : 'bg-[#12183F] border-white/10 hover:border-white/25'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1 mb-1">
                    <span className="text-xs font-semibold text-white truncate">{clip.label}</span>
                    <span className="text-[10px] font-mono text-[#00E6FF] tabular-nums">
                      {clip.durationSec}s
                    </span>
                  </div>
                  <p className="text-[10px] text-slate-400 mb-2">
                    {clip.type} · {clip.transition}
                  </p>
                  <div className="flex items-center justify-between gap-1">
                    <div className="flex gap-1">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={(e) => {
                          e.stopPropagation();
                          if (idx === 0) return;
                          const copy = [...clips];
                          [copy[idx - 1], copy[idx]] = [copy[idx], copy[idx - 1]];
                          setClips(copy);
                        }}
                        className="p-1 rounded bg-white/5 hover:bg-white/15 text-slate-300 disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowLeft className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === clips.length - 1}
                        onClick={(e) => {
                          e.stopPropagation();
                          if (idx === clips.length - 1) return;
                          const copy = [...clips];
                          [copy[idx + 1], copy[idx]] = [copy[idx], copy[idx + 1]];
                          setClips(copy);
                        }}
                        className="p-1 rounded bg-white/5 hover:bg-white/15 text-slate-300 disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowRight className="w-3 h-3" />
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setClips((prev) => prev.filter((c) => c.id !== clip.id));
                      }}
                      className="p-1 rounded bg-white/5 hover:bg-rose-500/30 text-slate-300 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Audio & Subtitle Tracks Summary */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          <div className="bg-[#070A1F] border border-white/10 rounded-lg p-3 flex items-center justify-between">
            <div className="flex items-center gap-2 min-w-0">
              <Volume2 className="w-4 h-4 text-[#00E6FF] shrink-0" />
              <span className="text-slate-300 truncate">
                A1 Music/SFX: {musicTitle || sfxTitle || 'No soundtrack attached'}
              </span>
            </div>
            {(musicUrl || sfxUrl) && (
              <button
                type="button"
                onClick={() => {
                  setMusicUrl('');
                  setMusicTitle('');
                  setSfxUrl('');
                  setSfxTitle('');
                }}
                className="text-rose-400 hover:underline shrink-0 cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>
          <div className="bg-[#070A1F] border border-white/10 rounded-lg p-3 flex items-center justify-between">
            <span className="text-slate-300">
              T1 Subtitles: {subtitles.length} timed cues
            </span>
            <span className="font-mono text-[#00E6FF]">
              {burnSubtitles ? 'Burn-in ON' : 'Burn-in OFF'}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
