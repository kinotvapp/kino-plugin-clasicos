// Pure ES module (no Node APIs): also runs inside Kino's plugin sandbox.
const KEYS = { '1080p.vp9.webm': 'p1080', '480p.vp9.webm': 'p480', '360p.mpeg4.mov': 'p360mov' };

const toStream = (d) => ({ url: d.src || d.url, mime: d.type || d.mime || '', width: d.width || 0, height: d.height || 0 });

// derivatives: videoinfo `derivatives` array; orig: { url, mime, width, height } of the original file.
export function pickStreams(derivatives, orig) {
  const out = { orig: orig ? toStream(orig) : undefined };
  for (const d of derivatives || []) {
    const k = KEYS[d.transcodekey];
    if (k && (d.src || d.url)) out[k] = toStream(d);
  }
  return out;
}

// Fallback order used by resolve: 1080p -> 480p -> 360p mov -> original webm.
export function streamOrder(s) {
  return [s.p1080, s.p480, s.p360mov, s.orig && /webm|ogg/.test(s.orig.mime) ? s.orig : undefined].filter((x) => x && x.url);
}

export const isPlayable = (s) => streamOrder(s).length > 0;

// Commons lists the audio codec in the derivative type; a lone "vp9" means no sound track.
export const hasAudio = (derivatives) => (derivatives || []).some((d) => /opus|vorbis|mp4a|aac/.test(d.type || ''));
