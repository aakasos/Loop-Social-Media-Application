/**
 * Loop – Social Media Application (server)
 * Profiles, posts, likes, comments, image/video uploads, #tags, @mentions,
 * follow, notifications and trending content. Uses only Node.js built-in modules.
 * Run:  node server.js   (PORT and DATA_DIR can be set with environment variables)
 */
const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const PORT = process.env.PORT || 3000;
const DATA = process.env.DATA_DIR || path.join(__dirname, "data");
const UPLOADS = path.join(DATA, "uploads");
const PUBLIC = path.join(__dirname, "public");
const MAX_BODY = 12 * 1024 * 1024, MAX_MEDIA = 8e6;
fs.mkdirSync(UPLOADS, { recursive: true });

/* ---------------- Storage (one JSON file + uploads folder) ---------------- */
let db = { users: {}, posts: [], sessions: {}, notes: [] };
try { db = { ...db, ...JSON.parse(fs.readFileSync(path.join(DATA, "db.json"))) }; } catch {}
let timer;
const flush = () => fs.writeFileSync(path.join(DATA, "db.json"), JSON.stringify(db));
const save = () => { clearTimeout(timer); timer = setTimeout(flush, 100); };
process.on("SIGINT", () => { flush(); process.exit(); });
process.on("SIGTERM", () => { flush(); process.exit(); });

const uid = () => crypto.randomBytes(4).toString("hex");
const fail = (status, error) => Object.assign(new Error(error), { status });
const hash = (pw, salt) => crypto.scryptSync(pw, salt, 32).toString("hex");

/* ---------------- Helpers ---------------- */
const followersOf = n => Object.values(db.users).filter(u => u.following.includes(n)).map(u => u.name);
const pub = u => ({ name: u.name, display: u.display, bio: u.bio, followers: followersOf(u.name).length, following: u.following.length });
const view = (p, me) => ({
  id: p.id, author: p.author, display: db.users[p.author]?.display || p.author, text: p.text, tags: p.tags, media: p.media, ts: p.ts,
  likeCount: p.likes.length, liked: p.likes.includes(me), comments: p.comments
});
const engagement = p => p.likes.length + p.comments.length;
function notify(to, from, type, postId) {
  if (to === from || !db.users[to]) return;
  db.notes.push({ id: uid(), to, from, type, postId, ts: Date.now(), read: false });
}

const EXT = { "image/png": "png", "image/jpeg": "jpg", "image/gif": "gif", "image/webp": "webp", "video/mp4": "mp4", "video/webm": "webm" };
function saveMedia(m) {
  if (!m) return null;
  const ext = EXT[m.mime];
  if (!ext) throw fail(400, "Only PNG, JPEG, GIF, WebP, MP4 or WebM files are allowed.");
  const buf = Buffer.from(String(m.data || ""), "base64");
  if (!buf.length || buf.length > MAX_MEDIA) throw fail(400, "Media must be 8 MB or smaller.");
  const file = uid() + uid() + "." + ext;
  fs.writeFileSync(path.join(UPLOADS, file), buf);
  return { url: "/uploads/" + file, type: m.mime.split("/")[0] };
}

/* ---------------- API routes ---------------- */
const routes = [];
const route = (method, pattern, auth, fn) => routes.push({ method, re: new RegExp("^" + pattern.replace(/:(\w+)/g, "(?<$1>[^/]+)") + "$"), auth, fn });

