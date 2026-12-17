import React, { useEffect, useMemo, useState } from 'react';
import {
  CalendarClock,
  CheckCircle2,
  Clock,
  ExternalLink,
  Play,
  RefreshCw,
  Search,
  Trash2,
  XCircle,
} from 'lucide-react';
import { ExecutionRun, WorkflowConfig } from '../types/automation';

interface ScheduleAndLogsViewProps {
  workflow: WorkflowConfig;
  onUpdateWorkflow: (patch: Partial<WorkflowConfig>) => void;
  onSaveWorkflow: () => Promise<void>;
  savingWorkflow: boolean;
  runs: ExecutionRun[];
  loadingRuns: boolean;
  isSignedIn: boolean;
  isRunning: boolean;
  onRefreshRuns: () => Promise<void>;
  onDeleteRun: (runId: string) => Promise<void>;
  onTriggerNow: () => void;
  onScheduleNativeUpload: (isoDateTime: string) => Promise<void>;
  logRetentionHours: number;
  autoPurgeVideo: boolean;
  onUpdateRetention: (patch: { logRetentionHours?: number; autoPurgeVideoAfterUpload?: boolean }) => void;
  onPurgeAllNow: () => Promise<void>;
}

function computeNextCountdown(timeHHMM: string): string {
  const [hStr, mStr] = (timeHHMM || '12:00').split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return '--:--:--';
  const now = new Date();
  const next = new Date(now);
  next.setHours(h, m, 0, 0);
  if (next.getTime() <= now.getTime()) {
    next.setDate(next.getDate() + 1);
  }
  const diffSec = Math.max(0, Math.floor((next.getTime() - now.getTime()) / 1000));
  const hrs = Math.floor(diffSec / 3600);
  const mins = Math.floor((diffSec % 3600) / 60);
  const secs = diffSec % 60;
  return `${String(hrs).padStart(2, '0')}h ${String(mins).padStart(2, '0')}m ${String(secs).padStart(2, '0')}s`;
}

