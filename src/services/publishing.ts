import { YouTubePlaylist, YouTubePrivacy } from '../types/automation';

declare global {
  interface Window {
    google?: {
      accounts?: {
        oauth2?: {
          initTokenClient: (config: {
            client_id: string;
            scope: string;
            prompt?: string;
            callback: (resp: {
              access_token?: string;
              expires_in?: number;
              error?: string;
              error_description?: string;
            }) => void;
            error_callback?: (err: { type?: string; message?: string }) => void;
          }) => {
            requestAccessToken: (overrideConfig?: { prompt?: string }) => void;
          };
        };
      };
    };
  }
}

const YOUTUBE_SCOPES = [
  'https://www.googleapis.com/auth/youtube.upload',
  'https://www.googleapis.com/auth/youtube',
].join(' ');

export async function validateGeminiApiKey(apiKey: string): Promise<{
  ok: boolean;
  modelsCount: number;
  error?: string;
}> {
  const key = apiKey.trim();
  if (!key) return { ok: false, modelsCount: 0, error: 'Google AI Studio API Key দিন।' };
  try {
    const res = await fetch('https://generativelanguage.googleapis.com/v1beta/models', {
      headers: { 'x-goog-api-key': key },
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const msg = data?.error?.message || `HTTP ${res.status}: API Key সঠিক নয়।`;
      return { ok: false, modelsCount: 0, error: msg };
    }
    const list = Array.isArray(data.models) ? data.models : [];
    return { ok: true, modelsCount: list.length };
  } catch (err) {
    return {
      ok: false,
      modelsCount: 0,
      error: err instanceof Error ? err.message : 'Network error while validating Gemini API key.',
    };
  }
}

export function requestYouTubeAccessToken(clientId: string): Promise<{
  accessToken: string;
  expiresIn: number;
}> {
  return new Promise((resolve, reject) => {
    const trimmed = clientId.trim();
    if (!trimmed) {
      reject(new Error('YouTube OAuth Client ID সেট করা হয়নি। Connections ট্যাবে Client ID দিন।'));
      return;
    }
    if (!window.google?.accounts?.oauth2) {
      reject(
        new Error(
          'Google Identity Services লোড হয়নি। ইন্টারনেট সংযোগ চেক করে পেজ রিলোড করুন।'
        )
      );
      return;
    }
    try {
      const tokenClient = window.google.accounts.oauth2.initTokenClient({
        client_id: trimmed,
        scope: YOUTUBE_SCOPES,
        callback: (resp) => {
          if (resp.error) {
            reject(new Error(resp.error_description || resp.error));
            return;
          }
          if (!resp.access_token) {
            reject(new Error('Google OAuth থেকে Access Token পাওয়া যায়নি।'));
            return;
          }
          resolve({
            accessToken: resp.access_token,
            expiresIn: Number(resp.expires_in || 3500),
          });
        },
        error_callback: (err) => {
          reject(
            new Error(
              err?.message ||
                'OAuth পপআপ বন্ধ হয়েছে বা Origin অনুমোদিত নয়। Google Cloud Console-এ Authorized JavaScript Origin চেক করুন।'
            )
          );
        },
      });
      tokenClient.requestAccessToken({ prompt: 'consent' });
    } catch (err) {
      reject(err instanceof Error ? err : new Error(String(err)));
    }
  });
}

export async function fetchYouTubeChannel(accessToken: string): Promise<{
  id: string;
  title: string;
  thumbnailUrl: string;
}> {
  const res = await fetch(
    'https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true',
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error?.message || `YouTube Channel fetch failed (HTTP ${res.status})`);
  }
  const ch = Array.isArray(data.items) ? data.items[0] : null;
  if (!ch) {
    throw new Error('এই Google অ্যাকাউন্টে কোনো YouTube Channel পাওয়া যায়নি। আগে YouTube-এ একটি চ্যানেল তৈরি করুন।');
  }
  return {
    id: String(ch.id),
    title: String(ch.snippet?.title || 'YouTube Channel'),
    thumbnailUrl: String(ch.snippet?.thumbnails?.default?.url || ''),
  };
}

export async function fetchYouTubePlaylists(accessToken: string): Promise<YouTubePlaylist[]> {
  const res = await fetch(
    'https://www.googleapis.com/youtube/v3/playlists?part=snippet,contentDetails&mine=true&maxResults=50',
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error?.message || `Playlists fetch failed (HTTP ${res.status})`);
  }
  const items = Array.isArray(data.items) ? data.items : [];
  return items.map((p: any) => ({
    id: String(p.id),
    title: String(p.snippet?.title || 'Untitled Playlist'),
    itemCount: Number(p.contentDetails?.itemCount || 0),
  }));
}

