import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Bell,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  Facebook,
  Film,
  Globe,
  Loader2,
  Mic,
  Play,
  Sliders,
  Sparkles,
  Square,
  UploadCloud,
  Volume2,
  VolumeX,
  Youtube,
  Zap,
} from 'lucide-react';
import {
  ContentLanguage,
  EngineMode,
  FacebookSession,
  GeneratedReelPackage,
  NodeRuntimeState,
  WorkflowConfig,
  WorkflowNodeId,
  YouTubeSession,
} from '../types/automation';

interface WorkflowCanvasProps {
  workflow: WorkflowConfig;
  onUpdateWorkflow: (patch: Partial<WorkflowConfig>) => void;
  onSaveWorkflow: () => Promise<void>;
  savingWorkflow: boolean;
  isRunning: boolean;
  nodeStates: Record<WorkflowNodeId, NodeRuntimeState>;
  logs: { ts: string; level: 'info' | 'ok' | 'err'; text: string }[];
  generatedReel: GeneratedReelPackage | null;
  geminiConnected: boolean;
  youtubeSession: YouTubeSession | null;
  facebookSession: FacebookSession | null;
  muteMonitor: boolean;
  onToggleMute: () => void;
  onStartRun: (options: { dryRun: boolean; triggerType: 'manual' | 'scheduled' }) => void;
  onAbortRun: () => void;
  onManualUploadYouTube: () => Promise<void>;
  onManualUploadFacebook: () => Promise<void>;
  onOpenConnections: () => void;
  getSourceCanvas: () => HTMLCanvasElement | null;
  logRetentionHours: number;
  autoPurgeVideo: boolean;
  onUpdateRetention: (patch: { logRetentionHours?: number; autoPurgeVideoAfterUpload?: boolean }) => void;
  onClearVideoMemory: () => void;
}

const NODE_META: {
  id: WorkflowNodeId;
  step: number;
  title: string;
  subtitle: string;
  row: 1 | 2;
  icon: React.FC<{ className?: string }>;
}[] = [
  {
    id: 'trigger',
    step: 1,
    title: 'Trigger',
    subtitle: 'Manual / Daily Timer',
    row: 1,
    icon: Zap,
  },
  {
    id: 'content',
    step: 2,
    title: 'Language & Engine',
    subtitle: 'Story · Compare · Tasbih',
    row: 1,
    icon: Globe,
  },
  {
    id: 'script',
    step: 3,
    title: 'AI Script & SEO',
    subtitle: 'Title · Tags · Hashtags',
    row: 1,
    icon: Sparkles,
  },
  {
    id: 'voice',
    step: 4,
    title: 'Gemini TTS Audio',
    subtitle: 'Studio Voiceover WAV',
    row: 1,
    icon: Mic,
  },
  {
    id: 'render',
    step: 5,
    title: '9:16 Video Render',
    subtitle: '1080×1920 @ 30fps',
    row: 2,
    icon: Film,
  },
  {
    id: 'youtube',
    step: 6,
    title: 'YouTube Shorts',
    subtitle: 'Upload + Playlist',
    row: 2,
    icon: Youtube,
  },
  {
    id: 'facebook',
    step: 7,
    title: 'Facebook Reels',
    subtitle: 'Meta Page Video API',
    row: 2,
    icon: Facebook,
  },
  {
    id: 'notify',
    step: 8,
    title: 'Notify & Auto-Clean',
    subtitle: 'Zero-Storage Cleanup',
    row: 2,
    icon: Bell,
  },
];

function statusStyles(status: NodeRuntimeState['status'], selected: boolean) {
  const base = selected ? 'ring-2 ring-sky-400/80 border-sky-500/70' : 'border-slate-800';
  switch (status) {
    case 'running':
      return `bg-sky-950/40 border-sky-500/80 ${selected ? 'ring-2 ring-sky-400/80' : ''}`;
    case 'success':
      return `bg-emerald-950/25 border-emerald-500/60 ${selected ? 'ring-2 ring-sky-400/80' : ''}`;
    case 'error':
      return `bg-rose-950/30 border-rose-500/70 ${selected ? 'ring-2 ring-sky-400/80' : ''}`;
    case 'skipped':
      return `bg-slate-900/50 border-slate-800/80 opacity-70 ${selected ? 'ring-2 ring-sky-400/80' : ''}`;
    default:
      return `bg-[#111827] hover:border-slate-700 ${base}`;
  }
}