export const ScheduleAndLogsView: React.FC<ScheduleAndLogsViewProps> = ({
  workflow,
  onUpdateWorkflow,
  onSaveWorkflow,
  savingWorkflow,
  runs,
  loadingRuns,
  isSignedIn,
  isRunning,
  onRefreshRuns,
  onDeleteRun,
  onTriggerNow,
  onScheduleNativeUpload,
  logRetentionHours,
  autoPurgeVideo,
  onUpdateRetention,
  onPurgeAllNow,
}) => {
  const [countdown, setCountdown] = useState(() => computeNextCountdown(workflow.scheduleTime));
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'completed' | 'partial' | 'failed'>(
    'all'
  );
  const [nativeDate, setNativeDate] = useState(() => {
    const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
    return tomorrow.toISOString().slice(0, 10);
  });
  const [nativeTime, setNativeTime] = useState(workflow.scheduleTime || '12:00');
  const [schedulingNative, setSchedulingNative] = useState(false);

  useEffect(() => {
    const tick = () => setCountdown(computeNextCountdown(workflow.scheduleTime));
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [workflow.scheduleTime]);

  const filteredRuns = useMemo(() => {
    return runs.filter((r) => {
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      return (
        r.title.toLowerCase().includes(q) ||
        r.engine.toLowerCase().includes(q) ||
        r.youtubePlaylistName.toLowerCase().includes(q)
      );
    });
  }, [runs, searchQuery, statusFilter]);

  const handleNativeSchedule = async () => {
    const dt = new Date(`${nativeDate}T${nativeTime}:00`);
    if (Number.isNaN(dt.getTime()) || dt.getTime() < Date.now() + 15 * 60 * 1000) {
      return;
    }
    setSchedulingNative(true);
    try {
      await onScheduleNativeUpload(dt.toISOString());
    } finally {
      setSchedulingNative(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Top 2-Column Scheduler Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Daily Browser Autopilot Timer */}
        <div className="rounded-xl border border-slate-800 bg-[#111827] p-5">
          <div className="flex items-start justify-between gap-3 mb-4">
            <div>
              <h2 className="text-sm font-bold text-slate-100 flex items-center gap-2">
                <Clock className="w-4 h-4 text-sky-400" />
                দৈনিক অটো-পোস্ট সিডিউল (Daily Autopilot)
              </h2>
              <p className="text-xs text-slate-400 mt-1">
                নির্দিষ্ট সময়ে (যেমন প্রতিদিন দুপুর ১২:০০ টায়) স্বয়ংক্রিয়ভাবে নতুন ভিডিও তৈরি করে আপলোড করবে।
              </p>
            </div>
            <label className="inline-flex items-center gap-2 cursor-pointer shrink-0">
              <input
                type="checkbox"
                checked={workflow.scheduleEnabled}
                onChange={(e) => onUpdateWorkflow({ scheduleEnabled: e.target.checked })}
                className="w-4 h-4 accent-sky-500"
              />
              <span className="text-xs font-semibold text-slate-200">
                {workflow.scheduleEnabled ? 'চালু' : 'বন্ধ'}
              </span>
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
            <div>
              <label className="block text-xs text-slate-400 mb-1">প্রতিদিন পোস্টের সময়</label>
              <input
                type="time"
                value={workflow.scheduleTime}
                onChange={(e) => onUpdateWorkflow({ scheduleTime: e.target.value })}
                className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-sm font-mono text-slate-100 focus:border-sky-500 outline-none"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">পরবর্তী রান কাউন্টডাউন</label>
              <div className="rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-sm font-mono text-sky-400 tabular-nums">
                {workflow.scheduleEnabled ? countdown : 'Paused'}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-800">
            <span className="text-[11.5px] text-slate-400">
              টাইমজোন: <span className="font-mono text-slate-300">{workflow.scheduleTimezone}</span>
            </span>
            <button
              type="button"
              disabled={savingWorkflow}
              onClick={onSaveWorkflow}
              className="px-3.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white text-xs font-semibold transition-colors cursor-pointer"
            >
              {savingWorkflow ? 'সেভ হচ্ছে...' : 'সিডিউল সেভ করুন'}
            </button>
          </div>
        </div>

        {/* Native Cloud Platform Scheduling (Works Even When PC/Browser is OFF!) */}
        <div className="rounded-xl border border-slate-800 bg-[#111827] p-5">
          <div className="mb-4">
            <h2 className="text-sm font-bold text-slate-100 flex items-center gap-2">
              <CalendarClock className="w-4 h-4 text-emerald-400" />
              অফলাইন অটো-পাবলিশ (YouTube ও Facebook Native Schedule)
            </h2>
            <p className="text-xs text-slate-400 mt-1 leading-relaxed">
              GitHub Pages স্ট্যাটিক হোস্টিংয়ে ব্রাউজার বন্ধ থাকলে লোকাল টাইমার চলে না — কিন্তু এই বাটনে
              ক্লিক করলে ভিডিও এখনই তৈরি হয়ে YouTube (<code className="font-mono text-slate-300">publishAt</code>) ও
              Facebook-এ শিডিউল হয়ে থাকবে, ফলে আপনার পিসি বন্ধ থাকলেও ঠিক সময়ে পাবলিশ হবে।
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3 mb-4">
            <div>
              <label className="block text-xs text-slate-400 mb-1">পাবলিশের তারিখ</label>
              <input
                type="date"
                value={nativeDate}
                onChange={(e) => setNativeDate(e.target.value)}
                className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-xs font-mono text-slate-100 focus:border-sky-500 outline-none"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">পাবলিশের সময়</label>
              <input
                type="time"
                value={nativeTime}
                onChange={(e) => setNativeTime(e.target.value)}
                className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-xs font-mono text-slate-100 focus:border-sky-500 outline-none"
              />
            </div>
          </div>

          <button
            type="button"
            disabled={isRunning || schedulingNative}
            onClick={handleNativeSchedule}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-bold transition-colors cursor-pointer"
          >
            <CalendarClock className="w-4 h-4" />
            {schedulingNative
              ? 'ভিডিও তৈরি ও সিডিউল হচ্ছে...'
              : 'এখনই ভিডিও বানিয়ে এই সময়ে সিডিউল করুন'}
          </button>
        </div>
      </div>

      {/* Zero-Storage & Auto-Cleanup Policy Strip */}
      <div className="rounded-xl border border-slate-800 bg-[#111827] px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="text-xs font-bold text-slate-100">
            জিরো-স্টোরেজ অটো-ক্লিনআপ চালু (স্টোরেজ কখনো ফুল হবে না)
          </div>
          <p className="text-[11.5px] text-slate-400 mt-0.5">
            কোনো ভিডিও ক্লাউড স্টোরেজে সেভ হয় না। কাজ শেষে ভিডিও RAM থেকে মুছে যায় এবং{' '}
            <span className="font-mono text-sky-400 tabular-nums">{logRetentionHours}h</span> পর
            পুরোনো হিস্ট্রি লগ অটো-ডিলিট হয়।
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={logRetentionHours}
            onChange={(e) => onUpdateRetention({ logRetentionHours: Number(e.target.value) })}
            className="rounded-lg bg-slate-950 border border-slate-800 px-2.5 py-1.5 text-xs text-slate-100 focus:border-sky-500 outline-none"
          >
            <option value={2}>২ ঘণ্টা পর লগ ডিলিট</option>
            <option value={6}>৬ ঘণ্টা পর লগ ডিলিট</option>
            <option value={12}>১২ ঘণ্টা পর লগ ডিলিট</option>
            <option value={24}>২৪ ঘণ্টা পর লগ ডিলিট</option>
          </select>

          <label className="inline-flex items-center gap-1.5 text-xs text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={autoPurgeVideo}
              onChange={(e) =>
                onUpdateRetention({ autoPurgeVideoAfterUpload: e.target.checked })
              }
              className="w-3.5 h-3.5 accent-sky-500"
            />
            অটো RAM ক্লিয়ার
          </label>

          <button
            type="button"
            onClick={onPurgeAllNow}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-rose-500/40 bg-rose-950/20 hover:bg-rose-950/40 text-rose-300 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
          >
            <Trash2 className="w-3.5 h-3.5" />
            এখনই সব ক্লিয়ার করুন
          </button>
        </div>
      </div>

      {/* Firestore Execution History Data Grid */}
      <div className="rounded-xl border border-slate-800 bg-[#111827] overflow-hidden">
        <div className="p-4 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-slate-100">আপলোড ও এক্সিকিউশন হিস্ট্রি</h2>
            <p className="text-xs text-slate-400">
              {isSignedIn
                ? 'Firebase Firestore-এ সংরক্ষিত আপনার সাম্প্রতিক রিলস রানসমূহ'
                : 'ক্লাউড হিস্ট্রি সেভ করতে উপরের ডানদিক থেকে Gmail দিয়ে লগইন করুন'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="টাইটেল খুঁজুন..."
                className="pl-8 pr-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-xs text-slate-100 w-44 focus:border-sky-500 outline-none"
              />
            </div>

            <div className="inline-flex rounded-lg bg-slate-950 border border-slate-800 p-0.5">
              {(['all', 'completed', 'partial', 'failed'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold capitalize transition-colors ${
                    statusFilter === st
                      ? 'bg-slate-800 text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={onRefreshRuns}
              className="p-1.5 rounded-lg border border-slate-800 bg-slate-950 hover:border-slate-700 text-slate-300 cursor-pointer"
              title="Refresh logs"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingRuns ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {loadingRuns ? (
          <div className="p-4 space-y-2">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-10 rounded-lg bg-slate-900/70 animate-pulse" />
            ))}
          </div>
        ) : filteredRuns.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-semibold text-slate-200 mb-1">
              এখনো কোনো অটোমেশন রান রেকর্ড নেই
            </p>
            <p className="text-xs text-slate-400 mb-4">
              ওয়ার্কফ্লো থেকে প্রথম লাইভ টেস্ট রান চালালে প্রতিটি আপলোডের টাইটেল ও লিংক এখানে জমা হবে।
            </p>
            <button
              type="button"
              onClick={onTriggerNow}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-orange-500 hover:bg-orange-400 text-white text-xs font-bold cursor-pointer"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              প্রথম লাইভ রান শুরু করুন
            </button>
          </div>
        ) : (
          <>
            {/* Mobile Stacked Cards (< md) */}
            <div className="md:hidden divide-y divide-slate-800/70">
              {filteredRuns.map((run) => (
                <div key={run.id} className="p-3.5 space-y-2 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-100 break-words">{run.title}</div>
                      <div className="text-[11px] text-slate-400 font-mono">
                        {run.engine} · {run.language} · {run.durationSec}s ·{' '}
                        {new Date(run.createdAtMs).toLocaleString([], {
                          month: 'short',
                          day: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onDeleteRun(run.id)}
                      className="p-1.5 rounded-md text-slate-500 hover:text-rose-400 shrink-0 cursor-pointer"
                      title="Delete log entry"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 text-[11.5px]">
                    <span>
                      YT:{' '}
                      {run.youtubeUrl ? (
                        <a
                          href={run.youtubeUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="text-emerald-400 underline font-medium"
                        >
                          {run.youtubeStatus}
                        </a>
                      ) : (
                        <span
                          className={
                            run.youtubeStatus === 'failed' ? 'text-rose-400' : 'text-slate-500'
                          }
                        >
                          {run.youtubeStatus}
                        </span>
                      )}
                    </span>
                    <span>
                      FB:{' '}
                      {run.facebookUrl ? (
                        <a
                          href={run.facebookUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="text-emerald-400 underline font-medium"
                        >
                          {run.facebookStatus}
                        </a>
                      ) : (
                        <span
                          className={
                            run.facebookStatus === 'failed' ? 'text-rose-400' : 'text-slate-500'
                          }
                        >
                          {run.facebookStatus}
                        </span>
                      )}
                    </span>
                  </div>

                  {run.errorSummary && (
                    <div className="text-[11px] text-rose-400 break-words">{run.errorSummary}</div>
                  )}
                </div>
              ))}
            </div>

            {/* Desktop Data Table (md+) */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-800 text-[11px] font-semibold uppercase tracking-wider text-slate-400 bg-slate-950/40">
                    <th className="py-2.5 px-4">ভিডিও ও ধরন</th>
                    <th className="py-2.5 px-3">YouTube</th>
                    <th className="py-2.5 px-3">Facebook</th>
                    <th className="py-2.5 px-3 text-right">দৈর্ঘ্য</th>
                    <th className="py-2.5 px-3 text-right">সময়</th>
                    <th className="py-2.5 px-4 text-right">অ্যাকশন</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70 text-xs">
                  {filteredRuns.map((run) => (
                    <tr key={run.id} className="hover:bg-slate-900/50 transition-colors">
                      <td className="py-2.5 px-4 max-w-[260px]">
                        <div className="font-semibold text-slate-100 truncate">{run.title}</div>
                        <div className="text-[11px] text-slate-400 font-mono">
                          {run.engine} · {run.language} · {run.triggerType}
                        </div>
                        {run.errorSummary && (
                          <div className="text-[11px] text-rose-400 truncate mt-0.5">
                            {run.errorSummary}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3">
                        {run.youtubeUrl ? (
                          <a
                            href={run.youtubeUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-emerald-400 hover:underline font-medium"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            {run.youtubeStatus}
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        ) : run.youtubeStatus === 'failed' ? (
                          <span className="inline-flex items-center gap-1 text-rose-400">
                            <XCircle className="w-3.5 h-3.5" />
                            failed
                          </span>
                        ) : (
                          <span className="text-slate-500">skipped</span>
                        )}
                        {run.youtubePlaylistName && (
                          <div className="text-[10.5px] text-slate-400 truncate max-w-[140px]">
                            PL: {run.youtubePlaylistName}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3">
                        {run.facebookUrl ? (
                          <a
                            href={run.facebookUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-emerald-400 hover:underline font-medium"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            {run.facebookStatus}
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        ) : run.facebookStatus === 'failed' ? (
                          <span className="inline-flex items-center gap-1 text-rose-400">
                            <XCircle className="w-3.5 h-3.5" />
                            failed
                          </span>
                        ) : (
                          <span className="text-slate-500">skipped</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-300">
                        {run.durationSec}s
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-400 whitespace-nowrap">
                        {new Date(run.createdAtMs).toLocaleString([], {
                          month: 'short',
                          day: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </td>
                      <td className="py-2.5 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => onDeleteRun(run.id)}
                          className="p-1.5 rounded-md text-slate-500 hover:text-rose-400 hover:bg-rose-950/30 transition-colors cursor-pointer"
                          title="Delete log entry"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
