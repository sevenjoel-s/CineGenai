import React, { useState } from 'react';
import { ArrowRight, ChevronDown, Play, Film, Sliders, Users, Music, Subtitles } from 'lucide-react';
import { MediaImage } from '../components/MediaImage';
import {
  BRAND_SHOWCASE_IMAGE,
  CHARACTER_PORTRAIT_DEMO,
  DEMO_MOVIES,
  FAQS,
  HERO_IMAGE,
  TESTIMONIALS,
} from '../data/demoShowcase';
import { GENRES, PROMPT_TEMPLATES, SUBSCRIPTION_PLANS } from '../shared/plans';
import type { PublicMovie } from '../shared/types';

export type PublicRoute =
  | 'home'
  | 'features'
  | 'how-it-works'
  | 'ai-movie-generator'
  | 'ai-animation-generator'
  | 'ai-video-editor'
  | 'explore'
  | 'templates'
  | 'pricing'
  | 'about'
  | 'contact'
  | 'help'
  | 'docs'
  | 'privacy'
  | 'terms'
  | 'refund'
  | 'login'
  | 'register'
  | 'forgot-password';

const PIPELINE_STEPS = [
  {
    id: 'concept',
    label: '01. Concept',
    title: 'Idea to Treatment & Title',
    summary:
      'Enter a raw premise and CineGen AI expands it into a structured treatment: title, tagline, central conflict, act outline, and poster direction.',
    sampleTitle: 'Beneath the Ross Shelf',
    sampleDetail:
      'Logline: Three kilometers beneath the Antarctic ice sheet, a glaciology crew uncovers a dormant obsidian citadel whose harmonic pulse begins rewriting local gravity.',
    image: HERO_IMAGE,
  },
  {
    id: 'script',
    label: '02. Screenplay',
    title: 'Structured Scenes & Dialogue',
    summary:
      'Generate industry-formatted sluglines, camera directions, emotional beats, and speakable character dialogue. Edit or regenerate individual scenes without losing continuity.',
    sampleTitle: 'Scene 2 — Subglacial Vault',
    sampleDetail:
      'EXT. ICE CAVERN - NIGHT. Volumetric cyan light pulses across frost-covered monoliths. ELENA (40s) lowers her thermal visor: "The beacon isn’t broadcasting out. It’s waiting for a reply."',
    image: DEMO_MOVIES[1].posterUrl!,
  },
  {
    id: 'characters',
    label: '03. Cast Bible',
    title: 'Character Identity & Voice Lock',
    summary:
      'Build reusable character records storing wardrobe, palette, biography, and assigned Gemini TTS voice profiles for consistent cross-scene direction.',
    sampleTitle: 'Cmdr. Elena Vance · Voice: Kore',
    sampleDetail:
      'Navy arctic parka, silver-streaked hair tied back, calm scientific authority. Visual identity prompt stays pinned across storyboard and video generation calls.',
    image: CHARACTER_PORTRAIT_DEMO,
  },
  {
    id: 'storyboard',
    label: '04. Storyboard & Video',
    title: 'Shot Planning & Video Generation',
    summary:
      'Divide your screenplay into shot-by-shot camera angles, approve visual storyboards, and submit async Omni Flash video jobs with live queue tracking.',
    sampleTitle: 'Shot 04 · Slow Dolly In · 6s',
    sampleDetail:
      'Camera glides past icicle pillars toward the glowing monolith doorway as volumetric mist swirls around the explorers.',
    image: DEMO_MOVIES[3].posterUrl!,
  },
  {
    id: 'audio',
    label: '05. Voice & Music',
    title: 'Dialogue, Lyria Score & Subtitles',
    summary:
      'Synthesize character dialogue WAVs, generate Lyria cinematic soundtracks, create acoustic SFX, and translate timed SRT/VTT subtitles.',
    sampleTitle: 'Multi-Track Audio + Translated SRT',
    sampleDetail:
      'Dialogue track synced to scene timing, layered with a 30-second ambient orchestral cue and Spanish/French subtitle tracks.',
    image: DEMO_MOVIES[2].posterUrl!,
  },
  {
    id: 'editor',
    label: '06. FFmpeg Render',
    title: 'Timeline Assembly & MP4 Export',
    summary:
      'Trim, reorder, color-grade, and mix audio on the browser timeline, then export downloadable MP4 or WebM movies via server-side FFmpeg.',
    sampleTitle: 'Master Cut · 1080p MP4',
    sampleDetail:
      'Concatenates video clips and animated storyboards with fade transitions, mixed audio buses, and optional burned-in subtitles.',
    image: DEMO_MOVIES[4].posterUrl!,
  },
];

