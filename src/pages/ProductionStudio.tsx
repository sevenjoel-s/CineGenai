import React, { useEffect, useState } from 'react';
import {
  Wand2,
  FileText,
  Users,
  Clapperboard,
  Volume2,
  Music,
  Subtitles,
  Bot,
  Sliders,
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  RefreshCw,
  Check,
  Download,
  Upload,
  X,
} from 'lucide-react';
import { MediaImage } from '../components/MediaImage';
import { useAuth } from '../contexts/AuthContext';
import { apiFetch } from '../lib/apiClient';
import {
  completeJobAndDeductCredits,
  createGenerationJobRecord,
  createProject,
  deleteCharacterDoc,
  deleteSceneDoc,
  failJobAndReleaseCredits,
  getProjectBundle,
  makeId,
  pushNotification,
  recordMediaAsset,
  saveCharacter,
  saveProjectScript,
  saveScene,
  saveTimeline,
  updateProjectFields,
} from '../lib/firestoreStore';
import { CREDIT_COSTS, GENRES, PROMPT_TEMPLATES, VISUAL_STYLES, VOICES } from '../shared/plans';
import type {
  AspectRatio,
  CharacterDoc,
  FormatType,
  Project,
  SceneDoc,
  ScriptDoc,
  SubtitleCue,
  TimelineDoc,
  VideoResolution,
} from '../shared/types';

type StudioStage = 'idea' | 'concept' | 'script' | 'characters' | 'storyboard' | 'audio' | 'trailer';

