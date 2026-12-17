import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { createDefaultWorkflow, ExecutionRun, WorkflowConfig } from './types/automation';

// User-provided Firebase configuration for project "tahsin-server"
const firebaseConfig = {
  apiKey: 'AIzaSyCmwe24T9zj5ccdSl9dbW1DiIciTRDTGq0',
  authDomain: 'tahsin-server.firebaseapp.com',
  projectId: 'tahsin-server',
  storageBucket: 'tahsin-server.firebasestorage.app',
  messagingSenderId: '542223785681',
  appId: '1:542223785681:web:1c7a6e7f307e624d1daff0',
  measurementId: 'G-J0L8RQ4XES',
};

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export const FIREBASE_OAUTH_CLIENT_ID = '';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
testConnection();

const clampStr = (val: unknown, max: number, fallback = ''): string => {
  const s = typeof val === 'string' ? val.trim() : fallback;
  return s.slice(0, max);
};

const clampNum = (val: unknown, min: number, max: number, fallback: number): number => {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
};

const VALID_TIME_RE = /^([01][0-9]|2[0-3]):[0-5][0-9]$/;

function sanitizeWorkflowPayload(cfg: WorkflowConfig, uid: string) {
  const scheduleTime = VALID_TIME_RE.test(cfg.scheduleTime) ? cfg.scheduleTime : '12:00';
  return {
    ownerId: uid,
    name: clampStr(cfg.name || 'Daily Shorts & Reels Autopilot', 120, 'Daily Shorts & Reels Autopilot'),
    engine: ['story', 'compare', 'tasbih'].includes(cfg.engine) ? cfg.engine : 'story',
    language: ['bn', 'en', 'other'].includes(cfg.language) ? cfg.language : 'bn',
    otherLanguage: clampStr(cfg.otherLanguage, 40, 'Hindi'),
    topic: clampStr(cfg.topic, 200, ''),
    durationSec: clampNum(cfg.durationSec, 15, 90, 40),
    voice: clampStr(cfg.voice, 40, 'Puck'),
    voiceStyle: clampStr(cfg.voiceStyle, 40, 'reels'),
    tasbihCategory: clampStr(cfg.tasbihCategory, 40, 'any'),
    tasbihCount: clampNum(cfg.tasbihCount, 1, 6, 3),
    tasbihReps: clampNum(cfg.tasbihReps, 3, 33, 10),
    brandName: clampStr(cfg.brandName, 80, 'KLORIX TECH'),
    scheduleEnabled: Boolean(cfg.scheduleEnabled),
    scheduleTime,
    scheduleTimezone: clampStr(cfg.scheduleTimezone, 60, 'Asia/Dhaka'),
    youtubeEnabled: Boolean(cfg.youtubeEnabled),
    youtubePrivacy: ['public', 'unlisted', 'private'].includes(cfg.youtubePrivacy)
      ? cfg.youtubePrivacy
      : 'public',
    youtubePlaylistMode: ['none', 'existing', 'create'].includes(cfg.youtubePlaylistMode)
      ? cfg.youtubePlaylistMode
      : 'none',
    youtubePlaylistId: clampStr(cfg.youtubePlaylistId, 128, ''),
    youtubePlaylistTitle: clampStr(cfg.youtubePlaylistTitle, 150, 'Daily Viral Shorts'),
    youtubeCategoryId: clampStr(cfg.youtubeCategoryId, 10, '22'),
    youtubeChannelTitle: clampStr(cfg.youtubeChannelTitle, 120, ''),
    youtubeClientId: clampStr(cfg.youtubeClientId, 200, ''),
    facebookEnabled: Boolean(cfg.facebookEnabled),
    facebookPageId: clampStr(cfg.facebookPageId, 64, ''),
    facebookPageName: clampStr(cfg.facebookPageName, 120, ''),
    lastRunDateKey: clampStr(cfg.lastRunDateKey, 20, ''),
  };
}

