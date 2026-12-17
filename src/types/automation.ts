export type EngineMode = 'story' | 'compare' | 'tasbih';
export type ContentLanguage = 'bn' | 'en' | 'other';
export type YouTubePrivacy = 'public' | 'unlisted' | 'private';
export type PlaylistMode = 'none' | 'existing' | 'create';

export interface WorkflowConfig {
  id: string;
  ownerId: string;
  name: string;
  engine: EngineMode;
  language: ContentLanguage;
  otherLanguage: string;
  topic: string;
  durationSec: number;
  voice: string;
  voiceStyle: string;
  tasbihCategory: string;
  tasbihCount: number;
  tasbihReps: number;
  brandName: string;
  scheduleEnabled: boolean;
  scheduleTime: string; // HH:mm
  scheduleTimezone: string;
  youtubeEnabled: boolean;
  youtubePrivacy: YouTubePrivacy;
  youtubePlaylistMode: PlaylistMode;
  youtubePlaylistId: string;
  youtubePlaylistTitle: string;
  youtubeCategoryId: string;
  youtubeChannelTitle: string;
  youtubeClientId: string;
  facebookEnabled: boolean;
  facebookPageId: string;
  facebookPageName: string;
  lastRunDateKey: string;
}

export interface ExecutionRun {
  id: string;
  ownerId: string;
  workflowId: string;
  triggerType: 'manual' | 'scheduled';
  engine: EngineMode;
  language: string;
  title: string;
  description: string;
  hashtags: string;
  durationSec: number;
  status: 'running' | 'completed' | 'partial' | 'failed';
  youtubeStatus: 'skipped' | 'uploaded' | 'scheduled' | 'failed';
  youtubeVideoId: string;
  youtubeUrl: string;
  youtubePlaylistName: string;
  facebookStatus: 'skipped' | 'uploaded' | 'scheduled' | 'failed';
  facebookVideoId: string;
  facebookUrl: string;
  errorSummary: string;
  createdAtMs: number;
}

export type WorkflowNodeId =
  | 'trigger'
  | 'content'
  | 'script'
  | 'voice'
  | 'render'
  | 'youtube'
  | 'facebook'
  | 'notify';

export type NodeStatus = 'idle' | 'running' | 'success' | 'error' | 'skipped';

export interface NodeRuntimeState {
  status: NodeStatus;
  detail: string;
  progress?: number;
  elapsedMs?: number;
}

export interface GeneratedReelPackage {
  blob: Blob;
  mimeType: string;
  ext: string;
  durationSec: number;
  filename: string;
  script: string;
  title: string;
  description: string;
  keywords: string[];
  hashtags: string;
  objectUrl: string;
}

export interface YouTubePlaylist {
  id: string;
  title: string;
  itemCount?: number;
}

export interface YouTubeSession {
  accessToken: string;
  expiresAt: number;
  channelId: string;
  channelTitle: string;
  channelThumb: string;
  playlists: YouTubePlaylist[];
}

export interface FacebookSession {
  pageId: string;
  pageName: string;
  pageAccessToken: string;
  verified: boolean;
}

export interface LocalCredentials {
  geminiApiKey: string;
  geminiConnected: boolean;
  geminiModelsCount: number;
  youtubeClientId: string;
  facebookPageId: string;
  facebookPageAccessToken: string;
  facebookPageName: string;
  logRetentionHours: number;
  autoPurgeVideoAfterUpload: boolean;
}

export interface EngineBridge {
  syncApiKey: (apiKey: string) => Promise<{
    ok: boolean;
    models?: string[];
    ttsModels?: string[];
    error?: string;
  }>;
  getActiveCanvas: (engine: EngineMode) => HTMLCanvasElement | null;
  abortCurrentRun: () => void;
  runFullGeneration: (
    opts: {
      apiKey: string;
      engine: EngineMode;
      language: ContentLanguage;
      otherLanguage: string;
      topic: string;
      durationSec: number;
      voice: string;
      voiceStyle: string;
      tasbihCategory: string;
      tasbihCount: number;
      tasbihReps: number;
      brandName: string;
      muteMonitor?: boolean;
    },
    onProgress: (ev: {
      stage: 'script' | 'audio' | 'director' | 'seo' | 'render';
      message?: string;
      percent?: number;
      currentTime?: number;
      duration?: number;
    }) => void
  ) => Promise<{
    blob: Blob;
    mimeType: string;
    ext: string;
    durationSec: number;
    filename: string;
    script: string;
    title: string;
    description: string;
    keywords: string[];
    hashtags: string;
  }>;
}

export const DEFAULT_WORKFLOW_ID = 'main-daily-reels';

export function createDefaultWorkflow(ownerId: string, defaultClientId = ''): WorkflowConfig {
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Dhaka';
  return {
    id: DEFAULT_WORKFLOW_ID,
    ownerId,
    name: 'Daily Shorts & Reels Autopilot',
    engine: 'story',
    language: 'bn',
    otherLanguage: 'Hindi',
    topic: '',
    durationSec: 40,
    voice: 'Puck',
    voiceStyle: 'reels',
    tasbihCategory: 'any',
    tasbihCount: 3,
    tasbihReps: 10,
    brandName: 'KLORIX TECH',
    scheduleEnabled: false,
    scheduleTime: '12:00',
    scheduleTimezone: tz.slice(0, 60),
    youtubeEnabled: true,
    youtubePrivacy: 'public',
    youtubePlaylistMode: 'none',
    youtubePlaylistId: '',
    youtubePlaylistTitle: 'Daily Viral Shorts',
    youtubeCategoryId: '22',
    youtubeChannelTitle: '',
    youtubeClientId: defaultClientId.slice(0, 200),
    facebookEnabled: true,
    facebookPageId: '',
    facebookPageName: '',
    lastRunDateKey: '',
  };
}
