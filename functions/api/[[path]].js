// CloudApp API — Cloudflare Pages Functions + D1 (binding name: DB)
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
const err = (msg, status = 400) => json({ error: msg }, status);
const METHODS = ["bkash", "nagad", "rocket"];
const STATUSES = ["pending", "completed", "cancelled"];
const SESSION_DAYS = 30;

const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
const randHex = (n) => hex(crypto.getRandomValues(new Uint8Array(n)));
async function hashPassword(password, salt) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: new TextEncoder().encode(salt), iterations: 100000 }, key, 256);
  return hex(bits);
}
function safeEqual(a, b) { if (a.length !== b.length) return false; let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i); return r === 0; }

async function newSession(db, userId) {
  const token = randHex(32);
  await db.prepare("INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)").bind(token, userId, Date.now() + SESSION_DAYS * 864e5).run();
  return token;
}
async function currentUser(request, db) {
  const m = (request.headers.get("authorization") || "").match(/^Bearer ([a-f0-9]{64})$/);
  if (!m) return null;
  return db.prepare("SELECT u.id, u.email, u.role FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ? AND s.expires_at > ?").bind(m[1], Date.now()).first();
}
async function getSettings(db) {
  const row = await db.prepare("SELECT v FROM settings WHERE k = 'site'").first();
  return row ? JSON.parse(row.v) : {};
}
const pkgOut = (p) => ({ id: p.id, name: p.name, diamonds: p.diamonds, price: p.price, oldPrice: p.old_price, badge: p.badge, sort: p.sort, hot: !!p.hot, inStock: !!p.in_stock });
const orderOut = (o) => ({ id: o.id, userEmail: o.user_email, ffUid: o.ff_uid, playerName: o.player_name || "", packageId: o.package_id, packageName: o.package_name, price: o.price, method: o.method, senderNumber: o.sender_number, trxId: o.trx_id, status: o.status, createdAt: o.created_at });
async function body(request) { try { return await request.json(); } catch { return {}; } }
const str = (v, max) => String(v ?? "").trim().slice(0, max);

// ---------- Free Fire UID → player name (unofficial public lookup service) ----------
const UID_API = "https://auraffxserverinfocheckerapi.onrender.com/api/player?uid=";
async function uidCheck(uid) {
  const cache = caches.default;
  const key = new Request("https://uid-cache.local/v2/" + uid);
  const hit = await cache.match(key);
  if (hit) return hit;
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 25000);
  let res, data = {};
  try {
    res = await fetch(UID_API + uid, { headers: { accept: "application/json" }, signal: ctrl.signal });
    try { data = await res.json(); } catch {}
  } catch {
    return err("এখন নাম যাচাই করা যাচ্ছে না, একটু পরে আবার চেষ্টা করুন", 503);
  } finally { clearTimeout(t); }
  const p = data && typeof data.player === "object" && data.player ? data.player : data;
  const name = p && (p.name || p.nickname);
  let out;
  if (res.ok && name) {
    const eq = p.equipment || {};
    const avatarId = Number(eq.avatar_id || p.equipped_avatar_id || p.avatar_id || p.head_pic) || null;
    out = json({ found: true, uid, name: String(name).normalize("NFC"), level: p.level ?? null, region: p.region ?? null, regionName: p.region_name ?? null, avatarId });
  } else if (res.status === 400 || res.status === 404 || (p && p.success === false && /not found|invalid/i.test(String(p.error || "")))) {
    out = json({ found: false, uid, error: "এই UID দিয়ে কোনো player পাওয়া যায়নি" });
  } else {
    return err("এখন নাম যাচাই করা যাচ্ছে না, একটু পরে আবার চেষ্টা করুন", 503);
  }
  const cached = new Response(out.body, out);
  cached.headers.set("cache-control", "public, max-age=" + (out.status === 200 && name ? 3600 : 300));
  await cache.put(key, cached.clone());
  return cached;
}

