import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { initializeApp, getApps } from 'firebase-admin/app';
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';
import { z } from 'zod';
import firebaseConfig from './firebase-applet-config.json' with { type: 'json' };
import {
  formatAiError,
  generateCharactersFromProject,
  generateImageWithGemini,
  generateMovieConcept,
  generateMusicWithLyria,
  generateScreenplay,
  generateStoryboardBreakdown,
  generateSubtitlesAndTranslation,
  generateTrailerPlan,
  generateVoiceWithGemini,
  improveMoviePrompt,
  regenerateSingleSceneText,
  runDirectorAssistant,
  runSupportAssistant,
  transcribeAudioWithGemini,
} from './src/server/aiService.ts';
import {
  buildSrtContent,
  checkFfmpegAvailable,
  enqueueRenderJob,
  synthesizeSfxAsset,
  type SfxPreset,
} from './src/server/ffmpegPipeline.ts';
import { paymentAdapter } from './src/server/paymentAdapter.ts';
import {
  cleanupOldTmpFiles,
  ensureStorageDirs,
  getMimeFromFilename,
  isValidStorageFolder,
  resolveSafeStoragePath,
  saveBufferToStorage,
} from './src/server/storage.ts';
import { jobQueue } from './src/server/videoProvider.ts';

if (!getApps().length) {
  initializeApp({
    projectId: firebaseConfig.projectId,
  });
}

const adminAuth = getAuth();
const ADMIN_EMAIL = 'sevenjoel326@gmail.com';

interface AuthRequest extends Request {
  user?: DecodedIdToken;
}

const rateBuckets = new Map<string, { count: number; resetAt: number }>();

function rateLimit(maxPerMinute: number) {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    const key = `${req.user?.uid || req.ip}:${req.path}`;
    const now = Date.now();
    const bucket = rateBuckets.get(key);
    if (!bucket || bucket.resetAt < now) {
      rateBuckets.set(key, { count: 1, resetAt: now + 60_000 });
      return next();
    }
    if (bucket.count >= maxPerMinute) {
      return res.status(429).json({ error: 'Rate limit exceeded. Please wait a moment and try again.' });
    }
    bucket.count += 1;
    return next();
  };
}

async function requireAuth(req: AuthRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Authentication required. Please sign in.' });
  }
  const token = authHeader.slice(7).trim();
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    req.user = decoded;
    return next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired authentication session.' });
  }
}

function isUserAdmin(user?: DecodedIdToken): boolean {
  return Boolean(user && user.email === ADMIN_EMAIL && user.email_verified === true);
}

function requireAdmin(req: AuthRequest, res: Response, next: NextFunction) {
  if (!isUserAdmin(req.user)) {
    return res.status(403).json({ error: 'Administrator privileges required.' });
  }
  return next();
}

