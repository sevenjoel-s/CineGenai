import React, { useEffect, useState } from 'react';
import { ShieldAlert, RefreshCw, CheckCircle2, Coins, Server, MessageSquare, Flag } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { apiFetch } from '../lib/apiClient';
import {
  adminAdjustUserCredits,
  adminFetchDashboardData,
  adminReplySupportTicket,
  adminUpdateReportStatus,
} from '../lib/firestoreStore';
import { SUBSCRIPTION_PLANS } from '../shared/plans';
import type {
  ContentReport,
  GenerationJob,
  PlanId,
  Project,
  SupportTicket,
  SystemCapabilities,
  UserProfile,
} from '../shared/types';

interface ServerRuntimeJob {
  id: string;
  ownerId: string;
  projectId: string;
  type: string;
  provider: string;
  model: string;
  status: string;
  progress: number;
  errorMessage?: string;
}

export const AdminDashboard: React.FC<{
  capabilities: SystemCapabilities | null;
  notify: (type: 'success' | 'error' | 'info', msg: string) => void;
}> = ({ capabilities, notify }) => {
  const { firebaseUser, isAdmin } = useAuth();
  const [tab, setTab] = useState<'overview' | 'users' | 'jobs' | 'tickets' | 'reports'>('overview');
  const [loading, setLoading] = useState(true);

  const [users, setUsers] = useState<UserProfile[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [jobs, setJobs] = useState<GenerationJob[]>([]);
  const [runtimeJobs, setRuntimeJobs] = useState<ServerRuntimeJob[]>([]);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [reports, setReports] = useState<ContentReport[]>([]);

  // Credit grant form states
  const [selectedUser, setSelectedUser] = useState<UserProfile | null>(null);
  const [creditDelta, setCreditDelta] = useState(500);
  const [targetPlan, setTargetPlan] = useState<PlanId>('pro');
  const [adjustReason, setAdjustReason] = useState('Studio credit grant');
  const [busyAction, setBusyAction] = useState(false);

  // Ticket reply states
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});

  const loadAll = async () => {
    if (!isAdmin) return;
    setLoading(true);
    try {
      const [dbData, rtData] = await Promise.all([
        adminFetchDashboardData(),
        apiFetch<{ jobs: ServerRuntimeJob[] }>('/api/admin/jobs').catch(() => ({ jobs: [] })),
      ]);
      setUsers(dbData.users);
      setProjects(dbData.projects);
      setJobs(dbData.jobs);
      setTickets(dbData.tickets);
      setReports(dbData.reports);
      setRuntimeJobs(rtData.jobs || []);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to load admin console.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, [isAdmin]);

  if (!isAdmin || !firebaseUser) {
    return (
      <div className="bg-[#12183F] border border-rose-500/30 rounded-xl p-10 text-center max-w-xl mx-auto">
        <ShieldAlert className="w-10 h-10 text-rose-400 mx-auto mb-3" />
        <h1 className="font-display text-xl font-bold text-white mb-2">
          Administrator Access Required
        </h1>
        <p className="text-sm text-slate-300">
          This area is restricted to verified platform administrators enforced by both Firebase
          Security Rules and backend token checks.
        </p>
      </div>
    );
  }

  const handleAdjustCredits = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUser || !adjustReason.trim()) return;
    setBusyAction(true);
    try {
      await adminAdjustUserCredits({
        actorId: firebaseUser.uid,
        targetUser: selectedUser,
        delta: Number(creditDelta),
        planId: targetPlan,
        reason: adjustReason.trim(),
      });
      notify('success', `Updated credits & plan for ${selectedUser.displayName}.`);
      setSelectedUser(null);
      await loadAll();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Adjustment failed.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleTicketUpdate = async (ticket: SupportTicket, status: SupportTicket['status']) => {
    const reply = replyDrafts[ticket.id] ?? ticket.adminReply ?? '';
    try {
      await adminReplySupportTicket({
        actorId: firebaseUser.uid,
        ticketId: ticket.id,
        status,
        adminReply: reply,
      });
      notify('success', `Ticket "${ticket.subject}" marked ${status}.`);
      await loadAll();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to update ticket.');
    }
  };

  const handleModerateReport = async (
    report: ContentReport,
    status: ContentReport['status'],
    removePublicMovie: boolean
  ) => {
    try {
      await adminUpdateReportStatus({
        actorId: firebaseUser.uid,
        report,
        status,
        removePublicMovie,
      });
      notify('success', `Report ${status}${removePublicMovie ? ' and public movie removed' : ''}.`);
      await loadAll();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Moderation failed.');
    }
  };

  const openTicketsCount = tickets.filter((t) => t.status !== 'resolved').length;
  const pendingReportsCount = reports.filter((r) => r.status === 'pending').length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#FF2D9B] mb-1">Protected Operations</p>
          <h1 className="font-display text-2xl font-bold text-white">Platform Admin Console</h1>
        </div>
        <button
          type="button"
          onClick={loadAll}
          disabled={loading}
          className="px-4 py-2 rounded-lg bg-[#12183F] border border-white/10 text-xs font-medium text-white inline-flex items-center gap-1.5 hover:bg-white/5 cursor-pointer self-start"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh Telemetry
        </button>
      </div>

      {/* Sub-navigation */}
      <div className="flex flex-wrap gap-2 border-b border-white/10 pb-3">
        {(
          [
            { id: 'overview', label: 'Overview & Health' },
            { id: 'users', label: `Users & Credits (${users.length})` },
            { id: 'jobs', label: `Jobs Queue (${jobs.length})` },
            { id: 'tickets', label: `Support Tickets (${openTicketsCount})` },
            { id: 'reports', label: `Moderation (${pendingReportsCount})` },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`px-3.5 py-2 rounded-lg text-xs font-medium cursor-pointer ${
              tab === item.id
                ? 'bg-[#0066FF] text-white'
                : 'bg-[#12183F] text-slate-300 border border-white/10 hover:text-white'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            <div className="bg-[#12183F] border border-white/10 rounded-xl p-5">
              <p className="text-xs text-slate-400">Registered Creators</p>
              <p className="font-display text-2xl font-bold text-white tabular-nums mt-1">
                {users.length}
              </p>
            </div>
            <div className="bg-[#12183F] border border-white/10 rounded-xl p-5">
              <p className="text-xs text-slate-400">Movie Projects</p>
              <p className="font-display text-2xl font-bold text-white tabular-nums mt-1">
                {projects.length}
              </p>
            </div>
            <div className="bg-[#12183F] border border-white/10 rounded-xl p-5">
              <p className="text-xs text-slate-400">Logged AI Jobs</p>
              <p className="font-display text-2xl font-bold text-white tabular-nums mt-1">
                {jobs.length}
              </p>
            </div>
            <div className="bg-[#12183F] border border-white/10 rounded-xl p-5">
              <p className="text-xs text-slate-400">Open Tickets</p>
              <p className="font-display text-2xl font-bold text-white tabular-nums mt-1">
                {openTicketsCount}
              </p>
            </div>
            <div className="bg-[#12183F] border border-white/10 rounded-xl p-5">
              <p className="text-xs text-slate-400">Pending Reports</p>
              <p className="font-display text-2xl font-bold text-white tabular-nums mt-1">
                {pendingReportsCount}
              </p>
            </div>
          </div>

          <div className="bg-[#12183F] border border-white/10 rounded-xl p-6 space-y-4">
            <div className="flex items-center gap-2 text-white font-display text-lg font-semibold">
              <Server className="w-5 h-5 text-[#00E6FF]" />
              Provider & Infrastructure Capabilities
            </div>
            {capabilities ? (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                <div className="bg-[#070A1F] border border-white/10 rounded-lg p-4">
                  <p className="text-slate-400 mb-1">Gemini API Key</p>
                  <p className="font-semibold text-white">
                    {capabilities.geminiConfigured ? 'Configured on server' : 'Missing GEMINI_API_KEY'}
                  </p>
                  <p className="font-mono text-slate-400 mt-2">Text: {capabilities.models.text}</p>
                  <p className="font-mono text-slate-400">Video: {capabilities.models.video}</p>
                </div>
                <div className="bg-[#070A1F] border border-white/10 rounded-lg p-4">
                  <p className="text-slate-400 mb-1">FFmpeg Pipeline</p>
                  <p className="font-semibold text-white">
                    {capabilities.ffmpegAvailable ? 'Binary Ready (/usr/bin/ffmpeg)' : 'Unavailable'}
                  </p>
                  <p className="font-mono text-slate-400 mt-2">Image: {capabilities.models.image}</p>
                  <p className="font-mono text-slate-400">Music: {capabilities.models.music}</p>
                </div>
                <div className="bg-[#070A1F] border border-white/10 rounded-lg p-4">
                  <p className="text-slate-400 mb-1">Stripe Billing Adapter</p>
                  <p className="font-semibold text-white">
                    {capabilities.stripeConfigured ? 'Active Checkout' : 'Awaiting Secret Keys'}
                  </p>
                  <p className="font-mono text-slate-400 mt-2">TTS: {capabilities.models.tts}</p>
                  <p className="font-mono text-slate-400">Transcribe: {capabilities.models.transcribe}</p>
                </div>
              </div>
            ) : (
              <p className="text-xs text-slate-400">Loading server capability status...</p>
            )}
          </div>
        </div>
      )}

      {tab === 'users' && (
        <div className="space-y-6">
          {selectedUser && (
            <form
              onSubmit={handleAdjustCredits}
              className="bg-[#12183F] border border-[#00E6FF]/50 rounded-xl p-6 space-y-4"
            >
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-semibold text-white">
                  Adjust Credits & Plan: {selectedUser.displayName}
                </h2>
                <button
                  type="button"
                  onClick={() => setSelectedUser(null)}
                  className="text-xs text-slate-400 hover:text-white cursor-pointer"
                >
                  Cancel
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Credit Delta (+/-)</label>
                  <input
                    type="number"
                    value={creditDelta}
                    onChange={(e) => setCreditDelta(Number(e.target.value))}
                    className="w-full px-3 py-2 bg-[#070A1F] border border-white/10 rounded-lg text-xs text-white font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Subscription Plan</label>
                  <select
                    value={targetPlan}
                    onChange={(e) => setTargetPlan(e.target.value as PlanId)}
                    className="w-full px-3 py-2 bg-[#070A1F] border border-white/10 rounded-lg text-xs text-white"
                  >
                    {SUBSCRIPTION_PLANS.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Audit Reason</label>
                  <input
                    type="text"
                    value={adjustReason}
                    onChange={(e) => setAdjustReason(e.target.value)}
                    required
                    className="w-full px-3 py-2 bg-[#070A1F] border border-white/10 rounded-lg text-xs text-white"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={busyAction}
                className="px-5 py-2 rounded-lg bg-[#0066FF] text-xs font-semibold text-white inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                <Coins className="w-3.5 h-3.5" />
                {busyAction ? 'Applying...' : 'Commit Atomic Credit & Audit Update'}
              </button>
            </form>
          )}

          <div className="bg-[#12183F] border border-white/10 rounded-xl p-6 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-white/10 text-slate-400">
                  <th className="py-2.5 pr-4 font-medium">Creator</th>
                  <th className="py-2.5 pr-4 font-medium">UID</th>
                  <th className="py-2.5 pr-4 font-medium">Plan</th>
                  <th className="py-2.5 pr-4 text-right font-medium">Credits</th>
                  <th className="py-2.5 text-right font-medium">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {users.map((u) => (
                  <tr key={u.uid}>
                    <td className="py-3 pr-4 text-white font-medium">{u.displayName}</td>
                    <td className="py-3 pr-4 font-mono text-slate-400">{u.uid.slice(0, 12)}...</td>
                    <td className="py-3 pr-4 capitalize text-[#00E6FF]">{u.planId}</td>
                    <td className="py-3 pr-4 text-right font-mono tabular-nums text-white">
                      {u.creditsBalance.toLocaleString()}
                    </td>
                    <td className="py-3 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedUser(u);
                          setTargetPlan(u.planId);
                        }}
                        className="px-3 py-1 rounded bg-white/10 hover:bg-white/20 text-xs text-white cursor-pointer"
                      >
                        Adjust Credits
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'jobs' && (
        <div className="space-y-6">
          {runtimeJobs.length > 0 && (
            <div className="bg-[#12183F] border border-white/10 rounded-xl p-6 overflow-x-auto">
              <h2 className="font-display text-base font-semibold text-white mb-3">
                Active Server Worker Queue
              </h2>
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-white/10 text-slate-400">
                    <th className="py-2 pr-4">Job ID</th>
                    <th className="py-2 pr-4">Type</th>
                    <th className="py-2 pr-4">Model</th>
                    <th className="py-2 pr-4">Status</th>
                    <th className="py-2 text-right">Progress</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {runtimeJobs.map((rj) => (
                    <tr key={rj.id}>
                      <td className="py-2.5 pr-4 font-mono text-slate-300">{rj.id}</td>
                      <td className="py-2.5 pr-4 text-white capitalize">{rj.type}</td>
                      <td className="py-2.5 pr-4 font-mono text-slate-300">{rj.model}</td>
                      <td className="py-2.5 pr-4 text-[#00E6FF]">{rj.status}</td>
                      <td className="py-2.5 text-right font-mono tabular-nums text-white">
                        {rj.progress}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="bg-[#12183F] border border-white/10 rounded-xl p-6 overflow-x-auto">
            <h2 className="font-display text-base font-semibold text-white mb-3">
              Firestore Generation Job Ledger
            </h2>
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-white/10 text-slate-400">
                  <th className="py-2 pr-4">Type</th>
                  <th className="py-2 pr-4">Model</th>
                  <th className="py-2 pr-4">Status</th>
                  <th className="py-2 pr-4 text-right">Credits</th>
                  <th className="py-2">Error</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {jobs.slice(0, 40).map((j) => (
                  <tr key={j.id}>
                    <td className="py-2.5 pr-4 text-white capitalize">{j.type.replace('_', ' ')}</td>
                    <td className="py-2.5 pr-4 font-mono text-slate-300">{j.model}</td>
                    <td className="py-2.5 pr-4">{j.status}</td>
                    <td className="py-2.5 pr-4 text-right font-mono tabular-nums">
                      {j.creditsCharged}
                    </td>
                    <td className="py-2.5 text-rose-300 truncate max-w-[260px]">
                      {j.errorMessage || '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'tickets' && (
        <div className="space-y-4">
          {tickets.length === 0 ? (
            <div className="bg-[#12183F] border border-white/10 rounded-xl p-8 text-center text-sm text-slate-400">
              No support tickets submitted yet.
            </div>
          ) : (
            tickets.map((t) => (
              <div key={t.id} className="bg-[#12183F] border border-white/10 rounded-xl p-5 space-y-3">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-xs text-[#00E6FF] inline-flex items-center gap-1.5">
                      <MessageSquare className="w-3.5 h-3.5" />
                      {t.category} · Status: {t.status}
                    </p>
                    <h2 className="text-base font-semibold text-white mt-1">{t.subject}</h2>
                  </div>
                  <span className="text-xs font-mono text-slate-400">{t.userId.slice(0, 10)}</span>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">{t.message}</p>
                <div className="flex flex-col sm:flex-row gap-2 pt-2">
                  <input
                    type="text"
                    value={replyDrafts[t.id] ?? t.adminReply ?? ''}
                    onChange={(e) =>
                      setReplyDrafts((prev) => ({ ...prev, [t.id]: e.target.value }))
                    }
                    placeholder="Write administrator response..."
                    className="flex-1 px-3 py-2 bg-[#070A1F] border border-white/10 rounded-lg text-xs text-white"
                  />
                  <button
                    type="button"
                    onClick={() => handleTicketUpdate(t, 'in_progress')}
                    className="px-3.5 py-2 rounded-lg bg-white/10 text-xs text-white hover:bg-white/20 cursor-pointer"
                  >
                    Mark In Progress
                  </button>
                  <button
                    type="button"
                    onClick={() => handleTicketUpdate(t, 'resolved')}
                    className="px-3.5 py-2 rounded-lg bg-emerald-600 text-xs font-semibold text-white inline-flex items-center gap-1 cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Resolve
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'reports' && (
        <div className="space-y-4">
          {reports.length === 0 ? (
            <div className="bg-[#12183F] border border-white/10 rounded-xl p-8 text-center text-sm text-slate-400">
              Moderation queue is clear.
            </div>
          ) : (
            reports.map((r) => (
              <div key={r.id} className="bg-[#12183F] border border-white/10 rounded-xl p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <p className="text-xs text-rose-300 inline-flex items-center gap-1.5 font-semibold">
                    <Flag className="w-3.5 h-3.5" />
                    Report Status: {r.status}
                  </p>
                  <span className="text-xs font-mono text-slate-400">Movie ID: {r.movieId}</span>
                </div>
                <p className="text-sm font-semibold text-white">{r.reason}</p>
                {r.details && <p className="text-xs text-slate-300">{r.details}</p>}
                <div className="flex flex-wrap gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => handleModerateReport(r, 'dismissed', false)}
                    className="px-3.5 py-1.5 rounded-lg bg-white/10 text-xs text-white hover:bg-white/20 cursor-pointer"
                  >
                    Dismiss Report
                  </button>
                  <button
                    type="button"
                    onClick={() => handleModerateReport(r, 'reviewed', true)}
                    className="px-3.5 py-1.5 rounded-lg bg-rose-600 text-xs font-semibold text-white cursor-pointer"
                  >
                    Remove Public Movie
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
};