export async function ensureUserProfile(user: {
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
}): Promise<void> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        email: clampStr(user.email || 'user@example.com', 254, 'user@example.com'),
        displayName: clampStr(user.displayName || 'Creator', 120, 'Creator'),
        agencyName: 'KLORIX TECH',
        photoURL: clampStr(user.photoURL || '', 500, ''),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        email: clampStr(user.email || snap.data().email || 'user@example.com', 254, 'user@example.com'),
        displayName: clampStr(user.displayName || snap.data().displayName || 'Creator', 120, 'Creator'),
        photoURL: clampStr(user.photoURL || '', 500, ''),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function loadUserWorkflow(uid: string): Promise<WorkflowConfig> {
  const wfId = 'main-daily-reels';
  const path = `users/${uid}/workflows/${wfId}`;
  const ref = doc(db, 'users', uid, 'workflows', wfId);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      const defaults = createDefaultWorkflow(uid, FIREBASE_OAUTH_CLIENT_ID);
      await setDoc(ref, {
        ...sanitizeWorkflowPayload(defaults, uid),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return defaults;
    }
    const d = snap.data();
    return {
      ...createDefaultWorkflow(uid, FIREBASE_OAUTH_CLIENT_ID),
      ...(d as Partial<WorkflowConfig>),
      id: wfId,
      ownerId: uid,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveUserWorkflow(uid: string, cfg: WorkflowConfig): Promise<void> {
  const wfId = cfg.id || 'main-daily-reels';
  const path = `users/${uid}/workflows/${wfId}`;
  const ref = doc(db, 'users', uid, 'workflows', wfId);
  const payload = sanitizeWorkflowPayload(cfg, uid);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const { ownerId: _ignored, ...mutableFields } = payload;
      await updateDoc(ref, {
        ...mutableFields,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function createExecutionRun(
  uid: string,
  runId: string,
  init: {
    workflowId: string;
    triggerType: 'manual' | 'scheduled';
    engine: WorkflowConfig['engine'];
    language: string;
  }
): Promise<void> {
  const path = `users/${uid}/runs/${runId}`;
  const ref = doc(db, 'users', uid, 'runs', runId);
  try {
    await setDoc(ref, {
      ownerId: uid,
      workflowId: clampStr(init.workflowId, 128, 'main-daily-reels'),
      triggerType: init.triggerType === 'scheduled' ? 'scheduled' : 'manual',
      engine: ['story', 'compare', 'tasbih'].includes(init.engine) ? init.engine : 'story',
      language: clampStr(init.language, 40, 'bn'),
      title: 'Generating Reel...',
      description: '',
      hashtags: '',
      durationSec: 0,
      status: 'running',
      youtubeStatus: 'skipped',
      youtubeVideoId: '',
      youtubeUrl: '',
      youtubePlaylistName: '',
      facebookStatus: 'skipped',
      facebookVideoId: '',
      facebookUrl: '',
      errorSummary: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function finalizeExecutionRun(
  uid: string,
  runId: string,
  result: {
    title: string;
    description: string;
    hashtags: string;
    durationSec: number;
    status: 'completed' | 'partial' | 'failed';
    youtubeStatus: 'skipped' | 'uploaded' | 'scheduled' | 'failed';
    youtubeVideoId: string;
    youtubeUrl: string;
    youtubePlaylistName: string;
    facebookStatus: 'skipped' | 'uploaded' | 'scheduled' | 'failed';
    facebookVideoId: string;
    facebookUrl: string;
    errorSummary: string;
  }
): Promise<void> {
  const path = `users/${uid}/runs/${runId}`;
  const ref = doc(db, 'users', uid, 'runs', runId);
  try {
    await updateDoc(ref, {
      title: clampStr(result.title || 'Untitled Reel', 200, 'Untitled Reel'),
      description: clampStr(result.description, 3000, ''),
      hashtags: clampStr(result.hashtags, 600, ''),
      durationSec: clampNum(result.durationSec, 0, 600, 0),
      status: result.status,
      youtubeStatus: result.youtubeStatus,
      youtubeVideoId: clampStr(result.youtubeVideoId, 64, ''),
      youtubeUrl: clampStr(result.youtubeUrl, 200, ''),
      youtubePlaylistName: clampStr(result.youtubePlaylistName, 150, ''),
      facebookStatus: result.facebookStatus,
      facebookVideoId: clampStr(result.facebookVideoId, 64, ''),
      facebookUrl: clampStr(result.facebookUrl, 200, ''),
      errorSummary: clampStr(result.errorSummary, 500, ''),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function listExecutionRuns(uid: string, maxItems = 30): Promise<ExecutionRun[]> {
  const path = `users/${uid}/runs`;
  try {
    const q = query(
      collection(db, 'users', uid, 'runs'),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(maxItems)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      const ts = data.createdAt instanceof Timestamp ? data.createdAt.toMillis() : Date.now();
      return {
        id: d.id,
        ownerId: String(data.ownerId || uid),
        workflowId: String(data.workflowId || 'main-daily-reels'),
        triggerType: data.triggerType === 'scheduled' ? 'scheduled' : 'manual',
        engine: ['story', 'compare', 'tasbih'].includes(data.engine) ? data.engine : 'story',
        language: String(data.language || 'bn'),
        title: String(data.title || ''),
        description: String(data.description || ''),
        hashtags: String(data.hashtags || ''),
        durationSec: Number(data.durationSec || 0),
        status: data.status || 'completed',
        youtubeStatus: data.youtubeStatus || 'skipped',
        youtubeVideoId: String(data.youtubeVideoId || ''),
        youtubeUrl: String(data.youtubeUrl || ''),
        youtubePlaylistName: String(data.youtubePlaylistName || ''),
        facebookStatus: data.facebookStatus || 'skipped',
        facebookVideoId: String(data.facebookVideoId || ''),
        facebookUrl: String(data.facebookUrl || ''),
        errorSummary: String(data.errorSummary || ''),
        createdAtMs: ts,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function deleteExecutionRun(uid: string, runId: string): Promise<void> {
  const path = `users/${uid}/runs/${runId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'runs', runId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
