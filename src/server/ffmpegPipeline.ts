import { execFileSync, spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  STORAGE_ROOT,
  ensureStorageDirs,
  resolveSafeStoragePath,
  resolveUrlToLocalPath,
  saveBufferToStorage,
} from './storage.ts';
import { jobQueue, type ServerJobState } from './videoProvider.ts';
import type { AspectRatio, SubtitleCue, TimelineClip, VideoResolution } from '../shared/types.ts';

export function checkFfmpegAvailable(): boolean {
  try {
    execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

function runFfmpeg(args: string[], onSpawn?: (kill: () => void) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const proc = spawn('ffmpeg', args, { shell: false });
    if (onSpawn) {
      onSpawn(() => {
        try {
          proc.kill('SIGTERM');
        } catch {
          // ignore
        }
      });
    }
    let stderr = '';
    proc.stderr.on('data', (chunk) => {
      stderr += String(chunk);
      if (stderr.length > 8000) stderr = stderr.slice(-8000);
    });
    proc.on('error', (err) => reject(err));
    proc.on('close', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`FFmpeg exited with code ${code}: ${stderr.slice(-500)}`));
    });
  });
}

export type SfxPreset =
  | 'rain'
  | 'wind'
  | 'thunder'
  | 'fire'
  | 'explosion'
  | 'footsteps'
  | 'spaceship'
  | 'magic'
  | 'mechanical';

export async function synthesizeSfxAsset(
  preset: SfxPreset,
  durationSec = 4
): Promise<{ url: string; sizeBytes: number; mimeType: string; title: string }> {
  ensureStorageDirs();
  const safeDuration = Math.max(2, Math.min(12, Math.round(durationSec)));
  let filterExpr = `anoisesrc=d=${safeDuration}:c=pink:a=0.35,lowpass=f=1200`;
  let title = 'Acoustic Rain Ambience';

  switch (preset) {
    case 'rain':
      filterExpr = `anoisesrc=d=${safeDuration}:c=pink:a=0.35,highpass=f=600,lowpass=f=3800`;
      title = 'Rainfall Ambience SFX';
      break;
    case 'wind':
      filterExpr = `anoisesrc=d=${safeDuration}:c=brown:a=0.5,bandpass=f=340:width_type=h:w=220,tremolo=f=0.4:d=0.6`;
      title = 'Arctic Wind Howl SFX';
      break;
    case 'thunder':
      filterExpr = `anoisesrc=d=${safeDuration}:c=brown:a=0.85,lowpass=f=160,afade=t=in:st=0:d=0.15,afade=t=out:st=0.6:d=${safeDuration - 0.6}`;
      title = 'Deep Thunder Rumble SFX';
      break;
    case 'fire':
      filterExpr = `anoisesrc=d=${safeDuration}:c=white:a=0.22,bandpass=f=1800:width_type=h:w=1200,tremolo=f=7:d=0.7`;
      title = 'Crackling Fire SFX';
      break;
    case 'explosion':
      filterExpr = `anoisesrc=d=${safeDuration}:c=brown:a=0.95,lowpass=f=220,afade=t=out:st=0.1:d=${safeDuration - 0.1}`;
      title = 'Cinematic Impact Boom SFX';
      break;
    case 'footsteps':
      filterExpr = `sine=f=110:d=${safeDuration},tremolo=f=2.2:d=0.95,lowpass=f=420`;
      title = 'Rhythmic Footsteps SFX';
      break;
    case 'spaceship':
      filterExpr = `sine=f=68:d=${safeDuration},tremolo=f=1.5:d=0.35,lowpass=f=300`;
      title = 'Starship Reactor Hum SFX';
      break;
    case 'magic':
      filterExpr = `sine=f=880:d=${safeDuration},tremolo=f=6:d=0.5,afade=t=in:st=0:d=0.4,afade=t=out:st=${Math.max(1, safeDuration - 1)}:d=1`;
      title = 'Harmonic Crystalline Shimmer SFX';
      break;
    case 'mechanical':
      filterExpr = `sine=f=220:d=${safeDuration},tremolo=f=9:d=0.85,bandpass=f=520:width_type=h:w=280`;
      title = 'Clockwork Mechanical Gear SFX';
      break;
  }

  const tmpName = `sfx-${Date.now()}-${crypto.randomBytes(4).toString('hex')}.wav`;
  const tmpPath = resolveSafeStoragePath('tmp', tmpName);

  await runFfmpeg(['-y', '-f', 'lavfi', '-i', filterExpr, '-ar', '24000', '-ac', '1', tmpPath]);
  const buf = fs.readFileSync(tmpPath);
  fs.rmSync(tmpPath, { force: true });
  const saved = saveBufferToStorage('audio', 'wav', buf);
  return {
    url: saved.url,
    sizeBytes: saved.sizeBytes,
    mimeType: 'audio/wav',
    title,
  };
}