export const WorkflowCanvas: React.FC<WorkflowCanvasProps> = ({
  workflow,
  onUpdateWorkflow,
  onSaveWorkflow,
  savingWorkflow,
  isRunning,
  nodeStates,
  logs,
  generatedReel,
  geminiConnected,
  youtubeSession,
  facebookSession,
  muteMonitor,
  onToggleMute,
  onStartRun,
  onAbortRun,
  onManualUploadYouTube,
  onManualUploadFacebook,
  onOpenConnections,
  getSourceCanvas,
  logRetentionHours,
  autoPurgeVideo,
  onUpdateRetention,
  onClearVideoMemory,
}) => {
  const [selectedNode, setSelectedNode] = useState<WorkflowNodeId>('content');
  const [dryRun, setDryRun] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [manualUploading, setManualUploading] = useState<'yt' | 'fb' | null>(null);
  const mirrorCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // Mirror the engine's live 1080x1920 canvas at 30fps during generation/rendering
  useEffect(() => {
    let rafId = 0;
    const draw = () => {
      const dst = mirrorCanvasRef.current;
      const src = getSourceCanvas();
      if (dst && src && src.width > 0 && src.height > 0) {
        const ctx = dst.getContext('2d');
        if (ctx) {
          ctx.drawImage(src, 0, 0, dst.width, dst.height);
        }
      }
      rafId = requestAnimationFrame(draw);
    };
    if (isRunning || !generatedReel) {
      rafId = requestAnimationFrame(draw);
    }
    return () => cancelAnimationFrame(rafId);
  }, [isRunning, generatedReel, getSourceCanvas]);

  const handleCopy = (label: string, text: string) => {
    navigator.clipboard.writeText(text).then(() => {
      setCopiedKey(label);
      setTimeout(() => setCopiedKey(null), 1500);
    });
  };

  const handleDownloadVideo = () => {
    if (!generatedReel) return;
    const a = document.createElement('a');
    a.href = generatedReel.objectUrl;
    a.download = generatedReel.filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const row1Nodes = NODE_META.filter((n) => n.row === 1);
  const row2Nodes = NODE_META.filter((n) => n.row === 2);

  const renderNodeCard = (node: (typeof NODE_META)[number]) => {
    const st = nodeStates[node.id];
    const Icon = node.icon;
    const selected = selectedNode === node.id;

    let liveSummary = node.subtitle;
    if (node.id === 'trigger') {
      liveSummary = workflow.scheduleEnabled
        ? `Daily ${workflow.scheduleTime}`
        : 'Manual Live Click';
    } else if (node.id === 'content') {
      const langLabel =
        workflow.language === 'bn'
          ? 'বাংলা'
          : workflow.language === 'en'
            ? 'English'
            : workflow.otherLanguage || 'Other';
      const engLabel =
        workflow.engine === 'story'
          ? 'Story'
          : workflow.engine === 'compare'
            ? 'Comparison'
            : 'Tasbih';
      liveSummary = `${engLabel} · ${langLabel}`;
    } else if (node.id === 'youtube') {
      liveSummary = workflow.youtubeEnabled
        ? youtubeSession?.channelTitle || 'Connect YT OAuth'
        : 'Disabled';
    } else if (node.id === 'facebook') {
      liveSummary = workflow.facebookEnabled
        ? facebookSession?.pageName || workflow.facebookPageName || 'Connect FB Page'
        : 'Disabled';
    }

    return (
      <button
        key={node.id}
        type="button"
        onClick={() => setSelectedNode(node.id)}
        className={`relative text-left rounded-xl border p-3.5 transition-all w-full ${statusStyles(st.status, selected)}`}
      >
        <div className="flex items-start justify-between gap-2 mb-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-7 h-7 rounded-lg bg-slate-900 border border-slate-700/80 flex items-center justify-center shrink-0">
              <Icon
                className={`w-3.5 h-3.5 ${
                  st.status === 'running'
                    ? 'text-sky-400'
                    : st.status === 'success'
                      ? 'text-emerald-400'
                      : st.status === 'error'
                        ? 'text-rose-400'
                        : 'text-slate-300'
                }`}
              />
            </span>
            <div className="min-w-0">
              <div className="text-[11px] font-mono text-slate-400 leading-none mb-0.5 tabular-nums">
                STEP 0{node.step}
              </div>
              <div className="text-sm font-semibold text-slate-100 truncate">{node.title}</div>
            </div>
          </div>

          <div className="shrink-0 mt-0.5">
            {st.status === 'running' && (
              <Loader2 className="w-4 h-4 text-sky-400 animate-spin" />
            )}
            {st.status === 'success' && <CheckCircle2 className="w-4 h-4 text-emerald-400" />}
            {st.status === 'error' && <AlertCircle className="w-4 h-4 text-rose-400" />}
          </div>
        </div>

        <div className="text-xs text-slate-400 truncate">{st.detail || liveSummary}</div>

        {typeof st.progress === 'number' && st.status === 'running' && (
          <div className="mt-2.5 h-1.5 w-full rounded-full bg-slate-900 overflow-hidden">
            <div
              className="h-full bg-sky-500 transition-all duration-150"
              style={{ width: `${Math.max(3, Math.min(100, st.progress))}%` }}
            />
          </div>
        )}
      </button>
    );
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_360px] gap-4 h-full min-h-0">
      {/* LEFT: VISUAL WORKFLOW CANVAS + INSPECTOR */}
      <div className="flex flex-col gap-4 min-w-0">
        {/* Quick Pipeline Control Strip */}
        <div className="rounded-xl border border-slate-800 bg-[#111827] p-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {/* Engine Switcher */}
            <div className="inline-flex rounded-lg bg-slate-950 border border-slate-800 p-0.5">
              {(
                [
                  { id: 'story', label: 'গল্প (Story)' },
                  { id: 'compare', label: 'তফাৎ (Compare)' },
                  { id: 'tasbih', label: 'তাসবিহ (Tasbih)' },
                ] as { id: EngineMode; label: string }[]
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  disabled={isRunning}
                  onClick={() => onUpdateWorkflow({ engine: item.id })}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                    workflow.engine === item.id
                      ? 'bg-sky-600 text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            {/* Language Switcher */}
            <div className="inline-flex rounded-lg bg-slate-950 border border-slate-800 p-0.5">
              {(
                [
                  { id: 'bn', label: 'বাংলা' },
                  { id: 'en', label: 'English' },
                  { id: 'other', label: 'Other' },
                ] as { id: ContentLanguage; label: string }[]
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  disabled={isRunning}
                  onClick={() => onUpdateWorkflow({ language: item.id })}
                  className={`px-2.5 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                    workflow.language === item.id
                      ? 'bg-slate-700 text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer ml-1 select-none">
              <input
                type="checkbox"
                checked={dryRun}
                disabled={isRunning}
                onChange={(e) => setDryRun(e.target.checked)}
                className="w-3.5 h-3.5 rounded accent-sky-500"
              />
              শুধু ভিডিও টেস্ট (আপলোড ছাড়া)
            </label>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            <button
              type="button"
              onClick={onToggleMute}
              title={muteMonitor ? 'Unmute live audio monitor' : 'Mute live audio monitor'}
              className="p-2 rounded-lg border border-slate-800 bg-slate-900 hover:border-slate-700 text-slate-300 transition-colors shrink-0"
            >
              {muteMonitor ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>

            {!isRunning ? (
              <button
                type="button"
                onClick={() => onStartRun({ dryRun, triggerType: 'manual' })}
                className="flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-orange-500 hover:bg-orange-400 text-white text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                {dryRun ? 'লাইভ টেস্ট রান (Render Only)' : 'লাইভ রান ও অটো-পোস্ট'}
              </button>
            ) : (
              <button
                type="button"
                onClick={onAbortRun}
                className="flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
                অটোমেশন থামান
              </button>
            )}
          </div>
        </div>

        {/* Readiness Alerts (only shown when action is required) */}
        {!geminiConnected && (
          <div className="rounded-xl border border-amber-500/40 bg-amber-950/20 px-4 py-3 flex items-center justify-between gap-3">
            <div className="text-xs text-amber-200">
              শুরু করতে প্রথমে আপনার <strong className="font-semibold">Google AI Studio Gemini API Key</strong> সংযুক্ত করুন।
            </div>
            <button
              type="button"
              onClick={onOpenConnections}
              className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer"
            >
              API কানেক্ট করুন
            </button>
          </div>
        )}

        {/* Interactive Visual Node Graph Canvas (n8n / Make.com Style) */}
        <div className="workflow-dot-grid rounded-xl border border-slate-800 p-5 relative overflow-x-auto">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-bold text-slate-100">
                লাইভ অটোমেশন ওয়ার্কফ্লো পাইপলাইন
              </h2>
              <p className="text-xs text-slate-400">
                যেকোনো নোডে ক্লিক করে সেটিংস পরিবর্তন করুন — রান করলে প্রতিটি ধাপ এখানে লাইভ দেখাবে
              </p>
            </div>
            <div className="text-xs font-mono text-slate-400 tabular-nums">
              {workflow.scheduleEnabled
                ? `Schedule: ${workflow.scheduleTime} Daily`
                : 'Trigger: On-Demand'}
            </div>
          </div>

          {/* Row 1: Trigger -> Content -> Script -> Voice */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 relative">
            {row1Nodes.map((node, idx) => (
              <div key={node.id} className="relative flex items-center">
                {renderNodeCard(node)}
                {idx < row1Nodes.length - 1 && (
                  <svg
                    className="hidden lg:block w-4 h-4 -mr-3.5 ml-0.5 shrink-0 z-10 overflow-visible"
                    viewBox="0 0 16 16"
                  >
                    <line
                      x1="0"
                      y1="8"
                      x2="14"
                      y2="8"
                      stroke={
                        nodeStates[node.id].status === 'success'
                          ? '#10b981'
                          : nodeStates[node.id].status === 'running'
                            ? '#38bdf8'
                            : '#334155'
                      }
                      strokeWidth="2"
                      className={
                        nodeStates[node.id].status === 'running' ? 'connector-flowing' : ''
                      }
                    />
                    <polygon
                      points="11,4 16,8 11,12"
                      fill={
                        nodeStates[node.id].status === 'success'
                          ? '#10b981'
                          : nodeStates[node.id].status === 'running'
                            ? '#38bdf8'
                            : '#475569'
                      }
                    />
                  </svg>
                )}
              </div>
            ))}
          </div>

          {/* Flow Bridge Row 1 -> Row 2 */}
          <div className="hidden lg:flex justify-center my-2.5">
            <svg width="260" height="26" viewBox="0 0 260 26" className="overflow-visible">
              <path
                d="M 240 2 L 240 13 L 20 13 L 20 24"
                fill="none"
                stroke={
                  nodeStates.voice.status === 'success'
                    ? '#10b981'
                    : nodeStates.render.status === 'running'
                      ? '#38bdf8'
                      : '#334155'
                }
                strokeWidth="2"
                className={nodeStates.render.status === 'running' ? 'connector-flowing' : ''}
              />
              <polygon
                points="15,20 20,26 25,20"
                fill={
                  nodeStates.voice.status === 'success'
                    ? '#10b981'
                    : nodeStates.render.status === 'running'
                      ? '#38bdf8'
                      : '#475569'
                }
              />
            </svg>
          </div>
          <div className="lg:hidden h-3" />

          {/* Row 2: Render -> YouTube -> Facebook -> Notify */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 relative">
            {row2Nodes.map((node, idx) => (
              <div key={node.id} className="relative flex items-center">
                {renderNodeCard(node)}
                {idx < row2Nodes.length - 1 && (
                  <svg
                    className="hidden lg:block w-4 h-4 -mr-3.5 ml-0.5 shrink-0 z-10 overflow-visible"
                    viewBox="0 0 16 16"
                  >
                    <line
                      x1="0"
                      y1="8"
                      x2="14"
                      y2="8"
                      stroke={
                        nodeStates[node.id].status === 'success'
                          ? '#10b981'
                          : nodeStates[node.id].status === 'running'
                            ? '#38bdf8'
                            : '#334155'
                      }
                      strokeWidth="2"
                      className={
                        nodeStates[node.id].status === 'running' ? 'connector-flowing' : ''
                      }
                    />
                    <polygon
                      points="11,4 16,8 11,12"
                      fill={
                        nodeStates[node.id].status === 'success'
                          ? '#10b981'
                          : nodeStates[node.id].status === 'running'
                            ? '#38bdf8'
                            : '#475569'
                      }
                    />
                  </svg>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Selected Node Configuration Inspector */}
        <div className="rounded-xl border border-slate-800 bg-[#111827] p-4">
          <div className="flex items-center justify-between gap-2 pb-3 mb-3 border-b border-slate-800">
            <div className="flex items-center gap-2">
              <Sliders className="w-4 h-4 text-sky-400" />
              <h3 className="text-sm font-bold text-slate-100">
                নোড সেটিংস: {NODE_META.find((n) => n.id === selectedNode)?.title}
              </h3>
            </div>
            <button
              type="button"
              disabled={savingWorkflow}
              onClick={onSaveWorkflow}
              className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white text-xs font-semibold transition-colors cursor-pointer"
            >
              {savingWorkflow ? 'সেভ হচ্ছে...' : 'কনফিগ সেভ করুন'}
            </button>
          </div>

          {selectedNode === 'trigger' && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs text-slate-400 mb-1">ওয়ার্কফ্লো নাম</label>
                <input
                  type="text"
                  value={workflow.name}
                  onChange={(e) => onUpdateWorkflow({ name: e.target.value })}
                  className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-slate-100 focus:border-sky-500 outline-none"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">দৈনিক অটো-টাইম (২৪ ঘণ্টা)</label>
                <div className="flex items-center gap-2">
                  <Clock className="w-4 h-4 text-slate-400 shrink-0" />
                  <input
                    type="time"
                    value={workflow.scheduleTime}
                    onChange={(e) => onUpdateWorkflow({ scheduleTime: e.target.value })}
                    className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-xs font-mono text-slate-100 focus:border-sky-500 outline-none"
                  />
                </div>
              </div>
              <div className="flex items-end">
                <label className="flex items-center gap-2.5 px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 w-full cursor-pointer">
                  <input
                    type="checkbox"
                    checked={workflow.scheduleEnabled}
                    onChange={(e) => onUpdateWorkflow({ scheduleEnabled: e.target.checked })}
                    className="w-4 h-4 accent-sky-500"
                  />
                  <span className="text-xs font-semibold text-slate-200">
                    প্রতিদিন অটো-রান চালু রাখুন
                  </span>
                </label>
              </div>
            </div>
          )}

          {(selectedNode === 'content' || selectedNode === 'script') && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs text-slate-400 mb-1">
                  টপিক (খালি রাখলে প্রতিদিন AI নিজে নতুন ভাইরাল টপিক বেছে নেবে)
                </label>
                <input
                  type="text"
                  value={workflow.topic}
                  placeholder="যেমন: সততার পুরস্কার / ভাইরাস বনাম ব্যাকটেরিয়া (খালি রাখলে Auto)"
                  onChange={(e) => onUpdateWorkflow({ topic: e.target.value })}
                  className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-slate-100 focus:border-sky-500 outline-none"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">ভিডিওর দৈর্ঘ্য</label>
                <select
                  value={workflow.durationSec}
                  onChange={(e) => onUpdateWorkflow({ durationSec: Number(e.target.value) })}
                  className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-slate-100 focus:border-sky-500 outline-none"
                >
                  <option value={30}>৩০ সেকেন্ড</option>
                  <option value={40}>৪০ সেকেন্ড (সেরা)</option>
                  <option value={50}>৫০ সেকেন্ড</option>
                  <option value={60}>৬০ সেকেন্ড</option>
                </select>
              </div>

              {workflow.language === 'other' && (
                <div>
                  <label className="block text-xs text-slate-400 mb-1">অন্য ভাষার নাম</label>
                  <input
                    type="text"
                    value={workflow.otherLanguage}
                    onChange={(e) => onUpdateWorkflow({ otherLanguage: e.target.value })}
                    placeholder="Hindi, Urdu, Arabic, Spanish..."
                    className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-slate-100 focus:border-sky-500 outline-none"
                  />
                </div>
              )}

              {workflow.engine === 'tasbih' && (
                <>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">জিকির ক্যাটাগরি</label>
                    <select
                      value={workflow.tasbihCategory}
                      onChange={(e) => onUpdateWorkflow({ tasbihCategory: e.target.value })}
                      className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-slate-100 focus:border-sky-500 outline-none"
                    >
                      <option value="any">যেকোনো জনপ্রিয় জিকির (AI Auto)</option>
                      <option value="peace">মনের প্রশান্তি ও তাওয়াক্কুল</option>
                      <option value="morning">সকাল-সন্ধ্যার মাসনুন জিকির</option>
                      <option value="istighfar">ইস্তেগফার ও ক্ষমা প্রার্থনা</option>
                      <option value="salawat">দরুদ ও সালাম</option>
                      <option value="rizq">রিজিক ও বরকত</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">
                      চ্যানেল / ওয়াটারমার্ক নাম
                    </label>
                    <input
                      type="text"
                      value={workflow.brandName}
                      onChange={(e) => onUpdateWorkflow({ brandName: e.target.value })}
                      className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-slate-100 focus:border-sky-500 outline-none"
                    />
                  </div>
                </>
              )}
            </div>
          )}

          {(selectedNode === 'voice' || selectedNode === 'render') && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs text-slate-400 mb-1">Gemini TTS কণ্ঠস্বর</label>
                <select
                  value={workflow.voice}
                  onChange={(e) => onUpdateWorkflow({ voice: e.target.value })}
                  className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-slate-100 focus:border-sky-500 outline-none"
                >
                  <option value="Puck">Puck — পুরুষ (প্রাণবন্ত ও আকর্ষণীয়)</option>
                  <option value="Charon">Charon — পুরুষ (গম্ভীর ও গল্পবলার সেরা)</option>
                  <option value="Fenrir">Fenrir — পুরুষ (দৃঢ় ও তথ্যবহুল)</option>
                  <option value="Kore">Kore — নারী (স্পষ্ট ও প্রাণবন্ত)</option>
                  <option value="Zephyr">Zephyr — নারী (কোমল ও আবেগময়)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">ভয়েস স্টাইল</label>
                <select
                  value={workflow.voiceStyle}
                  onChange={(e) => onUpdateWorkflow({ voiceStyle: e.target.value })}
                  className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-slate-100 focus:border-sky-500 outline-none"
                >
                  <option value="reels">প্রাণবন্ত Reels / Shorts</option>
                  <option value="story">গল্পবলা (আবেগময় ও স্বাভাবিক)</option>
                  <option value="dramatic">গম্ভীর ও নাটকীয়</option>
                </select>
              </div>
              <div className="flex items-end">
                <div className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-slate-400 font-mono">
                  1080×1920 · 30fps · MP4/WebM
                </div>
              </div>
            </div>
          )}

          {selectedNode === 'youtube' && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="flex items-end">
                <label className="flex items-center gap-2.5 px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 w-full cursor-pointer">
                  <input
                    type="checkbox"
                    checked={workflow.youtubeEnabled}
                    onChange={(e) => onUpdateWorkflow({ youtubeEnabled: e.target.checked })}
                    className="w-4 h-4 accent-sky-500"
                  />
                  <span className="text-xs font-semibold text-slate-200">YouTube অটো-আপলোড</span>
                </label>
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">ভিডিও প্রাইভেসি</label>
                <select
                  value={workflow.youtubePrivacy}
                  onChange={(e) =>
                    onUpdateWorkflow({ youtubePrivacy: e.target.value as WorkflowConfig['youtubePrivacy'] })
                  }
                  className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-slate-100 focus:border-sky-500 outline-none"
                >
                  <option value="public">Public (সরাসরি পাবলিশ)</option>
                  <option value="unlisted">Unlisted (টেস্টের জন্য নিরাপদ)</option>
                  <option value="private">Private (শুধু আপনি দেখবেন)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">প্লেলিস্ট অপশন</label>
                <select
                  value={workflow.youtubePlaylistMode}
                  onChange={(e) =>
                    onUpdateWorkflow({
                      youtubePlaylistMode: e.target.value as WorkflowConfig['youtubePlaylistMode'],
                    })
                  }
                  className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-slate-100 focus:border-sky-500 outline-none"
                >
                  <option value="none">কোনো প্লেলিস্ট ছাড়া</option>
                  <option value="existing">আমার চ্যানেলের প্লেলিস্টে যোগ করো</option>
                  <option value="create">নতুন প্লেলিস্ট বানিয়ে যোগ করো</option>
                </select>
              </div>

              {workflow.youtubePlaylistMode === 'existing' && (
                <div className="sm:col-span-2">
                  <label className="block text-xs text-slate-400 mb-1">প্লেলিস্ট সিলেক্ট করুন</label>
                  {youtubeSession?.playlists?.length ? (
                    <select
                      value={workflow.youtubePlaylistId}
                      onChange={(e) => {
                        const found = youtubeSession.playlists.find((p) => p.id === e.target.value);
                        onUpdateWorkflow({
                          youtubePlaylistId: e.target.value,
                          youtubePlaylistTitle: found?.title || '',
                        });
                      }}
                      className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-slate-100 focus:border-sky-500 outline-none"
                    >
                      <option value="">-- প্লেলিস্ট বেছে নিন --</option>
                      {youtubeSession.playlists.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.title} ({p.itemCount ?? 0} videos)
                        </option>
                      ))}
                    </select>
                  ) : (
                    <button
                      type="button"
                      onClick={onOpenConnections}
                      className="w-full rounded-lg bg-slate-950 border border-dashed border-slate-700 px-3 py-2 text-xs text-sky-400 hover:border-sky-500 text-left cursor-pointer"
                    >
                      YouTube কানেক্ট করে আপনার চ্যানেলের প্লেলিস্ট লোড করুন →
                    </button>
                  )}
                </div>
              )}

              {workflow.youtubePlaylistMode === 'create' && (
                <div className="sm:col-span-2">
                  <label className="block text-xs text-slate-400 mb-1">
                    নতুন প্লেলিস্টের নাম (অটো তৈরি হয়ে ভিডিও যোগ হবে)
                  </label>
                  <input
                    type="text"
                    value={workflow.youtubePlaylistTitle}
                    onChange={(e) => onUpdateWorkflow({ youtubePlaylistTitle: e.target.value })}
                    placeholder="যেমন: Daily Bangla Animated Stories"
                    className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-slate-100 focus:border-sky-500 outline-none"
                  />
                </div>
              )}
            </div>
          )}

          {selectedNode === 'facebook' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
              <label className="flex items-center gap-2.5 px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={workflow.facebookEnabled}
                  onChange={(e) => onUpdateWorkflow({ facebookEnabled: e.target.checked })}
                  className="w-4 h-4 accent-sky-500"
                />
                <span className="text-xs font-semibold text-slate-200">
                  Facebook Page Reels অটো-আপলোড চালু
                </span>
              </label>
              <div className="flex items-center justify-between px-3 py-2 rounded-lg bg-slate-950 border border-slate-800">
                <span className="text-xs text-slate-300 truncate">
                  {facebookSession?.verified
                    ? `Page: ${facebookSession.pageName}`
                    : 'Facebook Page সংযুক্ত নয়'}
                </span>
                <button
                  type="button"
                  onClick={onOpenConnections}
                  className="text-xs font-semibold text-sky-400 hover:text-sky-300 whitespace-nowrap ml-2 cursor-pointer"
                >
                  সেটআপ →
                </button>
              </div>
            </div>
          )}

          {selectedNode === 'notify' && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
              <div className="sm:col-span-2">
                <div className="text-xs font-semibold text-slate-200 mb-1">
                  জিরো-স্টোরেজ অটো-ক্লিনআপ (Storage Full হবে না)
                </div>
                <p className="text-xs text-slate-400 leading-relaxed">
                  ভিডিও কখনোই Firebase Storage-এ সেভ করা হয় না — সরাসরি ব্রাউজার RAM থেকে YouTube ও
                  Facebook-এ আপলোড হয়। আপলোড সফল হলে ভিডিও মেমরি স্বয়ংক্রিয়ভাবে ক্লিয়ার হয় এবং পুরোনো
                  লগ নির্দিষ্ট ঘণ্টা পর অটো-ডিলিট হয়ে যায়।
                </p>
              </div>
              <div className="space-y-2">
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">
                    লগ অটো-ডিলিট সময়
                  </label>
                  <select
                    value={logRetentionHours}
                    onChange={(e) =>
                      onUpdateRetention({ logRetentionHours: Number(e.target.value) })
                    }
                    className="w-full rounded-lg bg-slate-950 border border-slate-800 px-2.5 py-1.5 text-xs text-slate-100 focus:border-sky-500 outline-none"
                  >
                    <option value={2}>২ ঘণ্টা পর অটো-ডিলিট</option>
                    <option value={6}>৬ ঘণ্টা পর অটো-ডিলিট (প্রস্তাবিত)</option>
                    <option value={12}>১২ ঘণ্টা পর অটো-ডিলিট</option>
                    <option value={24}>২৪ ঘণ্টা পর অটো-ডিলিট</option>
                  </select>
                </div>
                <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoPurgeVideo}
                    onChange={(e) =>
                      onUpdateRetention({ autoPurgeVideoAfterUpload: e.target.checked })
                    }
                    className="w-3.5 h-3.5 accent-sky-500"
                  />
                  আপলোড শেষে ভিডিও RAM অটো-ক্লিয়ার
                </label>
              </div>
            </div>
          )}
        </div>

        {/* Live Execution Activity Log */}
        {logs.length > 0 && (
          <div className="rounded-xl border border-slate-800 bg-[#0D1321] p-3.5">
            <div className="text-xs font-semibold text-slate-300 mb-2">লাইভ এক্সিকিউশন লগ</div>
            <div className="max-h-36 overflow-y-auto space-y-1 font-mono text-[11.5px]">
              {logs.map((entry, i) => (
                <div key={i} className="flex items-start gap-2.5 leading-snug">
                  <span className="text-slate-500 shrink-0 tabular-nums">{entry.ts}</span>
                  <span
                    className={
                      entry.level === 'ok'
                        ? 'text-emerald-400'
                        : entry.level === 'err'
                          ? 'text-rose-400'
                          : 'text-slate-300'
                    }
                  >
                    {entry.text}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* RIGHT: LIVE 9:16 STAGE & SEO OUTPUT */}
      <div className="flex flex-col gap-4 min-w-0">
        <div className="rounded-xl border border-slate-800 bg-[#111827] p-4 flex flex-col items-center">
          <div className="w-full flex items-center justify-between text-xs text-slate-400 mb-3">
            <span className="font-semibold text-slate-200">৯:১৬ লাইভ স্টেজ</span>
            <span className="font-mono tabular-nums">1080×1920 · 30fps</span>
          </div>

          <div className="w-full max-w-[235px] aspect-[9/16] rounded-[22px] bg-[#070B14] border border-slate-700/80 p-1.5 overflow-hidden relative">
            {generatedReel && !isRunning ? (
              <video
                src={generatedReel.objectUrl}
                controls
                playsInline
                className="w-full h-full rounded-[16px] object-contain bg-black"
              />
            ) : (
              <canvas
                ref={mirrorCanvasRef}
                width={360}
                height={640}
                className="w-full h-full rounded-[16px] bg-black object-contain"
              />
            )}
          </div>

          {generatedReel && !isRunning && (
            <div className="w-full mt-3 space-y-2">
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={handleDownloadVideo}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-semibold transition-colors cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  ডাউনলোড ({(generatedReel.blob.size / (1024 * 1024)).toFixed(1)} MB)
                </button>
                <button
                  type="button"
                  onClick={onClearVideoMemory}
                  className="px-2.5 py-2 rounded-lg border border-slate-700 bg-slate-900 hover:border-rose-500/70 hover:text-rose-300 text-slate-300 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                  title="ভিডিও মেমরি এখনই ক্লিয়ার করুন"
                >
                  মেমরি ক্লিয়ার
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={manualUploading !== null}
                  onClick={async () => {
                    setManualUploading('yt');
                    try {
                      await onManualUploadYouTube();
                    } finally {
                      setManualUploading(null);
                    }
                  }}
                  className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white text-xs font-semibold transition-colors cursor-pointer"
                >
                  {manualUploading === 'yt' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <UploadCloud className="w-3.5 h-3.5" />
                  )}
                  YouTube পোস্ট
                </button>
                <button
                  type="button"
                  disabled={manualUploading !== null}
                  onClick={async () => {
                    setManualUploading('fb');
                    try {
                      await onManualUploadFacebook();
                    } finally {
                      setManualUploading(null);
                    }
                  }}
                  className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-xs font-semibold transition-colors cursor-pointer"
                >
                  {manualUploading === 'fb' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <UploadCloud className="w-3.5 h-3.5" />
                  )}
                  Facebook পোস্ট
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Generated SEO Metadata Box */}
        <div className="rounded-xl border border-slate-800 bg-[#111827] p-4 flex-1">
          <div className="flex items-center justify-between mb-2.5">
            <h3 className="text-xs font-bold text-slate-200">অটো-জেনারেটেড SEO ও ক্যাপশন</h3>
            {generatedReel && (
              <button
                type="button"
                onClick={() =>
                  handleCopy(
                    'all',
                    `${generatedReel.title}\n\n${generatedReel.description}\n\nKeywords: ${generatedReel.keywords.join(', ')}`
                  )
                }
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-sky-400 hover:text-sky-300 cursor-pointer"
              >
                <Copy className="w-3 h-3" />
                {copiedKey === 'all' ? 'কপি হয়েছে' : 'সব কপি'}
              </button>
            )}
          </div>

          {generatedReel ? (
            <div className="space-y-2.5 text-xs">
              <div>
                <div className="text-[11px] text-slate-400 mb-0.5">Title</div>
                <div className="rounded-lg bg-slate-950 border border-slate-800 p-2 text-slate-100 font-medium">
                  {generatedReel.title}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-400 mb-0.5">Description & Hashtags</div>
                <div className="rounded-lg bg-slate-950 border border-slate-800 p-2 text-slate-300 whitespace-pre-wrap max-h-36 overflow-y-auto leading-relaxed">
                  {generatedReel.description}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-400 mb-0.5">
                  YouTube Keywords ({generatedReel.keywords.length})
                </div>
                <div className="rounded-lg bg-slate-950 border border-slate-800 p-2 text-slate-400 font-mono text-[11px] leading-relaxed">
                  {generatedReel.keywords.join(', ')}
                </div>
              </div>
            </div>
          ) : (
            <div className="text-xs text-slate-400 leading-relaxed py-4">
              অটোমেশন রান করলে এখান থেকে স্বয়ংক্রিয়ভাবে তৈরি হওয়া YouTube Title, Description,
              Keywords এবং Hashtags দেখতে ও কপি করতে পারবেন।
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