async function startServer() {
  ensureStorageDirs();
  cleanupOldTmpFiles();

  const app = express();
  const PORT = Number(process.env.PORT || 3000);

  app.set('trust proxy', 1);
  app.use(express.json({ limit: '25mb' }));

  // Baseline security headers (without X-Frame-Options for iframe compatibility)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // Public health & capability status (never exposes secrets)
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, timestamp: new Date().toISOString() });
  });

  app.get('/api/system/capabilities', (_req, res) => {
    res.json({
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 0),
      ffmpegAvailable: checkFfmpegAvailable(),
      stripeConfigured: paymentAdapter.isConfigured(),
      models: {
        text: 'gemini-4-hydrogen',
        image: 'gemini-3.1-flash-lite-image',
        imageHigh: 'gemini-nano-banana-2.1',
        video: 'gemini-omni-1.2-flash',
        tts: 'gemini-3.8-flash-lite-tts',
        ttsDialogue: 'gemini-3.8-flash-tts',
        music: 'lyria-3-clip-preview',
        transcribe: 'gemini-3.5-transcribe',
      },
    });
  });

  // Public support AI assistant (rate-limited)
  app.post('/api/support/assistant', rateLimit(15), async (req, res) => {
    const schema = z.object({ question: z.string().min(2).max(1000) });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Please enter a valid question.' });
    }
    try {
      const answer = await runSupportAssistant(parsed.data.question);
      return res.json({ answer });
    } catch (err) {
      const formatted = formatAiError(err);
      return res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // Secure media streaming & download
  app.get('/api/media/file/:folder/:filename', (req, res) => {
    const { folder, filename } = req.params;
    if (!isValidStorageFolder(folder)) {
      return res.status(400).json({ error: 'Invalid media folder.' });
    }
    let fullPath: string;
    try {
      fullPath = resolveSafeStoragePath(folder, filename);
    } catch {
      return res.status(400).json({ error: 'Invalid filename.' });
    }
    if (!fs.existsSync(fullPath)) {
      return res.status(404).json({ error: 'Media asset not found.' });
    }

    const stat = fs.statSync(fullPath);
    const mimeType = getMimeFromFilename(filename);
    res.setHeader('Content-Type', mimeType);
    res.setHeader('Accept-Ranges', 'bytes');

    if (req.query.download === '1') {
      res.setHeader('Content-Disposition', `attachment; filename="${path.basename(fullPath)}"`);
    }

    const range = req.headers.range;
    if (range) {
      const parts = range.replace(/bytes=/, '').split('-');
      const start = parseInt(parts[0], 10);
      const end = parts[1] ? parseInt(parts[1], 10) : stat.size - 1;
      if (isNaN(start) || isNaN(end) || start >= stat.size || end >= stat.size) {
        return res.status(416).send('Requested range not satisfiable');
      }
      const chunksize = end - start + 1;
      res.status(206);
      res.setHeader('Content-Range', `bytes ${start}-${end}/${stat.size}`);
      res.setHeader('Content-Length', String(chunksize));
      return fs.createReadStream(fullPath, { start, end }).pipe(res);
    }

    res.setHeader('Content-Length', String(stat.size));
    return fs.createReadStream(fullPath).pipe(res);
  });

  // Authenticated Upload endpoint
  app.post('/api/media/upload', requireAuth, rateLimit(20), (req: AuthRequest, res) => {
    const schema = z.object({
      title: z.string().min(1).max(160),
      dataUrl: z.string().min(20).max(35_000_000),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid upload payload or file exceeds 25MB limit.' });
    }

    const match = parsed.data.dataUrl.match(/^data:([a-zA-Z0-9/+.-]+);base64,(.+)$/);
    if (!match) {
      return res.status(400).json({ error: 'Upload must be a valid base64 data URL.' });
    }
    const [, mimeType, base64Data] = match;
    const allowedMimes: Record<string, { ext: string; kind: 'image' | 'video' | 'audio' }> = {
      'image/png': { ext: 'png', kind: 'image' },
      'image/jpeg': { ext: 'jpg', kind: 'image' },
      'image/webp': { ext: 'webp', kind: 'image' },
      'video/mp4': { ext: 'mp4', kind: 'video' },
      'video/webm': { ext: 'webm', kind: 'video' },
      'audio/wav': { ext: 'wav', kind: 'audio' },
      'audio/mpeg': { ext: 'mp3', kind: 'audio' },
      'audio/mp3': { ext: 'mp3', kind: 'audio' },
    };

    const meta = allowedMimes[mimeType];
    if (!meta) {
      return res.status(400).json({ error: `Unsupported file type: ${mimeType}` });
    }

    const buf = Buffer.from(base64Data, 'base64');
    if (buf.byteLength > 25 * 1024 * 1024) {
      return res.status(413).json({ error: 'Uploaded file exceeds 25MB maximum.' });
    }

    const saved = saveBufferToStorage('uploads', meta.ext, buf);
    return res.json({
      url: saved.url,
      sizeBytes: saved.sizeBytes,
      mimeType,
      kind: meta.kind,
      title: parsed.data.title,
    });
  });

  // AI Production Endpoints (Protected)
  app.post('/api/ai/improve-prompt', requireAuth, rateLimit(20), async (req, res) => {
    const schema = z.object({
      prompt: z.string().min(5).max(4000),
      genre: z.string().min(1).max(60),
      visualStyle: z.string().min(1).max(80),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid prompt input.' });
    try {
      const improvedPrompt = await improveMoviePrompt(
        parsed.data.prompt,
        parsed.data.genre,
        parsed.data.visualStyle
      );
      return res.json({ improvedPrompt });
    } catch (err) {
      const formatted = formatAiError(err);
      return res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post('/api/ai/concept', requireAuth, rateLimit(15), async (req, res) => {
    const schema = z.object({
      prompt: z.string().min(5).max(4000),
      genre: z.string().min(1).max(60),
      visualStyle: z.string().min(1).max(80),
      formatType: z.string().min(1).max(40),
      language: z.string().min(1).max(40),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid concept parameters.' });
    try {
      const concept = await generateMovieConcept(parsed.data);
      return res.json(concept);
    } catch (err) {
      const formatted = formatAiError(err);
      return res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post('/api/ai/screenplay', requireAuth, rateLimit(15), async (req, res) => {
    const schema = z.object({
      title: z.string().min(1).max(160),
      synopsis: z.string().min(5).max(4000),
      genre: z.string().min(1).max(60),
      visualStyle: z.string().min(1).max(80),
      formatType: z.string().min(1).max(40),
      language: z.string().min(1).max(40),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid screenplay parameters.' });
    try {
      const script = await generateScreenplay(parsed.data);
      return res.json(script);
    } catch (err) {
      const formatted = formatAiError(err);
      return res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post('/api/ai/regenerate-scene', requireAuth, rateLimit(20), async (req, res) => {
    const schema = z.object({
      title: z.string().min(1).max(160),
      genre: z.string().min(1).max(60),
      sceneTitle: z.string().min(1).max(160),
      dialogue: z.string().max(2000),
      action: z.string().max(2000),
      instruction: z.string().max(500).default(''),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid scene regeneration payload.' });
    try {
      const updated = await regenerateSingleSceneText(parsed.data);
      return res.json(updated);
    } catch (err) {
      const formatted = formatAiError(err);
      return res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post('/api/ai/characters', requireAuth, rateLimit(15), async (req, res) => {
    const schema = z.object({
      title: z.string().min(1).max(160),
      synopsis: z.string().min(5).max(4000),
      screenplayText: z.string().min(5).max(60000),
      visualStyle: z.string().min(1).max(80),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid character generation payload.' });
    try {
      const characters = await generateCharactersFromProject(parsed.data);
      return res.json({ characters });
    } catch (err) {
      const formatted = formatAiError(err);
      return res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post('/api/ai/storyboard-plan', requireAuth, rateLimit(15), async (req, res) => {
    const schema = z.object({
      title: z.string().min(1).max(160),
      visualStyle: z.string().min(1).max(80),
      screenplayText: z.string().min(5).max(60000),
      characters: z
        .array(z.object({ name: z.string(), identityPrompt: z.string() }))
        .max(20)
        .default([]),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid storyboard payload.' });
    try {
      const scenes = await generateStoryboardBreakdown(parsed.data);
      return res.json({ scenes });
    } catch (err) {
      const formatted = formatAiError(err);
      return res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post('/api/ai/generate-image', requireAuth, rateLimit(15), async (req, res) => {
    const schema = z.object({
      prompt: z.string().min(3).max(2000),
      aspectRatio: z.enum(['1:1', '3:4', '4:3', '9:16', '16:9']).default('16:9'),
      quality: z.enum(['standard', 'high']).default('standard'),
      referenceImageUrl: z.string().max(1000).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid image generation payload.' });
    try {
      const asset = await generateImageWithGemini(parsed.data);
      return res.json(asset);
    } catch (err) {
      const formatted = formatAiError(err);
      return res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post('/api/ai/generate-video', requireAuth, rateLimit(10), async (req: AuthRequest, res) => {
    const schema = z.object({
      projectId: z.string().min(1).max(128),
      sceneId: z.string().min(1).max(128),
      prompt: z.string().min(3).max(2000),
      aspectRatio: z.enum(['16:9', '9:16']).default('16:9'),
      durationSec: z.number().min(3).max(15).default(6),
      resolution: z.enum(['480p', '720p', '1080p']).default('720p'),
      referenceImageUrl: z.string().max(1000).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid video generation request.' });

    const job = jobQueue.enqueueVideoJob({
      ownerId: req.user!.uid,
      ...parsed.data,
    });

    return res.status(202).json({
      jobId: job.id,
      status: job.status,
      provider: job.provider,
      model: job.model,
    });
  });

  app.post('/api/ai/generate-voice', requireAuth, rateLimit(20), async (req, res) => {
    const schema = z.object({
      text: z.string().min(2).max(2000),
      voiceName: z.string().min(1).max(40).default('Kore'),
      style: z.string().max(200).optional(),
      multiSpeaker: z.boolean().optional(),
      secondaryVoiceName: z.string().max(40).optional(),
      secondarySpeakerName: z.string().max(60).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid speech generation payload.' });
    try {
      const asset = await generateVoiceWithGemini(parsed.data);
      return res.json(asset);
    } catch (err) {
      const formatted = formatAiError(err);
      return res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post('/api/ai/generate-music', requireAuth, rateLimit(10), async (req, res) => {
    const schema = z.object({
      prompt: z.string().min(3).max(1000),
      mode: z.enum(['clip', 'pro']).default('clip'),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid music generation payload.' });
    try {
      const asset = await generateMusicWithLyria(parsed.data);
      return res.json(asset);
    } catch (err) {
      const formatted = formatAiError(err);
      return res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post('/api/ai/generate-sfx', requireAuth, rateLimit(25), async (req, res) => {
    const schema = z.object({
      preset: z.enum(['rain', 'wind', 'thunder', 'fire', 'explosion', 'footsteps', 'spaceship', 'magic', 'mechanical']),
      durationSec: z.number().min(2).max(12).default(4),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid SFX preset.' });
    try {
      const asset = await synthesizeSfxAsset(parsed.data.preset as SfxPreset, parsed.data.durationSec);
      return res.json(asset);
    } catch (err) {
      return res.status(500).json({ error: err instanceof Error ? err.message : 'SFX synthesis failed.' });
    }
  });

  app.post('/api/ai/subtitles', requireAuth, rateLimit(15), async (req, res) => {
    const schema = z.object({
      scenes: z
        .array(
          z.object({
            title: z.string(),
            dialogue: z.string(),
            durationSec: z.number(),
          })
        )
        .min(1)
        .max(60),
      targetLanguage: z.string().min(2).max(40).default('Spanish'),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid subtitle request.' });
    try {
      const subtitles = await generateSubtitlesAndTranslation(parsed.data);
      const srt = buildSrtContent(subtitles, false);
      const translatedSrt = buildSrtContent(subtitles, true);
      return res.json({ subtitles, srt, translatedSrt });
    } catch (err) {
      const formatted = formatAiError(err);
      return res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post('/api/ai/transcribe', requireAuth, rateLimit(15), async (req, res) => {
    const schema = z.object({
      dataUrl: z.string().min(20).max(15_000_000),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid audio transcription input.' });
    const match = parsed.data.dataUrl.match(/^data:(audio\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
    if (!match) return res.status(400).json({ error: 'Must provide base64 audio data URL.' });
    try {
      const transcript = await transcribeAudioWithGemini(match[2], match[1]);
      return res.json({ transcript });
    } catch (err) {
      const formatted = formatAiError(err);
      return res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post('/api/ai/trailer-plan', requireAuth, rateLimit(15), async (req, res) => {
    const schema = z.object({
      title: z.string().min(1).max(160),
      targetDurationSec: z.number().min(10).max(120).default(30),
      platform: z.string().min(1).max(40).default('YouTube'),
      scenes: z
        .array(
          z.object({
            id: z.string(),
            title: z.string(),
            visualPrompt: z.string(),
            dialogue: z.string(),
            durationSec: z.number(),
          })
        )
        .min(1),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid trailer request.' });
    try {
      const plan = await generateTrailerPlan(parsed.data);
      return res.json(plan);
    } catch (err) {
      const formatted = formatAiError(err);
      return res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post('/api/ai/assistant', requireAuth, rateLimit(30), async (req, res) => {
    const schema = z.object({
      projectContext: z.string().max(8000),
      history: z
        .array(z.object({ role: z.enum(['user', 'assistant']), text: z.string().max(2000) }))
        .max(20)
        .default([]),
      userMessage: z.string().min(1).max(2000),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid assistant request.' });
    try {
      const result = await runDirectorAssistant(parsed.data);
      return res.json(result);
    } catch (err) {
      const formatted = formatAiError(err);
      return res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // FFmpeg Rendering Endpoints
  app.post('/api/render/start', requireAuth, rateLimit(8), (req: AuthRequest, res) => {
    if (!checkFfmpegAvailable()) {
      return res.status(503).json({ error: 'FFmpeg is unavailable on this server.' });
    }

    const clipSchema = z.object({
      id: z.string(),
      sceneId: z.string().optional(),
      type: z.enum(['video', 'image']),
      label: z.string().max(160),
      url: z.string().max(1000),
      durationSec: z.number().min(1).max(30),
      trimStartSec: z.number().min(0).max(60).default(0),
      volume: z.number().min(0).max(2).default(1),
      transition: z.enum(['none', 'fade']).default('fade'),
      brightness: z.number().min(-0.5).max(0.5).default(0),
      contrast: z.number().min(0.5).max(1.8).default(1),
      saturation: z.number().min(0).max(2).default(1),
      textOverlay: z.string().max(120).optional(),
    });

    const schema = z.object({
      projectId: z.string().min(1).max(128),
      title: z.string().min(1).max(160),
      aspectRatio: z.enum(['16:9', '9:16', '1:1', '4:3']).default('16:9'),
      resolution: z.enum(['480p', '720p', '1080p']).default('720p'),
      format: z.enum(['mp4', 'webm']).default('mp4'),
      clips: z.array(clipSchema).min(1).max(40),
      voiceAudioUrls: z.array(z.string().max(1000)).max(20).default([]),
      musicUrl: z.string().max(1000).optional(),
      sfxUrl: z.string().max(1000).optional(),
      subtitles: z
        .array(
          z.object({
            id: z.string(),
            startSec: z.number(),
            endSec: z.number(),
            text: z.string(),
            translatedText: z.string().optional(),
            language: z.string().optional(),
          })
        )
        .max(200)
        .default([]),
      burnSubtitles: z.boolean().default(false),
    });

    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid timeline render configuration.' });
    }

    const job = enqueueRenderJob({
      ownerId: req.user!.uid,
      ...parsed.data,
    });

    return res.status(202).json({
      jobId: job.id,
      status: job.status,
      provider: job.provider,
      model: job.model,
    });
  });

  // Job Polling & Cancellation
  app.get('/api/jobs/:jobId', requireAuth, (req: AuthRequest, res) => {
    const job = jobQueue.getJob(req.params.jobId);
    if (!job) return res.status(404).json({ error: 'Job not found.' });
    if (job.ownerId !== req.user!.uid && !isUserAdmin(req.user)) {
      return res.status(403).json({ error: 'Forbidden' });
    }
    return res.json({
      id: job.id,
      type: job.type,
      provider: job.provider,
      model: job.model,
      status: job.status,
      progress: job.progress,
      outputUrl: job.outputUrl,
      thumbnailUrl: job.thumbnailUrl,
      sizeBytes: job.sizeBytes,
      errorMessage: job.errorMessage,
      createdAt: job.createdAt,
      updatedAt: job.updatedAt,
    });
  });

  app.post('/api/jobs/:jobId/cancel', requireAuth, (req: AuthRequest, res) => {
    const job = jobQueue.cancelJob(req.params.jobId, req.user!.uid, isUserAdmin(req.user));
    if (!job) return res.status(404).json({ error: 'Job not found or unauthorized.' });
    return res.json({ id: job.id, status: job.status });
  });

  // Billing Checkout Adapter
  app.post('/api/billing/checkout', requireAuth, async (req: AuthRequest, res) => {
    const schema = z.object({
      planId: z.enum(['starter', 'pro', 'studio', 'enterprise']),
      billingCycle: z.enum(['monthly', 'yearly']).default('monthly'),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid subscription plan.' });

    const baseUrl = process.env.APP_URL || `${req.protocol}://${req.get('host')}`;
    try {
      const result = await paymentAdapter.createCheckoutSession({
        planId: parsed.data.planId,
        billingCycle: parsed.data.billingCycle,
        userEmail: req.user!.email || '',
        userId: req.user!.uid,
        successUrl: `${baseUrl}/#billing?checkout=success`,
        cancelUrl: `${baseUrl}/#billing?checkout=cancelled`,
      });
      if (!result.configured) {
        return res.status(503).json(result);
      }
      return res.json(result);
    } catch (err) {
      return res.status(400).json({ error: err instanceof Error ? err.message : 'Checkout error.' });
    }
  });

  app.post('/api/billing/webhook', express.raw({ type: 'application/json' }), (req, res) => {
    const sig = String(req.headers['stripe-signature'] || '');
    const raw = Buffer.isBuffer(req.body) ? req.body.toString('utf8') : JSON.stringify(req.body);
    if (!paymentAdapter.verifyWebhookSignature(raw, sig)) {
      return res.status(400).json({ error: 'Invalid webhook signature.' });
    }
    return res.json({ received: true });
  });

  // Admin runtime queue inspection
  app.get('/api/admin/jobs', requireAuth, requireAdmin, (_req, res) => {
    const list = jobQueue.listAllJobs().map((j) => ({
      id: j.id,
      ownerId: j.ownerId,
      projectId: j.projectId,
      type: j.type,
      provider: j.provider,
      model: j.model,
      status: j.status,
      progress: j.progress,
      errorMessage: j.errorMessage,
      createdAt: j.createdAt,
      updatedAt: j.updatedAt,
    }));
    res.json({ jobs: list });
  });

  // Vite middleware (dev) or static build serving (prod)
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CineGen AI server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start CineGen AI server:', err);
  process.exit(1);
});