function getDimensions(aspectRatio: AspectRatio, resolution: VideoResolution): { w: number; h: number } {
  const heightMap: Record<VideoResolution, number> = {
    '480p': 480,
    '720p': 720,
    '1080p': 1080,
  };
  const baseH = heightMap[resolution] || 720;
  if (aspectRatio === '9:16') {
    const w = Math.round((baseH * 9) / 16 / 2) * 2;
    return { w, h: baseH };
  }
  if (aspectRatio === '1:1') {
    return { w: baseH, h: baseH };
  }
  if (aspectRatio === '4:3') {
    const w = Math.round((baseH * 4) / 3 / 2) * 2;
    return { w, h: baseH };
  }
  const w = Math.round((baseH * 16) / 9 / 2) * 2;
  return { w, h: baseH };
}

function formatSrtTime(sec: number): string {
  const ms = Math.max(0, Math.round(sec * 1000));
  const h = Math.floor(ms / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  const rem = ms % 1000;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')},${String(rem).padStart(3, '0')}`;
}

export function buildSrtContent(subtitles: SubtitleCue[], useTranslated = false): string {
  return subtitles
    .map((cue, idx) => {
      const line = (useTranslated && cue.translatedText ? cue.translatedText : cue.text).replace(/\r?\n/g, ' ');
      return `${idx + 1}\n${formatSrtTime(cue.startSec)} --> ${formatSrtTime(cue.endSec)}\n${line}\n`;
    })
    .join('\n');
}

export interface RenderMovieParams {
  ownerId: string;
  projectId: string;
  title: string;
  aspectRatio: AspectRatio;
  resolution: VideoResolution;
  format: 'mp4' | 'webm';
  clips: TimelineClip[];
  voiceAudioUrls: string[];
  musicUrl?: string;
  sfxUrl?: string;
  subtitles: SubtitleCue[];
  burnSubtitles: boolean;
}

export function enqueueRenderJob(params: RenderMovieParams): ServerJobState {
  ensureStorageDirs();
  const id = `rnd_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
  const job: ServerJobState = {
    id,
    ownerId: params.ownerId,
    projectId: params.projectId,
    type: 'render',
    provider: 'ffmpeg-local',
    model: `ffmpeg-${params.format}-${params.resolution}`,
    status: 'queued',
    progress: 5,
    cancelled: false,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
  jobQueue.registerJob(job);

  void (async () => {
    const workDir = path.join(STORAGE_ROOT, 'tmp', id);
    fs.mkdirSync(workDir, { recursive: true });

    try {
      if (!params.clips || params.clips.length === 0) {
        throw new Error('Timeline has no clips to render.');
      }
      job.status = 'processing';
      job.progress = 15;
      job.updatedAt = Date.now();

      const { w, h } = getDimensions(params.aspectRatio, params.resolution);
      const normalizedClips: string[] = [];

      for (let i = 0; i < params.clips.length; i++) {
        if (job.cancelled) return;
        const clip = params.clips[i];
        const localSrc = resolveClipAssetPath(clip.url);
        if (!localSrc) {
          throw new Error(`Media file not found for clip "${clip.label}".`);
        }

        const clipOut = path.join(workDir, `seg_${i}.mp4`);
        const dur = Math.max(1, Math.min(30, Number(clip.durationSec) || 5));
        const trimStart = Math.max(0, Number(clip.trimStartSec) || 0);
        const br = Math.max(-0.5, Math.min(0.5, Number(clip.brightness) || 0));
        const ct = Math.max(0.5, Math.min(1.8, Number(clip.contrast) || 1));
        const sat = Math.max(0, Math.min(2, Number(clip.saturation) || 1));
        const eqFilter = `eq=brightness=${br}:contrast=${ct}:saturation=${sat}`;
        const scaleFilter = `scale=${w}:${h}:force_original_aspect_ratio=decrease,pad=${w}:${h}:(ow-iw)/2:(oh-ih)/2,setsar=1`;

        const fadeFilter =
          clip.transition === 'fade'
            ? `,fade=t=in:st=0:d=0.4,fade=t=out:st=${Math.max(0.5, dur - 0.4)}:d=0.4`
            : '';

        if (clip.type === 'image') {
          // Animate image into smooth 24fps video segment
          const frames = Math.round(dur * 24);
          const vf = `${scaleFilter},zoompan=z='min(zoom+0.0012,1.12)':d=${frames}:s=${w}x${h}:fps=24,${eqFilter}${fadeFilter},format=yuv420p`;
          await runFfmpeg(
            [
              '-y',
              '-loop',
              '1',
              '-i',
              localSrc,
              '-f',
              'lavfi',
              '-i',
              `anullsrc=channel_layout=stereo:sample_rate=44100`,
              '-t',
              String(dur),
              '-vf',
              vf,
              '-c:v',
              'libx264',
              '-preset',
              'veryfast',
              '-c:a',
              'aac',
              '-shortest',
              clipOut,
            ],
            (kill) => {
              job.cancelHandler = kill;
            }
          );
        } else {
          // Video clip normalization + trim + silent fallback audio if clip has no audio stream
          const vf = `${scaleFilter},${eqFilter}${fadeFilter},fps=24,format=yuv420p`;
          await runFfmpeg(
            [
              '-y',
              '-ss',
              String(trimStart),
              '-t',
              String(dur),
              '-i',
              localSrc,
              '-f',
              'lavfi',
              '-t',
              String(dur),
              '-i',
              'anullsrc=channel_layout=stereo:sample_rate=44100',
              '-filter_complex',
              `[0:v]${vf}[vout]`,
              '-map',
              '[vout]',
              '-map',
              '0:a?',
              '-map',
              '1:a',
              '-c:v',
              'libx264',
              '-preset',
              'veryfast',
              '-c:a',
              'aac',
              '-shortest',
              clipOut,
            ],
            (kill) => {
              job.cancelHandler = kill;
            }
          );
        }

        normalizedClips.push(clipOut);
        job.progress = 15 + Math.round(((i + 1) / params.clips.length) * 45);
        job.updatedAt = Date.now();
      }

      if (job.cancelled) return;

      // Concatenate video segments
      const concatListPath = path.join(workDir, 'concat.txt');
      fs.writeFileSync(
        concatListPath,
        normalizedClips.map((p) => `file '${p.replace(/'/g, "'\\''")}'`).join('\n')
      );
      const concatenatedPath = path.join(workDir, 'concatenated.mp4');
      await runFfmpeg(
        ['-y', '-f', 'concat', '-safe', '0', '-i', concatListPath, '-c', 'copy', concatenatedPath],
        (kill) => {
          job.cancelHandler = kill;
        }
      );

      job.progress = 72;
      job.updatedAt = Date.now();

      // Mix audio tracks (music + sfx + voices) and optional subtitle burn-in
      const audioInputs: string[] = [];
      for (const vUrl of params.voiceAudioUrls) {
        const p = resolveClipAssetPath(vUrl);
        if (p) audioInputs.push(p);
      }
      if (params.musicUrl) {
        const p = resolveClipAssetPath(params.musicUrl);
        if (p) audioInputs.push(p);
      }
      if (params.sfxUrl) {
        const p = resolveClipAssetPath(params.sfxUrl);
        if (p) audioInputs.push(p);
      }

      const outExt = params.format === 'webm' ? 'webm' : 'mp4';
      const finalTmp = path.join(workDir, `final.${outExt}`);
      const finalArgs: string[] = ['-y', '-i', concatenatedPath];

      for (const aPath of audioInputs) {
        finalArgs.push('-i', aPath);
      }

      const vFilters: string[] = [];
      if (params.burnSubtitles && params.subtitles.length > 0) {
        const srtPath = path.join(workDir, 'subs.srt');
        fs.writeFileSync(srtPath, buildSrtContent(params.subtitles, false), 'utf8');
        const escapedSrt = srtPath.replace(/\\/g, '/').replace(/:/g, '\\:');
        vFilters.push(`subtitles='${escapedSrt}':force_style='FontSize=20,PrimaryColour=&HFFFFFF&'`);
      }

      if (audioInputs.length > 0) {
        const mixInputs = ['0:a', ...audioInputs.map((_, idx) => `${idx + 1}:a`)];
        const filterComplexParts: string[] = [];
        if (vFilters.length > 0) {
          filterComplexParts.push(`[0:v]${vFilters.join(',')}[vfinal]`);
        }
        filterComplexParts.push(
          `${mixInputs.map((m) => `[${m}]`).join('')}amix=inputs=${mixInputs.length}:duration=first:dropout_transition=2[afinal]`
        );
        finalArgs.push('-filter_complex', filterComplexParts.join(';'));
        finalArgs.push('-map', vFilters.length > 0 ? '[vfinal]' : '0:v', '-map', '[afinal]');
      } else if (vFilters.length > 0) {
        finalArgs.push('-vf', vFilters.join(','), '-map', '0:v', '-map', '0:a?');
      }

      if (outExt === 'webm') {
        finalArgs.push('-c:v', 'libvpx-vp9', '-b:v', '1M', '-c:a', 'libopus', '-shortest', finalTmp);
      } else {
        finalArgs.push('-c:v', 'libx264', '-preset', 'fast', '-c:a', 'aac', '-movflags', '+faststart', '-shortest', finalTmp);
      }

      await runFfmpeg(finalArgs, (kill) => {
        job.cancelHandler = kill;
      });

      if (job.cancelled) return;

      // Extract thumbnail
      const thumbTmp = path.join(workDir, 'thumb.jpg');
      await runFfmpeg(['-y', '-i', finalTmp, '-ss', '0.5', '-vframes', '1', thumbTmp]);

      const videoBuf = fs.readFileSync(finalTmp);
      const savedVideo = saveBufferToStorage('renders', outExt, videoBuf);
      let thumbUrl: string | undefined;
      if (fs.existsSync(thumbTmp)) {
        const thumbBuf = fs.readFileSync(thumbTmp);
        thumbUrl = saveBufferToStorage('images', 'jpg', thumbBuf).url;
      }

      job.status = 'completed';
      job.progress = 100;
      job.outputUrl = savedVideo.url;
      job.thumbnailUrl = thumbUrl;
      job.sizeBytes = savedVideo.sizeBytes;
      job.updatedAt = Date.now();
    } catch (err) {
      if (!job.cancelled) {
        job.status = 'failed';
        job.progress = 0;
        job.errorMessage = err instanceof Error ? err.message : 'FFmpeg render failed';
        job.updatedAt = Date.now();
      }
    } finally {
      fs.rmSync(workDir, { recursive: true, force: true });
    }
  })();

  return job;
}

function resolveClipAssetPath(url: string): string | null {
  const fromStorage = resolveUrlToLocalPath(url);
  if (fromStorage) return fromStorage;
  // Also allow generated static showcase images under /src/assets/images/
  if (url.startsWith('/src/assets/images/')) {
    const filename = path.basename(url);
    const base = path.resolve(process.cwd(), 'src', 'assets', 'images');
    const resolved = path.resolve(base, filename);
    if (resolved.startsWith(base + path.sep) && fs.existsSync(resolved)) {
      return resolved;
    }
  }
  return null;
}
