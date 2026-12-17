/* ReelPilot Automation Bridge for Reels Maker Studio Engine */
(function () {
  'use strict';

  let activeAbort = null;

  function pickBestMime() {
    if (window.RMS_BRIDGE && typeof window.RMS_BRIDGE.pickMime === 'function') {
      return window.RMS_BRIDGE.pickMime();
    }
    const candidates = [
      'video/mp4;codecs=avc1.640028,mp4a.40.2',
      'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
      'video/mp4',
      'video/webm;codecs=vp9,opus',
      'video/webm;codecs=vp8,opus',
      'video/webm',
    ];
    return candidates.find((m) => window.MediaRecorder && MediaRecorder.isTypeSupported(m)) || '';
  }

  async function enrichSeoMetadata(baseMeta, opts) {
    const langName =
      opts.language === 'en'
        ? 'English'
        : opts.language === 'bn'
          ? 'Bangla'
          : opts.otherLanguage || 'English';

    const rawTags = Array.isArray(baseMeta.hashtags) ? baseMeta.hashtags : [];
    const fallbackKeywords = rawTags
      .map((h) => String(h).replace(/^#+/, '').trim())
      .filter(Boolean);
    const fallbackHashtags = rawTags.length
      ? rawTags.map((h) => (String(h).trim().startsWith('#') ? String(h).trim() : '#' + String(h).trim()))
      : ['#shorts', '#reels', '#viral'];

    try {
      const prompt = [
        'Write high-retention YouTube Shorts and Facebook Reels SEO metadata.',
        'Target language: ' + langName,
        'Content format: ' + opts.engine,
        'Draft title: ' + (baseMeta.title || ''),
        'Draft caption: ' + (baseMeta.caption || ''),
        'Script excerpt:\n' + String(baseMeta.script || '').slice(0, 1200),
        'Output valid JSON only with keys:',
        '{"youtubeTitle":"under 85 chars","description":"3-4 lines with hook and CTA","keywords":["12-16 tags without hash"],"hashtags":["#tag1","#tag2","8-12 hashtags including #shorts #reels"]}',
      ].join('\n');

      const seo = await window.RMS_BRIDGE.gemini([{ text: prompt }], {
        temperature: 0.65,
        maxOutputTokens: 1024,
        fast: true,
      });

      const title = String(seo.youtubeTitle || baseMeta.title || 'Daily Reel')
        .trim()
        .slice(0, 95);
      const hashtagsArr =
        Array.isArray(seo.hashtags) && seo.hashtags.length
          ? seo.hashtags.map((h) => {
              const s = String(h).trim();
              return s.startsWith('#') ? s : '#' + s;
            })
          : fallbackHashtags;
      const keywordsArr =
        Array.isArray(seo.keywords) && seo.keywords.length
          ? seo.keywords
              .map((k) => String(k).replace(/^#+/, '').trim())
              .filter(Boolean)
              .slice(0, 18)
          : fallbackKeywords.slice(0, 15);

      const hashtagsStr = hashtagsArr.join(' ').slice(0, 500);
      const bodyText = String(seo.description || baseMeta.caption || title).trim();
      const description = (bodyText + '\n\n' + hashtagsStr).trim().slice(0, 2900);
      return { title, description, keywords: keywordsArr, hashtags: hashtagsStr };
    } catch (_) {
      const title = String(baseMeta.title || 'Daily Reel').trim().slice(0, 95);
      const hashtagsStr = fallbackHashtags.join(' ').slice(0, 500);
      const description = ((baseMeta.caption || title) + '\n\n' + hashtagsStr).trim().slice(0, 2900);
      return { title, description, keywords: fallbackKeywords.slice(0, 15), hashtags: hashtagsStr };
    }
  }

  async function recordCanvasWithAudio(canvasEl, audioBuffer, totalDur, renderAtTime, opts, onProgress, abortSignal) {
    const mime = pickBestMime();
    if (!mime) {
      throw new Error('This browser cannot record video via MediaRecorder. Please use Chrome or Edge.');
    }

    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    const ac = new AudioCtx();
    await ac.resume();
    const dest = ac.createMediaStreamDestination();
    const src = ac.createBufferSource();
    src.buffer = audioBuffer;
    src.connect(dest);
    if (!opts.muteMonitor) {
      src.connect(ac.destination);
    }

    const vstream = canvasEl.captureStream(30);
    const stream = new MediaStream([...vstream.getVideoTracks(), ...dest.stream.getAudioTracks()]);
    const rec = new MediaRecorder(stream, {
      mimeType: mime,
      videoBitsPerSecond: 10000000,
      audioBitsPerSecond: 192000,
    });
    const chunks = [];
    rec.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) chunks.push(ev.data);
    };
    const stopped = new Promise((resolve) => {
      rec.onstop = resolve;
    });

    renderAtTime(0);
    rec.start(500);
    const t0 = ac.currentTime + 0.25;
    src.start(t0);

    await new Promise((resolve, reject) => {
      const tick = () => {
        if (abortSignal.aborted) {
          try {
            src.stop();
          } catch (_) {}
          try {
            rec.stop();
          } catch (_) {}
          reject(new Error('Automation run cancelled'));
          return;
        }
        const elapsed = ac.currentTime - t0;
        const clamped = Math.max(0, elapsed);
        renderAtTime(clamped);
        const ratio = Math.max(0, Math.min(1, clamped / Math.max(1, totalDur)));
        onProgress({
          stage: 'render',
          percent: Math.round(ratio * 100),
          currentTime: clamped,
          duration: totalDur,
        });
        if (elapsed >= totalDur + 0.25) {
          resolve();
          return;
        }
        if (document.hidden) {
          setTimeout(tick, 33);
        } else {
          requestAnimationFrame(tick);
        }
      };
      requestAnimationFrame(tick);
    });

    rec.stop();
    await stopped;
    try {
      await ac.close();
    } catch (_) {}
    renderAtTime(0);

    const ext = mime.startsWith('video/mp4') ? 'mp4' : 'webm';
    const blob = new Blob(chunks, { type: mime.split(';')[0] });
    return { blob, ext, mimeType: mime.split(';')[0] };
  }

  window.KLORIX_AUTO_BRIDGE = {
    async syncApiKey(apiKey) {
      const clean = String(apiKey || '').trim();
      if (!clean) return { ok: false, error: 'Gemini API key is empty.' };
      const inp = document.getElementById('apiKey');
      if (inp) inp.value = clean;
      if (typeof S !== 'undefined' && S.key === clean && Array.isArray(S.models) && S.models.length > 0) {
        return { ok: true, models: S.models, ttsModels: S.ttsModels };
      }
      if (typeof connect === 'function') {
        await connect();
      }
      if (typeof S === 'undefined' || !S.key) {
        return { ok: false, error: 'Gemini API key validation failed. Check your Google AI Studio key.' };
      }
      return { ok: true, models: S.models || [], ttsModels: S.ttsModels || [] };
    },

    getActiveCanvas(engine) {
      if (engine === 'tasbih') {
        return document.getElementById('tdStage');
      }
      return document.getElementById('stage');
    },

    abortCurrentRun() {
      if (activeAbort) activeAbort.aborted = true;
      try {
        if (typeof stopPlay === 'function') stopPlay();
      } catch (_) {}
      try {
        if (window.TD_STUDIO && typeof window.TD_STUDIO.stopPlay === 'function') {
          window.TD_STUDIO.stopPlay();
        }
      } catch (_) {}
    },

    async runFullGeneration(opts, onProgress) {
      const report = typeof onProgress === 'function' ? onProgress : function () {};
      const abortSignal = { aborted: false };
      activeAbort = abortSignal;

      try {
        if (opts.apiKey) {
          const conn = await this.syncApiKey(opts.apiKey);
          if (!conn.ok) throw new Error(conn.error || 'Gemini API connection failed.');
        } else if (typeof hasAiAccess === 'function' && !hasAiAccess()) {
          throw new Error('Gemini API key is not connected.');
        }

        if (opts.engine === 'tasbih') {
          if (typeof switchStudio === 'function') switchStudio('tasbih');
          if (!window.TD_STUDIO || typeof window.TD_STUDIO.runAutomated !== 'function') {
            throw new Error('Tasbih automation engine is not initialized.');
          }
          const tasbihRes = await window.TD_STUDIO.runAutomated(opts, report, abortSignal, recordCanvasWithAudio);
          report({ stage: 'seo', message: 'Optimizing YouTube & Facebook SEO metadata...' });
          const seo = await enrichSeoMetadata(tasbihRes, opts);
          const safeFile =
            (seo.title || 'tasbih_reel').replace(/[\\/:*?"<>|]/g, '').trim().replace(/\s+/g, '_') +
            '.' +
            tasbihRes.ext;
          return {
            blob: tasbihRes.blob,
            mimeType: tasbihRes.mimeType,
            ext: tasbihRes.ext,
            durationSec: tasbihRes.durationSec,
            filename: safeFile,
            script: tasbihRes.script,
            title: seo.title,
            description: seo.description,
            keywords: seo.keywords,
            hashtags: seo.hashtags,
          };
        }

        // Story or Comparison Mode
        if (typeof switchStudio === 'function') switchStudio('story');
        S.mode = opts.engine === 'compare' ? 'compare' : 'story';
        document.querySelectorAll('#modeSeg button').forEach((b) => {
          b.classList.toggle('on', b.dataset.mode === S.mode);
        });

        S.lang = ['bn', 'en', 'other'].includes(opts.language) ? opts.language : 'bn';
        if (S.lang === 'other') {
          const otherVal = String(opts.otherLanguage || 'Hindi').trim();
          const sel = document.getElementById('otherLangSelect');
          const hasOpt = sel && Array.from(sel.options).some((o) => o.value === otherVal);
          if (hasOpt) {
            S.otherLang = otherVal;
            S.customLang = '';
          } else {
            S.otherLang = 'custom';
            S.customLang = otherVal;
            const customInp = document.getElementById('customLangInput');
            if (customInp) customInp.value = otherVal;
          }
        }
        if (typeof applyLangUI === 'function') applyLangUI();

        const topicEl = document.getElementById('topic');
        if (topicEl) topicEl.value = opts.topic || '';
        const durEl = document.getElementById('duration');
        if (durEl && opts.durationSec) durEl.value = String(opts.durationSec);
        const voiceEl = document.getElementById('ttsVoice');
        if (voiceEl && opts.voice) voiceEl.value = opts.voice;
        const styleEl = document.getElementById('ttsStyle');
        if (styleEl && opts.voiceStyle) styleEl.value = opts.voiceStyle;

        if (abortSignal.aborted) throw new Error('Automation run cancelled');

        report({ stage: 'script', message: 'Generating viral script with Gemini...' });
        await genScript();
        const scriptVal = String(document.getElementById('script')?.value || '').trim();
        if (!scriptVal) {
          throw new Error('Script generation returned empty output. Check Gemini API quota.');
        }
        if (abortSignal.aborted) throw new Error('Automation run cancelled');

        report({ stage: 'audio', message: 'Synthesizing studio voiceover via Gemini TTS...' });
        await generateTtsAudio();
        if (!S.audioBuf) {
          throw new Error('Gemini TTS audio generation failed. Check API quota or retry.');
        }
        if (abortSignal.aborted) throw new Error('Automation run cancelled');

        report({ stage: 'director', message: 'Directing scenes, character actions & lip-sync...' });
        await generate();
        if (!S.T) {
          throw new Error('Director animation timeline failed to compile.');
        }
        if (abortSignal.aborted) throw new Error('Automation run cancelled');

        report({ stage: 'seo', message: 'Crafting SEO Title, Description, Keywords & Hashtags...' });
        const baseMeta = {
          title: (S.plan && S.plan.title) || (S.scriptMeta && S.scriptMeta.title) || 'Daily Reel',
          caption: (S.scriptMeta && S.scriptMeta.caption) || '',
          hashtags: (S.scriptMeta && S.scriptMeta.hashtags) || [],
          script: scriptVal,
        };
        const seo = await enrichSeoMetadata(baseMeta, opts);
        if (abortSignal.aborted) throw new Error('Automation run cancelled');

        report({ stage: 'render', percent: 0, message: 'Rendering 1080x1920 vertical video @ 30fps...' });
        if (typeof stopPlay === 'function') stopPlay();
        const recorded = await recordCanvasWithAudio(
          document.getElementById('stage'),
          S.audioBuf,
          S.dur || 30,
          (t) => renderFrame(t),
          opts,
          report,
          abortSignal
        );

        const safeFile =
          (seo.title || 'reel').replace(/[\\/:*?"<>|]/g, '').trim().replace(/\s+/g, '_') +
          '.' +
          recorded.ext;

        return {
          blob: recorded.blob,
          mimeType: recorded.mimeType,
          ext: recorded.ext,
          durationSec: Math.round(S.dur || 0),
          filename: safeFile,
          script: scriptVal,
          title: seo.title,
          description: seo.description,
          keywords: seo.keywords,
          hashtags: seo.hashtags,
        };
      } finally {
        if (activeAbort === abortSignal) activeAbort = null;
      }
    },
  };
})();