export const ProductionStudio: React.FC<{
  activeProject: Project | null;
  initialPromptDraft?: { prompt: string; genre?: string; style?: string } | null;
  onProjectChange: (proj: Project) => void;
  onOpenEditor: (proj: Project) => void;
  notify: (type: 'success' | 'error' | 'info', msg: string) => void;
}> = ({ activeProject, initialPromptDraft, onProjectChange, onOpenEditor, notify }) => {
  const { firebaseUser, profile, availableCredits } = useAuth();
  const [stage, setStage] = useState<StudioStage>('idea');
  const [savingLabel, setSavingLabel] = useState<'Saved' | 'Saving...'>('Saved');
  const [busyAction, setBusyAction] = useState<string | null>(null);

  // Project fields
  const [project, setProject] = useState<Project | null>(activeProject);
  const [prompt, setPrompt] = useState(
    activeProject?.prompt ||
      initialPromptDraft?.prompt ||
      'Create a science-fiction movie about humans discovering an ancient alien civilization beneath Antarctica.'
  );
  const [title, setTitle] = useState(activeProject?.title || 'Untitled Movie Project');
  const [genre, setGenre] = useState(activeProject?.genre || initialPromptDraft?.genre || 'Science Fiction');
  const [visualStyle, setVisualStyle] = useState(
    activeProject?.visualStyle || initialPromptDraft?.style || 'Cinematic Live Action'
  );
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>(activeProject?.aspectRatio || '16:9');
  const [resolution, setResolution] = useState<VideoResolution>(activeProject?.resolution || '720p');
  const [formatType, setFormatType] = useState<FormatType>(activeProject?.formatType || 'short_film');
  const [language, setLanguage] = useState(activeProject?.language || 'English');

  // Concept fields
  const [tagline, setTagline] = useState(activeProject?.tagline || '');
  const [synopsis, setSynopsis] = useState(activeProject?.synopsis || '');
  const [theme, setTheme] = useState(activeProject?.theme || '');
  const [conflict, setConflict] = useState(activeProject?.conflict || '');
  const [actsSummary, setActsSummary] = useState(activeProject?.actsSummary || '');
  const [posterPrompt, setPosterPrompt] = useState(activeProject?.posterPrompt || '');
  const [posterUrl, setPosterUrl] = useState(activeProject?.posterUrl || '');

  // Sub-collections
  const [scriptDoc, setScriptDoc] = useState<ScriptDoc | null>(null);
  const [characters, setCharacters] = useState<CharacterDoc[]>([]);
  const [scenes, setScenes] = useState<SceneDoc[]>([]);
  const [timeline, setTimeline] = useState<TimelineDoc | null>(null);

  // Audio / Subtitles / Trailer states
  const [musicPrompt, setMusicPrompt] = useState('Atmospheric sci-fi orchestral tension with deep cellos and crystalline chimes');
  const [sfxPreset, setSfxPreset] = useState<'rain' | 'wind' | 'thunder' | 'fire' | 'explosion' | 'footsteps' | 'spaceship' | 'magic' | 'mechanical'>('wind');
  const [targetSubLanguage, setTargetSubLanguage] = useState('Spanish');
  const [srtText, setSrtText] = useState('');
  const [trailerDuration, setTrailerDuration] = useState(30);
  const [trailerPlatform, setTrailerPlatform] = useState('YouTube');
  const [trailerPlan, setTrailerPlan] = useState<{
    hookTitleCard: string;
    endTitleCard: string;
    musicCuePrompt: string;
    selectedClips: Array<{ sceneId: string; title: string; clipDurationSec: number; captionOverlay: string }>;
  } | null>(null);

  // Active video polling map
  const [pollingJobs, setPollingJobs] = useState<Record<string, { jobId: string; dbJobId: string }>>({});

  // AI Movie Assistant drawer
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [assistantHistory, setAssistantHistory] = useState<Array<{ role: 'user' | 'assistant'; text: string }>>([]);
  const [assistantInput, setAssistantInput] = useState('');

  useEffect(() => {
    if (!activeProject || !firebaseUser) {
      setProject(null);
      setScriptDoc(null);
      setCharacters([]);
      setScenes([]);
      setTimeline(null);
      return;
    }

    setProject(activeProject);
    setTitle(activeProject.title);
    setPrompt(activeProject.prompt);
    setGenre(activeProject.genre);
    setVisualStyle(activeProject.visualStyle);
    setAspectRatio(activeProject.aspectRatio);
    setResolution(activeProject.resolution);
    setFormatType(activeProject.formatType);
    setLanguage(activeProject.language);
    setTagline(activeProject.tagline || '');
    setSynopsis(activeProject.synopsis || '');
    setTheme(activeProject.theme || '');
    setConflict(activeProject.conflict || '');
    setActsSummary(activeProject.actsSummary || '');
    setPosterPrompt(activeProject.posterPrompt || '');
    setPosterUrl(activeProject.posterUrl || '');

    getProjectBundle(activeProject.id, firebaseUser.uid)
      .then((bundle) => {
        setScriptDoc(bundle.script);
        setCharacters(bundle.characters);
        setScenes(bundle.scenes);
        setTimeline(bundle.timeline);
      })
      .catch((err) => notify('error', err instanceof Error ? err.message : 'Failed to load project.'));
  }, [activeProject?.id, firebaseUser?.uid]);

  // Helper to ensure a Firestore project exists before running stage actions
  const ensureSavedProject = async (): Promise<Project> => {
    if (!firebaseUser) throw new Error('Please sign in first.');
    if (project) return project;
    const created = await createProject(firebaseUser.uid, {
      title: title.trim() || 'Untitled Movie',
      prompt,
      genre,
      visualStyle,
      aspectRatio,
      resolution,
      formatType,
      language,
    });
    setProject(created);
    onProjectChange(created);
    return created;
  };

  // Run an AI operation with real credit reserve -> complete/deduct or fail/release
  const executeTrackedJob = async <T,>(params: {
    type: Parameters<typeof createGenerationJobRecord>[1]['type'];
    provider: string;
    model: string;
    creditCost: number;
    projectId?: string;
    sceneId?: string;
    description: string;
    run: () => Promise<{ result: T; outputUrl?: string }>;
  }): Promise<T> => {
    if (!firebaseUser || !profile) throw new Error('Sign in required.');
    if (availableCredits < params.creditCost) {
      throw new Error(
        `Insufficient credits (${availableCredits} available, ${params.creditCost} required). Upgrade or request credits.`
      );
    }
    const job = await createGenerationJobRecord(firebaseUser.uid, {
      projectId: params.projectId,
      sceneId: params.sceneId,
      type: params.type,
      provider: params.provider,
      model: params.model,
      creditsReserved: params.creditCost,
    });
    try {
      const { result, outputUrl } = await params.run();
      await completeJobAndDeductCredits({
        uid: firebaseUser.uid,
        jobId: job.id,
        creditsToDeduct: params.creditCost,
        currentBalance: profile.creditsBalance,
        description: params.description,
        outputUrl,
      });
      return result;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Generation failed';
      await failJobAndReleaseCredits({
        uid: firebaseUser.uid,
        jobId: job.id,
        currentBalance: profile.creditsBalance,
        errorMessage: msg,
      });
      throw err;
    }
  };

  const handleSaveProjectMeta = async () => {
    if (!firebaseUser) return;
    setSavingLabel('Saving...');
    try {
      const proj = await ensureSavedProject();
      const fields = {
        title: title.trim() || 'Untitled Movie',
        prompt,
        genre,
        visualStyle,
        aspectRatio,
        resolution,
        formatType,
        language,
        tagline,
        synopsis,
        theme,
        conflict,
        actsSummary,
        posterPrompt,
        posterUrl,
      };
      await updateProjectFields(proj.id, fields);
      const updated = { ...proj, ...fields };
      setProject(updated);
      onProjectChange(updated);
      notify('success', 'Project saved.');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Save failed.');
    } finally {
      setSavingLabel('Saved');
    }
  };

  const handleImprovePrompt = async () => {
    if (!prompt.trim()) return;
    setBusyAction('improve-prompt');
    try {
      const proj = await ensureSavedProject();
      const improved = await executeTrackedJob({
        type: 'concept',
        provider: 'google-gemini',
        model: 'gemini-4-hydrogen',
        creditCost: CREDIT_COSTS.improvePrompt,
        projectId: proj.id,
        description: 'AI prompt enhancement',
        run: async () => {
          const res = await apiFetch<{ improvedPrompt: string }>('/api/ai/improve-prompt', {
            method: 'POST',
            body: JSON.stringify({ prompt, genre, visualStyle }),
          });
          return { result: res.improvedPrompt };
        },
      });
      setPrompt(improved);
      await updateProjectFields(proj.id, { prompt: improved });
      notify('success', 'Prompt enhanced with cinematic detail.');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Prompt improvement failed.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleGenerateConcept = async () => {
    setBusyAction('concept');
    try {
      const proj = await ensureSavedProject();
      const concept = await executeTrackedJob({
        type: 'concept',
        provider: 'google-gemini',
        model: 'gemini-4-hydrogen',
        creditCost: CREDIT_COSTS.concept,
        projectId: proj.id,
        description: `Generate concept for "${title}"`,
        run: async () => {
          const res = await apiFetch<{
            title: string;
            tagline: string;
            synopsis: string;
            theme: string;
            conflict: string;
            actsSummary: string;
            posterPrompt: string;
            estimatedDurationSec: number;
          }>('/api/ai/concept', {
            method: 'POST',
            body: JSON.stringify({ prompt, genre, visualStyle, formatType, language }),
          });
          return { result: res };
        },
      });

      setTitle(concept.title);
      setTagline(concept.tagline);
      setSynopsis(concept.synopsis);
      setTheme(concept.theme);
      setConflict(concept.conflict);
      setActsSummary(concept.actsSummary);
      setPosterPrompt(concept.posterPrompt);
      await updateProjectFields(proj.id, {
        ...concept,
        prompt,
        genre,
        visualStyle,
        aspectRatio,
        resolution,
        formatType,
        language,
        status: 'in_production',
      });
      setStage('concept');
      notify('success', 'Movie concept generated and saved.');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Concept generation failed.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleGeneratePoster = async (quality: 'standard' | 'high' = 'standard') => {
    const usePrompt = posterPrompt || `${title} movie poster, ${visualStyle}, ${genre}, dramatic lighting`;
    setBusyAction('poster');
    try {
      const proj = await ensureSavedProject();
      const cost = quality === 'high' ? CREDIT_COSTS.imageHigh : CREDIT_COSTS.imageStandard;
      const asset = await executeTrackedJob({
        type: 'character_image',
        provider: 'google-gemini',
        model: quality === 'high' ? 'gemini-nano-banana-2.1' : 'gemini-3.1-flash-lite-image',
        creditCost: cost,
        projectId: proj.id,
        description: `Generate poster for "${title}"`,
        run: async () => {
          const res = await apiFetch<{ url: string; sizeBytes: number; mimeType: string }>(
            '/api/ai/generate-image',
            {
              method: 'POST',
              body: JSON.stringify({
                prompt: usePrompt,
                aspectRatio: '3:4',
                quality,
              }),
            }
          );
          return { result: res, outputUrl: res.url };
        },
      });

      setPosterUrl(asset.url);
      await updateProjectFields(proj.id, { posterUrl: asset.url });
      await recordMediaAsset(firebaseUser!.uid, {
        projectId: proj.id,
        kind: 'image',
        title: `${title} Poster`,
        mimeType: asset.mimeType,
        url: asset.url,
        sizeBytes: asset.sizeBytes,
      });
      notify('success', 'Movie poster generated and added to your Media Library.');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Poster generation failed.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleGenerateScreenplay = async () => {
    setBusyAction('script');
    try {
      const proj = await ensureSavedProject();
      const data = await executeTrackedJob({
        type: 'script',
        provider: 'google-gemini',
        model: 'gemini-4-hydrogen',
        creditCost: CREDIT_COSTS.script,
        projectId: proj.id,
        description: `Generate screenplay for "${title}"`,
        run: async () => {
          const res = await apiFetch<{
            logline: string;
            synopsis: string;
            actsCount: number;
            screenplayText: string;
          }>('/api/ai/screenplay', {
            method: 'POST',
            body: JSON.stringify({
              title,
              synopsis: synopsis || prompt,
              genre,
              visualStyle,
              formatType,
              language,
            }),
          });
          return { result: res };
        },
      });
      const saved = await saveProjectScript(proj.id, firebaseUser!.uid, data, scriptDoc?.id);
      setScriptDoc(saved);
      await pushNotification(firebaseUser!.uid, {
        title: 'Screenplay Ready',
        message: `Screenplay generated for "${title}".`,
        category: 'script',
        projectId: proj.id,
      });
      setStage('script');
      notify('success', 'Screenplay generated and saved.');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Screenplay generation failed.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleSaveScriptEdits = async () => {
    if (!project || !firebaseUser || !scriptDoc) return;
    setSavingLabel('Saving...');
    try {
      const saved = await saveProjectScript(
        project.id,
        firebaseUser.uid,
        {
          logline: scriptDoc.logline,
          synopsis: scriptDoc.synopsis,
          actsCount: scriptDoc.actsCount,
          screenplayText: scriptDoc.screenplayText,
        },
        scriptDoc.id
      );
      setScriptDoc(saved);
      notify('success', 'Screenplay edits saved.');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to save screenplay.');
    } finally {
      setSavingLabel('Saved');
    }
  };

  const handleGenerateCharacters = async () => {
    setBusyAction('characters');
    try {
      const proj = await ensureSavedProject();
      const items = await executeTrackedJob({
        type: 'script',
        provider: 'google-gemini',
        model: 'gemini-4-hydrogen',
        creditCost: CREDIT_COSTS.characters,
        projectId: proj.id,
        description: `Generate cast for "${title}"`,
        run: async () => {
          const res = await apiFetch<{ characters: Array<Omit<CharacterDoc, 'id' | 'projectId' | 'ownerId'>> }>(
            '/api/ai/characters',
            {
              method: 'POST',
              body: JSON.stringify({
                title,
                synopsis: synopsis || prompt,
                screenplayText: scriptDoc?.screenplayText || prompt,
                visualStyle,
              }),
            }
          );
          return { result: res.characters };
        },
      });
      const savedList: CharacterDoc[] = [];
      for (const c of items) {
        const saved = await saveCharacter(proj.id, firebaseUser!.uid, c);
        savedList.push(saved);
      }
      setCharacters((prev) => [...prev, ...savedList]);
      setStage('characters');
      notify('success', `Generated ${savedList.length} character profiles.`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Character generation failed.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleGenerateCharacterPortrait = async (char: CharacterDoc) => {
    if (!project || !firebaseUser) return;
    setBusyAction(`char-${char.id}`);
    try {
      const asset = await executeTrackedJob({
        type: 'character_image',
        provider: 'google-gemini',
        model: 'gemini-3.1-flash-lite-image',
        creditCost: CREDIT_COSTS.imageStandard,
        projectId: project.id,
        description: `Portrait for character ${char.name}`,
        run: async () => {
          const res = await apiFetch<{ url: string; sizeBytes: number; mimeType: string }>(
            '/api/ai/generate-image',
            {
              method: 'POST',
              body: JSON.stringify({
                prompt: `${char.identityPrompt}, ${visualStyle}, studio character portrait, clean framing`,
                aspectRatio: '1:1',
                quality: 'standard',
              }),
            }
          );
          return { result: res, outputUrl: res.url };
        },
      });
      const updated = await saveCharacter(
        project.id,
        firebaseUser.uid,
        { ...char, referenceImageUrl: asset.url },
        char.id
      );
      setCharacters((prev) => prev.map((c) => (c.id === char.id ? updated : c)));
      await recordMediaAsset(firebaseUser.uid, {
        projectId: project.id,
        kind: 'image',
        title: `${char.name} Portrait`,
        mimeType: asset.mimeType,
        url: asset.url,
        sizeBytes: asset.sizeBytes,
      });
      notify('success', `Reference portrait generated for ${char.name}.`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Portrait generation failed.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleGenerateStoryboardPlan = async () => {
    setBusyAction('storyboard-plan');
    try {
      const proj = await ensureSavedProject();
      const rawScenes = await executeTrackedJob({
        type: 'script',
        provider: 'google-gemini',
        model: 'gemini-4-hydrogen',
        creditCost: CREDIT_COSTS.storyboardPlan,
        projectId: proj.id,
        description: `Storyboard breakdown for "${title}"`,
        run: async () => {
          const res = await apiFetch<{
            scenes: Array<
              Omit<SceneDoc, 'id' | 'projectId' | 'ownerId' | 'status' | 'approved'>
            >;
          }>('/api/ai/storyboard-plan', {
            method: 'POST',
            body: JSON.stringify({
              title,
              visualStyle,
              screenplayText: scriptDoc?.screenplayText || synopsis || prompt,
              characters: characters.map((c) => ({ name: c.name, identityPrompt: c.identityPrompt })),
            }),
          });
          return { result: res.scenes };
        },
      });
      const savedScenes: SceneDoc[] = [];
      for (let i = 0; i < rawScenes.length; i++) {
        const s = rawScenes[i];
        const saved = await saveScene(proj.id, firebaseUser!.uid, {
          ...s,
          orderIndex: scenes.length + i,
          status: 'planned',
          approved: false,
        });
        savedScenes.push(saved);
      }
      setScenes((prev) => [...prev, ...savedScenes]);
      setStage('storyboard');
      notify('success', `Added ${savedScenes.length} storyboard scenes.`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Storyboard breakdown failed.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleGenerateSceneStoryboardImage = async (scene: SceneDoc) => {
    if (!project || !firebaseUser) return;
    setBusyAction(`sb-img-${scene.id}`);
    try {
      const charRef = characters.find((c) => c.referenceImageUrl)?.referenceImageUrl;
      const asset = await executeTrackedJob({
        type: 'storyboard_image',
        provider: 'google-gemini',
        model: 'gemini-3.1-flash-lite-image',
        creditCost: CREDIT_COSTS.imageStandard,
        projectId: project.id,
        sceneId: scene.id,
        description: `Storyboard frame: ${scene.title}`,
        run: async () => {
          const res = await apiFetch<{ url: string; sizeBytes: number; mimeType: string }>(
            '/api/ai/generate-image',
            {
              method: 'POST',
              body: JSON.stringify({
                prompt: `${scene.visualPrompt}, ${scene.lighting || ''}, ${scene.cameraAngle || ''}, ${visualStyle}`,
                aspectRatio: aspectRatio === '9:16' ? '9:16' : aspectRatio === '1:1' ? '1:1' : '16:9',
                quality: 'standard',
                referenceImageUrl: charRef,
              }),
            }
          );
          return { result: res, outputUrl: res.url };
        },
      });
      const updated = await saveScene(
        project.id,
        firebaseUser.uid,
        {
          ...scene,
          storyboardImageUrl: asset.url,
          status: scene.videoUrl ? 'completed' : 'storyboarded',
        },
        scene.id
      );
      setScenes((prev) => prev.map((s) => (s.id === scene.id ? updated : s)));
      await recordMediaAsset(firebaseUser.uid, {
        projectId: project.id,
        kind: 'image',
        title: `Storyboard: ${scene.title}`,
        mimeType: asset.mimeType,
        url: asset.url,
        sizeBytes: asset.sizeBytes,
      });
      notify('success', `Storyboard image ready for "${scene.title}".`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Storyboard image generation failed.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleGenerateSceneVideo = async (scene: SceneDoc) => {
    if (!project || !firebaseUser || !profile) return;
    if (availableCredits < CREDIT_COSTS.videoClip) {
      notify('error', `Video generation requires ${CREDIT_COSTS.videoClip} credits.`);
      return;
    }

    const dbJob = await createGenerationJobRecord(firebaseUser.uid, {
      projectId: project.id,
      sceneId: scene.id,
      type: 'video',
      provider: 'gemini-omni',
      model: 'gemini-omni-1.2-flash',
      creditsReserved: CREDIT_COSTS.videoClip,
    });

    try {
      const submitted = await apiFetch<{ jobId: string }>('/api/ai/generate-video', {
        method: 'POST',
        body: JSON.stringify({
          projectId: project.id,
          sceneId: scene.id,
          prompt: `${scene.visualPrompt}. Camera: ${scene.cameraMovement || 'cinematic motion'}.`,
          aspectRatio: aspectRatio === '9:16' ? '9:16' : '16:9',
          durationSec: Math.max(3, Math.min(15, scene.durationSec || 6)),
          resolution,
          referenceImageUrl: scene.storyboardImageUrl || characters.find((c) => c.referenceImageUrl)?.referenceImageUrl,
        }),
      });

      await saveScene(project.id, firebaseUser.uid, { ...scene, status: 'generating' }, scene.id);
      setScenes((prev) => prev.map((s) => (s.id === scene.id ? { ...s, status: 'generating' } : s)));
      setPollingJobs((prev) => ({ ...prev, [scene.id]: { jobId: submitted.jobId, dbJobId: dbJob.id } }));
      notify('info', `Video generation queued for "${scene.title}".`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to queue video job.';
      await failJobAndReleaseCredits({
        uid: firebaseUser.uid,
        jobId: dbJob.id,
        currentBalance: profile.creditsBalance,
        errorMessage: msg,
      });
      notify('error', msg);
    }
  };

  // Poll active video jobs
  useEffect(() => {
    const entries = Object.entries(pollingJobs);
    if (entries.length === 0 || !project || !firebaseUser || !profile) return;

    const timer = setInterval(async () => {
      for (const [sceneId, { jobId, dbJobId }] of entries) {
        try {
          const status = await apiFetch<{
            status: string;
            outputUrl?: string;
            sizeBytes?: number;
            errorMessage?: string;
          }>(`/api/jobs/${jobId}`);

          if (status.status === 'completed' && status.outputUrl) {
            await completeJobAndDeductCredits({
              uid: firebaseUser.uid,
              jobId: dbJobId,
              creditsToDeduct: CREDIT_COSTS.videoClip,
              currentBalance: profile.creditsBalance,
              description: `Video clip for scene ${sceneId}`,
              outputUrl: status.outputUrl,
            });
            const scene = scenes.find((s) => s.id === sceneId);
            if (scene) {
              const updated = await saveScene(
                project.id,
                firebaseUser.uid,
                { ...scene, videoUrl: status.outputUrl, status: 'completed' },
                scene.id
              );
              setScenes((prev) => prev.map((s) => (s.id === sceneId ? updated : s)));
              await recordMediaAsset(firebaseUser.uid, {
                projectId: project.id,
                kind: 'video',
                title: `Video: ${scene.title}`,
                mimeType: 'video/mp4',
                url: status.outputUrl,
                sizeBytes: status.sizeBytes || 0,
                durationSec: scene.durationSec,
              });
            }
            await pushNotification(firebaseUser.uid, {
              title: 'Scene Video Ready',
              message: `Generated video clip completed for project "${project.title}".`,
              category: 'video',
              projectId: project.id,
            });
            setPollingJobs((prev) => {
              const copy = { ...prev };
              delete copy[sceneId];
              return copy;
            });
            notify('success', 'Scene video generation completed.');
          } else if (status.status === 'failed' || status.status === 'cancelled') {
            await failJobAndReleaseCredits({
              uid: firebaseUser.uid,
              jobId: dbJobId,
              currentBalance: profile.creditsBalance,
              errorMessage: status.errorMessage || 'Video job did not complete.',
              cancelled: status.status === 'cancelled',
            });
            const scene = scenes.find((s) => s.id === sceneId);
            if (scene) {
              const updated = await saveScene(
                project.id,
                firebaseUser.uid,
                { ...scene, status: 'failed' },
                scene.id
              );
              setScenes((prev) => prev.map((s) => (s.id === sceneId ? updated : s)));
            }
            setPollingJobs((prev) => {
              const copy = { ...prev };
              delete copy[sceneId];
              return copy;
            });
            notify('error', status.errorMessage || 'Video generation failed; reserved credits released.');
          }
        } catch {
          // keep polling on transient network error
        }
      }
    }, 3500);

    return () => clearInterval(timer);
  }, [pollingJobs, project?.id, firebaseUser?.uid, profile?.creditsBalance, scenes]);

  const handleCancelVideoJob = async (sceneId: string) => {
    const entry = pollingJobs[sceneId];
    if (!entry) return;
    try {
      await apiFetch(`/api/jobs/${entry.jobId}/cancel`, { method: 'POST' });
    } catch {
      // handled on next poll
    }
  };

  const handleGenerateSceneVoice = async (scene: SceneDoc) => {
    if (!project || !firebaseUser) return;
    const text = scene.dialogue?.trim() || scene.action?.trim() || scene.title;
    const firstChar = characters[0];
    setBusyAction(`voice-${scene.id}`);
    try {
      const asset = await executeTrackedJob({
        type: 'voice',
        provider: 'google-gemini',
        model: 'gemini-3.8-flash-lite-tts',
        creditCost: CREDIT_COSTS.voiceLine,
        projectId: project.id,
        sceneId: scene.id,
        description: `Voiceover for ${scene.title}`,
        run: async () => {
          const res = await apiFetch<{ url: string; sizeBytes: number; mimeType: string }>(
            '/api/ai/generate-voice',
            {
              method: 'POST',
              body: JSON.stringify({
                text,
                voiceName: firstChar?.voiceName || 'Kore',
                style: scene.mood ? `${scene.mood} cinematic delivery` : 'Cinematic narration',
              }),
            }
          );
          return { result: res, outputUrl: res.url };
        },
      });
      const updated = await saveScene(
        project.id,
        firebaseUser.uid,
        { ...scene, voiceAudioUrl: asset.url },
        scene.id
      );
      setScenes((prev) => prev.map((s) => (s.id === scene.id ? updated : s)));
      await recordMediaAsset(firebaseUser.uid, {
        projectId: project.id,
        kind: 'audio',
        title: `Dialogue: ${scene.title}`,
        mimeType: asset.mimeType,
        url: asset.url,
        sizeBytes: asset.sizeBytes,
      });
      notify('success', `Dialogue WAV generated for "${scene.title}".`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Voice generation failed.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleGenerateMusic = async () => {
    setBusyAction('music');
    try {
      const proj = await ensureSavedProject();
      const asset = await executeTrackedJob({
        type: 'music',
        provider: 'google-gemini',
        model: 'lyria-3-clip-preview',
        creditCost: CREDIT_COSTS.musicTrack,
        projectId: proj.id,
        description: `Soundtrack for "${title}"`,
        run: async () => {
          const res = await apiFetch<{ url: string; lyrics: string; sizeBytes: number; mimeType: string }>(
            '/api/ai/generate-music',
            {
              method: 'POST',
              body: JSON.stringify({ prompt: musicPrompt, mode: 'clip' }),
            }
          );
          return { result: res, outputUrl: res.url };
        },
      });
      const nextTimeline = await saveTimeline(proj.id, firebaseUser!.uid, {
        clips: timeline?.clips || [],
        subtitles: timeline?.subtitles || [],
        musicUrl: asset.url,
        musicTitle: musicPrompt.slice(0, 80),
        sfxUrl: timeline?.sfxUrl || '',
        sfxTitle: timeline?.sfxTitle || '',
        exportFormat: timeline?.exportFormat || 'mp4',
        exportResolution: timeline?.exportResolution || resolution,
        burnSubtitles: timeline?.burnSubtitles || false,
      });
      setTimeline(nextTimeline);
      await recordMediaAsset(firebaseUser!.uid, {
        projectId: proj.id,
        kind: 'audio',
        title: `Score: ${title}`,
        mimeType: asset.mimeType,
        url: asset.url,
        sizeBytes: asset.sizeBytes,
      });
      notify('success', 'Soundtrack generated and attached to project timeline.');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Music generation failed.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleSynthesizeSfx = async () => {
    setBusyAction('sfx');
    try {
      const proj = await ensureSavedProject();
      const asset = await executeTrackedJob({
        type: 'sfx',
        provider: 'ffmpeg-acoustic',
        model: 'ffmpeg-lavfi',
        creditCost: CREDIT_COSTS.sfxSynth,
        projectId: proj.id,
        description: `Acoustic SFX (${sfxPreset})`,
        run: async () => {
          const res = await apiFetch<{ url: string; sizeBytes: number; mimeType: string; title: string }>(
            '/api/ai/generate-sfx',
            {
              method: 'POST',
              body: JSON.stringify({ preset: sfxPreset, durationSec: 5 }),
            }
          );
          return { result: res, outputUrl: res.url };
        },
      });
      const nextTimeline = await saveTimeline(proj.id, firebaseUser!.uid, {
        clips: timeline?.clips || [],
        subtitles: timeline?.subtitles || [],
        musicUrl: timeline?.musicUrl || '',
        musicTitle: timeline?.musicTitle || '',
        sfxUrl: asset.url,
        sfxTitle: asset.title,
        exportFormat: timeline?.exportFormat || 'mp4',
        exportResolution: timeline?.exportResolution || resolution,
        burnSubtitles: timeline?.burnSubtitles || false,
      });
      setTimeline(nextTimeline);
      await recordMediaAsset(firebaseUser!.uid, {
        projectId: proj.id,
        kind: 'audio',
        title: asset.title,
        mimeType: asset.mimeType,
        url: asset.url,
        sizeBytes: asset.sizeBytes,
      });
      notify('success', `${asset.title} synthesized and attached.`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'SFX synthesis failed.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleGenerateSubtitles = async () => {
    if (scenes.length === 0) {
      notify('info', 'Create at least one scene first to generate subtitles.');
      return;
    }
    setBusyAction('subtitles');
    try {
      const proj = await ensureSavedProject();
      const res = await executeTrackedJob({
        type: 'script',
        provider: 'google-gemini',
        model: 'gemini-4-hydrogen',
        creditCost: CREDIT_COSTS.subtitles,
        projectId: proj.id,
        description: `Generate & translate subtitles (${targetSubLanguage})`,
        run: async () => {
          const out = await apiFetch<{ subtitles: SubtitleCue[]; srt: string; translatedSrt: string }>(
            '/api/ai/subtitles',
            {
              method: 'POST',
              body: JSON.stringify({
                scenes: scenes.map((s) => ({
                  title: s.title,
                  dialogue: s.dialogue || s.action || s.title,
                  durationSec: s.durationSec,
                })),
                targetLanguage: targetSubLanguage,
              }),
            }
          );
          return { result: out };
        },
      });
      setSrtText(res.translatedSrt || res.srt);
      const nextTimeline = await saveTimeline(proj.id, firebaseUser!.uid, {
        clips: timeline?.clips || [],
        subtitles: res.subtitles,
        musicUrl: timeline?.musicUrl || '',
        musicTitle: timeline?.musicTitle || '',
        sfxUrl: timeline?.sfxUrl || '',
        sfxTitle: timeline?.sfxTitle || '',
        exportFormat: timeline?.exportFormat || 'mp4',
        exportResolution: timeline?.exportResolution || resolution,
        burnSubtitles: true,
      });
      setTimeline(nextTimeline);
      notify('success', `Generated ${res.subtitles.length} timed subtitle cues in ${targetSubLanguage}.`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Subtitle generation failed.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleGenerateTrailerPlan = async () => {
    if (scenes.length === 0) {
      notify('info', 'Generate storyboard scenes first.');
      return;
    }
    setBusyAction('trailer');
    try {
      const proj = await ensureSavedProject();
      const plan = await executeTrackedJob({
        type: 'trailer',
        provider: 'google-gemini',
        model: 'gemini-4-hydrogen',
        creditCost: CREDIT_COSTS.trailerPlan,
        projectId: proj.id,
        description: `Generate ${trailerDuration}s ${trailerPlatform} trailer plan`,
        run: async () => {
          const out = await apiFetch<NonNullable<typeof trailerPlan>>('/api/ai/trailer-plan', {
            method: 'POST',
            body: JSON.stringify({
              title,
              targetDurationSec: trailerDuration,
              platform: trailerPlatform,
              scenes: scenes.map((s) => ({
                id: s.id,
                title: s.title,
                visualPrompt: s.visualPrompt,
                dialogue: s.dialogue || '',
                durationSec: s.durationSec,
              })),
            }),
          });
          return { result: out };
        },
      });
      setTrailerPlan(plan);
      notify('success', 'Trailer cut plan generated.');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Trailer planning failed.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleSendToEditor = async () => {
    try {
      const proj = await ensureSavedProject();
      const readyClips = scenes
        .filter((s) => s.videoUrl || s.storyboardImageUrl)
        .map((s) => ({
          id: makeId('clip'),
          sceneId: s.id,
          type: (s.videoUrl ? 'video' : 'image') as 'video' | 'image',
          label: s.title,
          url: s.videoUrl || s.storyboardImageUrl || '',
          durationSec: s.durationSec || 5,
          trimStartSec: 0,
          volume: 1,
          transition: 'fade' as const,
          brightness: 0,
          contrast: 1,
          saturation: 1,
          textOverlay: '',
        }));

      await saveTimeline(proj.id, firebaseUser!.uid, {
        clips: readyClips.length > 0 ? readyClips : timeline?.clips || [],
        subtitles: timeline?.subtitles || [],
        musicUrl: timeline?.musicUrl || '',
        musicTitle: timeline?.musicTitle || '',
        sfxUrl: timeline?.sfxUrl || '',
        sfxTitle: timeline?.sfxTitle || '',
        exportFormat: timeline?.exportFormat || 'mp4',
        exportResolution: timeline?.exportResolution || resolution,
        burnSubtitles: timeline?.burnSubtitles || false,
      });
      onOpenEditor(proj);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Could not open editor.');
    }
  };

  const handleUploadCharacterRef = async (char: CharacterDoc, file: File) => {
    if (!project || !firebaseUser) return;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const res = await apiFetch<{ url: string; sizeBytes: number; mimeType: string }>(
          '/api/media/upload',
          {
            method: 'POST',
            body: JSON.stringify({ title: `${char.name} Ref`, dataUrl: reader.result }),
          }
        );
        const updated = await saveCharacter(
          project.id,
          firebaseUser.uid,
          { ...char, referenceImageUrl: res.url },
          char.id
        );
        setCharacters((prev) => prev.map((c) => (c.id === char.id ? updated : c)));
        notify('success', `Uploaded reference image for ${char.name}.`);
      } catch (err) {
        notify('error', err instanceof Error ? err.message : 'Upload failed.');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleAssistantAsk = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assistantInput.trim()) return;
    const msg = assistantInput.trim();
    setAssistantInput('');
    setAssistantHistory((prev) => [...prev, { role: 'user', text: msg }]);
    setBusyAction('assistant');
    try {
      const ctx = `Title: ${title}\nGenre: ${genre}\nStyle: ${visualStyle}\nSynopsis: ${synopsis}\nCharacters: ${characters.map((c) => c.name).join(', ')}\nScenes: ${scenes.map((s) => s.title).join(', ')}`;
      const res = await apiFetch<{ reply: string }>('/api/ai/assistant', {
        method: 'POST',
        body: JSON.stringify({
          projectContext: ctx,
          history: assistantHistory,
          userMessage: msg,
        }),
      });
      setAssistantHistory((prev) => [...prev, { role: 'assistant', text: res.reply }]);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Assistant error.');
    } finally {
      setBusyAction(null);
    }
  };

  const estimatedFullCost =
    CREDIT_COSTS.concept +
    CREDIT_COSTS.script +
    CREDIT_COSTS.characters +
    CREDIT_COSTS.storyboardPlan +
    scenes.length * CREDIT_COSTS.videoClip;

  return (
    <div className="space-y-6 relative">
      {/* Studio Top Toolbar */}
      <div className="bg-[#12183F] border border-white/10 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="min-w-0">
          <p className="text-xs text-slate-400">
            Movie Production Studio · {savingLabel} · {genre} · {aspectRatio}
          </p>
          <h1 className="font-display text-xl font-bold text-white truncate">{title}</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setAssistantOpen((v) => !v)}
            className="px-3.5 py-2 rounded-lg border border-[#00E6FF]/40 text-xs font-medium text-[#00E6FF] hover:bg-[#00E6FF]/10 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Bot className="w-3.5 h-3.5" />
            AI Director Assistant
          </button>
          <button
            type="button"
            onClick={handleSaveProjectMeta}
            className="px-3.5 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-medium text-white cursor-pointer"
          >
            Save Project
          </button>
          <button
            type="button"
            onClick={handleSendToEditor}
            className="px-4 py-2 rounded-lg bg-gradient-to-r from-[#0066FF] to-[#8A2BE2] text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Sliders className="w-3.5 h-3.5" />
            Open Video Editor
          </button>
        </div>
      </div>

      {/* 7-Stage Production Stepper */}
      <div className="flex flex-wrap gap-1.5 bg-[#070A1F] border border-white/10 p-1.5 rounded-xl">
        {(
          [
            { id: 'idea', label: '1. Idea & Config', icon: Wand2 },
            { id: 'concept', label: '2. Concept & Poster', icon: FileText },
            { id: 'script', label: '3. Screenplay', icon: FileText },
            { id: 'characters', label: '4. Characters', icon: Users },
            { id: 'storyboard', label: '5. Storyboard & Video', icon: Clapperboard },
            { id: 'audio', label: '6. Audio & Subtitles', icon: Volume2 },
            { id: 'trailer', label: '7. Trailer Cut', icon: Music },
          ] as const
        ).map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setStage(t.id)}
              className={`px-3.5 py-2 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                stage === t.id
                  ? 'bg-[#0066FF] text-white'
                  : 'text-slate-300 hover:text-white hover:bg-white/5'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Stage 1: Idea & Production Config */}
      {stage === 'idea' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 bg-[#12183F] border border-white/10 rounded-xl p-6 space-y-5">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Working Title
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-[#070A1F] border border-white/10 rounded-lg text-sm text-white"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-medium text-slate-300">
                  Movie Idea, Story & Visual Direction
                </label>
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={handleImprovePrompt}
                  className="text-xs font-semibold text-[#00E6FF] hover:text-white inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                >
                  <Wand2 className="w-3.5 h-3.5" />
                  {busyAction === 'improve-prompt'
                    ? 'Improving...'
                    : `Improve Prompt (${CREDIT_COSTS.improvePrompt} credit)`}
                </button>
              </div>
              <textarea
                rows={6}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="Describe characters, setting, conflict, mood, and runtime..."
                className="w-full px-4 py-3 bg-[#070A1F] border border-white/10 rounded-lg text-sm text-white leading-relaxed"
              />
              <div className="flex flex-wrap gap-2 mt-3">
                {PROMPT_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => {
                      setPrompt(tpl.prompt);
                      setGenre(tpl.genre);
                      setVisualStyle(tpl.style);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-xs text-slate-300 cursor-pointer"
                  >
                    {tpl.title}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">Genre</label>
                <select
                  value={genre}
                  onChange={(e) => setGenre(e.target.value)}
                  className="w-full px-3 py-2.5 bg-[#070A1F] border border-white/10 rounded-lg text-sm text-white"
                >
                  {GENRES.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">Visual Style</label>
                <select
                  value={visualStyle}
                  onChange={(e) => setVisualStyle(e.target.value)}
                  className="w-full px-3 py-2.5 bg-[#070A1F] border border-white/10 rounded-lg text-sm text-white"
                >
                  {VISUAL_STYLES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">Format</label>
                <select
                  value={formatType}
                  onChange={(e) => setFormatType(e.target.value as FormatType)}
                  className="w-full px-3 py-2.5 bg-[#070A1F] border border-white/10 rounded-lg text-sm text-white"
                >
                  <option value="short_video">Short Video (15–30s)</option>
                  <option value="short_film">Short Film (45–90s)</option>
                  <option value="episode">Series Episode (Multi-scene)</option>
                  <option value="feature_project">Feature Project (Staged)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">Language</label>
                <input
                  type="text"
                  value={language}
                  onChange={(e) => setLanguage(e.target.value)}
                  className="w-full px-3 py-2.5 bg-[#070A1F] border border-white/10 rounded-lg text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">Aspect Ratio</label>
                <select
                  value={aspectRatio}
                  onChange={(e) => setAspectRatio(e.target.value as AspectRatio)}
                  className="w-full px-3 py-2.5 bg-[#070A1F] border border-white/10 rounded-lg text-sm text-white"
                >
                  <option value="16:9">16:9 Landscape</option>
                  <option value="9:16">9:16 Portrait</option>
                  <option value="1:1">1:1 Square</option>
                  <option value="4:3">4:3 Classic</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">Target Resolution</label>
                <select
                  value={resolution}
                  onChange={(e) => setResolution(e.target.value as VideoResolution)}
                  className="w-full px-3 py-2.5 bg-[#070A1F] border border-white/10 rounded-lg text-sm text-white"
                >
                  <option value="480p">480p Fast Draft</option>
                  <option value="720p">720p HD</option>
                  <option value="1080p">1080p Full HD</option>
                </select>
              </div>
            </div>
          </div>

          <div className="lg:col-span-4 bg-[#12183F] border border-white/10 rounded-xl p-6 flex flex-col justify-between space-y-6">
            <div className="space-y-4">
              <h2 className="font-display text-lg font-semibold text-white">
                Production Cost Estimate
              </h2>
              <div className="space-y-2.5 text-xs border-t border-white/10 pt-4">
                <div className="flex justify-between">
                  <span className="text-slate-400">Concept & Treatment</span>
                  <span className="font-mono tabular-nums text-white">{CREDIT_COSTS.concept} cr</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Structured Screenplay</span>
                  <span className="font-mono tabular-nums text-white">{CREDIT_COSTS.script} cr</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Cast & Storyboard Plan</span>
                  <span className="font-mono tabular-nums text-white">
                    {CREDIT_COSTS.characters + CREDIT_COSTS.storyboardPlan} cr
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Image / Video Clip (per shot)</span>
                  <span className="font-mono tabular-nums text-white">
                    {CREDIT_COSTS.imageStandard} / {CREDIT_COSTS.videoClip} cr
                  </span>
                </div>
                <div className="flex justify-between border-t border-white/10 pt-2.5 font-semibold">
                  <span className="text-slate-200">Estimated Pipeline Total</span>
                  <span className="font-mono tabular-nums text-[#00E6FF]">
                    ~{estimatedFullCost} cr
                  </span>
                </div>
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">
                Long-form projects are divided into stages. Failed or cancelled jobs automatically
                release reserved credits.
              </p>
            </div>

            <button
              type="button"
              disabled={busyAction !== null}
              onClick={handleGenerateConcept}
              className="w-full py-3 rounded-lg bg-gradient-to-r from-[#0066FF] to-[#8A2BE2] text-sm font-semibold text-white hover:opacity-95 disabled:opacity-50 cursor-pointer"
            >
              {busyAction === 'concept'
                ? 'Generating Concept...'
                : `Generate Concept (${CREDIT_COSTS.concept} credits)`}
            </button>
          </div>
        </div>
      )}

      {/* Stage 2: Concept & Poster */}
      {stage === 'concept' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 bg-[#12183F] border border-white/10 rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold text-white">Movie Concept & Treatment</h2>
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={handleGenerateConcept}
                className="text-xs font-semibold text-[#00E6FF] hover:text-white cursor-pointer"
              >
                {busyAction === 'concept' ? 'Regenerating...' : 'Regenerate Concept'}
              </button>
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Movie Title</label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full px-3.5 py-2 bg-[#070A1F] border border-white/10 rounded-lg text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Tagline</label>
              <input
                type="text"
                value={tagline}
                onChange={(e) => setTagline(e.target.value)}
                className="w-full px-3.5 py-2 bg-[#070A1F] border border-white/10 rounded-lg text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Synopsis</label>
              <textarea
                rows={4}
                value={synopsis}
                onChange={(e) => setSynopsis(e.target.value)}
                className="w-full px-3.5 py-2 bg-[#070A1F] border border-white/10 rounded-lg text-sm text-white"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs text-slate-400 mb-1">Theme</label>
                <input
                  type="text"
                  value={theme}
                  onChange={(e) => setTheme(e.target.value)}
                  className="w-full px-3.5 py-2 bg-[#070A1F] border border-white/10 rounded-lg text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Central Conflict</label>
                <input
                  type="text"
                  value={conflict}
                  onChange={(e) => setConflict(e.target.value)}
                  className="w-full px-3.5 py-2 bg-[#070A1F] border border-white/10 rounded-lg text-xs text-white"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Beginning, Middle & Ending</label>
              <textarea
                rows={4}
                value={actsSummary}
                onChange={(e) => setActsSummary(e.target.value)}
                className="w-full px-3.5 py-2 bg-[#070A1F] border border-white/10 rounded-lg text-xs text-white"
              />
            </div>
            <div className="flex gap-3 pt-2">
              <button
                type="button"
                onClick={handleSaveProjectMeta}
                className="px-4 py-2 rounded-lg bg-white/10 text-xs font-medium text-white cursor-pointer"
              >
                Save Concept
              </button>
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={handleGenerateScreenplay}
                className="px-5 py-2 rounded-lg bg-[#0066FF] hover:bg-[#0055DD] text-xs font-semibold text-white cursor-pointer disabled:opacity-50"
              >
                {busyAction === 'script'
                  ? 'Writing Screenplay...'
                  : `Next: Generate Screenplay (${CREDIT_COSTS.script} cr)`}
              </button>
            </div>
          </div>

          <div className="lg:col-span-5 bg-[#12183F] border border-white/10 rounded-xl p-6 space-y-4">
            <h2 className="font-display text-lg font-semibold text-white">Poster & Cover Generator</h2>
            <div className="aspect-[3/4] max-w-xs mx-auto bg-[#070A1F] rounded-lg overflow-hidden border border-white/10 relative">
              <MediaImage
                src={posterUrl}
                alt={`${title} poster`}
                fallbackLabel={title}
                className="w-full h-full object-cover"
              />
              {posterUrl && (
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/40 to-transparent p-4 text-center">
                  <p className="font-display text-lg font-bold text-white tracking-tight">{title}</p>
                  {tagline && <p className="text-[11px] text-slate-200 mt-0.5">{tagline}</p>}
                </div>
              )}
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Poster Prompt</label>
              <textarea
                rows={3}
                value={posterPrompt}
                onChange={(e) => setPosterPrompt(e.target.value)}
                className="w-full px-3 py-2 bg-[#070A1F] border border-white/10 rounded-lg text-xs text-white"
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => handleGeneratePoster('standard')}
                className="flex-1 py-2.5 rounded-lg bg-[#0066FF] hover:bg-[#0055DD] text-xs font-semibold text-white cursor-pointer disabled:opacity-50"
              >
                {busyAction === 'poster' ? 'Generating...' : `Generate Poster (${CREDIT_COSTS.imageStandard} cr)`}
              </button>
              {posterUrl && (
                <a
                  href={`${posterUrl}?download=1`}
                  download
                  className="px-4 py-2.5 rounded-lg bg-white/10 text-xs font-medium text-white inline-flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download
                </a>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Stage 3: Screenplay Editor */}
      {stage === 'script' && (
        <div className="bg-[#12183F] border border-white/10 rounded-xl p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-lg font-semibold text-white">Structured Screenplay</h2>
              <p className="text-xs text-slate-400">
                Edit dialogue, action cues, and scene beats directly before casting characters.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={handleGenerateScreenplay}
                className="px-4 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-medium text-white cursor-pointer"
              >
                {busyAction === 'script' ? 'Generating...' : `Generate / Regenerate (${CREDIT_COSTS.script} cr)`}
              </button>
              <button
                type="button"
                onClick={handleSaveScriptEdits}
                className="px-4 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-medium text-white cursor-pointer"
              >
                Save Script
              </button>
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={handleGenerateCharacters}
                className="px-4 py-2 rounded-lg bg-[#0066FF] hover:bg-[#0055DD] text-xs font-semibold text-white cursor-pointer"
              >
                {busyAction === 'characters'
                  ? 'Casting...'
                  : `Next: Generate Characters (${CREDIT_COSTS.characters} cr)`}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs text-slate-400 mb-1">Logline</label>
              <input
                type="text"
                value={scriptDoc?.logline || ''}
                onChange={(e) =>
                  setScriptDoc((prev) =>
                    prev
                      ? { ...prev, logline: e.target.value }
                      : {
                          id: 'main',
                          projectId: project?.id || '',
                          ownerId: firebaseUser?.uid || '',
                          logline: e.target.value,
                          synopsis: synopsis || '',
                          actsCount: 3,
                          screenplayText: '',
                        }
                  )
                }
                className="w-full px-3.5 py-2 bg-[#070A1F] border border-white/10 rounded-lg text-xs text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Synopsis</label>
              <input
                type="text"
                value={scriptDoc?.synopsis || ''}
                onChange={(e) =>
                  setScriptDoc((prev) =>
                    prev
                      ? { ...prev, synopsis: e.target.value }
                      : {
                          id: 'main',
                          projectId: project?.id || '',
                          ownerId: firebaseUser?.uid || '',
                          logline: '',
                          synopsis: e.target.value,
                          actsCount: 3,
                          screenplayText: '',
                        }
                  )
                }
                className="w-full px-3.5 py-2 bg-[#070A1F] border border-white/10 rounded-lg text-xs text-white"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs text-slate-400 mb-1.5">Screenplay Draft</label>
            <textarea
              rows={18}
              value={scriptDoc?.screenplayText || ''}
              onChange={(e) =>
                setScriptDoc((prev) =>
                  prev
                    ? { ...prev, screenplayText: e.target.value }
                    : {
                        id: 'main',
                        projectId: project?.id || '',
                        ownerId: firebaseUser?.uid || '',
                        logline: '',
                        synopsis: synopsis || '',
                        actsCount: 3,
                        screenplayText: e.target.value,
                      }
                )
              }
              placeholder="Click Generate / Regenerate to draft your full screenplay..."
              className="w-full px-4 py-3 bg-[#070A1F] border border-white/10 rounded-lg font-mono text-xs text-slate-100 leading-relaxed"
            />
          </div>
        </div>
      )}

      {/* Stage 4: Character Studio & Consistency Engine */}
      {stage === 'characters' && (
        <div className="space-y-6">
          <div className="bg-[#12183F] border border-white/10 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-lg font-semibold text-white">
                Character Consistency Studio
              </h2>
              <p className="text-xs text-slate-400">
                Lock appearance, wardrobe, palette, and voice profiles to reuse across storyboards.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={handleGenerateCharacters}
                className="px-4 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-medium text-white cursor-pointer"
              >
                {busyAction === 'characters'
                  ? 'Extracting Cast...'
                  : `Auto-Generate Cast (${CREDIT_COSTS.characters} cr)`}
              </button>
              <button
                type="button"
                onClick={async () => {
                  const proj = await ensureSavedProject();
                  const added = await saveCharacter(proj.id, firebaseUser!.uid, {
                    name: 'New Character',
                    role: 'Supporting',
                    appearance: 'Expressive features, distinct silhouette',
                    voiceName: 'Kore',
                    identityPrompt: 'Studio character sheet portrait',
                  });
                  setCharacters((prev) => [...prev, added]);
                }}
                className="px-4 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-medium text-white inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Character
              </button>
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={handleGenerateStoryboardPlan}
                className="px-4 py-2 rounded-lg bg-[#0066FF] hover:bg-[#0055DD] text-xs font-semibold text-white cursor-pointer"
              >
                {busyAction === 'storyboard-plan'
                  ? 'Breaking Down Scenes...'
                  : `Next: Storyboard Plan (${CREDIT_COSTS.storyboardPlan} cr)`}
              </button>
            </div>
          </div>

          {characters.length === 0 ? (
            <div className="bg-[#12183F] border border-white/10 rounded-xl p-10 text-center text-sm text-slate-400">
              No characters yet. Click Auto-Generate Cast or Add Character.
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {characters.map((c) => (
                <div
                  key={c.id}
                  className="bg-[#12183F] border border-white/10 rounded-xl p-5 space-y-4"
                >
                  <div className="flex gap-4">
                    <div className="w-24 h-24 rounded-lg overflow-hidden bg-[#070A1F] border border-white/10 shrink-0">
                      <MediaImage
                        src={c.referenceImageUrl}
                        alt={c.name}
                        fallbackLabel={c.name}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="flex-1 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <input
                          type="text"
                          value={c.name}
                          onChange={(e) =>
                            setCharacters((prev) =>
                              prev.map((x) => (x.id === c.id ? { ...x, name: e.target.value } : x))
                            )
                          }
                          className="bg-[#070A1F] border border-white/10 rounded px-2.5 py-1 text-sm font-semibold text-white w-full"
                        />
                        <button
                          type="button"
                          onClick={async () => {
                            if (!project) return;
                            await deleteCharacterDoc(project.id, c.id);
                            setCharacters((prev) => prev.filter((x) => x.id !== c.id));
                          }}
                          className="p-1.5 text-slate-400 hover:text-rose-400 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                      <p className="text-xs text-slate-400">
                        {c.role} · {c.ageDescription || 'Adult'} · Palette: {c.colorPalette || 'Neutral'}
                      </p>
                      <select
                        value={c.voiceName}
                        onChange={(e) =>
                          setCharacters((prev) =>
                            prev.map((x) =>
                              x.id === c.id ? { ...x, voiceName: e.target.value } : x
                            )
                          )
                        }
                        className="w-full bg-[#070A1F] border border-white/10 rounded px-2.5 py-1 text-xs text-white"
                      >
                        {VOICES.map((v) => (
                          <option key={v.id} value={v.id}>
                            {v.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">
                      Character Consistency Identity Prompt
                    </label>
                    <textarea
                      rows={2}
                      value={c.identityPrompt}
                      onChange={(e) =>
                        setCharacters((prev) =>
                          prev.map((x) =>
                            x.id === c.id ? { ...x, identityPrompt: e.target.value } : x
                          )
                        )
                      }
                      className="w-full px-3 py-2 bg-[#070A1F] border border-white/10 rounded-lg text-xs text-white"
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() => handleGenerateCharacterPortrait(c)}
                      className="px-3.5 py-1.5 rounded-lg bg-[#0066FF] text-xs font-semibold text-white cursor-pointer disabled:opacity-50"
                    >
                      {busyAction === `char-${c.id}`
                        ? 'Generating...'
                        : `Generate Portrait (${CREDIT_COSTS.imageStandard} cr)`}
                    </button>
                    <label className="px-3.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-xs text-white inline-flex items-center gap-1.5 cursor-pointer">
                      <Upload className="w-3.5 h-3.5" />
                      Upload Ref
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) void handleUploadCharacterRef(c, f);
                        }}
                      />
                    </label>
                    <button
                      type="button"
                      onClick={async () => {
                        if (!project || !firebaseUser) return;
                        await saveCharacter(project.id, firebaseUser.uid, c, c.id);
                        notify('success', `Saved ${c.name}.`);
                      }}
                      className="px-3.5 py-1.5 rounded-lg border border-white/15 text-xs text-slate-200 cursor-pointer"
                    >
                      Save
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Stage 5: Storyboard & Video Generator */}
      {stage === 'storyboard' && (
        <div className="space-y-6">
          <div className="bg-[#12183F] border border-white/10 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-lg font-semibold text-white">
                Storyboard & Video Generation
              </h2>
              <p className="text-xs text-slate-400">
                Approve shot prompts, generate reference frames, and submit async Omni Flash video jobs.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={handleGenerateStoryboardPlan}
                className="px-4 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-medium text-white cursor-pointer"
              >
                {busyAction === 'storyboard-plan'
                  ? 'Planning...'
                  : `Auto-Break Down Scenes (${CREDIT_COSTS.storyboardPlan} cr)`}
              </button>
              <button
                type="button"
                onClick={async () => {
                  const proj = await ensureSavedProject();
                  const added = await saveScene(proj.id, firebaseUser!.uid, {
                    orderIndex: scenes.length,
                    title: `Scene ${scenes.length + 1}`,
                    durationSec: 6,
                    visualPrompt: `${title} cinematic shot in ${visualStyle}`,
                    status: 'planned',
                    approved: false,
                  });
                  setScenes((prev) => [...prev, added]);
                }}
                className="px-4 py-2 rounded-lg bg-[#0066FF] text-xs font-semibold text-white inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Shot
              </button>
            </div>
          </div>

          {scenes.length === 0 ? (
            <div className="bg-[#12183F] border border-white/10 rounded-xl p-10 text-center text-sm text-slate-400">
              No scenes created yet. Click Auto-Break Down Scenes or Add Shot.
            </div>
          ) : (
            <div className="space-y-4">
              {scenes.map((scene, idx) => {
                const isPolling = Boolean(pollingJobs[scene.id]);
                return (
                  <div
                    key={scene.id}
                    className="bg-[#12183F] border border-white/10 rounded-xl p-5 grid grid-cols-1 lg:grid-cols-12 gap-5"
                  >
                    <div className="lg:col-span-4 space-y-2">
                      <div className="aspect-video bg-[#070A1F] rounded-lg overflow-hidden border border-white/10">
                        {scene.videoUrl ? (
                          <video
                            src={scene.videoUrl}
                            controls
                            poster={scene.storyboardImageUrl}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <MediaImage
                            src={scene.storyboardImageUrl}
                            alt={scene.title}
                            fallbackLabel={`Shot ${idx + 1}: ${scene.title}`}
                            className="w-full h-full object-cover"
                          />
                        )}
                      </div>
                      <p className="text-xs text-slate-400 font-mono">
                        Shot {idx + 1} · {scene.durationSec}s · {scene.status}
                      </p>
                    </div>

                    <div className="lg:col-span-8 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <input
                          type="text"
                          value={scene.title}
                          onChange={(e) =>
                            setScenes((prev) =>
                              prev.map((s) => (s.id === scene.id ? { ...s, title: e.target.value } : s))
                            )
                          }
                          className="bg-[#070A1F] border border-white/10 rounded px-3 py-1.5 text-sm font-semibold text-white flex-1"
                        />
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={async () => {
                              if (!project || !firebaseUser || idx === 0) return;
                              const copy = [...scenes];
                              [copy[idx - 1], copy[idx]] = [copy[idx], copy[idx - 1]];
                              const reindexed = copy.map((s, i) => ({ ...s, orderIndex: i }));
                              setScenes(reindexed);
                              await Promise.all(
                                reindexed.map((s) => saveScene(project.id, firebaseUser.uid, s, s.id))
                              );
                            }}
                            className="p-1.5 text-slate-400 hover:text-white disabled:opacity-30 cursor-pointer"
                          >
                            <ArrowUp className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === scenes.length - 1}
                            onClick={async () => {
                              if (!project || !firebaseUser || idx === scenes.length - 1) return;
                              const copy = [...scenes];
                              [copy[idx + 1], copy[idx]] = [copy[idx], copy[idx + 1]];
                              const reindexed = copy.map((s, i) => ({ ...s, orderIndex: i }));
                              setScenes(reindexed);
                              await Promise.all(
                                reindexed.map((s) => saveScene(project.id, firebaseUser.uid, s, s.id))
                              );
                            }}
                            className="p-1.5 text-slate-400 hover:text-white disabled:opacity-30 cursor-pointer"
                          >
                            <ArrowDown className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              if (!project) return;
                              await deleteSceneDoc(project.id, scene.id);
                              setScenes((prev) => prev.filter((s) => s.id !== scene.id));
                            }}
                            className="p-1.5 text-slate-400 hover:text-rose-400 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                        <input
                          type="text"
                          value={scene.cameraAngle || ''}
                          onChange={(e) =>
                            setScenes((prev) =>
                              prev.map((s) =>
                                s.id === scene.id ? { ...s, cameraAngle: e.target.value } : s
                              )
                            )
                          }
                          placeholder="Camera angle"
                          className="bg-[#070A1F] border border-white/10 rounded px-2.5 py-1.5 text-white"
                        />
                        <input
                          type="text"
                          value={scene.lighting || ''}
                          onChange={(e) =>
                            setScenes((prev) =>
                              prev.map((s) =>
                                s.id === scene.id ? { ...s, lighting: e.target.value } : s
                              )
                            )
                          }
                          placeholder="Lighting & mood"
                          className="bg-[#070A1F] border border-white/10 rounded px-2.5 py-1.5 text-white"
                        />
                        <input
                          type="number"
                          min={3}
                          max={15}
                          value={scene.durationSec}
                          onChange={(e) =>
                            setScenes((prev) =>
                              prev.map((s) =>
                                s.id === scene.id
                                  ? { ...s, durationSec: Number(e.target.value) || 6 }
                                  : s
                              )
                            )
                          }
                          className="bg-[#070A1F] border border-white/10 rounded px-2.5 py-1.5 text-white tabular-nums"
                        />
                      </div>

                      <textarea
                        rows={2}
                        value={scene.visualPrompt}
                        onChange={(e) =>
                          setScenes((prev) =>
                            prev.map((s) =>
                              s.id === scene.id ? { ...s, visualPrompt: e.target.value } : s
                            )
                          )
                        }
                        placeholder="Visual generation prompt..."
                        className="w-full px-3 py-2 bg-[#070A1F] border border-white/10 rounded-lg text-xs text-white"
                      />

                      <textarea
                        rows={2}
                        value={scene.dialogue || ''}
                        onChange={(e) =>
                          setScenes((prev) =>
                            prev.map((s) =>
                              s.id === scene.id ? { ...s, dialogue: e.target.value } : s
                            )
                          )
                        }
                        placeholder="Spoken character dialogue or narration..."
                        className="w-full px-3 py-2 bg-[#070A1F] border border-white/10 rounded-lg text-xs text-slate-200"
                      />

                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <button
                          type="button"
                          disabled={busyAction !== null}
                          onClick={() => handleGenerateSceneStoryboardImage(scene)}
                          className="px-3.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-medium text-white cursor-pointer"
                        >
                          {busyAction === `sb-img-${scene.id}`
                            ? 'Generating Frame...'
                            : `Storyboard Image (${CREDIT_COSTS.imageStandard} cr)`}
                        </button>

                        {isPolling ? (
                          <button
                            type="button"
                            onClick={() => handleCancelVideoJob(scene.id)}
                            className="px-3.5 py-1.5 rounded-lg bg-rose-600/80 text-xs font-semibold text-white cursor-pointer"
                          >
                            Generating Video... Cancel
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleGenerateSceneVideo(scene)}
                            className="px-3.5 py-1.5 rounded-lg bg-[#0066FF] hover:bg-[#0055DD] text-xs font-semibold text-white cursor-pointer"
                          >
                            {scene.status === 'failed'
                              ? `Retry Video (${CREDIT_COSTS.videoClip} cr)`
                              : `Generate Video (${CREDIT_COSTS.videoClip} cr)`}
                          </button>
                        )}

                        <button
                          type="button"
                          disabled={busyAction !== null}
                          onClick={async () => {
                            if (!project || !firebaseUser) return;
                            setBusyAction(`regen-${scene.id}`);
                            try {
                              const upd = await executeTrackedJob({
                                type: 'script',
                                provider: 'google-gemini',
                                model: 'gemini-4-hydrogen',
                                creditCost: CREDIT_COSTS.regenerateScene,
                                projectId: project.id,
                                sceneId: scene.id,
                                description: `Rewrite scene ${scene.title}`,
                                run: async () => {
                                  const out = await apiFetch<{
                                    title: string;
                                    dialogue: string;
                                    action: string;
                                    visualPrompt: string;
                                  }>('/api/ai/regenerate-scene', {
                                    method: 'POST',
                                    body: JSON.stringify({
                                      title,
                                      genre,
                                      sceneTitle: scene.title,
                                      dialogue: scene.dialogue || '',
                                      action: scene.action || '',
                                      instruction: 'Sharpen pacing and visual clarity.',
                                    }),
                                  });
                                  return { result: out };
                                },
                              });
                              const saved = await saveScene(
                                project.id,
                                firebaseUser.uid,
                                { ...scene, ...upd },
                                scene.id
                              );
                              setScenes((prev) => prev.map((s) => (s.id === scene.id ? saved : s)));
                              notify('success', 'Scene rewritten.');
                            } catch (err) {
                              notify('error', err instanceof Error ? err.message : 'Rewrite failed.');
                            } finally {
                              setBusyAction(null);
                            }
                          }}
                          className="px-3 py-1.5 rounded-lg border border-white/15 text-xs text-slate-200 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <RefreshCw className="w-3 h-3" />
                          Rewrite Shot
                        </button>

                        <button
                          type="button"
                          onClick={async () => {
                            if (!project || !firebaseUser) return;
                            const updated = await saveScene(
                              project.id,
                              firebaseUser.uid,
                              { ...scene, approved: !scene.approved },
                              scene.id
                            );
                            setScenes((prev) => prev.map((s) => (s.id === scene.id ? updated : s)));
                          }}
                          className={`px-3 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1 cursor-pointer ${
                            scene.approved
                              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                              : 'bg-white/5 text-slate-300'
                          }`}
                        >
                          <Check className="w-3 h-3" />
                          {scene.approved ? 'Approved' : 'Approve'}
                        </button>

                        <button
                          type="button"
                          onClick={async () => {
                            if (!project || !firebaseUser) return;
                            await saveScene(project.id, firebaseUser.uid, scene, scene.id);
                            notify('success', 'Shot changes saved.');
                          }}
                          className="px-3 py-1.5 rounded-lg bg-white/10 text-xs text-white cursor-pointer"
                        >
                          Save Shot
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Stage 6: Audio, Music, SFX & Subtitle Translation */}
      {stage === 'audio' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Voiceovers */}
          <div className="lg:col-span-6 bg-[#12183F] border border-white/10 rounded-xl p-6 space-y-4">
            <h2 className="font-display text-lg font-semibold text-white">
              AI Voice & Dialogue Studio
            </h2>
            <p className="text-xs text-slate-400">
              Generate real WAV speech audio per scene using Gemini 3.8 TTS.
            </p>
            {scenes.length === 0 ? (
              <p className="text-xs text-slate-400 py-4">Add storyboard scenes first to generate scene dialogue.</p>
            ) : (
              <div className="space-y-3 max-h-96 overflow-y-auto pr-1">
                {scenes.map((s) => (
                  <div key={s.id} className="bg-[#070A1F] border border-white/10 rounded-lg p-3.5 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-white">{s.title}</p>
                      <button
                        type="button"
                        disabled={busyAction !== null}
                        onClick={() => handleGenerateSceneVoice(s)}
                        className="px-3 py-1 rounded bg-[#0066FF] text-xs font-medium text-white cursor-pointer disabled:opacity-50"
                      >
                        {busyAction === `voice-${s.id}`
                          ? 'Synthesizing...'
                          : `Generate Voice (${CREDIT_COSTS.voiceLine} cr)`}
                      </button>
                    </div>
                    <p className="text-xs text-slate-300 line-clamp-2">
                      {s.dialogue || s.action || 'No dialogue entered'}
                    </p>
                    {s.voiceAudioUrl && (
                      <audio controls src={s.voiceAudioUrl} className="w-full h-8" />
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Music, SFX & Subtitles */}
          <div className="lg:col-span-6 space-y-6">
            <div className="bg-[#12183F] border border-white/10 rounded-xl p-6 space-y-3">
              <h2 className="font-display text-lg font-semibold text-white">
                AI Music & Acoustic SFX
              </h2>
              <textarea
                rows={2}
                value={musicPrompt}
                onChange={(e) => setMusicPrompt(e.target.value)}
                className="w-full px-3 py-2 bg-[#070A1F] border border-white/10 rounded-lg text-xs text-white"
              />
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={handleGenerateMusic}
                  className="px-4 py-2 rounded-lg bg-[#0066FF] text-xs font-semibold text-white cursor-pointer disabled:opacity-50"
                >
                  {busyAction === 'music'
                    ? 'Composing...'
                    : `Generate Lyria Score (${CREDIT_COSTS.musicTrack} cr)`}
                </button>
                <select
                  value={sfxPreset}
                  onChange={(e) => setSfxPreset(e.target.value as typeof sfxPreset)}
                  className="px-3 py-2 bg-[#070A1F] border border-white/10 rounded-lg text-xs text-white"
                >
                  <option value="wind">Arctic Wind SFX</option>
                  <option value="rain">Rainfall SFX</option>
                  <option value="thunder">Thunder Rumble SFX</option>
                  <option value="fire">Crackling Fire SFX</option>
                  <option value="explosion">Impact Boom SFX</option>
                  <option value="footsteps">Footsteps SFX</option>
                  <option value="spaceship">Spaceship Hum SFX</option>
                  <option value="magic">Harmonic Shimmer SFX</option>
                  <option value="mechanical">Clockwork Gear SFX</option>
                </select>
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={handleSynthesizeSfx}
                  className="px-4 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-medium text-white cursor-pointer"
                >
                  {busyAction === 'sfx' ? 'Synthesizing...' : `Synthesize SFX (${CREDIT_COSTS.sfxSynth} cr)`}
                </button>
              </div>
              {timeline?.musicUrl && (
                <div className="pt-2">
                  <p className="text-xs text-slate-400 mb-1">Attached Score: {timeline.musicTitle}</p>
                  <audio controls src={timeline.musicUrl} className="w-full h-8" />
                </div>
              )}
              {timeline?.sfxUrl && (
                <div className="pt-1">
                  <p className="text-xs text-slate-400 mb-1">Attached SFX: {timeline.sfxTitle}</p>
                  <audio controls src={timeline.sfxUrl} className="w-full h-8" />
                </div>
              )}
            </div>

            <div className="bg-[#12183F] border border-white/10 rounded-xl p-6 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-lg font-semibold text-white">
                  Subtitle & Translation Studio
                </h2>
                <Subtitles className="w-4 h-4 text-[#00E6FF]" />
              </div>
              <div className="flex gap-2">
                <select
                  value={targetSubLanguage}
                  onChange={(e) => setTargetSubLanguage(e.target.value)}
                  className="px-3 py-2 bg-[#070A1F] border border-white/10 rounded-lg text-xs text-white"
                >
                  <option value="Spanish">Spanish</option>
                  <option value="French">French</option>
                  <option value="German">German</option>
                  <option value="Japanese">Japanese</option>
                  <option value="Portuguese">Portuguese</option>
                  <option value="Arabic">Arabic</option>
                </select>
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={handleGenerateSubtitles}
                  className="px-4 py-2 rounded-lg bg-[#0066FF] text-xs font-semibold text-white cursor-pointer disabled:opacity-50"
                >
                  {busyAction === 'subtitles'
                    ? 'Translating...'
                    : `Generate & Translate SRT (${CREDIT_COSTS.subtitles} cr)`}
                </button>
              </div>
              {srtText && (
                <>
                  <textarea
                    rows={6}
                    value={srtText}
                    onChange={(e) => setSrtText(e.target.value)}
                    className="w-full px-3 py-2 bg-[#070A1F] border border-white/10 rounded-lg font-mono text-xs text-slate-200"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const blob = new Blob([srtText], { type: 'text/plain;charset=utf-8' });
                      const url = URL.createObjectURL(blob);
                      const a = document.createElement('a');
                      a.href = url;
                      a.download = `${title.replace(/[^a-z0-9]/gi, '_')}.srt`;
                      a.click();
                      URL.revokeObjectURL(url);
                    }}
                    className="px-3.5 py-1.5 rounded-lg bg-white/10 text-xs font-medium text-white inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Export .SRT
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Stage 7: AI Trailer Generator */}
      {stage === 'trailer' && (
        <div className="bg-[#12183F] border border-white/10 rounded-xl p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-lg font-semibold text-white">AI Trailer Cut Planner</h2>
              <p className="text-xs text-slate-400">
                Sequence high-impact clips and title cards for YouTube, TikTok, or Instagram Reels.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={trailerDuration}
                onChange={(e) => setTrailerDuration(Number(e.target.value))}
                className="px-3 py-2 bg-[#070A1F] border border-white/10 rounded-lg text-xs text-white"
              >
                <option value={15}>15s Teaser</option>
                <option value={30}>30s Trailer</option>
                <option value={60}>60s Trailer</option>
                <option value={90}>90s Full Trailer</option>
              </select>
              <select
                value={trailerPlatform}
                onChange={(e) => setTrailerPlatform(e.target.value)}
                className="px-3 py-2 bg-[#070A1F] border border-white/10 rounded-lg text-xs text-white"
              >
                <option value="YouTube">YouTube (16:9)</option>
                <option value="TikTok">TikTok (9:16)</option>
                <option value="Instagram Reels">Instagram Reels (9:16)</option>
                <option value="General">Promotional Cut</option>
              </select>
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={handleGenerateTrailerPlan}
                className="px-4 py-2 rounded-lg bg-[#0066FF] text-xs font-semibold text-white cursor-pointer"
              >
                {busyAction === 'trailer'
                  ? 'Sequencing...'
                  : `Build Trailer Plan (${CREDIT_COSTS.trailerPlan} cr)`}
              </button>
            </div>
          </div>

          {trailerPlan && (
            <div className="space-y-4 border-t border-white/10 pt-5">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="bg-[#070A1F] border border-white/10 rounded-lg p-4">
                  <p className="text-xs text-slate-400">Opening Title Card</p>
                  <p className="text-sm font-semibold text-white mt-1">{trailerPlan.hookTitleCard}</p>
                </div>
                <div className="bg-[#070A1F] border border-white/10 rounded-lg p-4">
                  <p className="text-xs text-slate-400">Closing Card</p>
                  <p className="text-sm font-semibold text-white mt-1">{trailerPlan.endTitleCard}</p>
                </div>
              </div>
              <div className="space-y-2">
                {trailerPlan.selectedClips.map((c, idx) => (
                  <div
                    key={`${c.sceneId}-${idx}`}
                    className="bg-[#070A1F] border border-white/10 rounded-lg p-3.5 flex items-center justify-between gap-4 text-xs"
                  >
                    <div>
                      <p className="font-semibold text-white">
                        {idx + 1}. {c.title}
                      </p>
                      <p className="text-slate-400 mt-0.5">Overlay: {c.captionOverlay}</p>
                    </div>
                    <span className="font-mono text-[#00E6FF] tabular-nums">{c.clipDurationSec}s</span>
                  </div>
                ))}
              </div>
              <button
                type="button"
                onClick={handleSendToEditor}
                className="px-5 py-2.5 rounded-lg bg-gradient-to-r from-[#0066FF] to-[#8A2BE2] text-xs font-semibold text-white cursor-pointer"
              >
                Assemble & Export Trailer in Video Editor
              </button>
            </div>
          )}
        </div>
      )}

      {/* Collapsible AI Director Assistant Drawer */}
      {assistantOpen && (
        <aside className="fixed right-4 bottom-4 top-20 w-80 sm:w-96 z-40 bg-[#12183F] border border-white/15 rounded-xl shadow-2xl flex flex-col overflow-hidden">
          <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between">
            <div>
              <p className="text-sm font-semibold text-white">AI Movie Assistant</p>
              <p className="text-[11px] text-slate-400">Context-aware script & pacing advisor</p>
            </div>
            <button
              type="button"
              onClick={() => setAssistantOpen(false)}
              className="p-1 text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            {assistantHistory.length === 0 && (
              <p className="text-xs text-slate-400 leading-relaxed">
                Ask for dialogue punch-ups, continuity checks, camera movement suggestions, or
                music direction for “{title}”.
              </p>
            )}
            {assistantHistory.map((m, idx) => (
              <div
                key={idx}
                className={`rounded-lg p-3 text-xs leading-relaxed whitespace-pre-wrap ${
                  m.role === 'user'
                    ? 'bg-[#0066FF]/25 text-white ml-6'
                    : 'bg-[#070A1F] text-slate-200 mr-4 border border-white/5'
                }`}
              >
                {m.text}
              </div>
            ))}
          </div>
          <form onSubmit={handleAssistantAsk} className="p-3 border-t border-white/10 flex gap-2">
            <input
              type="text"
              value={assistantInput}
              onChange={(e) => setAssistantInput(e.target.value)}
              placeholder="Ask the AI Director..."
              className="flex-1 px-3 py-2 bg-[#070A1F] border border-white/10 rounded-lg text-xs text-white"
            />
            <button
              type="submit"
              disabled={busyAction === 'assistant'}
              className="px-3.5 py-2 rounded-lg bg-[#0066FF] text-xs font-semibold text-white cursor-pointer disabled:opacity-50"
            >
              Send
            </button>
          </form>
        </aside>
      )}
    </div>
  );
};