function startSession(u) {
  const token = crypto.randomBytes(24).toString("hex");
  db.sessions[token] = u.name; save();
  return { token, user: pub(u) };
}
route("POST", "/api/register", false, ({ body }) => {
  const name = String(body.username || "").trim().toLowerCase(), pw = String(body.password || "");
  if (!/^[a-z0-9_]{3,16}$/.test(name) || pw.length < 4) throw fail(400, "Username needs 3–16 letters, numbers or _. Password needs at least 4 characters.");
  if (db.users[name]) throw fail(409, "That username is taken. Choose another.");
  const salt = crypto.randomBytes(16).toString("hex");
  db.users[name] = { name, display: name, bio: "", salt, hash: hash(pw, salt), following: [], created: Date.now() };
  return startSession(db.users[name]);
});
route("POST", "/api/login", false, ({ body }) => {
  const u = db.users[String(body.username || "").trim().toLowerCase()];
  if (!u || !crypto.timingSafeEqual(Buffer.from(u.hash, "hex"), Buffer.from(hash(String(body.password || ""), u.salt), "hex")))
    throw fail(401, "Wrong username or password.");
  return startSession(u);
});
route("GET", "/api/me", true, ({ me }) => pub(db.users[me]));
route("PUT", "/api/profile", true, ({ me, body }) => {
  const u = db.users[me];
  u.display = String(body.display ?? u.display).trim().slice(0, 30) || u.name;
  u.bio = String(body.bio ?? u.bio).trim().slice(0, 160);
  save(); return pub(u);
});
route("GET", "/api/users", true, ({ me }) =>
  Object.values(db.users).filter(u => u.name !== me).map(u => ({ ...pub(u), isFollowing: db.users[me].following.includes(u.name) })));
route("GET", "/api/users/:name", true, ({ me, params }) => {
  const u = db.users[params.name]; if (!u) throw fail(404, "That user does not exist.");
  return { user: pub(u), isFollowing: db.users[me].following.includes(u.name), posts: db.posts.filter(p => p.author === u.name).sort((a, b) => b.ts - a.ts).map(p => view(p, me)) };
});
route("POST", "/api/follow/:name", true, ({ me, params }) => {
  const target = db.users[params.name], u = db.users[me];
  if (!target) throw fail(404, "That user does not exist.");
  if (target.name === me) throw fail(400, "You cannot follow yourself.");
  const i = u.following.indexOf(target.name);
  if (i >= 0) u.following.splice(i, 1); else { u.following.push(target.name); notify(target.name, me, "follow"); }
  save(); return { following: i < 0, followers: followersOf(target.name).length };
});