export async function createYouTubePlaylist(
  accessToken: string,
  title: string,
  privacyStatus: YouTubePrivacy = 'public'
): Promise<YouTubePlaylist> {
  const cleanTitle = title.trim().slice(0, 140) || 'AutoReels Shorts';
  const res = await fetch(
    'https://www.googleapis.com/youtube/v3/playlists?part=snippet,status',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        snippet: {
          title: cleanTitle,
          description: 'Automated Shorts & Reels playlist managed via KLORIX Flow by KLORIX TECH.',
        },
        status: {
          privacyStatus,
        },
      }),
    }
  );
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error?.message || `Playlist creation failed (HTTP ${res.status})`);
  }
  return {
    id: String(data.id),
    title: String(data.snippet?.title || cleanTitle),
    itemCount: 0,
  };
}

export async function addVideoToYouTubePlaylist(
  accessToken: string,
  playlistId: string,
  videoId: string
): Promise<void> {
  const res = await fetch('https://www.googleapis.com/youtube/v3/playlistItems?part=snippet', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      snippet: {
        playlistId,
        resourceId: {
          kind: 'youtube#video',
          videoId,
        },
      },
    }),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data?.error?.message || `Failed to add video to playlist (HTTP ${res.status})`);
  }
}

export async function uploadVideoToYouTube(params: {
  accessToken: string;
  blob: Blob;
  mimeType: string;
  title: string;
  description: string;
  tags: string[];
  categoryId: string;
  privacyStatus: YouTubePrivacy;
  publishAtIso?: string;
  onProgress?: (pct: number) => void;
}): Promise<{ videoId: string; url: string }> {
  const cleanTags: string[] = [];
  let tagChars = 0;
  for (const raw of params.tags) {
    const t = raw.replace(/[<>#]/g, '').trim();
    if (!t) continue;
    if (tagChars + t.length + 2 > 440) break;
    cleanTags.push(t);
    tagChars += t.length + 2;
  }

  const finalTitle = params.title.includes('#shorts')
    ? params.title.slice(0, 99)
    : `${params.title.slice(0, 90)} #shorts`.trim();

  const statusObj: Record<string, unknown> = {
    privacyStatus: params.publishAtIso ? 'private' : params.privacyStatus,
    selfDeclaredMadeForKids: false,
  };
  if (params.publishAtIso) {
    statusObj.publishAt = params.publishAtIso;
  }

  const metadata = {
    snippet: {
      title: finalTitle,
      description: params.description.slice(0, 4900),
      tags: cleanTags,
      categoryId: params.categoryId || '22',
    },
    status: statusObj,
  };

  // Step 1: Initiate Resumable Upload Session
  const initRes = await fetch(
    'https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${params.accessToken}`,
        'Content-Type': 'application/json; charset=UTF-8',
        'X-Upload-Content-Length': String(params.blob.size),
        'X-Upload-Content-Type': params.mimeType || 'video/mp4',
      },
      body: JSON.stringify(metadata),
    }
  );

  if (!initRes.ok) {
    const errBody = await initRes.json().catch(() => ({}));
    throw new Error(
      errBody?.error?.message || `YouTube upload init failed (HTTP ${initRes.status})`
    );
  }

  const uploadUrl = initRes.headers.get('location') || initRes.headers.get('Location');
  if (!uploadUrl) {
    throw new Error('YouTube did not return a resumable upload URL.');
  }

  // Step 2: Upload binary video via XHR for real upload progress
  const uploaded = await new Promise<{ id?: string }>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', uploadUrl, true);
    xhr.setRequestHeader('Content-Type', params.mimeType || 'video/mp4');
    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable && params.onProgress) {
        params.onProgress(Math.round((ev.loaded / ev.total) * 100));
      }
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          resolve(JSON.parse(xhr.responseText || '{}'));
        } catch {
          resolve({});
        }
      } else {
        let msg = `YouTube binary upload failed (HTTP ${xhr.status})`;
        try {
          const parsed = JSON.parse(xhr.responseText || '{}');
          if (parsed?.error?.message) msg = parsed.error.message;
        } catch {}
        reject(new Error(msg));
      }
    };
    xhr.onerror = () => reject(new Error('Network error during YouTube video upload.'));
    xhr.send(params.blob);
  });

  const videoId = String(uploaded.id || '');
  if (!videoId) {
    throw new Error('YouTube upload succeeded without a video ID.');
  }
  return {
    videoId,
    url: `https://youtube.com/shorts/${videoId}`,
  };
}

