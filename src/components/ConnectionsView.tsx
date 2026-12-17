import React, { useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  Facebook,
  KeyRound,
  ListVideo,
  Loader2,
  Plus,
  RefreshCw,
  ShieldAlert,
  Youtube,
} from 'lucide-react';
import {
  FacebookSession,
  LocalCredentials,
  WorkflowConfig,
  YouTubeSession,
} from '../types/automation';

interface ConnectionsViewProps {
  credentials: LocalCredentials;
  onUpdateCredentials: (patch: Partial<LocalCredentials>) => void;
  onConnectGemini: (apiKey: string) => Promise<void>;
  geminiBusy: boolean;
  geminiMessage: { type: 'ok' | 'err'; text: string } | null;
  workflow: WorkflowConfig;
  onUpdateWorkflow: (patch: Partial<WorkflowConfig>) => void;
  onSaveWorkflow: () => Promise<void>;
  youtubeSession: YouTubeSession | null;
  youtubeBusy: boolean;
  youtubeError: string | null;
  onConnectYouTube: (clientId: string) => Promise<void>;
  onRefreshPlaylists: () => Promise<void>;
  onCreatePlaylist: (title: string) => Promise<void>;
  facebookSession: FacebookSession | null;
  facebookBusy: boolean;
  facebookError: string | null;
  onVerifyFacebook: (pageId: string, pageAccessToken: string) => Promise<void>;
}