route("GET", "/api/feed", true, ({ me, query }) => {
  const mine = db.users[me];
  let list = db.posts;
  if (query.get("scope") === "following") list = list.filter(p => p.author === me || mine.following.includes(p.author));
  const tag = (query.get("tag") || "").toLowerCase().replace("#", "");
  if (tag) list = list.filter(p => p.tags.includes(tag));
  return list.slice().sort((a, b) => b.ts - a.ts).slice(0, 50).map(p => view(p, me));
});
route("POST", "/api/posts", true, ({ me, body }) => {
  const text = String(body.text || "").trim().slice(0, 500);
  if (!text && !body.media) throw fail(400, "Write something or attach a photo or video.");
  const post = {
    id: uid(), author: me, text, ts: Date.now(), likes: [], comments: [], media: saveMedia(body.media),
    tags: [...new Set([...text.matchAll(/#([a-z0-9_]{2,30})/gi)].map(m => m[1].toLowerCase()))]
  };
  [...new Set([...text.matchAll(/@([a-z0-9_]{3,16})/gi)].map(m => m[1].toLowerCase()))].forEach(n => notify(n, me, "mention", post.id));
  db.posts.push(post); save();
  return view(post, me);
});
const getPost = id => db.posts.find(p => p.id === id) || (() => { throw fail(404, "That post no longer exists."); })();
route("POST", "/api/posts/:id/like", true, ({ me, params }) => {
  const p = getPost(params.id), i = p.likes.indexOf(me);
  if (i >= 0) p.likes.splice(i, 1); else { p.likes.push(me); notify(p.author, me, "like", p.id); }
  save(); return view(p, me);
});
route("POST", "/api/posts/:id/comments", true, ({ me, params, body }) => {
  const p = getPost(params.id), text = String(body.text || "").trim().slice(0, 300);
  if (!text) throw fail(400, "Write a comment first.");
  p.comments.push({ id: uid(), author: me, text, ts: Date.now() });
  notify(p.author, me, "comment", p.id); save(); return view(p, me);
});
route("DELETE", "/api/posts/:id", true, ({ me, params }) => {
  const p = getPost(params.id);
  if (p.author !== me) throw fail(403, "You can only delete your own posts.");
  db.posts = db.posts.filter(x => x !== p);
  if (p.media) fs.rm(path.join(UPLOADS, path.basename(p.media.url)), () => {});
  save(); return { deleted: true };
});

route("GET", "/api/trending", true, ({ me }) => {
  const week = db.posts.filter(p => Date.now() - p.ts < 7 * 864e5), tags = {};
  week.forEach(p => p.tags.forEach(t => { tags[t] ||= { tag: t, posts: 0, score: 0 }; tags[t].posts++; tags[t].score += 1 + engagement(p); }));
  return {
    tags: Object.values(tags).sort((a, b) => b.score - a.score).slice(0, 6),
    posts: week.filter(p => engagement(p)).sort((a, b) => engagement(b) - engagement(a)).slice(0, 5).map(p => view(p, me))
  };
});
route("GET", "/api/notifications", true, ({ me }) => {
  const list = db.notes.filter(n => n.to === me).sort((a, b) => b.ts - a.ts).slice(0, 50);
  return { unread: list.filter(n => !n.read).length, notifications: list };
});
route("POST", "/api/notifications/read", true, ({ me }) => { db.notes.forEach(n => n.to === me && (n.read = true)); save(); return { ok: true }; });

/* ---------------- HTTP server ---------------- */
const MIME = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".jpg": "image/jpeg", ".gif": "image/gif", ".webp": "image/webp", ".mp4": "video/mp4", ".webm": "video/webm" };
function serveFile(res, base, rel) {
  const file = path.join(base, rel);
  if (!file.startsWith(base)) { res.writeHead(403); return res.end(); }
  fs.readFile(file, (e, d) => {
    if (e) { res.writeHead(404); return res.end("Not found"); }
    res.writeHead(200, { "Content-Type": MIME[path.extname(file)] || "application/octet-stream", "X-Content-Type-Options": "nosniff" });
    res.end(d);
  });
}
const reply = (res, status, obj) => { res.writeHead(status, { "Content-Type": "application/json" }); res.end(JSON.stringify(obj)); };

http.createServer((req, res) => {
  const url = new URL(req.url, "http://x");
  if (!url.pathname.startsWith("/api/")) {
    if (url.pathname.startsWith("/uploads/")) return serveFile(res, UPLOADS, decodeURIComponent(url.pathname.slice(9)));
    return serveFile(res, PUBLIC, url.pathname === "/" ? "index.html" : decodeURIComponent(url.pathname));
  }
  let size = 0; const chunks = [];
  req.on("data", c => { size += c.length; if (size > MAX_BODY) { reply(res, 413, { error: "Upload is too large." }); req.destroy(); } else chunks.push(c); });
  req.on("end", () => {
    try {
      const r = routes.find(x => x.method === req.method && x.re.test(url.pathname));
      if (!r) return reply(res, 404, { error: "Unknown request." });
      const me = db.sessions[(req.headers.authorization || "").replace("Bearer ", "")];
      if (r.auth && !me) return reply(res, 401, { error: "Please log in." });
      let body = {};
      if (chunks.length) try { body = JSON.parse(Buffer.concat(chunks)); } catch { return reply(res, 400, { error: "Invalid request." }); }
      reply(res, 200, r.fn({ me, body, params: url.pathname.match(r.re).groups || {}, query: url.searchParams }));
    } catch (e) { reply(res, e.status || 500, { error: e.status ? e.message : "Server error." }); }
  });
}).listen(PORT, () => console.log(`Loop is running on http://localhost:${PORT}`));
