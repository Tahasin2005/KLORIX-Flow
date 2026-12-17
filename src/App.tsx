import React, { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import {
  CalendarClock,
  CheckCircle2,
  Clapperboard,
  GitBranch,
  LogIn,
  LogOut,
  Plug,
  Play,
  Square,
  X,
} from 'lucide-react';
import {
  auth,
  createExecutionRun,
  deleteExecutionRun,
  ensureUserProfile,
  FIREBASE_OAUTH_CLIENT_ID,
  finalizeExecutionRun,
  googleProvider,
  listExecutionRuns,
  loadUserWorkflow,
  saveUserWorkflow,
} from './firebase';
import {
  addVideoToYouTubePlaylist,
  createYouTubePlaylist,
  fetchYouTubeChannel,
  fetchYouTubePlaylists,
  requestYouTubeAccessToken,
  uploadReelToFacebookPage,
  uploadVideoToYouTube,
  validateGeminiApiKey,
  verifyFacebookPage,
} from './services/publishing';
import {
  createDefaultWorkflow,
  EngineBridge,
  ExecutionRun,
  FacebookSession,
  GeneratedReelPackage,
  LocalCredentials,
  NodeRuntimeState,
  WorkflowConfig,
  WorkflowNodeId,
  YouTubeSession,
} from './types/automation';
import { WorkflowCanvas } from './components/WorkflowCanvas';
import { ScheduleAndLogsView } from './components/ScheduleAndLogsView';
import { ConnectionsView } from './components/ConnectionsView';
import { ErrorBoundary } from './components/ErrorBoundary';

type TabId = 'workflow' | 'studio' | 'schedule' | 'connections';

const LS_CREDS_KEY = 'reelpilot_local_creds_v1';
const LS_WF_FALLBACK_KEY = 'reelpilot_local_wf_v1';

function createInitialNodeStates(): Record<WorkflowNodeId, NodeRuntimeState> {
  return {
    trigger: { status: 'idle', detail: '' },
    content: { status: 'idle', detail: '' },
    script: { status: 'idle', detail: '' },
    voice: { status: 'idle', detail: '' },
    render: { status: 'idle', detail: '' },
    youtube: { status: 'idle', detail: '' },
    facebook: { status: 'idle', detail: '' },
    notify: { status: 'idle', detail: '' },
  };
}

function loadLocalCreds(): LocalCredentials {
  try {
    const raw = localStorage.getItem(LS_CREDS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      const rawYtClient = String(parsed.youtubeClientId || FIREBASE_OAUTH_CLIENT_ID || '');
      const cleanYtClient = rawYtClient.startsWith('383365346357-') ? '' : rawYtClient;
      return {
        geminiApiKey: String(parsed.geminiApiKey || localStorage.getItem('rms_key') || ''),
        geminiConnected: Boolean(parsed.geminiConnected),
        geminiModelsCount: Number(parsed.geminiModelsCount || 0),
        youtubeClientId: cleanYtClient,
        facebookPageId: String(parsed.facebookPageId || ''),
        facebookPageAccessToken: String(parsed.facebookPageAccessToken || ''),
        facebookPageName: String(parsed.facebookPageName || ''),
        logRetentionHours: Number(parsed.logRetentionHours) > 0 ? Number(parsed.logRetentionHours) : 6,
        autoPurgeVideoAfterUpload:
          typeof parsed.autoPurgeVideoAfterUpload === 'boolean'
            ? parsed.autoPurgeVideoAfterUpload
            : true,
      };
    }
  } catch {}
  return {
    geminiApiKey: localStorage.getItem('rms_key') || '',
    geminiConnected: false,
    geminiModelsCount: 0,
    youtubeClientId: FIREBASE_OAUTH_CLIENT_ID || '',
    facebookPageId: '',
    facebookPageAccessToken: '',
    facebookPageName: '',
    logRetentionHours: 6,
    autoPurgeVideoAfterUpload: true,
  };
}

function getTodayDateKey(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`;
}

function formatNowTime(): string {
  return new Date().toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
}

function MainApp() {
  const [activeTab, setActiveTab] = useState<TabId>('workflow');
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [signingIn, setSigningIn] = useState(false);

  const [workflow, setWorkflow] = useState<WorkflowConfig>(() => {
    try {
      const cached = localStorage.getItem(LS_WF_FALLBACK_KEY);
      if (cached) return { ...createDefaultWorkflow('local', FIREBASE_OAUTH_CLIENT_ID), ...JSON.parse(cached) };
    } catch {}
    return createDefaultWorkflow('local', FIREBASE_OAUTH_CLIENT_ID);
  });
  const [savingWorkflow, setSavingWorkflow] = useState(false);

  const [credentials, setCredentials] = useState<LocalCredentials>(loadLocalCreds);
  const [geminiBusy, setGeminiBusy] = useState(false);
  const [geminiMessage, setGeminiMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );

  const [youtubeSession, setYoutubeSession] = useState<YouTubeSession | null>(null);
  const [youtubeBusy, setYoutubeBusy] = useState(false);
  const [youtubeError, setYoutubeError] = useState<string | null>(null);

  const [facebookSession, setFacebookSession] = useState<FacebookSession | null>(() => {
    const c = loadLocalCreds();
    if (c.facebookPageId && c.facebookPageAccessToken && c.facebookPageName) {
      return {
        pageId: c.facebookPageId,
        pageName: c.facebookPageName,
        pageAccessToken: c.facebookPageAccessToken,
        verified: true,
      };
    }
    return null;
  });
  const [facebookBusy, setFacebookBusy] = useState(false);
  const [facebookError, setFacebookError] = useState<string | null>(null);

  const [runs, setRuns] = useState<ExecutionRun[]>([]);
  const [loadingRuns, setLoadingRuns] = useState(false);

  const [isRunning, setIsRunning] = useState(false);
  const [muteMonitor, setMuteMonitor] = useState(false);
  const [nodeStates, setNodeStates] =
    useState<Record<WorkflowNodeId, NodeRuntimeState>>(createInitialNodeStates);
  const [logs, setLogs] = useState<{ ts: string; level: 'info' | 'ok' | 'err'; text: string }[]>(
    []
  );
  const [generatedReel, setGeneratedReel] = useState<GeneratedReelPackage | null>(null);
  const [toast, setToast] = useState<{ type: 'ok' | 'err' | 'info'; text: string } | null>(null);

  const engineIframeRef = useRef<HTMLIFrameElement | null>(null);
  const isRunningRef = useRef(false);
  const workflowRef = useRef(workflow);
  workflowRef.current = workflow;

  const showToast = useCallback((type: 'ok' | 'err' | 'info', text: string) => {
    setToast({ type, text });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(id);
  }, [toast]);

  const appendLog = useCallback((text: string, level: 'info' | 'ok' | 'err' = 'info') => {
    setLogs((prev) => [...prev.slice(-45), { ts: formatNowTime(), level, text }]);
  }, []);

  const setNode = useCallback((id: WorkflowNodeId, patch: Partial<NodeRuntimeState>) => {
    setNodeStates((prev) => ({
      ...prev,
      [id]: { ...prev[id], ...patch },
    }));
  }, []);

  const getBridge = useCallback((): EngineBridge | null => {
    const win = engineIframeRef.current?.contentWindow as
      | (Window & { KLORIX_AUTO_BRIDGE?: EngineBridge })
      | null;
    return win?.KLORIX_AUTO_BRIDGE || null;
  }, []);

  const getSourceCanvas = useCallback((): HTMLCanvasElement | null => {
    const bridge = getBridge();
    if (!bridge) return null;
    return bridge.getActiveCanvas(workflowRef.current.engine);
  }, [getBridge]);

  const updateCredentials = useCallback((patch: Partial<LocalCredentials>) => {
    setCredentials((prev) => {
      const next = { ...prev, ...patch };
      try {
        localStorage.setItem(LS_CREDS_KEY, JSON.stringify(next));
        if (typeof patch.geminiApiKey === 'string') {
          localStorage.setItem('rms_key', patch.geminiApiKey);
        }
      } catch {}
      return next;
    });
  }, []);

  const updateWorkflow = useCallback((patch: Partial<WorkflowConfig>) => {
    setWorkflow((prev) => {
      const next = { ...prev, ...patch };
      try {
        localStorage.setItem(LS_WF_FALLBACK_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
  }, []);

  // Firebase Auth listener + initial Firestore hydration
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      if (firebaseUser) {
        try {
          await ensureUserProfile(firebaseUser);
          const loaded = await loadUserWorkflow(firebaseUser.uid);
          setWorkflow(loaded);
          if (loaded.youtubeClientId) {
            updateCredentials({ youtubeClientId: loaded.youtubeClientId });
          }
          if (loaded.facebookPageId) {
            updateCredentials({
              facebookPageId: loaded.facebookPageId,
              facebookPageName: loaded.facebookPageName,
            });
          }
          setLoadingRuns(true);
          const history = await listExecutionRuns(firebaseUser.uid, 30);
          const retentionMs = (loadLocalCreds().logRetentionHours || 6) * 3600 * 1000;
          const cutoff = Date.now() - retentionMs;
          const expired = history.filter((r) => r.createdAtMs < cutoff);
          const fresh = history.filter((r) => r.createdAtMs >= cutoff);
          setRuns(fresh);
          if (expired.length > 0) {
            Promise.allSettled(
              expired.map((r) => deleteExecutionRun(firebaseUser.uid, r.id))
            ).catch(() => {});
          }
        } catch (err) {
          console.error('Failed to sync Firestore workspace:', err);
        } finally {
          setLoadingRuns(false);
        }
      }
    });
    return unsub;
  }, [updateCredentials]);

  // Auto-sync saved Gemini API key to the embedded engine once iframe loads
  const handleIframeLoad = useCallback(async () => {
    const key = credentials.geminiApiKey.trim();
    if (!key) return;
    const bridge = getBridge();
    if (!bridge) return;
    const res = await bridge.syncApiKey(key);
    if (res.ok) {
      updateCredentials({
        geminiConnected: true,
        geminiModelsCount: res.models?.length || 1,
      });
    }
  }, [credentials.geminiApiKey, getBridge, updateCredentials]);

  const handleSignIn = async () => {
    setSigningIn(true);
    try {
      await signInWithPopup(auth, googleProvider);
      showToast('ok', 'Gmail একাউন্ট সফলভাবে লগইন হয়েছে এবং ক্লাউড ডাটাবেস সিঙ্ক হয়েছে।');
    } catch (err) {
      const rawMsg = err instanceof Error ? err.message : 'Google Sign-In failed.';
      const msg = rawMsg.includes('auth/unauthorized-domain')
        ? `এই ডোমেইনটি (${window.location.hostname}) Firebase-এ অনুমোদিত নয়। Firebase Console → Authentication → Settings → Authorized domains-এ "${window.location.hostname}" যোগ করুন।`
        : rawMsg;
      showToast('err', msg);
    } finally {
      setSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
    setRuns([]);
    showToast('info', 'সাইন আউট সম্পন্ন হয়েছে।');
  };

  const handleSaveWorkflow = async () => {
    setSavingWorkflow(true);
    try {
      localStorage.setItem(LS_WF_FALLBACK_KEY, JSON.stringify(workflowRef.current));
      if (user) {
        await saveUserWorkflow(user.uid, workflowRef.current);
        showToast('ok', 'ওয়ার্কফ্লো ও সিডিউল Firestore-এ সেভ হয়েছে।');
      } else {
        showToast('ok', 'লোকাল ব্রাউজারে সেভ হয়েছে। ক্লাউড সিঙ্কের জন্য Gmail লগইন করুন।');
      }
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'সেভ করতে সমস্যা হয়েছে।');
    } finally {
      setSavingWorkflow(false);
    }
  };

  const handleConnectGemini = async (apiKey: string) => {
    setGeminiBusy(true);
    setGeminiMessage(null);
    try {
      const check = await validateGeminiApiKey(apiKey);
      if (!check.ok) {
        updateCredentials({ geminiConnected: false });
        setGeminiMessage({ type: 'err', text: check.error || 'API Key সঠিক নয়।' });
        return;
      }
      const bridge = getBridge();
      if (bridge) {
        await bridge.syncApiKey(apiKey);
      }
      updateCredentials({
        geminiApiKey: apiKey.trim(),
        geminiConnected: true,
        geminiModelsCount: check.modelsCount,
      });
      setGeminiMessage({
        type: 'ok',
        text: `Gemini API সংযুক্ত হয়েছে (${check.modelsCount}টি মডেল পাওয়া গেছে)।`,
      });
      showToast('ok', 'Gemini AI API সংযুক্ত হয়েছে!');
    } finally {
      setGeminiBusy(false);
    }
  };

  const handleConnectYouTube = async (clientId: string) => {
    setYoutubeBusy(true);
    setYoutubeError(null);
    try {
      const { accessToken, expiresIn } = await requestYouTubeAccessToken(clientId);
      const channel = await fetchYouTubeChannel(accessToken);
      const playlists = await fetchYouTubePlaylists(accessToken);
      setYoutubeSession({
        accessToken,
        expiresAt: Date.now() + expiresIn * 1000,
        channelId: channel.id,
        channelTitle: channel.title,
        channelThumb: channel.thumbnailUrl,
        playlists,
      });
      updateWorkflow({
        youtubeClientId: clientId.trim(),
        youtubeChannelTitle: channel.title,
      });
      showToast('ok', `YouTube চ্যানেল "${channel.title}" সংযুক্ত হয়েছে!`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setYoutubeError(msg);
      showToast('err', msg);
    } finally {
      setYoutubeBusy(false);
    }
  };

  const handleRefreshPlaylists = async () => {
    if (!youtubeSession) return;
    try {
      const playlists = await fetchYouTubePlaylists(youtubeSession.accessToken);
      setYoutubeSession((prev) => (prev ? { ...prev, playlists } : prev));
      showToast('ok', `${playlists.length}টি প্লেলিস্ট আপডেট হয়েছে।`);
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'প্লেলিস্ট লোড ব্যর্থ হয়েছে।');
    }
  };

  const handleCreatePlaylist = async (title: string) => {
    if (!youtubeSession) {
      showToast('err', 'আগে YouTube চ্যানেল কানেক্ট করুন।');
      return;
    }
    try {
      const created = await createYouTubePlaylist(
        youtubeSession.accessToken,
        title,
        workflowRef.current.youtubePrivacy
      );
      setYoutubeSession((prev) =>
        prev ? { ...prev, playlists: [created, ...prev.playlists] } : prev
      );
      updateWorkflow({
        youtubePlaylistMode: 'existing',
        youtubePlaylistId: created.id,
        youtubePlaylistTitle: created.title,
      });
      showToast('ok', `নতুন প্লেলিস্ট "${created.title}" তৈরি ও সিলেক্ট হয়েছে!`);
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'প্লেলিস্ট তৈরি করা যায়নি।');
    }
  };

  const handleVerifyFacebook = async (pageId: string, pageAccessToken: string) => {
    setFacebookBusy(true);
    setFacebookError(null);
    try {
      const page = await verifyFacebookPage(pageId, pageAccessToken);
      setFacebookSession({
        pageId: page.id,
        pageName: page.name,
        pageAccessToken: pageAccessToken.trim(),
        verified: true,
      });
      updateCredentials({
        facebookPageId: page.id,
        facebookPageAccessToken: pageAccessToken.trim(),
        facebookPageName: page.name,
      });
      updateWorkflow({
        facebookPageId: page.id,
        facebookPageName: page.name,
      });
      showToast('ok', `Facebook পেজ "${page.name}" ভেরিফাই হয়েছে!`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setFacebookError(msg);
      showToast('err', msg);
    } finally {
      setFacebookBusy(false);
    }
  };

  const publishToYouTubeHelper = async (
    reel: GeneratedReelPackage,
    publishAtIso?: string
  ): Promise<{ videoId: string; url: string; playlistName: string }> => {
    const wf = workflowRef.current;
    let session = youtubeSession;
    if (!session || Date.now() > session.expiresAt - 60_000) {
      if (!credentials.youtubeClientId.trim()) {
        throw new Error('YouTube OAuth Client ID সেট করা নেই (Connections ট্যাবে সেট করুন)।');
      }
      const { accessToken, expiresIn } = await requestYouTubeAccessToken(
        credentials.youtubeClientId
      );
      const ch = await fetchYouTubeChannel(accessToken);
      const pls = await fetchYouTubePlaylists(accessToken);
      session = {
        accessToken,
        expiresAt: Date.now() + expiresIn * 1000,
        channelId: ch.id,
        channelTitle: ch.title,
        channelThumb: ch.thumbnailUrl,
        playlists: pls,
      };
      setYoutubeSession(session);
    }

    const uploaded = await uploadVideoToYouTube({
      accessToken: session.accessToken,
      blob: reel.blob,
      mimeType: reel.mimeType,
      title: reel.title,
      description: reel.description,
      tags: reel.keywords,
      categoryId: wf.youtubeCategoryId || '22',
      privacyStatus: wf.youtubePrivacy,
      publishAtIso,
      onProgress: (pct) => {
        setNode('youtube', { status: 'running', detail: `Uploading ${pct}%`, progress: pct });
      },
    });

    let playlistName = '';
    if (wf.youtubePlaylistMode === 'existing' && wf.youtubePlaylistId) {
      await addVideoToYouTubePlaylist(session.accessToken, wf.youtubePlaylistId, uploaded.videoId);
      playlistName = wf.youtubePlaylistTitle || wf.youtubePlaylistId;
    } else if (wf.youtubePlaylistMode === 'create' && wf.youtubePlaylistTitle.trim()) {
      const existingMatch = session.playlists.find(
        (p) => p.title.toLowerCase() === wf.youtubePlaylistTitle.trim().toLowerCase()
      );
      let targetPl = existingMatch;
      if (!targetPl) {
        targetPl = await createYouTubePlaylist(
          session.accessToken,
          wf.youtubePlaylistTitle.trim(),
          wf.youtubePrivacy
        );
        setYoutubeSession((prev) =>
          prev ? { ...prev, playlists: [targetPl!, ...prev.playlists] } : prev
        );
      }
      await addVideoToYouTubePlaylist(session.accessToken, targetPl.id, uploaded.videoId);
      playlistName = targetPl.title;
      updateWorkflow({
        youtubePlaylistId: targetPl.id,
        youtubePlaylistTitle: targetPl.title,
      });
    }

    return { videoId: uploaded.videoId, url: uploaded.url, playlistName };
  };

  const publishToFacebookHelper = async (
    reel: GeneratedReelPackage,
    scheduledPublishUnix?: number
  ): Promise<{ videoId: string; url: string }> => {
    const pageId = facebookSession?.pageId || credentials.facebookPageId;
    const token = facebookSession?.pageAccessToken || credentials.facebookPageAccessToken;
    if (!pageId || !token) {
      throw new Error('Facebook Page ID এবং Page Access Token সংযুক্ত নয়।');
    }
    return uploadReelToFacebookPage({
      pageId,
      pageAccessToken: token,
      blob: reel.blob,
      description: `${reel.title}\n\n${reel.description}`,
      scheduledPublishUnix,
      onProgress: (pct) => {
        setNode('facebook', { status: 'running', detail: `Uploading ${pct}%`, progress: pct });
      },
    });
  };

  // Master Live Automation Pipeline Runner
  const executePipeline = useCallback(
    async (options: {
      dryRun: boolean;
      triggerType: 'manual' | 'scheduled';
      nativeScheduleIso?: string;
    }) => {
      if (isRunningRef.current) return;
      const wf = workflowRef.current;

      if (!credentials.geminiApiKey.trim()) {
        showToast('err', 'আগে Connections ট্যাব থেকে Google Gemini API Key কানেক্ট করুন।');
        setActiveTab('connections');
        return;
      }

      const bridge = getBridge();
      if (!bridge) {
        showToast('err', 'Reels রেন্ডারিং ইঞ্জিন লোড হচ্ছে — ২ সেকেন্ড পর আবার চেষ্টা করুন।');
        return;
      }

      isRunningRef.current = true;
      setIsRunning(true);
      setActiveTab('workflow');
      setNodeStates(createInitialNodeStates());
      setLogs([]);

      const runId = `run_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const langLabel =
        wf.language === 'other' ? wf.otherLanguage || 'Other' : wf.language;

      if (user) {
        try {
          await createExecutionRun(user.uid, runId, {
            workflowId: wf.id,
            triggerType: options.triggerType,
            engine: wf.engine,
            language: langLabel,
          });
        } catch (err) {
          console.error('Run log creation error:', err);
        }
      }

      setNode('trigger', {
        status: 'success',
        detail: options.nativeScheduleIso
          ? 'Scheduled Batch Triggered'
          : options.triggerType === 'scheduled'
            ? `Daily ${wf.scheduleTime} Triggered`
            : 'Manual Live Run',
      });
      appendLog(
        `অটোমেশন শুরু হয়েছে (${wf.engine.toUpperCase()} · ${langLabel.toUpperCase()})`,
        'info'
      );

      setNode('content', { status: 'success', detail: `${wf.engine} · ${langLabel}` });
      setNode('script', { status: 'running', detail: 'AI স্ক্রিপ্ট ও SEO তৈরি হচ্ছে...' });

      let reelPkg: GeneratedReelPackage | null = null;
      let ytStatus: ExecutionRun['youtubeStatus'] = 'skipped';
      let ytVideoId = '';
      let ytUrl = '';
      let ytPlaylistName = '';
      let fbStatus: ExecutionRun['facebookStatus'] = 'skipped';
      let fbVideoId = '';
      let fbUrl = '';
      const errors: string[] = [];

      try {
        const genResult = await bridge.runFullGeneration(
          {
            apiKey: credentials.geminiApiKey,
            engine: wf.engine,
            language: wf.language,
            otherLanguage: wf.otherLanguage,
            topic: wf.topic,
            durationSec: wf.durationSec,
            voice: wf.voice,
            voiceStyle: wf.voiceStyle,
            tasbihCategory: wf.tasbihCategory,
            tasbihCount: wf.tasbihCount,
            tasbihReps: wf.tasbihReps,
            brandName: wf.brandName || 'KLORIX TECH',
            muteMonitor,
          },
          (ev) => {
            if (ev.stage === 'script') {
              setNode('script', { status: 'running', detail: ev.message || 'Writing script...' });
              appendLog('ধাপ ৩: AI স্ক্রিপ্ট তৈরি হচ্ছে...');
            } else if (ev.stage === 'audio') {
              setNode('script', { status: 'success', detail: 'স্ক্রিপ্ট প্রস্তুত' });
              setNode('voice', { status: 'running', detail: ev.message || 'Gemini TTS...' });
              appendLog('ধাপ ৪: Gemini স্টুডিও ভয়েসওভার তৈরি হচ্ছে...');
            } else if (ev.stage === 'director') {
              setNode('voice', { status: 'success', detail: 'ভয়েসওভার প্রস্তুত' });
              setNode('render', {
                status: 'running',
                detail: ev.message || 'Scene direction & lip-sync...',
              });
              appendLog('ধাপ ৫: সিন ডিরেকশন ও লিপ-সিংক টাইমলাইন তৈরি হচ্ছে...');
            } else if (ev.stage === 'seo') {
              setNode('script', { status: 'success', detail: 'Script + SEO Tags Ready' });
              appendLog('SEO টাইটেল, ডেসক্রিপশন, কিওয়ার্ড ও হ্যাশট্যাগ অপটিমাইজ হচ্ছে...');
            } else if (ev.stage === 'render') {
              setNode('voice', { status: 'success', detail: 'অডিও মিক্সড' });
              const pct = ev.percent ?? 0;
              setNode('render', {
                status: 'running',
                detail: `রেন্ডারিং ${pct}% (${Math.round(ev.currentTime || 0)}s / ${Math.round(
                  ev.duration || 0
                )}s)`,
                progress: pct,
              });
            }
          }
        );

        const objectUrl = URL.createObjectURL(genResult.blob);
        reelPkg = { ...genResult, objectUrl };
        setGeneratedReel((prev) => {
          if (prev?.objectUrl) {
            try {
              URL.revokeObjectURL(prev.objectUrl);
            } catch {}
          }
          return reelPkg;
        });

        setNode('script', { status: 'success', detail: genResult.title.slice(0, 32) });
        setNode('voice', { status: 'success', detail: `${genResult.durationSec}s Studio Audio` });
        setNode('render', {
          status: 'success',
          detail: `${genResult.ext.toUpperCase()} · ${(genResult.blob.size / (1024 * 1024)).toFixed(
            1
          )} MB`,
          progress: 100,
        });
        appendLog(
          `ভিডিও তৈরি সম্পন্ন: "${genResult.title}" (${genResult.durationSec}s, ${genResult.ext.toUpperCase()})`,
          'ok'
        );

        // Step 6: YouTube Upload
        if (!options.dryRun && wf.youtubeEnabled) {
          setNode('youtube', { status: 'running', detail: 'YouTube-এ আপলোড হচ্ছে...', progress: 5 });
          appendLog('ধাপ ৬: YouTube Shorts-এ আপলোড ও প্লেলিস্ট সেট করা হচ্ছে...');
          try {
            const ytRes = await publishToYouTubeHelper(reelPkg, options.nativeScheduleIso);
            ytStatus = options.nativeScheduleIso ? 'scheduled' : 'uploaded';
            ytVideoId = ytRes.videoId;
            ytUrl = ytRes.url;
            ytPlaylistName = ytRes.playlistName;
            setNode('youtube', {
              status: 'success',
              detail: ytPlaylistName ? `Posted · PL: ${ytPlaylistName}` : `Posted (${ytVideoId})`,
              progress: 100,
            });
            appendLog(`YouTube আপলোড সফল: ${ytUrl}`, 'ok');
          } catch (err) {
            const msg = err instanceof Error ? err.message : String(err);
            ytStatus = 'failed';
            errors.push(`YouTube: ${msg}`);
            setNode('youtube', { status: 'error', detail: msg.slice(0, 56) });
            appendLog(`YouTube ত্রুটি: ${msg}`, 'err');
          }
        } else {
          setNode('youtube', {
            status: 'skipped',
            detail: options.dryRun ? 'Dry-run টেস্ট মোড' : 'Disabled',
          });
        }

        // Step 7: Facebook Page Reels Upload
        if (!options.dryRun && wf.facebookEnabled) {
          setNode('facebook', {
            status: 'running',
            detail: 'Facebook Page Reels আপলোড হচ্ছে...',
            progress: 5,
          });
          appendLog('ধাপ ৭: Facebook Page Reels-এ আপলোড হচ্ছে...');
          try {
            const schedUnix = options.nativeScheduleIso
              ? Math.floor(new Date(options.nativeScheduleIso).getTime() / 1000)
              : undefined;
            const fbRes = await publishToFacebookHelper(reelPkg, schedUnix);
            fbStatus = schedUnix ? 'scheduled' : 'uploaded';
            fbVideoId = fbRes.videoId;
            fbUrl = fbRes.url;
            setNode('facebook', {
              status: 'success',
              detail: `Posted (${fbVideoId})`,
              progress: 100,
            });
            appendLog(`Facebook Reels আপলোড সফল: ${fbUrl}`, 'ok');
          } catch (err) {
            const msg = err instanceof Error ? err.message : String(err);
            fbStatus = 'failed';
            errors.push(`Facebook: ${msg}`);
            setNode('facebook', { status: 'error', detail: msg.slice(0, 56) });
            appendLog(`Facebook ত্রুটি: ${msg}`, 'err');
          }
        } else {
          setNode('facebook', {
            status: 'skipped',
            detail: options.dryRun ? 'Dry-run টেস্ট মোড' : 'Disabled',
          });
        }

        // Step 8: Notify & Persist to Firestore
        const finalStatus: 'completed' | 'partial' | 'failed' =
          errors.length === 0 ? 'completed' : 'partial';

        if (user) {
          await finalizeExecutionRun(user.uid, runId, {
            title: reelPkg.title,
            description: reelPkg.description,
            hashtags: reelPkg.hashtags,
            durationSec: reelPkg.durationSec,
            status: finalStatus,
            youtubeStatus: ytStatus,
            youtubeVideoId: ytVideoId,
            youtubeUrl: ytUrl,
            youtubePlaylistName: ytPlaylistName,
            facebookStatus: fbStatus,
            facebookVideoId: fbVideoId,
            facebookUrl: fbUrl,
            errorSummary: errors.join(' | ').slice(0, 500),
          });
          const refreshed = await listExecutionRuns(user.uid, 30);
          const retentionMs = (credentials.logRetentionHours || 6) * 3600 * 1000;
          const cutoff = Date.now() - retentionMs;
          const expired = refreshed.filter((r) => r.createdAtMs < cutoff);
          const fresh = refreshed.filter((r) => r.createdAtMs >= cutoff);
          setRuns(fresh);
          if (expired.length > 0) {
            Promise.allSettled(expired.map((r) => deleteExecutionRun(user.uid, r.id))).catch(() => {});
          }
        }

        // Zero-Storage Ephemeral Cleanup: auto-release video Blob from RAM 60s after full upload
        const shouldAutoPurgeRam =
          !options.dryRun && errors.length === 0 && credentials.autoPurgeVideoAfterUpload;
        if (shouldAutoPurgeRam) {
          const urlToRevoke = reelPkg.objectUrl;
          setTimeout(() => {
            setGeneratedReel((current) => {
              if (current && current.objectUrl === urlToRevoke) {
                try {
                  URL.revokeObjectURL(urlToRevoke);
                } catch {}
                return null;
              }
              return current;
            });
          }, 60_000);
        }

        setNode('notify', {
          status: errors.length === 0 ? 'success' : 'error',
          detail:
            errors.length === 0
              ? shouldAutoPurgeRam
                ? `সম্পন্ন · RAM অটো-ক্লিয়ার (${credentials.logRetentionHours}h TTL)`
                : `সম্পন্ন · লগ ${credentials.logRetentionHours}h পর অটো-ডিলিট`
              : 'ভিডিও প্রস্তুত (আপলোডে আংশিক ত্রুটি)',
        });
        appendLog(
          errors.length === 0
            ? shouldAutoPurgeRam
              ? 'অটোমেশন সফল! স্টোরেজ ফ্রি রাখতে ৬০ সেকেন্ড পর ভিডিও মেমরি অটো-ক্লিয়ার হবে।'
              : 'অটোমেশন পুরোপুরি সফল হয়েছে!'
            : 'ভিডিও তৈরি হয়েছে। নিচের বাটন থেকে যেকোনো প্ল্যাটফর্মে পুনরায় পোস্ট বা ডাউনলোড করতে পারবেন।',
          errors.length === 0 ? 'ok' : 'err'
        );
        showToast(
          errors.length === 0 ? 'ok' : 'info',
          errors.length === 0
            ? `রিলস "${reelPkg.title}" সফলভাবে সম্পন্ন হয়েছে!`
            : `ভিডিও তৈরি হয়েছে — আপলোড স্ট্যাটাস দেখুন।`
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        appendLog(`পাইপলাইন বন্ধ হয়েছে: ${msg}`, 'err');
        setNode('notify', { status: 'error', detail: msg.slice(0, 60) });
        showToast('err', msg);

        if (user) {
          try {
            await finalizeExecutionRun(user.uid, runId, {
              title: reelPkg?.title || 'Failed Run',
              description: reelPkg?.description || '',
              hashtags: reelPkg?.hashtags || '',
              durationSec: reelPkg?.durationSec || 0,
              status: 'failed',
              youtubeStatus: ytStatus,
              youtubeVideoId: ytVideoId,
              youtubeUrl: ytUrl,
              youtubePlaylistName: ytPlaylistName,
              facebookStatus: fbStatus,
              facebookVideoId: fbVideoId,
              facebookUrl: fbUrl,
              errorSummary: msg.slice(0, 500),
            });
            const refreshed = await listExecutionRuns(user.uid, 30);
            setRuns(refreshed);
          } catch {}
        }
      } finally {
        isRunningRef.current = false;
        setIsRunning(false);
      }
    },
    [
      appendLog,
      credentials.geminiApiKey,
      getBridge,
      muteMonitor,
      setNode,
      showToast,
      user,
      youtubeSession,
      facebookSession,
      credentials.youtubeClientId,
      credentials.facebookPageId,
      credentials.facebookPageAccessToken,
      credentials.logRetentionHours,
      credentials.autoPurgeVideoAfterUpload,
    ]
  );

  // Daily browser-tab scheduler heartbeat (checks every 20 seconds when scheduleEnabled is ON)
  useEffect(() => {
    if (!workflow.scheduleEnabled) return;
    const timer = setInterval(() => {
      if (isRunningRef.current) return;
      const wf = workflowRef.current;
      const now = new Date();
      const currentHHMM = `${String(now.getHours()).padStart(2, '0')}:${String(
        now.getMinutes()
      ).padStart(2, '0')}`;
      const todayKey = getTodayDateKey();
      if (currentHHMM === wf.scheduleTime && wf.lastRunDateKey !== todayKey) {
        updateWorkflow({ lastRunDateKey: todayKey });
        if (user) {
          saveUserWorkflow(user.uid, { ...wf, lastRunDateKey: todayKey }).catch(() => {});
        }
        executePipeline({ dryRun: false, triggerType: 'scheduled' });
      }
    }, 20000);
    return () => clearInterval(timer);
  }, [workflow.scheduleEnabled, executePipeline, updateWorkflow, user]);

  const handleAbortRun = () => {
    const bridge = getBridge();
    bridge?.abortCurrentRun();
    showToast('info', 'অটোমেশন থামানোর অনুরোধ পাঠানো হয়েছে...');
  };

  const handleManualUploadYouTube = async () => {
    if (!generatedReel) return;
    try {
      setNode('youtube', { status: 'running', detail: 'YouTube-এ আপলোড হচ্ছে...', progress: 10 });
      const res = await publishToYouTubeHelper(generatedReel);
      setNode('youtube', { status: 'success', detail: `Posted (${res.videoId})`, progress: 100 });
      appendLog(`YouTube পোস্ট সফল: ${res.url}`, 'ok');
      showToast('ok', `YouTube-এ আপলোড হয়েছে! (${res.url})`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setNode('youtube', { status: 'error', detail: msg.slice(0, 56) });
      appendLog(`YouTube ত্রুটি: ${msg}`, 'err');
      showToast('err', msg);
    }
  };

  const handleManualUploadFacebook = async () => {
    if (!generatedReel) return;
    try {
      setNode('facebook', { status: 'running', detail: 'Facebook-এ আপলোড হচ্ছে...', progress: 10 });
      const res = await publishToFacebookHelper(generatedReel);
      setNode('facebook', { status: 'success', detail: `Posted (${res.videoId})`, progress: 100 });
      appendLog(`Facebook Reels পোস্ট সফল: ${res.url}`, 'ok');
      showToast('ok', `Facebook Page Reels-এ আপলোড হয়েছে!`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setNode('facebook', { status: 'error', detail: msg.slice(0, 56) });
      appendLog(`Facebook ত্রুটি: ${msg}`, 'err');
      showToast('err', msg);
    }
  };

  const handleRefreshRuns = async () => {
    if (!user) return;
    setLoadingRuns(true);
    try {
      const list = await listExecutionRuns(user.uid, 30);
      setRuns(list);
    } finally {
      setLoadingRuns(false);
    }
  };

  const handleDeleteRun = async (runId: string) => {
    if (!user) return;
    await deleteExecutionRun(user.uid, runId);
    setRuns((prev) => prev.filter((r) => r.id !== runId));
    showToast('info', 'হিস্ট্রি এন্ট্রি মুছে ফেলা হয়েছে।');
  };

  const handleClearVideoMemory = useCallback(() => {
    setGeneratedReel((prev) => {
      if (prev?.objectUrl) {
        try {
          URL.revokeObjectURL(prev.objectUrl);
        } catch {}
      }
      return null;
    });
    showToast('info', 'ভিডিও RAM মেমরি সম্পূর্ণ ক্লিয়ার হয়েছে।');
  }, [showToast]);

  const handlePurgeAllNow = useCallback(async () => {
    setGeneratedReel((prev) => {
      if (prev?.objectUrl) {
        try {
          URL.revokeObjectURL(prev.objectUrl);
        } catch {}
      }
      return null;
    });
    if (user && runs.length > 0) {
      await Promise.allSettled(runs.map((r) => deleteExecutionRun(user.uid, r.id)));
      setRuns([]);
    }
    setLogs([]);
    showToast('ok', 'সব অস্থায়ী ভিডিও মেমরি ও হিস্ট্রি লগ সম্পূর্ণ ক্লিয়ার হয়েছে।');
  }, [runs, showToast, user]);

  const navItems: { id: TabId; label: string; icon: React.FC<{ className?: string }> }[] = [
    { id: 'workflow', label: 'Workflow', icon: GitBranch },
    { id: 'studio', label: 'Reels Studio', icon: Clapperboard },
    { id: 'schedule', label: 'Schedule & Logs', icon: CalendarClock },
    { id: 'connections', label: 'Connections', icon: Plug },
  ];

  return (
    <div className="min-h-screen bg-[#0B0F19] text-slate-100 flex flex-col">
      {/* Clean 3-Zone Top Bar (Desktop) + Compact Mobile Header */}
      <header className="h-14 border-b border-slate-800/90 bg-[#0D1321] px-3 sm:px-4 lg:px-6 flex items-center justify-between gap-2 sm:gap-4 sticky top-0 z-30">
        {/* Zone 1: Brand Wordmark with KLORIX Logo */}
        <div className="flex items-center gap-2 sm:gap-2.5 shrink-0 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-slate-900/90 border border-slate-700/80 p-1 flex items-center justify-center shrink-0">
            <img
              src="./assets/aistudio/KLogo_8b62477f.png"
              alt="KLORIX Flow Logo"
              className="w-full h-full object-contain"
            />
          </div>
          <div className="flex items-baseline gap-2 whitespace-nowrap">
            <span className="font-display font-extrabold text-[15px] tracking-tight text-white">
              KLORIX <span className="text-sky-400">Flow</span>
            </span>
            <span className="hidden sm:inline text-[11px] font-medium text-slate-400">
              by KLORIX TECH
            </span>
          </div>
        </div>

        {/* Zone 2: Primary Navigation (Desktop & Tablet md+) */}
        <nav className="hidden md:flex items-center gap-1" aria-label="Primary navigation">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-slate-800 text-white'
                    : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/50'
                }`}
              >
                <Icon className={`w-3.5 h-3.5 ${active ? 'text-sky-400' : ''}`} />
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Run CTA + Gmail Auth */}
        <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
          {activeTab !== 'workflow' && (
            <button
              type="button"
              onClick={() =>
                isRunning
                  ? handleAbortRun()
                  : executePipeline({ dryRun: false, triggerType: 'manual' })
              }
              className={`hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                isRunning
                  ? 'bg-rose-600 hover:bg-rose-500 text-white'
                  : 'bg-orange-500 hover:bg-orange-400 text-white'
              }`}
            >
              {isRunning ? (
                <>
                  <Square className="w-3 h-3 fill-current" />
                  Stop
                </>
              ) : (
                <>
                  <Play className="w-3 h-3 fill-current" />
                  Live Run
                </>
              )}
            </button>
          )}

          {authReady &&
            (user ? (
              <div className="flex items-center gap-2 pl-2 border-l border-slate-800">
                {user.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt={user.displayName || 'Account'}
                    className="w-7 h-7 rounded-full border border-slate-700"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <div className="w-7 h-7 rounded-full bg-sky-600 flex items-center justify-center text-xs font-bold">
                    {(user.email || 'U')[0].toUpperCase()}
                  </div>
                )}
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-slate-100 whitespace-nowrap cursor-pointer"
                  title={user.email || 'Sign out'}
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span className="hidden xl:inline">Sign Out</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={signingIn}
                onClick={handleSignIn}
                className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg border border-slate-700 bg-slate-900 hover:border-sky-500 text-slate-100 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <LogIn className="w-3.5 h-3.5 text-sky-400" />
                {signingIn ? 'লগইন...' : 'Gmail লগইন'}
              </button>
            ))}
        </div>
      </header>

      {/* Main Content Area (extra bottom padding on mobile for sticky bottom tab bar) */}
      <main className="flex-1 w-full max-w-[1520px] mx-auto px-3 sm:px-4 lg:px-6 pt-3 sm:pt-4 pb-20 md:pb-5">
        {activeTab === 'workflow' && (
          <WorkflowCanvas
            workflow={workflow}
            onUpdateWorkflow={updateWorkflow}
            onSaveWorkflow={handleSaveWorkflow}
            savingWorkflow={savingWorkflow}
            isRunning={isRunning}
            nodeStates={nodeStates}
            logs={logs}
            generatedReel={generatedReel}
            geminiConnected={credentials.geminiConnected}
            youtubeSession={youtubeSession}
            facebookSession={facebookSession}
            muteMonitor={muteMonitor}
            onToggleMute={() => setMuteMonitor((v) => !v)}
            onStartRun={(opts) => executePipeline(opts)}
            onAbortRun={handleAbortRun}
            onManualUploadYouTube={handleManualUploadYouTube}
            onManualUploadFacebook={handleManualUploadFacebook}
            onOpenConnections={() => setActiveTab('connections')}
            getSourceCanvas={getSourceCanvas}
            logRetentionHours={credentials.logRetentionHours}
            autoPurgeVideo={credentials.autoPurgeVideoAfterUpload}
            onUpdateRetention={(patch) => updateCredentials(patch)}
            onClearVideoMemory={handleClearVideoMemory}
          />
        )}

        {activeTab === 'schedule' && (
          <ScheduleAndLogsView
            workflow={workflow}
            onUpdateWorkflow={updateWorkflow}
            onSaveWorkflow={handleSaveWorkflow}
            savingWorkflow={savingWorkflow}
            runs={runs}
            loadingRuns={loadingRuns}
            isSignedIn={Boolean(user)}
            isRunning={isRunning}
            onRefreshRuns={handleRefreshRuns}
            onDeleteRun={handleDeleteRun}
            onTriggerNow={() => executePipeline({ dryRun: false, triggerType: 'manual' })}
            onScheduleNativeUpload={async (isoDateTime) => {
              await executePipeline({
                dryRun: false,
                triggerType: 'manual',
                nativeScheduleIso: isoDateTime,
              });
            }}
            logRetentionHours={credentials.logRetentionHours}
            autoPurgeVideo={credentials.autoPurgeVideoAfterUpload}
            onUpdateRetention={(patch) => updateCredentials(patch)}
            onPurgeAllNow={handlePurgeAllNow}
          />
        )}

        {activeTab === 'connections' && (
          <ConnectionsView
            credentials={credentials}
            onUpdateCredentials={updateCredentials}
            onConnectGemini={handleConnectGemini}
            geminiBusy={geminiBusy}
            geminiMessage={geminiMessage}
            workflow={workflow}
            onUpdateWorkflow={updateWorkflow}
            onSaveWorkflow={handleSaveWorkflow}
            youtubeSession={youtubeSession}
            youtubeBusy={youtubeBusy}
            youtubeError={youtubeError}
            onConnectYouTube={handleConnectYouTube}
            onRefreshPlaylists={handleRefreshPlaylists}
            onCreatePlaylist={handleCreatePlaylist}
            facebookSession={facebookSession}
            facebookBusy={facebookBusy}
            facebookError={facebookError}
            onVerifyFacebook={handleVerifyFacebook}
          />
        )}

        {/* Persistent Embedded Reels Maker Studio Engine (Full-size in Studio tab, warm off-screen otherwise) */}
        <div
          className={
            activeTab === 'studio'
              ? 'w-full h-[calc(100dvh-136px)] md:h-[calc(100vh-92px)] rounded-xl border border-slate-800 overflow-hidden bg-[#0b1120]'
              : 'fixed -left-[9999px] top-0 w-[1280px] h-[800px] opacity-0 pointer-events-none'
          }
          aria-hidden={activeTab !== 'studio'}
        >
          <iframe
            ref={engineIframeRef}
            src="./reels-studio-engine.html"
            title="KLORIX Flow Integrated Reels Maker Studio"
            onLoad={handleIframeLoad}
            className="w-full h-full border-0"
          />
        </div>
      </main>

      {/* Mobile Sticky Bottom Navigation Bar (< md) */}
      <nav
        className="md:hidden fixed bottom-0 inset-x-0 z-30 h-15 bg-[#0D1321]/95 backdrop-blur border-t border-slate-800 grid grid-cols-4 px-1"
        aria-label="Mobile navigation"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`flex flex-col items-center justify-center gap-1 text-[10.5px] font-semibold transition-colors cursor-pointer ${
                active ? 'text-sky-400' : 'text-slate-400'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span className="truncate max-w-full px-1">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Non-blocking Toast Notification */}
      {toast && (
        <div className="fixed bottom-18 md:bottom-4 right-3 left-3 sm:left-auto sm:right-4 z-50 sm:max-w-sm rounded-xl border border-slate-700 bg-[#111827] px-4 py-3 shadow-2xl flex items-start gap-2.5">
          <CheckCircle2
            className={`w-4 h-4 shrink-0 mt-0.5 ${
              toast.type === 'ok'
                ? 'text-emerald-400'
                : toast.type === 'err'
                  ? 'text-rose-400'
                  : 'text-sky-400'
            }`}
          />
          <p className="text-xs text-slate-100 leading-relaxed flex-1">{toast.text}</p>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="text-slate-400 hover:text-slate-200 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <MainApp />
    </ErrorBoundary>
  );
}