export async function onRequest({ request, env, params }) {
  const db = env.DB;
  if (!db) return err("Database (DB binding) সেট করা নেই", 500);
  const path = (params.path || []).join("/");
  const method = request.method;
  try {
    // ---------- auth ----------
    if (path === "signup") return err("নতুন account খোলা বন্ধ — কাস্টমারদের login লাগে না", 403);
    if (path === "login" && method === "POST") {
      const b = await body(request);
      const email = str(b.email, 200).toLowerCase(), password = String(b.password || "");
      const u = await db.prepare("SELECT * FROM users WHERE email = ?").bind(email).first();
      if (!u || !safeEqual(await hashPassword(password, u.salt), u.pass_hash)) return err("Email বা password ভুল", 401);
      if (u.role !== "admin") return err("এই account এর admin access নেই", 403);
      await db.prepare("DELETE FROM sessions WHERE expires_at < ?").bind(Date.now()).run();
      return json({ token: await newSession(db, u.id), user: { email: u.email, role: u.role } });
    }
    if (path === "public" && method === "GET") {
      const [settings, pk] = await Promise.all([getSettings(db), db.prepare("SELECT * FROM packages ORDER BY sort, id").all()]);
      return json({ settings, packages: pk.results.map(pkgOut) });
    }

    if (path === "uid-check" && method === "GET") {
      const uid = new URL(request.url).searchParams.get("uid") || "";
      if (!/^\d{8,15}$/.test(uid)) return err("সঠিক UID দিন (৮-১৫ সংখ্যা)");
      return await uidCheck(uid);
    }

    // ---------- guest orders (কাস্টমারদের login লাগে না; ডিভাইসের guest key দিয়ে চেনা হয়) ----------
    const guestKey = (request.headers.get("x-guest-key") || "").toLowerCase();
    const validGuest = /^[a-f0-9]{32}$/.test(guestKey);
    if (path === "my-orders" && method === "GET") {
      const uid = new URL(request.url).searchParams.get("uid") || "";
      if (!validGuest && !/^\d{8,15}$/.test(uid)) return json({ orders: [] });
      const r = await db.prepare("SELECT * FROM orders WHERE (guest_key = ? AND guest_key != '') OR ff_uid = ? ORDER BY created_at DESC LIMIT 100").bind(validGuest ? guestKey : "-", /^\d{8,15}$/.test(uid) ? uid : "-").all();
      const mask = (v, keep) => { v = String(v || ""); return v.length > keep ? "•".repeat(Math.max(0, v.length - keep)) + v.slice(-keep) : v; };
      return json({ orders: r.results.map((o) => { const out = orderOut(o); delete out.userEmail; if (!(validGuest && o.guest_key === guestKey)) { out.senderNumber = mask(out.senderNumber, 3); out.trxId = mask(out.trxId, 3); } return out; }) });
    }
    if (path === "orders" && method === "POST" && !(request.headers.get("authorization") || "")) {
      if (!validGuest) return err("পেজটি রিফ্রেশ করে আবার চেষ্টা করুন");
      const s = await getSettings(db);
      if (s.maintenance) return err("সাইট এখন maintenance এ আছে");
      const b = await body(request);
      const ffUid = str(b.ffUid, 20), sender = str(b.senderNumber, 20), trx = str(b.trxId, 40).toUpperCase(), m = str(b.method, 10);
      const playerName = String(b.playerName ?? "").normalize("NFC").slice(0, 80);
      if (!/^\d{8,15}$/.test(ffUid)) return err("সঠিক Free Fire UID দিন");
      if (!/^01\d{9}$/.test(sender)) return err("১১ সংখ্যার sender নম্বর দিন");
      if (!/^[A-Z0-9]{6,40}$/.test(trx)) return err("সঠিক TrxID দিন");
      const pm = (s.payment || {})[m];
      if (!METHODS.includes(m) || !pm || pm.enabled === false || !pm.number) return err("এই payment method এখন চালু নেই");
      const p = await db.prepare("SELECT * FROM packages WHERE id = ?").bind(Number(b.packageId)).first();
      if (!p) return err("প্যাকেজ পাওয়া যায়নি");
      if (!p.in_stock) return err("এই প্যাকেজের stock শেষ");
      if (await db.prepare("SELECT id FROM orders WHERE trx_id = ? AND method = ?").bind(trx, m).first()) return err("এই TrxID দিয়ে আগেই অর্ডার করা হয়েছে");
      const recent = (await db.prepare("SELECT COUNT(*) AS c FROM orders WHERE guest_key = ? AND status = 'pending' AND created_at > ?").bind(guestKey, Date.now() - 36e5).first()).c;
      if (recent >= 10) return err("অনেকগুলো অর্ডার pending আছে, একটু পরে চেষ্টা করুন", 429);
      await db.prepare("INSERT INTO orders (user_id, user_email, ff_uid, player_name, guest_key, package_id, package_name, price, method, sender_number, trx_id, status, created_at) VALUES (0, '', ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)")
        .bind(ffUid, playerName, guestKey, p.id, p.name, p.price, m, sender, trx, Date.now()).run();
      return json({ ok: true });
    }

    const user = await currentUser(request, db);
    if (!user) return err("আবার login করুন", 401);
    const isAdmin = user.role === "admin";

    if (path === "logout" && method === "POST") {
      await db.prepare("DELETE FROM sessions WHERE token = ?").bind(request.headers.get("authorization").slice(7)).run();
      return json({ ok: true });
    }
    if (path === "me" && method === "GET") return json({ user: { email: user.email, role: user.role } });

    // ---------- orders ----------
    if (path === "orders" && method === "GET") {
      const r = await db.prepare("SELECT * FROM orders WHERE user_id = ? ORDER BY created_at DESC LIMIT 200").bind(user.id).all();
      return json({ orders: r.results.map(orderOut) });
    }
    if (path === "orders" && method === "POST") {
      const s = await getSettings(db);
      if (s.maintenance && !isAdmin) return err("সাইট এখন maintenance এ আছে");
      const b = await body(request);
      const ffUid = str(b.ffUid, 20), sender = str(b.senderNumber, 20), trx = str(b.trxId, 40).toUpperCase(), m = str(b.method, 10);
      if (!/^\d{6,15}$/.test(ffUid)) return err("সঠিক Free Fire UID দিন");
      if (!/^\d{11}$/.test(sender)) return err("১১ সংখ্যার sender নম্বর দিন");
      if (trx.length < 6) return err("সঠিক TrxID দিন");
      const pm = (s.payment || {})[m];
      if (!METHODS.includes(m) || !pm || pm.enabled === false || !pm.number) return err("এই payment method এখন চালু নেই");
      const p = await db.prepare("SELECT * FROM packages WHERE id = ?").bind(Number(b.packageId)).first();
      if (!p) return err("প্যাকেজ পাওয়া যায়নি");
      if (!p.in_stock) return err("এই প্যাকেজের stock শেষ");
      if (await db.prepare("SELECT id FROM orders WHERE trx_id = ? AND method = ?").bind(trx, m).first()) return err("এই TrxID দিয়ে আগেই অর্ডার করা হয়েছে");
      await db.prepare("INSERT INTO orders (user_id, user_email, ff_uid, package_id, package_name, price, method, sender_number, trx_id, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)")
        .bind(user.id, user.email, ffUid, p.id, p.name, p.price, m, sender, trx, Date.now()).run();
      return json({ ok: true });
    }

    // ---------- admin ----------
    if (path.startsWith("admin/")) {
      if (!isAdmin) return err("শুধু admin এর জন্য", 403);
      const parts = path.split("/");
      if (parts[1] === "orders" && method === "GET" && parts.length === 2) {
        const r = await db.prepare("SELECT * FROM orders ORDER BY created_at DESC LIMIT 500").all();
        return json({ orders: r.results.map(orderOut) });
      }
      if (parts[1] === "orders" && parts[2] && method === "PATCH") {
        const st = str((await body(request)).status, 20);
        if (!STATUSES.includes(st)) return err("ভুল status");
        await db.prepare("UPDATE orders SET status = ? WHERE id = ?").bind(st, Number(parts[2])).run();
        return json({ ok: true });
      }
      if (parts[1] === "packages") {
        if (method === "DELETE" && parts[2]) {
          await db.prepare("DELETE FROM packages WHERE id = ?").bind(Number(parts[2])).run();
          return json({ ok: true });
        }
        if (method === "POST" || method === "PUT") {
          const b = await body(request);
          const name = str(b.name, 100), price = Number(b.price);
          if (!name || !isFinite(price) || price < 0) return err("নাম আর দাম দিতে হবে");
          const vals = [name, parseInt(b.diamonds) || 0, price, Number(b.oldPrice) || 0, str(b.badge, 30), parseInt(b.sort) || 0, b.hot ? 1 : 0, b.inStock === false ? 0 : 1];
          if (method === "POST") await db.prepare("INSERT INTO packages (name, diamonds, price, old_price, badge, sort, hot, in_stock) VALUES (?, ?, ?, ?, ?, ?, ?, ?)").bind(...vals).run();
          else await db.prepare("UPDATE packages SET name=?, diamonds=?, price=?, old_price=?, badge=?, sort=?, hot=?, in_stock=? WHERE id = ?").bind(...vals, Number(parts[2])).run();
          return json({ ok: true });
        }
      }
      if (parts[1] === "settings" && method === "PUT") {
        const b = await body(request);
        const payment = {};
        METHODS.forEach((k) => { const m = (b.payment || {})[k] || {}; payment[k] = { enabled: m.enabled !== false, number: str(m.number, 20), instructions: str(m.instructions, 1000) }; });
        const n = b.notice || {};
        const s = {
          maintenance: !!b.maintenance, maintenanceMessage: str(b.maintenanceMessage, 1000),
          notice: { enabled: !!n.enabled, title: str(n.title, 100), message: str(n.message, 2000) },
          banners: (Array.isArray(b.banners) ? b.banners : []).map((u) => str(u, 500)).filter((u) => /^https?:\/\//.test(u)).slice(0, 10),
          payment
        };
        await db.prepare("INSERT INTO settings (k, v) VALUES ('site', ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v").bind(JSON.stringify(s)).run();
        return json({ ok: true });
      }
    }
    return err("Not found", 404);
  } catch (e) {
    return err("Server error: " + (e && e.message), 500);
  }
}
