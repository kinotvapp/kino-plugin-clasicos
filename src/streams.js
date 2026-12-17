// Picks the playable copies from Commons videoinfo derivatives. { p1080?, p480?, p360mov?, orig }, each { url, mime, width, height }.
const mimeOf = (t) => String(t || "").split(";")[0].trim();
const mk = (d) => ({ url: d.src || d.url, mime: mimeOf(d.type || d.mime), width: d.width || 0, height: d.height || 0 });
const key = (d) => String(d.transcodekey || "");

/** derivatives: the videoinfo `derivatives` array; the original (url + mime) is the entry without a transcodekey. */
export function pickStreams(derivatives) {
  const all = (derivatives || []).filter((d) => d && (d.src || d.url));
  const webm = (h) => all.find((d) => key(d).startsWith(`${h}p`) && /webm/.test(key(d) + mimeOf(d.type)) );
  const out = {};
  const a = webm(1080), b = webm(480), c = all.find((d) => key(d).startsWith("360p") && /\.(mov|mp4)$/.test(key(d)));
  if (a) out.p1080 = mk(a);
  if (b) out.p480 = mk(b);
  if (c) out.p360mov = mk(c);
  const o = all.find((d) => !key(d));
  if (o) out.orig = mk(o);
  return out;
}
