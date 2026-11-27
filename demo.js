/**
 * Automated demo: starts the server and exercises every feature through the HTTP API.
 * Run: npm test   (Node 18+). Writes the transcript to output/sample_output.txt
 */
const { spawn } = require("child_process");
const fs = require("fs"), os = require("os"), path = require("path");
const PORT = 3056, BASE = `http://localhost:${PORT}`, DATA = fs.mkdtempSync(path.join(os.tmpdir(), "loop-"));
const lines = []; let failed = 0;
const log = s => { console.log(s); lines.push(s); };
const check = (ok, text) => { log((ok ? "[PASS] " : "[FAIL] ") + text); if (!ok) failed++; };
const PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

async function call(token, method, url, body) {
  const r = await fetch(BASE + url, { method, headers: { "Content-Type": "application/json", ...(token ? { Authorization: "Bearer " + token } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, data: await r.json().catch(() => ({})) };
}

(async () => {
  const server = spawn("node", [path.join(__dirname, "..", "server.js")], { env: { ...process.env, PORT, DATA_DIR: DATA } });
  await new Promise(r => server.stdout.once("data", r));
  log("=== Loop Social Media App – automated demo ===\n");

  log("--- 1. Accounts and profiles ---");
  const tok = {};
  for (const n of ["alice", "bob", "carol"]) { const r = await call(null, "POST", "/api/register", { username: n, password: "pass1234" }); tok[n] = r.data.token; log(`${n} registered (status ${r.status})`); }
  log("Duplicate username -> " + (await call(null, "POST", "/api/register", { username: "alice", password: "pass1234" })).data.error);
  log("Wrong password    -> " + (await call(null, "POST", "/api/login", { username: "alice", password: "nope" })).data.error);
  check((await call(null, "GET", "/api/feed")).status === 401, "requests without login are rejected (401)");
  const prof = (await call(tok.alice, "PUT", "/api/profile", { display: "Alice Johnson", bio: "Photographer and coffee lover" })).data;
  log(`Profile updated: ${prof.display} – "${prof.bio}"`);

  log("\n--- 2. Posts, image/video upload and tags ---");
  const p1 = (await call(tok.alice, "POST", "/api/posts", { text: "Sunset at the beach #photography #sunset", media: { mime: "image/png", data: PNG } })).data;
  log(`alice posted an image: tags = [${p1.tags}], media = ${p1.media.type} (${p1.media.url})`);
  const img = await fetch(BASE + p1.media.url);
  check(img.status === 200 && img.headers.get("content-type") === "image/png", "uploaded image is served back correctly");
  const p2 = (await call(tok.bob, "POST", "/api/posts", { text: "Trying out my new camera #photography @alice", media: { mime: "video/mp4", data: Buffer.from("fake-mp4-bytes").toString("base64") } })).data;
  log(`bob posted a video: tags = [${p2.tags}], media = ${p2.media.type}`);
  await call(tok.carol, "POST", "/api/posts", { text: "Best coffee in town #coffee" });
  const badFile = await call(tok.bob, "POST", "/api/posts", { text: "x", media: { mime: "application/x-msdownload", data: "AAAA" } });
  log("Disallowed file type -> " + badFile.data.error);

  log("\n--- 3. Follow, like and comment ---");
  const f = (await call(tok.bob, "POST", "/api/follow/alice")).data;
  log(`bob followed alice (alice now has ${f.followers} follower)`);
  await call(tok.carol, "POST", "/api/follow/alice");
  const l = (await call(tok.bob, "POST", `/api/posts/${p1.id}/like`)).data;
  log(`bob liked alice's post -> ${l.likeCount} like`);
  await call(tok.carol, "POST", `/api/posts/${p1.id}/like`);
  const c = (await call(tok.bob, "POST", `/api/posts/${p1.id}/comments`, { text: "Beautiful colours!" })).data;
  log(`bob commented: "${c.comments[0].text}" -> ${c.comments.length} comment`);
  const unlike = (await call(tok.carol, "POST", `/api/posts/${p1.id}/like`)).data;
  check(unlike.likeCount === 1, "liking twice removes the like (toggle)");
  await call(tok.carol, "POST", `/api/posts/${p1.id}/like`);
  const following = (await call(tok.bob, "GET", "/api/feed?scope=following")).data;
  check(following.length === 2 && following.every(p => ["alice", "bob"].includes(p.author)), "'Following' feed shows only followed users and own posts");

  log("\n--- 4. Notifications ---");
  const n = (await call(tok.alice, "GET", "/api/notifications")).data;
  log(`alice has ${n.unread} unread notifications:`);
  n.notifications.slice().reverse().forEach(x => log(`   ${x.from} ${{ like: "liked your post", comment: "commented on your post", follow: "followed you", mention: "mentioned you" }[x.type]}`));
  await call(tok.alice, "POST", "/api/notifications/read");
  check((await call(tok.alice, "GET", "/api/notifications")).data.unread === 0, "notifications can be marked as read");

  log("\n--- 5. Trending content and tag search ---");
  const t = (await call(tok.alice, "GET", "/api/trending")).data;
  t.tags.forEach((x, i) => log(`   ${i + 1}. #${x.tag}  (${x.posts} post${x.posts > 1 ? "s" : ""}, score ${x.score})`));
  log(`Most engaging post: "${t.posts[0].text}" (${t.posts[0].likeCount} likes, ${t.posts[0].comments.length} comment)`);
  const tagged = (await call(tok.carol, "GET", "/api/feed?tag=photography")).data;
  check(tagged.length === 2, "tag filter #photography returns 2 posts");

  log("\n--- 6. Profile page and permissions ---");
  const prf = (await call(tok.carol, "GET", "/api/users/alice")).data;
  log(`alice: ${prf.user.followers} followers, ${prf.user.following} following, ${prf.posts.length} post, carol follows her: ${prf.isFollowing}`);
  check((await call(tok.bob, "DELETE", `/api/posts/${p1.id}`)).status === 403, "users cannot delete other people's posts (403)");
  check((await call(tok.alice, "DELETE", `/api/posts/${p1.id}`)).data.deleted, "authors can delete their own posts");

  log(`\nResult: ${failed ? failed + " check(s) failed" : "all checks passed"}`);
  fs.mkdirSync(path.join(__dirname, "..", "output"), { recursive: true });
  fs.writeFileSync(path.join(__dirname, "..", "output", "sample_output.txt"), lines.join("\n") + "\n");
  server.kill("SIGTERM"); process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
