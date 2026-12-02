import React, { useEffect, useState } from 'react';
import { Search, Heart, MessageSquare, Flag, Play, Send, ShieldCheck } from 'lucide-react';
import { MediaImage } from '../components/MediaImage';
import { DEMO_MOVIES, FAQS } from '../data/demoShowcase';
import { apiFetch } from '../lib/apiClient';
import {
  addMovieComment,
  createContentReport,
  createSupportTicket,
  listMovieComments,
  listPublicMovies,
  toggleMovieLike,
} from '../lib/firestoreStore';
import { PROMPT_TEMPLATES, SUBSCRIPTION_PLANS, VISUAL_STYLES } from '../shared/plans';
import type { MovieComment, PublicMovie } from '../shared/types';
import { useAuth } from '../contexts/AuthContext';
import type { PublicRoute } from './HomePage';

export const PublicSubpages: React.FC<{
  route: Exclude<PublicRoute, 'home'>;
  onNavigate: (route: PublicRoute) => void;
  onStartWithPrompt: (prompt: string, genre?: string, style?: string) => void;
  onEnterStudio: () => void;
  notify: (type: 'success' | 'error' | 'info', msg: string) => void;
}> = ({ route, onNavigate, onStartWithPrompt, onEnterStudio, notify }) => {
  const { firebaseUser, profile, signInWithGoogle, authError } = useAuth();
  const [publicMovies, setPublicMovies] = useState<PublicMovie[]>([]);
  const [loadingMovies, setLoadingMovies] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [genreFilter, setGenreFilter] = useState('All');
  const [selectedMovie, setSelectedMovie] = useState<PublicMovie | null>(null);
  const [comments, setComments] = useState<MovieComment[]>([]);
  const [commentText, setCommentText] = useState('');
  const [reportReason, setReportReason] = useState('');

  // Help / Contact states
  const [supportQuestion, setSupportQuestion] = useState('');
  const [supportAnswer, setSupportAnswer] = useState('');
  const [askingAi, setAskingAi] = useState(false);
  const [ticketSubject, setTicketSubject] = useState('');
  const [ticketMessage, setTicketMessage] = useState('');
  const [submittingTicket, setSubmittingTicket] = useState(false);
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'yearly'>('monthly');

  useEffect(() => {
    if (route === 'explore') {
      setLoadingMovies(true);
      listPublicMovies()
        .then((rows) => setPublicMovies(rows))
        .catch(() => setPublicMovies([]))
        .finally(() => setLoadingMovies(false));
    }
  }, [route]);

  const openMovieDetail = async (movie: PublicMovie) => {
    setSelectedMovie(movie);
    if (!movie.isDemo) {
      try {
        const list = await listMovieComments(movie.id);
        setComments(list);
      } catch {
        setComments([]);
      }
    } else {
      setComments([]);
    }
  };

  const handleLikeMovie = async (movie: PublicMovie) => {
    if (movie.isDemo) {
      notify('info', 'Demo showcase movies are read-only previews.');
      return;
    }
    if (!firebaseUser) {
      notify('info', 'Sign in to like community movies.');
      return;
    }
    try {
      const liked = await toggleMovieLike(movie.id, firebaseUser.uid);
      setPublicMovies((prev) =>
        prev.map((m) =>
          m.id === movie.id ? { ...m, likesCount: Math.max(0, m.likesCount + (liked ? 1 : -1)) } : m
        )
      );
      if (selectedMovie?.id === movie.id) {
        setSelectedMovie((m) =>
          m ? { ...m, likesCount: Math.max(0, m.likesCount + (liked ? 1 : -1)) } : null
        );
      }
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Could not update like.');
    }
  };

  const handlePostComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedMovie || selectedMovie.isDemo) return;
    if (!firebaseUser || !profile) {
      notify('info', 'Sign in to post comments.');
      return;
    }
    if (!commentText.trim()) return;
    try {
      const c = await addMovieComment(
        selectedMovie.id,
        firebaseUser.uid,
        profile.displayName,
        commentText.trim()
      );
      setComments((prev) => [c, ...prev]);
      setCommentText('');
      notify('success', 'Comment posted.');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to post comment.');
    }
  };

  const handleReportMovie = async () => {
    if (!selectedMovie || selectedMovie.isDemo) return;
    if (!firebaseUser) {
      notify('info', 'Sign in to submit a moderation report.');
      return;
    }
    if (!reportReason.trim()) {
      notify('error', 'Please enter a reason before submitting a report.');
      return;
    }
    try {
      await createContentReport(firebaseUser.uid, {
        movieId: selectedMovie.id,
        reason: reportReason.trim(),
        details: `Reported from Explore detail modal for "${selectedMovie.title}"`,
      });
      setReportReason('');
      notify('success', 'Report submitted to the moderation queue.');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Could not submit report.');
    }
  };

  const handleAskSupportAi = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supportQuestion.trim()) return;
    setAskingAi(true);
    try {
      const res = await apiFetch<{ answer: string }>('/api/support/assistant', {
        method: 'POST',
        body: JSON.stringify({ question: supportQuestion.trim() }),
      });
      setSupportAnswer(res.answer);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Support assistant unavailable.');
    } finally {
      setAskingAi(false);
    }
  };

  const handleSubmitTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) {
      notify('info', 'Please sign in to submit a tracked support ticket.');
      return;
    }
    if (!ticketSubject.trim() || !ticketMessage.trim()) return;
    setSubmittingTicket(true);
    try {
      await createSupportTicket(firebaseUser.uid, {
        subject: ticketSubject.trim(),
        category: 'General Support',
        message: ticketMessage.trim(),
      });
      setTicketSubject('');
      setTicketMessage('');
      notify('success', 'Support ticket created. An administrator will review it shortly.');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Could not submit ticket.');
    } finally {
      setSubmittingTicket(false);
    }
  };

  if (route === 'explore') {
    const combined = [...publicMovies, ...DEMO_MOVIES];
    const filtered = combined.filter((m) => {
      const matchGenre = genreFilter === 'All' || m.genre === genreFilter;
      const q = searchQuery.trim().toLowerCase();
      const matchSearch =
        !q ||
        m.title.toLowerCase().includes(q) ||
        (m.synopsis || '').toLowerCase().includes(q) ||
        m.creatorName.toLowerCase().includes(q);
      return matchGenre && matchSearch;
    });

    return (
      <div className="max-w-6xl mx-auto px-6 py-14">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
          <div>
            <p className="text-xs font-medium text-[#00E6FF] mb-2">Public Showcase</p>
            <h1 className="font-display text-3xl font-bold text-white">Explore Movies</h1>
            <p className="text-sm text-slate-300 mt-2">
              Community-published films appear alongside clearly labeled CineGen Demo Productions.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search title or creator..."
                className="pl-9 pr-4 py-2 bg-[#12183F] border border-white/10 rounded-lg text-sm text-white placeholder:text-slate-400 focus:outline-none focus:border-[#00E6FF]"
              />
            </div>
            <select
              value={genreFilter}
              onChange={(e) => setGenreFilter(e.target.value)}
              className="px-3 py-2 bg-[#12183F] border border-white/10 rounded-lg text-sm text-white focus:outline-none"
            >
              <option value="All">All Genres</option>
              <option value="Science Fiction">Science Fiction</option>
              <option value="Fantasy">Fantasy</option>
              <option value="Thriller">Thriller</option>
              <option value="Animation">Animation</option>
              <option value="Action">Action</option>
              <option value="Drama">Drama</option>
            </select>
          </div>
        </div>

        {loadingMovies ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-72 rounded-xl bg-[#12183F] animate-pulse border border-white/10" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filtered.map((m) => (
              <article
                key={m.id}
                className="bg-[#12183F] border border-white/10 rounded-xl overflow-hidden flex flex-col"
              >
                <div className="aspect-video bg-[#070A1F] relative">
                  <MediaImage src={m.posterUrl} alt={m.title} className="w-full h-full object-cover" />
                </div>
                <div className="p-5 flex-1 flex flex-col justify-between">
                  <div>
                    <p className="text-xs text-slate-400 mb-1">
                      {m.genre} · {m.creatorName} {m.isDemo ? '· Demo' : ''}
                    </p>
                    <h2 className="font-display text-lg font-semibold text-white mb-1.5">
                      {m.title}
                    </h2>
                    <p className="text-xs text-slate-300 line-clamp-2 mb-4">{m.synopsis}</p>
                  </div>
                  <div className="flex items-center justify-between pt-3 border-t border-white/10 text-xs">
                    <div className="flex items-center gap-4 text-slate-300 tabular-nums">
                      <button
                        type="button"
                        onClick={() => handleLikeMovie(m)}
                        className="inline-flex items-center gap-1 hover:text-[#FF2D9B] cursor-pointer"
                      >
                        <Heart className="w-3.5 h-3.5" />
                        {m.likesCount}
                      </button>
                      <span className="inline-flex items-center gap-1">
                        <MessageSquare className="w-3.5 h-3.5" />
                        {m.commentsCount}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => openMovieDetail(m)}
                      className="text-[#00E6FF] font-semibold hover:text-white cursor-pointer"
                    >
                      Watch & Inspect
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}

        {/* Movie Detail Modal */}
        {selectedMovie && (
          <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-[#12183F] border border-white/15 rounded-xl max-w-3xl w-full max-h-[90vh] overflow-y-auto p-6">
              <div className="flex items-start justify-between gap-4 mb-4">
                <div>
                  <p className="text-xs text-slate-400">
                    {selectedMovie.genre} · {selectedMovie.creatorName}{' '}
                    {selectedMovie.isDemo ? '· Demo Production' : ''}
                  </p>
                  <h2 className="font-display text-2xl font-bold text-white mt-1">
                    {selectedMovie.title}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedMovie(null)}
                  className="px-3 py-1.5 rounded-lg bg-white/10 text-xs text-white hover:bg-white/20 cursor-pointer"
                >
                  Close
                </button>
              </div>

              <div className="aspect-video bg-[#070A1F] rounded-lg overflow-hidden mb-5">
                {selectedMovie.videoUrl ? (
                  <video
                    src={selectedMovie.videoUrl}
                    controls
                    poster={selectedMovie.posterUrl}
                    className="w-full h-full object-contain"
                  />
                ) : (
                  <MediaImage
                    src={selectedMovie.posterUrl}
                    alt={selectedMovie.title}
                    className="w-full h-full object-cover"
                  />
                )}
              </div>

              <p className="text-sm text-slate-200 leading-relaxed mb-5">{selectedMovie.synopsis}</p>

              <div className="flex flex-wrap items-center justify-between gap-3 pb-5 border-b border-white/10">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => handleLikeMovie(selectedMovie)}
                    className="px-4 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-medium text-white inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Heart className="w-3.5 h-3.5 text-[#FF2D9B]" />
                    Like ({selectedMovie.likesCount})
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedMovie(null);
                      onStartWithPrompt(
                        selectedMovie.synopsis || selectedMovie.title,
                        selectedMovie.genre,
                        selectedMovie.visualStyle
                      );
                    }}
                    className="px-4 py-2 rounded-lg bg-[#0066FF] hover:bg-[#0055DD] text-xs font-semibold text-white cursor-pointer"
                  >
                    Create Similar Movie
                  </button>
                </div>

                {!selectedMovie.isDemo && (
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={reportReason}
                      onChange={(e) => setReportReason(e.target.value)}
                      placeholder="Report reason..."
                      className="px-3 py-1.5 bg-[#070A1F] border border-white/10 rounded-lg text-xs text-white"
                    />
                    <button
                      type="button"
                      onClick={handleReportMovie}
                      className="px-3 py-1.5 rounded-lg border border-rose-500/40 text-xs text-rose-300 hover:bg-rose-500/10 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Flag className="w-3.5 h-3.5" />
                      Report
                    </button>
                  </div>
                )}
              </div>

              {!selectedMovie.isDemo && (
                <div className="pt-5">
                  <h3 className="text-sm font-semibold text-white mb-3">
                    Comments ({comments.length})
                  </h3>
                  <form onSubmit={handlePostComment} className="flex gap-2 mb-4">
                    <input
                      type="text"
                      value={commentText}
                      onChange={(e) => setCommentText(e.target.value)}
                      placeholder="Share constructive feedback..."
                      className="flex-1 px-3 py-2 bg-[#070A1F] border border-white/10 rounded-lg text-xs text-white"
                    />
                    <button
                      type="submit"
                      className="px-4 py-2 rounded-lg bg-[#0066FF] text-xs font-semibold text-white cursor-pointer"
                    >
                      Post
                    </button>
                  </form>
                  <div className="space-y-2.5 max-h-48 overflow-y-auto">
                    {comments.length === 0 ? (
                      <p className="text-xs text-slate-400">No comments yet.</p>
                    ) : (
                      comments.map((c) => (
                        <div key={c.id} className="bg-[#070A1F] rounded-lg p-3 border border-white/5">
                          <p className="text-xs font-semibold text-white mb-1">{c.authorName}</p>
                          <p className="text-xs text-slate-300">{c.text}</p>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    );
  }

  if (route === 'templates') {
    return (
      <div className="max-w-6xl mx-auto px-6 py-14">
        <p className="text-xs font-medium text-[#00E6FF] mb-2">Reusable Production Starters</p>
        <h1 className="font-display text-3xl font-bold text-white mb-3">Movie Prompt Templates</h1>
        <p className="text-sm text-slate-300 mb-10 max-w-2xl">
          Start directly with a structured premise, genre, and visual direction. Every parameter can
          be edited once inside the Studio.
        </p>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {PROMPT_TEMPLATES.map((tpl) => (
            <div
              key={tpl.id}
              className="bg-[#12183F] border border-white/10 rounded-xl p-6 flex flex-col justify-between"
            >
              <div>
                <p className="text-xs text-slate-400 mb-2">
                  {tpl.genre} · {tpl.style} · {tpl.durationLabel}
                </p>
                <h2 className="font-display text-xl font-semibold text-white mb-2">{tpl.title}</h2>
                <p className="text-sm text-slate-300 leading-relaxed mb-6">{tpl.prompt}</p>
              </div>
              <button
                type="button"
                onClick={() => onStartWithPrompt(tpl.prompt, tpl.genre, tpl.style)}
                className="self-start px-5 py-2.5 rounded-lg bg-[#0066FF] hover:bg-[#0055DD] text-xs font-semibold text-white cursor-pointer"
              >
                Use Template in Studio
              </button>
            </div>
          ))}
        </div>

        <div className="mt-14 pt-10 border-t border-white/10">
          <h2 className="font-display text-2xl font-bold text-white mb-3">Supported Visual Styles</h2>
          <p className="text-xs text-slate-400 mb-4">
            Styles guide prompt engineering and respect provider usage policies without imitating
            living artists or protected studio trademarks.
          </p>
          <p className="text-sm text-slate-200">{VISUAL_STYLES.join(' · ')}</p>
        </div>
      </div>
    );
  }

  if (route === 'pricing') {
    return (
      <div className="max-w-6xl mx-auto px-6 py-14">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
          <div>
            <p className="text-xs font-medium text-[#FF2D9B] mb-2">Plans & Credit Quotas</p>
            <h1 className="font-display text-3xl font-bold text-white">Subscription Plans</h1>
          </div>
          <div className="flex items-center gap-1 bg-[#070A1F] border border-white/10 p-1 rounded-lg">
            <button
              type="button"
              onClick={() => setBillingCycle('monthly')}
              className={`px-3.5 py-1.5 rounded-md text-xs font-medium cursor-pointer ${
                billingCycle === 'monthly' ? 'bg-[#0066FF] text-white' : 'text-slate-300'
              }`}
            >
              Monthly
            </button>
            <button
              type="button"
              onClick={() => setBillingCycle('yearly')}
              className={`px-3.5 py-1.5 rounded-md text-xs font-medium cursor-pointer ${
                billingCycle === 'yearly' ? 'bg-[#0066FF] text-white' : 'text-slate-300'
              }`}
            >
              Yearly (Save 20%)
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {SUBSCRIPTION_PLANS.map((plan) => {
            const price =
              plan.monthlyPriceUsd === null
                ? 'Custom'
                : billingCycle === 'yearly'
                ? `$${Math.round((plan.yearlyPriceUsd ?? 0) / 12)}/mo`
                : `$${plan.monthlyPriceUsd}/mo`;
            return (
              <div
                key={plan.id}
                className="bg-[#12183F] border border-white/10 rounded-xl p-6 flex flex-col justify-between"
              >
                <div>
                  <h2 className="font-display text-xl font-bold text-white">{plan.name}</h2>
                  <p className="text-xs text-slate-400 mt-1 mb-4">{plan.audience}</p>
                  <p className="font-display text-3xl font-bold text-white tabular-nums mb-2">
                    {price}
                  </p>
                  <p className="text-xs font-mono text-[#00E6FF] mb-5 tabular-nums">
                    {plan.monthlyCredits.toLocaleString()} credits · {plan.storageLimitGb} GB ·{' '}
                    {plan.maxExportResolution}
                  </p>
                  <ul className="space-y-2 text-xs text-slate-300 mb-6">
                    {plan.highlights.map((h) => (
                      <li key={h}>· {h}</li>
                    ))}
                  </ul>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    plan.id === 'enterprise'
                      ? onNavigate('contact')
                      : firebaseUser
                      ? onEnterStudio()
                      : onNavigate('login')
                  }
                  className="w-full py-2.5 rounded-lg bg-[#0066FF] hover:bg-[#0055DD] text-xs font-semibold text-white cursor-pointer"
                >
                  {plan.id === 'enterprise'
                    ? 'Request Enterprise Quote'
                    : firebaseUser
                    ? 'Manage in Billing'
                    : 'Get Started'}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  if (route === 'help' || route === 'contact') {
    return (
      <div className="max-w-5xl mx-auto px-6 py-14 grid grid-cols-1 lg:grid-cols-12 gap-10">
        <div className="lg:col-span-6 space-y-6">
          <div>
            <p className="text-xs font-medium text-[#00E6FF] mb-2">Help Center</p>
            <h1 className="font-display text-3xl font-bold text-white mb-3">
              Support & Production Guidance
            </h1>
            <p className="text-sm text-slate-300">
              Ask the AI support assistant about workflows and provider credentials, or file a
              ticket for administrator follow-up.
            </p>
          </div>

          <form
            onSubmit={handleAskSupportAi}
            className="bg-[#12183F] border border-white/10 rounded-xl p-5 space-y-3"
          >
            <h2 className="text-sm font-semibold text-white">AI Support Assistant</h2>
            <div className="flex gap-2">
              <input
                type="text"
                value={supportQuestion}
                onChange={(e) => setSupportQuestion(e.target.value)}
                placeholder="Ask about video exports, credits, or keys..."
                className="flex-1 px-3 py-2 bg-[#070A1F] border border-white/10 rounded-lg text-xs text-white"
              />
              <button
                type="submit"
                disabled={askingAi}
                className="px-4 py-2 rounded-lg bg-[#0066FF] text-xs font-semibold text-white disabled:opacity-50 cursor-pointer"
              >
                {askingAi ? 'Thinking...' : 'Ask'}
              </button>
            </div>
            {supportAnswer && (
              <div className="bg-[#070A1F] border border-white/10 rounded-lg p-3.5 text-xs text-slate-200 leading-relaxed whitespace-pre-wrap">
                {supportAnswer}
              </div>
            )}
          </form>

          <div className="space-y-3">
            <h2 className="text-sm font-semibold text-white">Frequently Asked Questions</h2>
            {FAQS.map((f) => (
              <div key={f.q} className="bg-[#12183F] border border-white/10 rounded-xl p-4">
                <p className="text-xs font-semibold text-white mb-1">{f.q}</p>
                <p className="text-xs text-slate-300 leading-relaxed">{f.a}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-6">
          <form
            onSubmit={handleSubmitTicket}
            className="bg-[#12183F] border border-white/10 rounded-xl p-6 space-y-4"
          >
            <h2 className="font-display text-xl font-semibold text-white">
              Submit a Support Ticket
            </h2>
            <p className="text-xs text-slate-400">
              {firebaseUser
                ? 'Tickets are saved directly to your account and reviewed in the Admin Support Queue.'
                : 'Sign in with Google first to submit a tracked support ticket.'}
            </p>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">Subject</label>
              <input
                type="text"
                value={ticketSubject}
                onChange={(e) => setTicketSubject(e.target.value)}
                required
                placeholder="Brief summary of your request or issue"
                className="w-full px-3.5 py-2.5 bg-[#070A1F] border border-white/10 rounded-lg text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">Details</label>
              <textarea
                rows={5}
                value={ticketMessage}
                onChange={(e) => setTicketMessage(e.target.value)}
                required
                placeholder="Include project ID, scene number, or error message if applicable..."
                className="w-full px-3.5 py-2.5 bg-[#070A1F] border border-white/10 rounded-lg text-sm text-white"
              />
            </div>
            <button
              type="submit"
              disabled={submittingTicket || !firebaseUser}
              className="px-5 py-2.5 rounded-lg bg-[#0066FF] hover:bg-[#0055DD] text-xs font-semibold text-white inline-flex items-center gap-2 disabled:opacity-50 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              {submittingTicket ? 'Submitting...' : 'Submit Ticket'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  if (route === 'login' || route === 'register' || route === 'forgot-password') {
    return (
      <div className="max-w-md mx-auto px-6 py-20">
        <div className="bg-[#12183F] border border-white/10 rounded-xl p-8">
          <div className="flex items-center gap-2 text-[#00E6FF] text-xs font-medium mb-3">
            <ShieldCheck className="w-4 h-4" />
            Firebase Authentication
          </div>
          <h1 className="font-display text-2xl font-bold text-white mb-2">
            {route === 'register'
              ? 'Create Your Studio Account'
              : route === 'forgot-password'
              ? 'Account Recovery'
              : 'Sign In to CineGen AI'}
          </h1>
          <p className="text-sm text-slate-300 leading-relaxed mb-6">
            {route === 'forgot-password'
              ? 'CineGen AI uses verified Google Sign-In via Firebase Authentication. Recover access directly through your Google account security settings.'
              : 'Authenticate securely with Google Sign-In to access your movie projects, credit ledger, media vault, and FFmpeg render studio.'}
          </p>

          {authError && (
            <div className="mb-4 p-3 rounded-lg bg-rose-500/15 border border-rose-500/30 text-xs text-rose-200">
              {authError}
            </div>
          )}

          {firebaseUser ? (
            <button
              type="button"
              onClick={onEnterStudio}
              className="w-full py-3 rounded-lg bg-[#0066FF] hover:bg-[#0055DD] text-sm font-semibold text-white cursor-pointer"
            >
              Continue to Studio Dashboard
            </button>
          ) : (
            <button
              type="button"
              onClick={signInWithGoogle}
              className="w-full py-3 rounded-lg bg-gradient-to-r from-[#0066FF] to-[#8A2BE2] hover:opacity-95 text-sm font-semibold text-white cursor-pointer"
            >
              Continue with Google
            </button>
          )}
        </div>
      </div>
    );
  }

  // Informational / Feature / Legal / Docs Pages
  const pageCopy: Record<
    string,
    { kicker: string; title: string; lead: string; sections: Array<{ heading: string; body: string }> }
  > = {
    features: {
      kicker: 'Platform Capabilities',
      title: 'End-to-End AI Film Production Tools',
      lead: 'Every module in CineGen AI maps to a real server-side pipeline or browser timeline tool.',
      sections: [
        {
          heading: 'Screenplay & Storyboarding',
          body: 'Gemini 4 Hydrogen expands raw prompts into structured acts, scene breakdowns, dialogue, camera cues, and visual prompts.',
        },
        {
          heading: 'Character Consistency & Audio',
          body: 'Store reusable character identity prompts and assign Gemini 3.8 TTS voices alongside Lyria music scores and FFmpeg acoustic SFX.',
        },
        {
          heading: 'FFmpeg Video Assembly',
          body: 'Combine generated video clips, animated storyboard stills, audio tracks, and SRT subtitles into real downloadable MP4 and WebM exports.',
        },
      ],
    },
    'how-it-works': {
      kicker: 'Production Workflow',
      title: 'How CineGen AI Works',
      lead: 'Predictable, staged generation ensures quality control and credit transparency before every render.',
      sections: [
        {
          heading: 'Stage 1–3: Concept, Screenplay & Cast',
          body: 'Define genre, visual style, aspect ratio, and target resolution. Approve or regenerate individual scenes and character sheets.',
        },
        {
          heading: 'Stage 4–5: Storyboards & Video Clips',
          body: 'Generate reference artwork and submit asynchronous Omni Flash video generation jobs with live status tracking and retry support.',
        },
        {
          heading: 'Stage 6: Editing & Final Export',
          body: 'Trim clips, adjust color grading, mix voiceovers with music, and export via server-side FFmpeg workers.',
        },
      ],
    },
    'ai-movie-generator': {
      kicker: 'Narrative Film Engine',
      title: 'AI Movie Generator',
      lead: 'Turn a single concept sentence into multi-scene short films and episodic treatments.',
      sections: [
        {
          heading: 'Structured Scene Architecture',
          body: 'Each movie is broken into scenes with explicit lighting, camera movement, dialogue, and estimated clip duration.',
        },
        {
          heading: 'Resumable Production Queues',
          body: 'Long-form concepts are divided into manageable scene batches with per-job credit reservations and automatic release on failure.',
        },
      ],
    },
    'ai-animation-generator': {
      kicker: 'Stylized & 3D Visuals',
      title: 'AI Animation Generator',
      lead: 'Craft 3D-inspired, anime-inspired, stop-motion, and illustrated stories with locked character palettes.',
      sections: [
        {
          heading: 'Visual Style Controls',
          body: 'Select animation visual modes while respecting model safety and original IP guidelines.',
        },
        {
          heading: 'Image-to-Video & Ken Burns Motion',
          body: 'Animate approved character and storyboard frames via Omni Flash or smooth 24fps FFmpeg zoompan rendering.',
        },
      ],
    },
    'ai-video-editor': {
      kicker: 'Browser Post-Production',
      title: 'AI Video Editor',
      lead: 'Assemble clips, uploaded footage, voiceovers, music, and subtitles into final MP4/WebM deliverables.',
      sections: [
        {
          heading: 'Multi-Track Timeline',
          body: 'Reorder clips, trim start offsets, set durations, apply fade transitions, and tune brightness, contrast, and saturation.',
        },
        {
          heading: 'Real FFmpeg Export Pipeline',
          body: 'Export 480p, 720p, or 1080p MP4/WebM movies with mixed audio buses and burned-in SRT subtitles.',
        },
      ],
    },
    about: {
      kicker: 'About CineGen AI',
      title: 'Imagine. Create. Direct.',
      lead: 'CineGen AI equips independent creators, educators, and production teams with unified AI filmmaking infrastructure.',
      sections: [
        {
          heading: 'Honest Pipeline Engineering',
          body: 'We distinguish clearly between text planning, image synthesis, video generation, and FFmpeg post-production—never faking renders or outputs.',
        },
        {
          heading: 'Built on Google Gemini & FFmpeg',
          body: 'Backed by Firestore persistence, Firebase Authentication, server-side Gemini SDK orchestration, and real FFmpeg media processing.',
        },
      ],
    },
    docs: {
      kicker: 'Documentation',
      title: 'Architecture & Setup Reference',
      lead: 'Configuration guide for Gemini models, FFmpeg media rendering, and Stripe billing.',
      sections: [
        {
          heading: '1. Environment Credentials',
          body: 'GEMINI_API_KEY powers server-side text, TTS, and transcription routes. Billing-enabled keys unlock Nano Banana image generation, Omni Flash video generation, and Lyria music synthesis.',
        },
        {
          heading: '2. Storage & Rendering',
          body: 'Generated images, WAV/MP3 audio, uploaded media, and FFmpeg MP4/WebM exports are stored safely under server storage with range streaming and download headers.',
        },
        {
          heading: '3. Payment Adapter',
          body: 'Set STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET in server environment secrets to activate live Stripe subscription checkout.',
        },
      ],
    },
    privacy: {
      kicker: 'Legal',
      title: 'Privacy Policy',
      lead: 'How CineGen AI handles authentication, project privacy, and media assets.',
      sections: [
        {
          heading: 'Private by Default',
          body: 'All created movie projects, scripts, characters, and rendered videos remain private unless you explicitly publish them to the Community gallery.',
        },
        {
          heading: 'Isolated Account Records',
          body: 'Account email and billing metadata are stored in private subcollections accessible only to the account owner and authorized administrators.',
        },
      ],
    },
    terms: {
      kicker: 'Legal',
      title: 'Terms of Service',
      lead: 'Acceptable use, intellectual property, and content safeguards.',
      sections: [
        {
          heading: 'Responsible Content Creation',
          body: 'Users must not generate non-consensual likenesses, impersonate real individuals without documented consent, or violate copyright.',
        },
        {
          heading: 'Provider Terms Compliance',
          body: 'Generated media is subject to the usage policies of the underlying AI model providers configured on your deployment.',
        },
      ],
    },
    refund: {
      kicker: 'Billing Policy',
      title: 'Credit & Refund Policy',
      lead: 'How credit reservations and failed job releases work.',
      sections: [
        {
          heading: 'Automatic Credit Release',
          body: 'Credits are reserved when a generation or render job enters the queue and are only deducted upon verified completion. Failed or cancelled jobs release reserved credits automatically.',
        },
        {
          heading: 'Subscription Cancellations',
          body: 'Monthly and annual plans can be managed or cancelled through the Credits & Billing portal when payment integration is active.',
        },
      ],
    },
  };

  const info = pageCopy[route] || pageCopy.features;

  return (
    <div className="max-w-4xl mx-auto px-6 py-16">
      <p className="text-xs font-medium text-[#00E6FF] mb-2">{info.kicker}</p>
      <h1 className="font-display text-3xl lg:text-4xl font-bold text-white mb-4">{info.title}</h1>
      <p className="text-base text-slate-300 leading-relaxed mb-10">{info.lead}</p>

      <div className="space-y-6 mb-12">
        {info.sections.map((s) => (
          <div key={s.heading} className="bg-[#12183F] border border-white/10 rounded-xl p-6">
            <h2 className="font-display text-lg font-semibold text-white mb-2">{s.heading}</h2>
            <p className="text-sm text-slate-300 leading-relaxed">{s.body}</p>
          </div>
        ))}
      </div>

      <button
        type="button"
        onClick={() => (firebaseUser ? onEnterStudio() : onNavigate('login'))}
        className="px-6 py-3 rounded-lg bg-[#0066FF] hover:bg-[#0055DD] text-sm font-semibold text-white inline-flex items-center gap-2 cursor-pointer"
      >
        <Play className="w-4 h-4" />
        {firebaseUser ? 'Open Production Studio' : 'Sign In to Start Creating'}
      </button>
    </div>
  );
};
