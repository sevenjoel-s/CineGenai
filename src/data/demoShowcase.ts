import type { PublicMovie } from '../shared/types';

export const HERO_IMAGE = '/src/assets/images/hero_cinema_antarctica_1796019768200.jpg';
export const BRAND_SHOWCASE_IMAGE = '/assets/aistudio/CineGen_AI__Create_Cinematic_Magic_300843cb.png';
export const CHARACTER_PORTRAIT_DEMO = '/src/assets/images/character_director_portrait_1796019771940.jpg';

export const DEMO_MOVIES: PublicMovie[] = [
  {
    id: 'demo-subglacial-echo',
    projectId: 'demo-subglacial-echo',
    ownerId: 'demo',
    creatorName: 'CineGen Demo Showcase',
    title: 'Beneath the Ross Shelf',
    tagline: 'Three kilometers under Antarctic ice, the beacon still answers.',
    synopsis:
      'Glaciologists Dr. Elena Vance and Marcus Hale breach a sealed subglacial cavern and uncover an obsidian alien spire emitting harmonic pulses.',
    genre: 'Science Fiction',
    visualStyle: 'Cinematic Live Action',
    aspectRatio: '16:9',
    posterUrl: '/src/assets/images/hero_cinema_antarctica_1796019768200.jpg',
    durationSec: 72,
    likesCount: 418,
    commentsCount: 24,
    isDemo: true,
  },
  {
    id: 'demo-orbital-monolith',
    projectId: 'demo-orbital-monolith',
    ownerId: 'demo',
    creatorName: 'CineGen Demo Showcase',
    title: 'Ring of Keplar-9',
    tagline: 'An orbital survey vessel approaches a crystalline ring older than its star.',
    synopsis:
      'During a deep-space telemetry sweep, the survey craft Meridian-7 intercepts a translucent megastructure refracting atmospheric auroras.',
    genre: 'Science Fiction',
    visualStyle: 'Photorealistic',
    aspectRatio: '16:9',
    posterUrl: '/src/assets/images/featured_scifi_odyssey_1796019769023.jpg',
    durationSec: 60,
    likesCount: 312,
    commentsCount: 19,
    isDemo: true,
  },
  {
    id: 'demo-alpine-observatory',
    projectId: 'demo-alpine-observatory',
    ownerId: 'demo',
    creatorName: 'CineGen Demo Showcase',
    title: 'Observatory of Glass',
    tagline: 'Every mapped constellation opens a door above the clouds.',
    synopsis:
      'At twilight on a mist-bound ridge, an apprentice astronomer charts an unrecorded star cluster that illuminates an ancient mountain citadel.',
    genre: 'Fantasy',
    visualStyle: 'Fantasy',
    aspectRatio: '16:9',
    posterUrl: '/src/assets/images/featured_fantasy_chronicle_1796019768552.jpg',
    durationSec: 54,
    likesCount: 274,
    commentsCount: 15,
    isDemo: true,
  },
  {
    id: 'demo-midnight-meridian',
    projectId: 'demo-midnight-meridian',
    ownerId: 'demo',
    creatorName: 'CineGen Demo Showcase',
    title: 'Sector 4 Rain',
    tagline: 'The last analog courier walks the lower grid before midnight wipe.',
    synopsis:
      'In a rain-drenched megalopolis, an investigator carries an encrypted memory reel through neon alleys ahead of a city-wide blackout.',
    genre: 'Thriller',
    visualStyle: 'Cyberpunk',
    aspectRatio: '16:9',
    posterUrl: '/src/assets/images/featured_cyberpunk_noir_1796019769900.jpg',
    durationSec: 48,
    likesCount: 289,
    commentsCount: 17,
    isDemo: true,
  },
  {
    id: 'demo-clockwork-fox',
    projectId: 'demo-clockwork-fox',
    ownerId: 'demo',
    creatorName: 'CineGen Demo Showcase',
    title: 'The Clockwork Fox',
    tagline: 'One missing brass key stands between autumn and endless winter.',
    synopsis:
      'A porcelain-and-brass automaton fox ventures into a twilight firefly grove to wind the forest heart before first frost.',
    genre: 'Animation',
    visualStyle: '3D Animation',
    aspectRatio: '4:3',
    posterUrl: '/src/assets/images/featured_animation_spark_1796019769951.jpg',
    durationSec: 45,
    likesCount: 510,
    commentsCount: 31,
    isDemo: true,
  },
];

export const TESTIMONIALS = [
  {
    name: 'Hannah Lindstrom',
    role: 'Creative Director',
    org: 'Northlight Film Collective',
    quote:
      'We moved from a 2-sentence pitch to an approved storyboard, character bible, and rough-cut animatic in 45 minutes instead of four days of pre-visualization.',
  },
  {
    name: 'Devon Alcaraz',
    role: 'Independent Producer',
    org: 'Meridian Short Docs',
    quote:
      'Having script revision, voice generation, subtitle translation, and FFmpeg MP4 export in one workspace eliminated three separate subscriptions for our small team.',
  },
  {
    name: 'Priya Subramanian',
    role: 'Head of Brand Video',
    org: 'Veloce Interactive',
    quote:
      'The trailer planner and multi-aspect timeline export let us ship 16:9 YouTube trailers and 9:16 vertical cuts from a single approved scene library.',
  },
];

export const FAQS = [
  {
    q: 'How does CineGen AI structure long-form versus short-form movies?',
    a: 'Movies are built in structured stages: concept, screenplay, character identity sheets, scene-by-scene storyboards, individual clip generation, audio mixing, and FFmpeg timeline assembly. Short films render end-to-end quickly, while longer projects are produced scene by scene with resumable queues and transparent credit estimates.',
  },
  {
    q: 'Which AI models power the production pipeline?',
    a: 'Story, screenplay, character bios, and subtitle translation run on Gemini 4 Hydrogen; image generation uses Gemini Flash Image and Nano Banana 2.1; video generation routes through our provider-independent Omni Flash adapter; voiceovers use Gemini 3.8 TTS; and music scores use Lyria 3.',
  },
  {
    q: 'Do image, video, and music models require a billing-enabled Gemini API key?',
    a: 'Story, screenplay, character planning, subtitles, TTS dialogue, and FFmpeg timeline editing work with a standard key. Image generation (Nano Banana), video generation (Omni Flash), and Lyria music models require a billing-enabled Gemini API key configured in Settings > Secrets. If a model cannot run, reserved credits are automatically released.',
  },
  {
    q: 'Can I upload my own footage, images, or voice recordings into the Video Editor?',
    a: 'Yes. The Video Editor media library supports uploading MP4/WebM video clips, PNG/JPEG/WebP images, and WAV/MP3 audio tracks alongside AI-generated assets, and exports combined MP4 or WebM movies using server-side FFmpeg.',
  },
  {
    q: 'Who owns the projects and exported movies I create?',
    a: 'Your projects are private by default and stored in your personal library. You control whether a finished movie remains private or is published to the public Community gallery, subject to applicable model provider terms and content safety policies.',
  },
];