export async function verifyFacebookPage(
  pageId: string,
  pageAccessToken: string
): Promise<{ id: string; name: string }> {
  const pid = pageId.trim();
  const tok = pageAccessToken.trim();
  if (!pid || !tok) {
    throw new Error('Facebook Page ID এবং Page Access Token দুটিই দিন।');
  }
  const url = `https://graph.facebook.com/v21.0/${encodeURIComponent(pid)}?fields=id,name&access_token=${encodeURIComponent(tok)}`;
  const res = await fetch(url);
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.error) {
    throw new Error(data?.error?.message || `Facebook Page verification failed (HTTP ${res.status})`);
  }
  return {
    id: String(data.id || pid),
    name: String(data.name || 'Facebook Page'),
  };
}

export async function uploadReelToFacebookPage(params: {
  pageId: string;
  pageAccessToken: string;
  blob: Blob;
  description: string;
  scheduledPublishUnix?: number;
  onProgress?: (pct: number) => void;
}): Promise<{ videoId: string; url: string }> {
  const pid = params.pageId.trim();
  const tok = params.pageAccessToken.trim();
  if (!pid || !tok) {
    throw new Error('Facebook Page ID বা Page Access Token সংযুক্ত নয়।');
  }

  // Phase 1: Start Reels upload session
  params.onProgress?.(10);
  const startParams = new URLSearchParams({
    upload_phase: 'start',
    access_token: tok,
  });
  const startRes = await fetch(
    `https://graph.facebook.com/v21.0/${encodeURIComponent(pid)}/video_reels`,
    {
      method: 'POST',
      body: startParams,
    }
  );
  const startData = await startRes.json().catch(() => ({}));
  if (!startRes.ok || startData.error || !startData.video_id) {
    throw new Error(
      startData?.error?.message ||
        `Facebook Reels session init failed (HTTP ${startRes.status})`
    );
  }

  const videoId = String(startData.video_id);
  const uploadUrl =
    String(startData.upload_url || '') ||
    `https://rupload.facebook.com/video-upload/v21.0/${encodeURIComponent(videoId)}`;

  // Phase 2: Upload video bytes to rupload.facebook.com
  params.onProgress?.(35);
  try {
    const upRes = await fetch(uploadUrl, {
      method: 'POST',
      headers: {
        Authorization: `OAuth ${tok}`,
        offset: '0',
        file_size: String(params.blob.size),
        'Content-Type': 'application/octet-stream',
      },
      body: params.blob,
    });
    const upData = await upRes.json().catch(() => ({}));
    if (!upRes.ok || upData.error) {
      throw new Error(
        upData?.error?.message || `Facebook binary upload failed (HTTP ${upRes.status})`
      );
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    throw new Error(
      `Facebook Reels upload error: ${msg}. (ব্রাউজার CORS বা MP4 ফরম্যাট সীমাবদ্ধতা থাকলে তৈরি করা ভিডিও নিচ থেকে ডাউনলোড করে আপলোড করতে পারবেন।)`
    );
  }

  // Phase 3: Finish & Publish / Schedule
  params.onProgress?.(85);
  const finishParams = new URLSearchParams({
    upload_phase: 'finish',
    video_id: videoId,
    description: params.description.slice(0, 2200),
    access_token: tok,
  });
  if (params.scheduledPublishUnix) {
    finishParams.set('video_state', 'SCHEDULED');
    finishParams.set('scheduled_publish_time', String(params.scheduledPublishUnix));
  } else {
    finishParams.set('video_state', 'PUBLISHED');
  }

  const finRes = await fetch(
    `https://graph.facebook.com/v21.0/${encodeURIComponent(pid)}/video_reels`,
    {
      method: 'POST',
      body: finishParams,
    }
  );
  const finData = await finRes.json().catch(() => ({}));
  if (!finRes.ok || finData.error) {
    throw new Error(
      finData?.error?.message || `Facebook Reels publish failed (HTTP ${finRes.status})`
    );
  }

  params.onProgress?.(100);
  return {
    videoId,
    url: `https://www.facebook.com/reel/${videoId}`,
  };
}
