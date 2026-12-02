import crypto from 'node:crypto';
import fs from 'node:fs';
import { formatAiError, getGeminiClient } from './aiService.ts';
import { resolveUrlToLocalPath, saveBufferToStorage } from './storage.ts';
import type { JobStatus } from '../shared/types.ts';

export interface VideoJobInput {
  ownerId: string;
  projectId: string;
  sceneId: string;
  prompt: string;
  aspectRatio: '16:9' | '9:16';
  durationSec: number;
  resolution: '480p' | '720p' | '1080p';
  referenceImageUrl?: string;
}

export interface ServerJobState {
  id: string;
  ownerId: string;
  projectId?: string;
  sceneId?: string;
  type: 'video' | 'render';
  provider: string;
  model: string;
  status: JobStatus;
  progress: number;
  outputUrl?: string;
  thumbnailUrl?: string;
  sizeBytes?: number;
  errorMessage?: string;
  cancelled: boolean;
  createdAt: number;
  updatedAt: number;
  cancelHandler?: () => void;
}

export interface VideoGenerationAdapter {
  readonly id: string;
  readonly displayName: string;
  readonly supportedAspectRatios: Array<'16:9' | '9:16'>;
  readonly supportedResolutions: Array<'360p' | '720p' | '1080p'>;
  generateSceneClip(input: VideoJobInput): Promise<{
    providerJobId: string;
    videoBuffer: Buffer;
    mimeType: string;
  }>;
}

export class GeminiOmniVideoAdapter implements VideoGenerationAdapter {
  readonly id = 'gemini-omni';
  readonly displayName = 'Gemini Omni Flash Video';
  readonly supportedAspectRatios: Array<'16:9' | '9:16'> = ['16:9', '9:16'];
  readonly supportedResolutions: Array<'360p' | '720p' | '1080p'> = ['360p', '720p', '1080p'];

  async generateSceneClip(input: VideoJobInput): Promise<{
    providerJobId: string;
    videoBuffer: Buffer;
    mimeType: string;
  }> {
    const ai = getGeminiClient();
    const clampedSec = Math.max(3, Math.min(15, Math.round(input.durationSec || 6)));
    const durationStr = `${clampedSec}s`;
    const mappedRes = input.resolution === '480p' ? '360p' : input.resolution === '1080p' ? '1080p' : '720p';

    const inputParts: Array<{ type: 'image'; mime_type: string; data: string } | { type: 'text'; text: string }> = [];

    if (input.referenceImageUrl) {
      const localPath = resolveUrlToLocalPath(input.referenceImageUrl);
      if (localPath) {
        const buf = fs.readFileSync(localPath);
        const mime = localPath.endsWith('.png') ? 'image/png' : 'image/jpeg';
        inputParts.push({
          type: 'image',
          mime_type: mime,
          data: buf.toString('base64'),
        });
      }
    }

    const interactionInput =
      inputParts.length > 0
        ? [...inputParts, { type: 'text' as const, text: input.prompt }]
        : input.prompt;

    const interaction = await ai.interactions.create(
      {
        model: 'gemini-omni-1.2-flash',
        input: interactionInput,
        background: false,
        store: false,
        stream: false,
        response_format: {
          type: 'video',
          aspect_ratio: input.aspectRatio,
          duration: durationStr,
          resolution: mappedRes,
        },
      },
      { timeout: 300000 }
    );

    const videoPart = interaction.output_video;
    if (!videoPart?.data) {
      throw new Error('Video generation model did not return video bytes.');
    }

    return {
      providerJobId: interaction.id || `omni-${Date.now()}`,
      videoBuffer: Buffer.from(videoPart.data, 'base64'),
      mimeType: videoPart.mime_type || 'video/mp4',
    };
  }
}

class JobQueueManager {
  private jobs = new Map<string, ServerJobState>();
  private adapter: VideoGenerationAdapter = new GeminiOmniVideoAdapter();

  getJob(jobId: string): ServerJobState | undefined {
    return this.jobs.get(jobId);
  }

  listOwnerJobs(ownerId: string): ServerJobState[] {
    return Array.from(this.jobs.values())
      .filter((j) => j.ownerId === ownerId)
      .sort((a, b) => b.createdAt - a.createdAt);
  }

  listAllJobs(): ServerJobState[] {
    return Array.from(this.jobs.values()).sort((a, b) => b.createdAt - a.createdAt);
  }

  registerJob(job: ServerJobState): void {
    this.jobs.set(job.id, job);
  }

  cancelJob(jobId: string, ownerId: string, isAdmin: boolean): ServerJobState | null {
    const job = this.jobs.get(jobId);
    if (!job) return null;
    if (!isAdmin && job.ownerId !== ownerId) return null;
    if (job.status === 'completed' || job.status === 'failed' || job.status === 'cancelled') {
      return job;
    }
    job.cancelled = true;
    job.status = 'cancelled';
    job.updatedAt = Date.now();
    if (job.cancelHandler) {
      job.cancelHandler();
    }
    return job;
  }

  enqueueVideoJob(input: VideoJobInput): ServerJobState {
    const id = `vid_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
    const job: ServerJobState = {
      id,
      ownerId: input.ownerId,
      projectId: input.projectId,
      sceneId: input.sceneId,
      type: 'video',
      provider: this.adapter.id,
      model: 'gemini-omni-1.2-flash',
      status: 'queued',
      progress: 10,
      cancelled: false,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    this.jobs.set(id, job);

    // Run asynchronously so HTTP request returns immediately with job ID
    void (async () => {
      if (job.cancelled) return;
      job.status = 'processing';
      job.progress = 30;
      job.updatedAt = Date.now();
      try {
        const result = await this.adapter.generateSceneClip(input);
        if (job.cancelled) return;
        const saved = saveBufferToStorage('videos', 'mp4', result.videoBuffer);
        job.status = 'completed';
        job.progress = 100;
        job.outputUrl = saved.url;
        job.sizeBytes = saved.sizeBytes;
        job.updatedAt = Date.now();
      } catch (err) {
        if (job.cancelled) return;
        const formatted = formatAiError(err);
        job.status = 'failed';
        job.progress = 0;
        job.errorMessage = formatted.message;
        job.updatedAt = Date.now();
      }
    })();

    return job;
  }
}

export const jobQueue = new JobQueueManager();