export const HomePage: React.FC<{
  onNavigate: (route: PublicRoute) => void;
  onStartWithPrompt: (prompt: string, genre?: string, style?: string) => void;
  onOpenMovieModal: (movie: PublicMovie) => void;
}> = ({ onNavigate, onStartWithPrompt, onOpenMovieModal }) => {
  const [heroPrompt, setHeroPrompt] = useState(
    'Create a science-fiction movie about humans discovering an ancient alien civilization beneath Antarctica.'
  );
  const [activePipelineIdx, setActivePipelineIdx] = useState(0);
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'yearly'>('monthly');
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [selectedGenreFilter, setSelectedGenreFilter] = useState<string>('All');

  const activeStep = PIPELINE_STEPS[activePipelineIdx];

  const visibleDemos =
    selectedGenreFilter === 'All'
      ? DEMO_MOVIES
      : DEMO_MOVIES.filter((m) => m.genre === selectedGenreFilter);

  return (
    <div className="bg-[#0B0F2D] text-white">
      {/* 1. Cinematic Hero Section */}
      <section className="relative overflow-hidden border-b border-white/10">
        <div className="absolute inset-0">
          <MediaImage
            src={HERO_IMAGE}
            alt="Subglacial alien monument discovery scene"
            className="w-full h-full object-cover opacity-40"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#0B0F2D]/80 via-[#0B0F2D]/75 to-[#0B0F2D]" />
          <div className="absolute inset-0 bg-gradient-to-r from-[#0B0F2D] via-[#0B0F2D]/65 to-transparent" />
        </div>

        <div className="relative max-w-6xl mx-auto px-6 py-20 lg:py-28">
          <div className="max-w-3xl">
            <p className="text-xs font-medium tracking-wide text-[#00E6FF] mb-4">
              Imagine. Create. Direct.
            </p>
            <h1
              className="font-display font-bold tracking-tight text-white mb-5 text-balance"
              style={{ fontSize: 'clamp(2.35rem, 4.2vw, 3.85rem)', lineHeight: 1.08 }}
            >
              Create Your Own Movies with AI
            </h1>
            <p className="text-base lg:text-lg text-slate-300 leading-relaxed max-w-2xl mb-8">
              Transform your imagination into cinematic movies, animated films, trailers, and short
              videos with the power of AI — from screenplay and character design to timeline editing
              and MP4 export.
            </p>

            {/* Direct Prompt Launcher */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                onStartWithPrompt(heroPrompt);
              }}
              className="bg-[#12183F]/90 backdrop-blur-md border border-white/15 rounded-xl p-2 flex flex-col sm:flex-row gap-2 mb-5 shadow-2xl"
            >
              <input
                type="text"
                value={heroPrompt}
                onChange={(e) => setHeroPrompt(e.target.value)}
                placeholder="Describe your movie idea..."
                aria-label="Describe your movie idea"
                className="flex-1 bg-transparent px-4 py-3 text-sm text-white placeholder:text-slate-400 focus:outline-none"
              />
              <button
                type="submit"
                className="px-6 py-3 rounded-lg bg-gradient-to-r from-[#0066FF] to-[#8A2BE2] hover:opacity-95 text-sm font-semibold text-white flex items-center justify-center gap-2 whitespace-nowrap shrink-0 transition-opacity cursor-pointer"
              >
                Create Your Movie
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>

            {/* Quick Template Starters & Secondary CTA */}
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-300">
              <button
                type="button"
                onClick={() => onNavigate('explore')}
                className="text-white hover:text-[#00E6FF] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Play className="w-3.5 h-3.5 text-[#00E6FF]" />
                Explore Movies
              </button>
              <span className="text-white/20" aria-hidden="true">|</span>
              {PROMPT_TEMPLATES.slice(0, 3).map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => onStartWithPrompt(tpl.prompt, tpl.genre, tpl.style)}
                  className="text-slate-300 hover:text-white underline-offset-4 hover:underline transition-colors cursor-pointer"
                >
                  {tpl.title}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 2. Interactive Movie Production Pipeline Demonstration */}
      <section className="max-w-6xl mx-auto px-6 py-20 border-b border-white/10">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-10">
          <div>
            <p className="text-xs font-medium text-[#00E6FF] mb-2">Interactive Studio Preview</p>
            <h2 className="font-display text-3xl font-bold tracking-tight text-white text-balance">
              From raw idea to rendered film in six structured stages
            </h2>
          </div>
          <p className="text-sm text-slate-400 max-w-md">
            Long-form and short-form projects are divided into editable stages with transparent
            credit estimates and resumable background queues.
          </p>
        </div>

        {/* Interactive Segmented Step Tabs */}
        <div className="flex flex-wrap gap-1.5 p-1.5 bg-[#070A1F] border border-white/10 rounded-xl mb-8">
          {PIPELINE_STEPS.map((step, idx) => (
            <button
              key={step.id}
              type="button"
              onClick={() => setActivePipelineIdx(idx)}
              className={`px-3.5 py-2 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                activePipelineIdx === idx
                  ? 'bg-[#0066FF] text-white'
                  : 'text-slate-300 hover:text-white hover:bg-white/5'
              }`}
            >
              {step.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          <div className="lg:col-span-5 bg-[#12183F] border border-white/10 rounded-xl p-7 flex flex-col justify-between">
            <div>
              <p className="text-xs font-mono text-[#00E6FF] mb-2">{activeStep.label}</p>
              <h3 className="font-display text-2xl font-semibold text-white mb-3">
                {activeStep.title}
              </h3>
              <p className="text-sm text-slate-300 leading-relaxed mb-6">{activeStep.summary}</p>
              <div className="border-t border-white/10 pt-5">
                <p className="text-xs font-medium text-slate-400 mb-1.5">Example Production Output</p>
                <p className="text-sm font-semibold text-white mb-1">{activeStep.sampleTitle}</p>
                <p className="text-xs text-slate-300 leading-relaxed">{activeStep.sampleDetail}</p>
              </div>
            </div>
            <div className="pt-6">
              <button
                type="button"
                onClick={() => onStartWithPrompt(heroPrompt)}
                className="px-5 py-2.5 rounded-lg bg-[#0066FF] hover:bg-[#0055DD] text-xs font-semibold text-white transition-colors cursor-pointer"
              >
                Launch This Stage in Studio
              </button>
            </div>
          </div>

          <div className="lg:col-span-7 bg-[#070A1F] border border-white/10 rounded-xl overflow-hidden flex flex-col">
            <div className="relative flex-1 min-h-[280px]">
              <MediaImage
                src={activeStep.image}
                alt={activeStep.title}
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#070A1F] via-transparent to-transparent" />
              <div className="absolute bottom-4 left-5 right-5 flex items-center justify-between text-xs text-slate-200">
                <span>{activeStep.sampleTitle}</span>
                <span className="font-mono text-[#00E6FF]">Demo Preview</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 3. Studio Overview Showcase */}
      <section className="max-w-6xl mx-auto px-6 py-20 border-b border-white/10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-5">
            <p className="text-xs font-medium text-[#FF2D9B] mb-2">Unified Production Suite</p>
            <h2 className="font-display text-3xl font-bold tracking-tight text-white mb-4 text-balance">
              Script, cast, animate, score, and cut inside one studio
            </h2>
            <p className="text-sm text-slate-300 leading-relaxed mb-6">
              Stop stitching disconnected browser tabs together. CineGen AI connects screenplay
              generation, character identity prompts, storyboard shots, speech synthesis, music
              scoring, and FFmpeg video assembly into a single persistent project graph.
            </p>
            <div className="space-y-3 text-sm text-slate-300 border-t border-white/10 pt-5">
              <div className="flex items-center justify-between">
                <span>Screenplay & Scene Breakdown</span>
                <span className="font-mono text-xs text-[#00E6FF]">Gemini 4 Hydrogen</span>
              </div>
              <div className="flex items-center justify-between">
                <span>Image & Video Generation</span>
                <span className="font-mono text-xs text-[#00E6FF]">Nano Banana · Omni Flash</span>
              </div>
              <div className="flex items-center justify-between">
                <span>Voice, Music & Timeline Render</span>
                <span className="font-mono text-xs text-[#00E6FF]">Gemini TTS · Lyria · FFmpeg</span>
              </div>
            </div>
          </div>
          <div className="lg:col-span-7 bg-[#12183F] border border-white/10 rounded-xl overflow-hidden">
            <MediaImage
              src={BRAND_SHOWCASE_IMAGE}
              alt="CineGen AI creative studio visual showcase"
              className="w-full h-auto object-cover"
            />
          </div>
        </div>
      </section>

      {/* 4. Featured Demo Productions */}
      <section className="max-w-6xl mx-auto px-6 py-20 border-b border-white/10">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
          <div>
            <p className="text-xs font-medium text-[#00E6FF] mb-2">Showcase Gallery</p>
            <h2 className="font-display text-3xl font-bold tracking-tight text-white">
              Featured Demo Productions
            </h2>
          </div>
          <div className="flex flex-wrap gap-1.5 bg-[#070A1F] border border-white/10 p-1 rounded-lg">
            {['All', 'Science Fiction', 'Fantasy', 'Thriller', 'Animation'].map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => setSelectedGenreFilter(g)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  selectedGenreFilter === g
                    ? 'bg-[#0066FF] text-white'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {g}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {visibleDemos.map((movie) => (
            <article
              key={movie.id}
              className="bg-[#12183F] border border-white/10 rounded-xl overflow-hidden flex flex-col hover:border-[#00E6FF]/40 transition-colors"
            >
              <div className="aspect-video bg-[#070A1F] relative overflow-hidden">
                <MediaImage
                  src={movie.posterUrl}
                  alt={movie.title}
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#12183F] via-transparent to-transparent" />
              </div>
              <div className="p-5 flex-1 flex flex-col justify-between">
                <div>
                  <p className="text-xs text-slate-400 mb-1.5">
                    {movie.genre} · {movie.durationSec}s · Demo Production
                  </p>
                  <h3 className="font-display text-lg font-semibold text-white mb-1.5">
                    {movie.title}
                  </h3>
                  <p className="text-xs text-slate-300 leading-relaxed mb-4 line-clamp-2">
                    {movie.synopsis}
                  </p>
                </div>
                <div className="flex items-center justify-between pt-3 border-t border-white/10">
                  <button
                    type="button"
                    onClick={() => onOpenMovieModal(movie)}
                    className="text-xs font-semibold text-[#00E6FF] hover:text-white transition-colors cursor-pointer"
                  >
                    Inspect Film Details
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onStartWithPrompt(movie.synopsis || movie.title, movie.genre, movie.visualStyle)
                    }
                    className="text-xs font-medium text-slate-300 hover:text-white transition-colors cursor-pointer"
                  >
                    Remix Idea
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* 5. Core Capabilities Bento */}
      <section className="max-w-6xl mx-auto px-6 py-20 border-b border-white/10">
        <div className="mb-10">
          <p className="text-xs font-medium text-[#8A2BE2] mb-2">Production Capabilities</p>
          <h2 className="font-display text-3xl font-bold tracking-tight text-white">
            Built for complete film workflows
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[
            {
              icon: Film,
              title: 'Text-to-Movie & Script Breakdown',
              desc: 'Convert a raw prompt into structured acts, scene sluglines, dialogue, and shot-by-shot camera direction.',
              route: 'ai-movie-generator' as PublicRoute,
            },
            {
              icon: Users,
              title: 'Character Consistency Engine',
              desc: 'Pin character appearance, clothing, palette, and voice profiles into reusable identity prompts across scenes.',
              route: 'features' as PublicRoute,
            },
            {
              icon: Sliders,
              title: 'Browser Video Editor & FFmpeg',
              desc: 'Arrange video clips and storyboards on a multi-track timeline with color grading, transitions, and MP4/WebM export.',
              route: 'ai-video-editor' as PublicRoute,
            },
            {
              icon: Music,
              title: 'AI Voiceovers, Music & SFX',
              desc: 'Generate single and dual-speaker character dialogue WAVs, Lyria soundtracks, and acoustic sound effects.',
              route: 'features' as PublicRoute,
            },
            {
              icon: Subtitles,
              title: 'Subtitles & Multi-Language Dubs',
              desc: 'Generate timed SRT/VTT captions, translate dialogue cleanly, and burn subtitles directly into exported video.',
              route: 'features' as PublicRoute,
            },
            {
              icon: Play,
              title: 'AI Animation & Trailer Cutdowns',
              desc: 'Produce 3D animation or stylized storyboards and assemble 15s–90s YouTube, Reels, or TikTok trailers.',
              route: 'ai-animation-generator' as PublicRoute,
            },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                className="bg-[#12183F] border border-white/10 rounded-xl p-6 flex flex-col justify-between"
              >
                <div>
                  <Icon className="w-5 h-5 text-[#00E6FF] mb-4" />
                  <h3 className="font-display text-lg font-semibold text-white mb-2">
                    {item.title}
                  </h3>
                  <p className="text-sm text-slate-300 leading-relaxed mb-5">{item.desc}</p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate(item.route)}
                  className="text-xs font-semibold text-[#00E6FF] hover:text-white self-start transition-colors cursor-pointer"
                >
                  Learn more →
                </button>
              </div>
            );
          })}
        </div>

        {/* Supported Genres Strip */}
        <div className="mt-10 pt-8 border-t border-white/10">
          <p className="text-xs font-medium text-slate-400 mb-3">Supported Genres</p>
          <p className="text-sm text-slate-300 leading-relaxed">
            {GENRES.join(' · ')}
          </p>
        </div>
      </section>

      {/* 6. Testimonials (Claim-to-Proof Adjacency) */}
      <section className="max-w-6xl mx-auto px-6 py-20 border-b border-white/10">
        <div className="mb-10">
          <p className="text-xs font-medium text-[#00E6FF] mb-2">Creator Outcomes</p>
          <h2 className="font-display text-3xl font-bold tracking-tight text-white">
            How teams use CineGen AI in pre-production and delivery
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {TESTIMONIALS.map((t) => (
            <blockquote
              key={t.name}
              className="bg-[#12183F] border border-white/10 rounded-xl p-6 flex flex-col justify-between"
            >
              <p className="text-sm text-slate-200 leading-relaxed mb-6">“{t.quote}”</p>
              <footer className="border-t border-white/10 pt-4">
                <p className="text-sm font-semibold text-white">{t.name}</p>
                <p className="text-xs text-slate-400">
                  {t.role} · {t.org}
                </p>
              </footer>
            </blockquote>
          ))}
        </div>
      </section>

      {/* 7. Pricing Plans */}
      <section className="max-w-6xl mx-auto px-6 py-20 border-b border-white/10">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
          <div>
            <p className="text-xs font-medium text-[#FF2D9B] mb-2">Transparent Credit Plans</p>
            <h2 className="font-display text-3xl font-bold tracking-tight text-white">
              Pricing built for solo creators and studios
            </h2>
          </div>
          <div className="flex items-center gap-1 bg-[#070A1F] border border-white/10 p-1 rounded-lg self-start">
            <button
              type="button"
              onClick={() => setBillingCycle('monthly')}
              className={`px-3.5 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                billingCycle === 'monthly' ? 'bg-[#0066FF] text-white' : 'text-slate-300'
              }`}
            >
              Monthly
            </button>
            <button
              type="button"
              onClick={() => setBillingCycle('yearly')}
              className={`px-3.5 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                billingCycle === 'yearly' ? 'bg-[#0066FF] text-white' : 'text-slate-300'
              }`}
            >
              Yearly (Save 20%)
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
          {SUBSCRIPTION_PLANS.map((plan) => {
            const price =
              plan.monthlyPriceUsd === null
                ? 'Custom'
                : billingCycle === 'yearly'
                ? `$${Math.round((plan.yearlyPriceUsd ?? 0) / 12)}`
                : `$${plan.monthlyPriceUsd}`;
            return (
              <div
                key={plan.id}
                className={`rounded-xl p-5 border flex flex-col justify-between ${
                  plan.id === 'pro'
                    ? 'bg-[#171F52] border-[#0066FF]'
                    : 'bg-[#12183F] border-white/10'
                }`}
              >
                <div>
                  <h3 className="font-display text-lg font-semibold text-white">{plan.name}</h3>
                  <p className="text-xs text-slate-400 mt-1 mb-4 min-h-[32px]">{plan.audience}</p>
                  <div className="mb-4">
                    <span className="font-display text-3xl font-bold text-white tabular-nums">
                      {price}
                    </span>
                    {plan.monthlyPriceUsd !== null && (
                      <span className="text-xs text-slate-400"> / mo</span>
                    )}
                  </div>
                  <p className="text-xs font-mono text-[#00E6FF] mb-4 tabular-nums">
                    {plan.monthlyCredits.toLocaleString()} credits · {plan.storageLimitGb} GB
                  </p>
                  <ul className="space-y-2 text-xs text-slate-300 mb-6">
                    {plan.highlights.map((h) => (
                      <li key={h} className="leading-relaxed">
                        · {h}
                      </li>
                    ))}
                  </ul>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    plan.id === 'enterprise' ? onNavigate('contact') : onNavigate('pricing')
                  }
                  className={`w-full py-2.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    plan.id === 'pro'
                      ? 'bg-[#0066FF] hover:bg-[#0055DD] text-white'
                      : 'bg-white/10 hover:bg-white/15 text-white'
                  }`}
                >
                  {plan.id === 'enterprise' ? 'Contact Sales' : 'Select Plan'}
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* 8. Frequently Asked Questions */}
      <section className="max-w-4xl mx-auto px-6 py-20 border-b border-white/10">
        <div className="mb-10">
          <p className="text-xs font-medium text-[#00E6FF] mb-2">Common Questions</p>
          <h2 className="font-display text-3xl font-bold tracking-tight text-white">
            Frequently Asked Questions
          </h2>
        </div>

        <div className="divide-y divide-white/10 border-t border-b border-white/10">
          {FAQS.map((item, idx) => {
            const isOpen = openFaq === idx;
            return (
              <div key={item.q} className="py-4">
                <button
                  type="button"
                  onClick={() => setOpenFaq(isOpen ? null : idx)}
                  className="w-full flex items-center justify-between gap-4 text-left py-2 cursor-pointer"
                >
                  <span className="text-sm font-semibold text-white">{item.q}</span>
                  <ChevronDown
                    className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${
                      isOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {isOpen && (
                  <p className="text-sm text-slate-300 leading-relaxed pt-2 pb-1">{item.a}</p>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* 9. Final Call to Action */}
      <section className="max-w-6xl mx-auto px-6 py-20 text-center">
        <h2 className="font-display text-3xl lg:text-4xl font-bold tracking-tight text-white mb-4 text-balance">
          Direct your first AI short film today
        </h2>
        <p className="text-sm lg:text-base text-slate-300 max-w-xl mx-auto mb-8">
          Start with 150 free credits. Draft your screenplay, cast consistent characters, and export
          an edited MP4 directly from your browser.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-4">
          <button
            type="button"
            onClick={() => onStartWithPrompt(heroPrompt)}
            className="px-6 py-3 rounded-lg bg-gradient-to-r from-[#0066FF] to-[#8A2BE2] text-sm font-semibold text-white hover:opacity-95 transition-opacity cursor-pointer"
          >
            Create Your Movie
          </button>
          <button
            type="button"
            onClick={() => onNavigate('docs')}
            className="px-6 py-3 rounded-lg border border-white/20 text-sm font-medium text-white hover:bg-white/5 transition-colors cursor-pointer"
          >
            Read Production Docs
          </button>
        </div>
      </section>
    </div>
  );
};