export const ConnectionsView: React.FC<ConnectionsViewProps> = ({
  credentials,
  onUpdateCredentials,
  onConnectGemini,
  geminiBusy,
  geminiMessage,
  workflow,
  onUpdateWorkflow,
  onSaveWorkflow,
  youtubeSession,
  youtubeBusy,
  youtubeError,
  onConnectYouTube,
  onRefreshPlaylists,
  onCreatePlaylist,
  facebookSession,
  facebookBusy,
  facebookError,
  onVerifyFacebook,
}) => {
  const [showGeminiKey, setShowGeminiKey] = useState(false);
  const [showFbToken, setShowFbToken] = useState(false);
  const [newPlaylistName, setNewPlaylistName] = useState('');
  const [creatingPlaylist, setCreatingPlaylist] = useState(false);
  const [copiedOrigin, setCopiedOrigin] = useState(false);

  const currentOrigin = typeof window !== 'undefined' ? window.location.origin : '';

  const copyOrigin = () => {
    navigator.clipboard.writeText(currentOrigin).then(() => {
      setCopiedOrigin(true);
      setTimeout(() => setCopiedOrigin(false), 1600);
    });
  };

  const handleCreatePlaylist = async () => {
    if (!newPlaylistName.trim()) return;
    setCreatingPlaylist(true);
    try {
      await onCreatePlaylist(newPlaylistName.trim());
      setNewPlaylistName('');
    } finally {
      setCreatingPlaylist(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Row 1: Gemini AI + YouTube + Facebook Connection Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* 1. GEMINI AI CONNECTION */}
        <div className="rounded-xl border border-slate-800 bg-[#111827] p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-sky-400" />
                <h2 className="text-sm font-bold text-slate-100">১. Google Gemini API</h2>
              </div>
              {credentials.geminiConnected && (
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-400">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  সংযুক্ত
                </span>
              )}
            </div>

            <p className="text-xs text-slate-400 leading-relaxed mb-3">
              Google AI Studio থেকে নেওয়া API Key এখানে দিন। এটি স্ক্রিপ্ট, SEO টাইটেল/ট্যাগ, এবং
              ভয়েসওভার (Gemini TTS) তৈরির জন্য ব্যবহৃত হবে।
            </p>

            <label className="block text-xs text-slate-400 mb-1">Google AI Studio API Key</label>
            <div className="relative mb-3">
              <input
                type={showGeminiKey ? 'text' : 'password'}
                value={credentials.geminiApiKey}
                onChange={(e) => onUpdateCredentials({ geminiApiKey: e.target.value })}
                placeholder="AIza... বা AQ..."
                className="w-full rounded-lg bg-slate-950 border border-slate-800 pl-3 pr-9 py-2 text-xs font-mono text-slate-100 focus:border-sky-500 outline-none"
              />
              <button
                type="button"
                onClick={() => setShowGeminiKey((v) => !v)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300 cursor-pointer"
              >
                {showGeminiKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              </button>
            </div>

            {geminiMessage && (
              <div
                className={`text-xs rounded-lg px-3 py-2 mb-3 border ${
                  geminiMessage.type === 'ok'
                    ? 'bg-emerald-950/30 border-emerald-500/40 text-emerald-300'
                    : 'bg-rose-950/30 border-rose-500/40 text-rose-300'
                }`}
              >
                {geminiMessage.text}
              </div>
            )}
          </div>

          <div className="space-y-2.5">
            <button
              type="button"
              disabled={geminiBusy || !credentials.geminiApiKey.trim()}
              onClick={() => onConnectGemini(credentials.geminiApiKey)}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white text-xs font-bold transition-colors cursor-pointer"
            >
              {geminiBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {geminiBusy ? 'যাচাই হচ্ছে...' : 'API Key কানেক্ট ও টেস্ট করুন'}
            </button>

            <div className="flex items-start gap-2 text-[11px] text-slate-400 bg-slate-950/60 border border-slate-800/80 rounded-lg p-2.5">
              <ShieldAlert className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
              <span>
                GitHub Pages স্ট্যাটিক হোস্টিংয়ের জন্য আপনার API Key কেবল আপনার ব্রাউজারের{' '}
                <code className="font-mono text-slate-300">localStorage</code>-এ থাকে (ডাটাবেস বা
                কোডে কখনো সেভ হয় না)। পাবলিক ডিভাইসে ব্যবহার শেষে মুছে ফেলুন।
              </span>
            </div>
          </div>
        </div>

        {/* 2. YOUTUBE DATA API v3 CONNECTION */}
        <div className="rounded-xl border border-slate-800 bg-[#111827] p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2">
                <Youtube className="w-4 h-4 text-rose-500" />
                <h2 className="text-sm font-bold text-slate-100">২. YouTube চ্যানেল সংযোগ</h2>
              </div>
              {youtubeSession && (
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-400">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  সংযুক্ত
                </span>
              )}
            </div>

            <label className="block text-xs text-slate-400 mb-1">
              Google Cloud OAuth 2.0 Client ID (Web)
            </label>
            <input
              type="text"
              value={credentials.youtubeClientId}
              onChange={(e) => {
                onUpdateCredentials({ youtubeClientId: e.target.value });
                onUpdateWorkflow({ youtubeClientId: e.target.value });
              }}
              placeholder="xxxxxxxxxx.apps.googleusercontent.com"
              className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-xs font-mono text-slate-100 focus:border-sky-500 outline-none mb-2.5"
            />

            {youtubeSession && (
              <div className="rounded-lg bg-slate-950 border border-emerald-500/40 p-3 mb-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[11px] text-slate-400">Connected Channel</div>
                    <div className="text-xs font-bold text-slate-100 truncate">
                      {youtubeSession.channelTitle}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={onRefreshPlaylists}
                    className="p-1.5 rounded-md border border-slate-800 text-slate-300 hover:text-sky-400 cursor-pointer"
                    title="Refresh playlists"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Quick Create New Playlist */}
                <div className="pt-2 border-t border-slate-800/80">
                  <div className="flex items-center gap-1.5 text-[11px] text-slate-400 mb-1.5">
                    <ListVideo className="w-3.5 h-3.5" />
                    প্লেলিস্ট ({youtubeSession.playlists.length}টি পাওয়া গেছে) — নতুন বানান:
                  </div>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={newPlaylistName}
                      onChange={(e) => setNewPlaylistName(e.target.value)}
                      placeholder="নতুন প্লেলিস্টের নাম..."
                      className="flex-1 min-w-0 rounded-md bg-slate-900 border border-slate-800 px-2.5 py-1.5 text-xs text-slate-100 outline-none focus:border-sky-500"
                    />
                    <button
                      type="button"
                      disabled={creatingPlaylist || !newPlaylistName.trim()}
                      onClick={handleCreatePlaylist}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-xs font-semibold text-slate-100 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      বানান
                    </button>
                  </div>
                </div>
              </div>
            )}

            {youtubeError && (
              <div className="text-xs rounded-lg px-3 py-2 mb-3 bg-rose-950/30 border border-rose-500/40 text-rose-300 break-words">
                {youtubeError}
              </div>
            )}
          </div>

          <div className="space-y-2">
            <button
              type="button"
              disabled={youtubeBusy || !credentials.youtubeClientId.trim()}
              onClick={async () => {
                await onConnectYouTube(credentials.youtubeClientId);
                await onSaveWorkflow();
              }}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white text-xs font-bold transition-colors cursor-pointer"
            >
              {youtubeBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {youtubeSession ? 'YouTube পুনরায় কানেক্ট করুন' : 'YouTube চ্যানেল কানেক্ট করুন'}
            </button>
            <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400 bg-slate-950/60 border border-slate-800/80 rounded-lg px-2.5 py-1.5">
              <span className="truncate font-mono" title={currentOrigin}>
                Origin: {currentOrigin}
              </span>
              <button
                type="button"
                onClick={copyOrigin}
                className="inline-flex items-center gap-1 text-sky-400 hover:text-sky-300 shrink-0 font-semibold cursor-pointer"
              >
                <Copy className="w-3 h-3" />
                {copiedOrigin ? 'কপিড' : 'কপি'}
              </button>
            </div>
          </div>
        </div>

        {/* 3. FACEBOOK PAGE REELS CONNECTION */}
        <div className="rounded-xl border border-slate-800 bg-[#111827] p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2">
                <Facebook className="w-4 h-4 text-blue-500" />
                <h2 className="text-sm font-bold text-slate-100">৩. Facebook পেজ সংযোগ</h2>
              </div>
              {facebookSession?.verified && (
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-400">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  ভেরিফায়েড
                </span>
              )}
            </div>

            <div className="space-y-2.5 mb-3">
              <div>
                <label className="block text-xs text-slate-400 mb-1">Facebook Page ID</label>
                <input
                  type="text"
                  value={credentials.facebookPageId}
                  onChange={(e) => {
                    onUpdateCredentials({ facebookPageId: e.target.value });
                    onUpdateWorkflow({ facebookPageId: e.target.value });
                  }}
                  placeholder="যেমন: 109482736192834"
                  className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-xs font-mono text-slate-100 focus:border-sky-500 outline-none"
                />
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1">
                  Page Access Token (Long-lived)
                </label>
                <div className="relative">
                  <input
                    type={showFbToken ? 'text' : 'password'}
                    value={credentials.facebookPageAccessToken}
                    onChange={(e) =>
                      onUpdateCredentials({ facebookPageAccessToken: e.target.value })
                    }
                    placeholder="EAA..."
                    className="w-full rounded-lg bg-slate-950 border border-slate-800 pl-3 pr-9 py-2 text-xs font-mono text-slate-100 focus:border-sky-500 outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowFbToken((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300 cursor-pointer"
                  >
                    {showFbToken ? (
                      <EyeOff className="w-3.5 h-3.5" />
                    ) : (
                      <Eye className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              </div>
            </div>

            {facebookSession?.verified && (
              <div className="rounded-lg bg-emerald-950/30 border border-emerald-500/40 px-3 py-2 mb-3 text-xs text-emerald-300">
                ভেরিফায়েড পেজ: <strong className="font-bold">{facebookSession.pageName}</strong>
              </div>
            )}

            {facebookError && (
              <div className="text-xs rounded-lg px-3 py-2 mb-3 bg-rose-950/30 border border-rose-500/40 text-rose-300 break-words">
                {facebookError}
              </div>
            )}
          </div>

          <button
            type="button"
            disabled={
              facebookBusy ||
              !credentials.facebookPageId.trim() ||
              !credentials.facebookPageAccessToken.trim()
            }
            onClick={async () => {
              await onVerifyFacebook(
                credentials.facebookPageId,
                credentials.facebookPageAccessToken
              );
              await onSaveWorkflow();
            }}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-xs font-bold transition-colors cursor-pointer"
          >
            {facebookBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            {facebookBusy ? 'যাচাই হচ্ছে...' : 'Facebook পেজ ভেরিফাই ও কানেক্ট করুন'}
          </button>
        </div>
      </div>

      {/* Row 2: Complete Bengali Developer Setup Checklist */}
      <div className="rounded-xl border border-slate-800 bg-[#111827] p-5">
        <h3 className="text-sm font-bold text-slate-100 mb-3">
          ধাপে ধাপে সেটআপ গাইড (YouTube API, Facebook Page API ও GitHub Pages)
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs text-slate-300 leading-relaxed">
          <div className="rounded-lg bg-slate-950/60 border border-slate-800/80 p-3.5 space-y-1.5">
            <div className="font-bold text-rose-400">YouTube Data API v3 সেটআপ</div>
            <ol className="list-decimal list-inside space-y-1 text-slate-300">
              <li>
                <span className="font-mono text-slate-200">console.cloud.google.com</span> ওপেন করে
                আপনার প্রজেক্ট সিলেক্ট করুন।
              </li>
              <li>
                <strong>APIs &amp; Services → Library</strong> থেকে{' '}
                <strong className="text-slate-100">YouTube Data API v3</strong> Enable করুন।
              </li>
              <li>
                <strong>OAuth consent screen</strong>-এ গিয়ে <em>Test users</em>-এ আপনার Gmail যোগ
                করুন।
              </li>
              <li>
                <strong>Credentials → OAuth 2.0 Client ID (Web)</strong>-এর{' '}
                <em>Authorized JavaScript origins</em>-এ উপরের Origin URL এবং পরে আপনার{' '}
                <code className="font-mono text-slate-200">https://username.github.io</code> যোগ
                করুন।
              </li>
            </ol>
          </div>

          <div className="rounded-lg bg-slate-950/60 border border-slate-800/80 p-3.5 space-y-1.5">
            <div className="font-bold text-blue-400">Facebook Page Reels API সেটআপ</div>
            <ol className="list-decimal list-inside space-y-1 text-slate-300">
              <li>
                <span className="font-mono text-slate-200">developers.facebook.com</span>-এ গিয়ে
                নতুন <strong>Business</strong> টাইপ App তৈরি করুন।
              </li>
              <li>
                <strong>Graph API Explorer</strong> ওপেন করে আপনার App ও Facebook Page সিলেক্ট
                করুন।
              </li>
              <li>
                Permissions যোগ করুন:{' '}
                <code className="font-mono text-slate-200">pages_show_list</code>,{' '}
                <code className="font-mono text-slate-200">pages_read_engagement</code>,{' '}
                <code className="font-mono text-slate-200">pages_manage_posts</code>,{' '}
                <code className="font-mono text-slate-200">publish_video</code>।
              </li>
              <li>
                <strong>Generate Page Access Token</strong> কপি করে উপরে বসিয়ে ভেরিফাই করুন (Page
                ID পাবেন পেজের About → Page transparency সেকশনে)।
              </li>
            </ol>
          </div>

          <div className="rounded-lg bg-slate-950/60 border border-slate-800/80 p-3.5 space-y-1.5">
            <div className="font-bold text-emerald-400">GitHub Pages হোস্টিং ও Firebase</div>
            <ol className="list-decimal list-inside space-y-1 text-slate-300">
              <li>
                এই প্রোজেক্টটি <code className="font-mono text-slate-200">base: &apos;./&apos;</code>{' '}
                সহ স্ট্যাটিক SPA হিসেবে কনফিগার করা আছে।
              </li>
              <li>
                GitHub-এ পুশ করার পর <strong>Settings → Pages</strong> থেকে{' '}
                <code className="font-mono text-slate-200">dist</code> ফোল্ডার (বা GitHub Actions
                Vite workflow) লাইভ করুন।
              </li>
              <li>
                লাইভ হওয়ার পর আপনার <code className="font-mono text-slate-200">*.github.io</code>{' '}
                ডোমেইনটি <strong>Firebase Console → Authentication → Authorized domains</strong>{' '}
                এবং Google OAuth Origins-এ যোগ করুন।
              </li>
            </ol>
          </div>
        </div>
      </div>
    </div>
  );
};
