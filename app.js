(function () {
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const money = (n) => "৳" + (Number(n) % 1 === 0 ? Number(n) : Number(n).toFixed(2));
  const fmtDate = (ms) => (ms ? new Date(ms).toLocaleString("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "");
  const METHODS = [["bkash", "bKash"], ["nagad", "Nagad"], ["rocket", "Rocket"]];
  const STATUS_BN = { pending: "Pending", completed: "Completed", cancelled: "Cancelled" };

  let toastTimer;
  function toast(msg) {
    const t = $("toast"); t.textContent = msg; t.classList.remove("hidden");
    clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.add("hidden"), 2500);
  }
  function copy(text) { navigator.clipboard.writeText(text).then(() => toast("কপি হয়েছে: " + text)); }
  function open(id) { $(id).classList.remove("hidden"); }
  function close(id) { $(id).classList.add("hidden"); }
  document.querySelectorAll(".modal").forEach((m) => {
    m.addEventListener("click", (e) => { if (e.target === m || e.target.hasAttribute("data-close")) m.classList.add("hidden"); });
  });

  let adminStarted = false;
  // ---------- API (Cloudflare Pages Functions + D1) ----------
  let token = localStorage.getItem("ca_token") || "";
  async function api(path, opts = {}) {
    const res = await fetch("/api/" + path, {
      method: opts.method || "GET",
      headers: Object.assign({ "content-type": "application/json" }, token ? { authorization: "Bearer " + token } : {}),
      body: opts.body ? JSON.stringify(opts.body) : undefined
    });
    let data = {}; try { data = await res.json(); } catch (e) {}
    if (res.status === 401 && token && path !== "login") { setSession(null, null); }
    if (!res.ok) throw new Error(data.error || "সমস্যা হয়েছে (" + res.status + ")");
    return data;
  }

  // ---------- state ----------
  let user = null, isAdmin = false, settings = {}, packages = [], timers = [];
  let myOrders = [], allOrders = [], lastNotice = null, slideIdx = 0, slideTimer = null;
  const every = (fn, ms) => { fn(); timers.push(setInterval(fn, ms)); };

  // ---------- routing ----------
  const views = { home: "viewHome", orders: "viewOrders", admin: "viewAdmin" };
  function route() {
    document.querySelectorAll(".view").forEach((v) => v.classList.add("hidden"));
    if (!user) { $("viewLogin").classList.remove("hidden"); $("nav").classList.add("hidden"); return; }
    $("nav").classList.remove("hidden");
    let r = (location.hash || "#home").slice(1);
    if (!views[r] || (r === "admin" && !isAdmin)) r = "home";
    $(views[r]).classList.remove("hidden");
    document.querySelectorAll("nav a").forEach((a) => a.classList.toggle("active", a.getAttribute("href") === "#" + r));
  }
  window.addEventListener("hashchange", route);

  // ---------- auth ----------
  function readCreds() {
    const e = $("email").value.trim(), p = $("password").value;
    if (!e || p.length < 6) { $("authMsg").textContent = "সঠিক email আর কমপক্ষে ৬ অক্ষরের password দিন।"; return null; }
    $("authMsg").textContent = ""; return { email: e, password: p };
  }
  function doAuth(path) {
    const c = readCreds(); if (!c) return;
    api(path, { method: "POST", body: c }).then((d) => setSession(d.token, d.user)).catch((err) => ($("authMsg").textContent = err.message));
  }
  $("btnLogin").onclick = () => doAuth("login");
  $("btnSignup").onclick = () => doAuth("signup");
  $("password").addEventListener("keydown", (e) => { if (e.key === "Enter") doAuth("login"); });
  $("btnLogout").onclick = () => { api("logout", { method: "POST" }).catch(() => {}); setSession(null, null); };

  function setSession(t, u) {
    timers.forEach(clearInterval); timers = [];
    token = t || ""; if (t) localStorage.setItem("ca_token", t); else localStorage.removeItem("ca_token");
    user = u; isAdmin = !!u && u.role === "admin"; lastNotice = null; adminStarted = false;
    $("navAdmin").classList.toggle("hidden", !isAdmin);
    $("maintenance").classList.add("hidden");
    if (u) start();
    route();
  }

  function loadPublic() {
    return api("public").then((d) => {
      settings = d.settings || {}; 
      const pj = JSON.stringify(d.packages);
      if (pj !== JSON.stringify(packages)) { packages = d.packages; renderPackages(); renderAdminPackages(); }
      applyMaintenance(); renderBanners(); showNotice(); refreshCheckoutMethods();
    }).catch((e) => toast(e.message));
  }
  function loadMyOrders() {
    return api("orders").then((d) => { myOrders = d.orders; renderMyOrders(); }).catch(() => {});
  }
  function start() {
    every(loadPublic, 15000);
    every(loadMyOrders, 15000);
    if (isAdmin) startAdmin();
  }
  // ---------- settings-driven UI ----------
  function applyMaintenance() {
    const m = !!settings.maintenance && !isAdmin;
    $("maintenance").classList.toggle("hidden", !m);
    $("maintMsg").textContent = settings.maintenanceMessage || "সাইট এখন maintenance এ আছে। একটু পরে আবার চেষ্টা করুন।";
  }
  let lastBanners = null;
  function renderBanners() {
    const list = (settings.banners ? Object.values(settings.banners) : []).filter(Boolean);
    if (JSON.stringify(list) === lastBanners) return; lastBanners = JSON.stringify(list);
    $("slider").classList.toggle("hidden", list.length === 0);
    $("slides").innerHTML = list.map((u) => `<img src="${esc(u)}" alt="" loading="lazy" />`).join("");
    $("dots").innerHTML = list.map((_, i) => `<span data-i="${i}"></span>`).join("");
    slideIdx = 0; goSlide(0);
    clearInterval(slideTimer);
    if (list.length > 1) slideTimer = setInterval(() => goSlide(slideIdx + 1), 3500);
  }
  function goSlide(i) {
    const n = $("slides").children.length; if (!n) return;
    slideIdx = (i + n) % n;
    $("slides").style.transform = `translateX(-${slideIdx * 100}%)`;
    [...$("dots").children].forEach((d, k) => d.classList.toggle("on", k === slideIdx));
  }
  $("dots").onclick = (e) => { if (e.target.dataset.i) goSlide(+e.target.dataset.i); };
  function showNotice() {
    const n = settings.notice || {};
    if (n.enabled && n.message && n.message !== lastNotice && !(settings.maintenance && !isAdmin)) {
      lastNotice = n.message;
      $("noticeTitle").textContent = n.title || "Notice";
      $("noticeMsg").textContent = n.message;
      open("noticeModal");
    }
  }

  // ---------- packages ----------
  const pkgImg = (p) => { const d = Number(p.diamonds) || 0; return d <= 0 ? "img/m.webp" : d <= 50 ? "img/d1.webp" : d <= 300 ? "img/d2.webp" : "img/d3.webp"; };
  const findPkg = (id) => packages.find((x) => String(x.id) === String(id));
  function pkgCard(p) {
    const old = Number(p.oldPrice) > Number(p.price) ? Number(p.oldPrice) : 0;
    const off = old ? Math.round(((old - p.price) / old) * 100) : 0;
    const badge = p.badge || (p.hot ? "🔥 HOT" : off ? "-" + off + "%" : "");
    const isDia = Number(p.diamonds) > 0;
    const out = p.inStock === false;
    return `<div class="pkg ${out ? "out" : ""} ${p.hot ? "hot" : ""}" data-id="${esc(p.id)}" role="button" tabindex="0">
      ${badge ? `<span class="badge ${p.badge ? "flash" : ""}">${esc(badge)}</span>` : ""}
      <div class="pkg-img"><img src="${pkgImg(p)}" alt="" loading="lazy" /></div>
      <div class="pkg-title">${isDia ? `<span class="dia-n">${esc(p.diamonds)}</span> <span class="dia-l">Diamonds</span>` : esc(p.name)}</div>
      <div class="price">${money(p.price)}${old ? `<span class="old">${money(old)}</span>` : ""}</div>
      <span class="buy">${out ? "Stock শেষ" : "এখনই কিনুন →"}</span>
    </div>`;
  }
  function renderPackages() {
    $("pkgEmpty").textContent = "এই মুহূর্তে কোনো প্যাকেজ নেই।";
    $("pkgEmpty").classList.toggle("hidden", packages.length > 0);
    $("pkgGrid").innerHTML = packages.map(pkgCard).join("");
  }

  // ---------- UID → player name ----------
  const validUid = (u) => /^\d{8,15}$/.test(u);
  // Free Fire নামে থাকা অদৃশ্য "ㅤ" (Hangul filler) অনেক ফন্টে বাক্স হয়ে দেখায় — সেগুলো স্পেস বানিয়ে দিই
  const cleanName = (n) => String(n || "").replace(/[\u3164\u115F\u1160\uFFA0\u2800\u200B-\u200D\uFEFF]/g, "\u00A0").normalize("NFC");
  const uidCache = {};
  let checkedUid = null, checkedName = null;
  function showPlayer(el, state, html) { el.className = "player-msg " + state; el.innerHTML = html; }
  async function checkUid(u, el, btn) {
    if (!validUid(u)) { showPlayer(el, "bad", "সঠিক UID দিন (৮-১৫ সংখ্যা)।"); return null; }
    if (uidCache[u]) { renderPlayer(uidCache[u], el); return uidCache[u]; }
    const old = btn.textContent; btn.disabled = true; btn.textContent = "...";
    showPlayer(el, "wait", `<span class="spin"></span> যাচাই হচ্ছে... (প্রথমবার ২০-৩০ সেকেন্ড লাগতে পারে)`);
    try {
      const r = await api("uid-check?uid=" + encodeURIComponent(u));
      if (r.found) uidCache[u] = r;
      renderPlayer(r, el); return r.found ? r : null;
    } catch (e) { showPlayer(el, "warn", "⚠️ " + esc(e.message)); return null; }
    finally { btn.disabled = false; btn.textContent = old; }
  }
  function renderPlayer(r, el) {
    if (r.found) {
      checkedUid = r.uid; checkedName = cleanName(r.name);
      const meta = [r.level ? "Level " + r.level : "", r.regionName || r.region || ""].filter(Boolean).map(esc).join(" · ");
      showPlayer(el, "ok", `<span class="pav">✓</span><div><div class="pname" dir="auto">${esc(checkedName)}</div><div class="pmeta">${meta}</div></div>`);
    } else {
      showPlayer(el, "bad", "❌ " + esc(r.error || "এই UID দিয়ে কোনো player পাওয়া যায়নি"));
    }
  }
  $("ffUid").oninput = () => { $("ffUid").value = $("ffUid").value.replace(/\D/g, ""); if ($("ffUid").value !== checkedUid) showPlayer($("playerMsg"), "", ""); };
  $("btnCheck").onclick = () => checkUid($("ffUid").value.trim(), $("playerMsg"), $("btnCheck"));
  $("ffUid").onkeydown = (e) => { if (e.key === "Enter") $("btnCheck").click(); };

  function pickPkg(card) {
    const p = findPkg(card.dataset.id); if (!p) return;
    if (p.inStock === false) { toast("এই প্যাকেজের stock শেষ"); return; }
    openCheckout(p);
  }
  $("pkgGrid").onclick = (e) => { const c = e.target.closest(".pkg"); if (c) pickPkg(c); };
  $("pkgGrid").onkeydown = (e) => { const c = e.target.closest(".pkg"); if (c && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); pickPkg(c); } };

  // ---------- checkout ----------
  let co = null;
  const PAY_STEPS = {
    bkash: ["bKash অ্যাপ খুলুন (অথবা *247# ডায়াল করুন)", "<b>Send Money</b> অপশনে যান"],
    nagad: ["Nagad অ্যাপ খুলুন (অথবা *167# ডায়াল করুন)", "<b>Send Money</b> অপশনে যান"],
    rocket: ["Rocket অ্যাপ খুলুন (অথবা *322# ডায়াল করুন)", "<b>Send Money</b> অপশনে যান"]
  };
  function openCheckout(p) {
    co = { pkg: p, method: null };
    const old = Number(p.oldPrice) > Number(p.price) ? Number(p.oldPrice) : 0;
    $("coSummary").innerHTML = `<img src="${pkgImg(p)}" alt="" />
      <div><div class="co-name">${esc(p.name)}</div>
      <div class="price">${money(p.price)}${old ? `<span class="old">${money(old)}</span>` : ""}</div></div>`;
    const u = $("ffUid").value.trim();
    $("coUid").value = u;
    if (u && checkedUid === u && uidCache[u]) renderPlayer(uidCache[u], $("coPlayer"));
    else showPlayer($("coPlayer"), "", u ? "" : "UID লিখে যাচাই করুন, যাতে ভুল account এ ডায়মন্ড না যায়।");
    $("coSender").value = ""; $("coTrx").value = "";
    refreshCheckoutMethods(); open("checkoutModal");
    if (u && !uidCache[u] && validUid(u)) checkUid(u, $("coPlayer"), $("coCheck"));
  }
  $("coUid").oninput = () => { $("coUid").value = $("coUid").value.replace(/\D/g, ""); showPlayer($("coPlayer"), "", ""); };
  $("coCheck").onclick = () => { const u = $("coUid").value.trim(); $("ffUid").value = u; checkUid(u, $("coPlayer"), $("coCheck")).then(() => { if (uidCache[u]) renderPlayer(uidCache[u], $("playerMsg")); }); };
  $("coUid").onkeydown = (e) => { if (e.key === "Enter") $("coCheck").click(); };
  function refreshCheckoutMethods() {
    if (!co) return;
    const pay = settings.payment || {};
    $("coMethods").innerHTML = METHODS.map(([k, label]) => {
      const m = pay[k] || {}; if (m.enabled === false) { if (co.method === k) co.method = null; return ""; }
      return `<button data-m="${k}" class="pm pm-${k} ${co.method === k ? "on" : ""}">${label}</button>`;
    }).join("") || `<p class="muted">এখন কোনো পেমেন্ট মেথড চালু নেই।</p>`;
    const m = co.method && pay[co.method];
    $("coPay").classList.toggle("hidden", !m);
    $("coConfirm").classList.toggle("hidden", !(m && m.number));
    if (!m) return;
    const label = (METHODS.find((x) => x[0] === co.method) || [, co.method])[1];
    if (!m.number) {
      $("coPayBox").innerHTML = `<p class="warn-text">⚠️ ${esc(label)} নম্বর এখনো সেট করা হয়নি। অন্য মেথড বাছুন অথবা কিছুক্ষণ পর চেষ্টা করুন।</p>`;
      return;
    }
    const steps = (PAY_STEPS[co.method] || []).concat([
      `এই নম্বরে পাঠান: <span class="copyline"><b>${esc(m.number)}</b><button class="mini" data-copy="${esc(m.number)}">Copy</button></span>`,
      `টাকার পরিমাণ: <span class="copyline"><b>${money(co.pkg.price)}</b><button class="mini" data-copy="${esc(co.pkg.price)}">Copy</button></span>`,
      "PIN দিয়ে Confirm করুন",
      "SMS থেকে <b>TrxID</b> কপি করে নিচে দিন"
    ]);
    $("coPayBox").innerHTML = `<div class="pay-hd pm-${co.method}">${esc(label)} — Send Money</div>
      <ol class="pay-steps">${steps.map((x) => `<li>${x}</li>`).join("")}</ol>
      ${m.instructions ? `<p class="muted small pre">${esc(m.instructions)}</p>` : ""}`;
  }
  $("coMethods").onclick = (e) => { const b = e.target.closest("button"); if (b) { co.method = b.dataset.m; refreshCheckoutMethods(); } };
  $("coPayBox").onclick = (e) => { const b = e.target.closest("[data-copy]"); if (b) copy(b.dataset.copy); };
  $("coSender").oninput = () => { $("coSender").value = $("coSender").value.replace(/\D/g, ""); };
  $("btnSubmitOrder").onclick = () => {
    const uid = $("coUid").value.trim();
    if (!validUid(uid)) { toast("সঠিক Free Fire UID দিন"); $("coUid").focus(); return; }
    if (!co.method) return toast("Payment method বাছাই করুন");
    const sender = $("coSender").value.trim(), trx = $("coTrx").value.trim().toUpperCase();
    if (!/^01\d{9}$/.test(sender)) return toast("১১ সংখ্যার sender নম্বর দিন (01XXXXXXXXX)");
    if (trx.length < 6) return toast("সঠিক TrxID দিন");
    const btn = $("btnSubmitOrder"); btn.disabled = true;
    api("orders", { method: "POST", body: { ffUid: uid, packageId: co.pkg.id, method: co.method, senderNumber: sender, trxId: trx } }).then(() => {
      close("checkoutModal"); co = null; toast("✅ অর্ডার জমা হয়েছে! শীঘ্রই প্রসেস করা হবে।"); location.hash = "#orders"; loadMyOrders(); if (isAdmin) loadAdminOrders();
    }).catch((e) => toast(e.message)).finally(() => (btn.disabled = false));
  };

  // ---------- orders ----------
  function orderCard(o, admin) {
    const methodLabel = (METHODS.find((m) => m[0] === o.method) || [, o.method])[1];
    return `<div class="order" data-id="${esc(o.id)}">
      <div class="top"><span>${esc(o.packageName)} • ${money(o.price)}</span><span class="status ${esc(o.status)}">${esc(STATUS_BN[o.status] || o.status)}</span></div>
      <div>UID: <b>${esc(o.ffUid)}</b></div>
      <div class="muted small">${esc(methodLabel)} • ${esc(o.senderNumber)} • TrxID: ${esc(o.trxId)}<br>${fmtDate(o.createdAt)}${admin ? "<br>" + esc(o.userEmail) : ""}</div>
      ${admin ? `<div class="actions">
        <button class="btn outline" data-act="copy">Copy UID</button>
        <button class="btn outline" data-act="copytrx">Copy TrxID</button>
        ${o.status !== "completed" ? `<button class="btn" data-act="completed">Completed</button>` : ""}
        ${o.status !== "cancelled" ? `<button class="btn danger" data-act="cancelled">Cancel</button>` : ""}
        ${o.status !== "pending" ? `<button class="btn outline" data-act="pending">Pending</button>` : ""}
      </div>` : ""}
    </div>`;
  }
  function renderMyOrders() {
    $("ordersEmpty").classList.toggle("hidden", myOrders.length > 0);
    $("ordersList").innerHTML = myOrders.map((o) => orderCard(o, false)).join("");
  }

  // ---------- admin ----------
  function startAdmin() {
    if (adminStarted) return; adminStarted = true;
    every(loadAdminOrders, 10000);
    fillSettingsForm();
  }
  function loadAdminOrders() {
    return api("admin/orders").then((d) => { allOrders = d.orders; renderAdminOrders(); }).catch(() => {});
  }

  document.querySelectorAll(".tab").forEach((t) => (t.onclick = () => {
    document.querySelectorAll(".tab").forEach((x) => x.classList.toggle("active", x === t));
    document.querySelectorAll(".tabpane").forEach((p) => p.classList.toggle("hidden", p.id !== t.dataset.tab));
    if (t.dataset.tab === "aSettings") fillSettingsForm();
  }));

  function renderAdminOrders() {
    const f = $("orderFilter").value, q = $("orderSearch").value.trim().toLowerCase();
    $("pendingCount").textContent = allOrders.filter((o) => o.status === "pending").length;
    const list = allOrders.filter((o) => (f === "all" || o.status === f) &&
      (!q || [o.ffUid, o.trxId, o.userEmail, o.senderNumber].some((v) => String(v || "").toLowerCase().includes(q))));
    $("adminOrders").innerHTML = list.length ? list.map((o) => orderCard(o, true)).join("") : `<p class="muted">কোনো অর্ডার নেই</p>`;
  }
  $("orderFilter").onchange = renderAdminOrders;
  $("orderSearch").oninput = renderAdminOrders;
  $("adminOrders").onclick = (e) => {
    const b = e.target.closest("button[data-act]"); if (!b) return;
    const o = allOrders.find((x) => String(x.id) === String(b.closest(".order").dataset.id)); if (!o) return;
    const act = b.dataset.act;
    if (act === "copy") return copy(o.ffUid);
    if (act === "copytrx") return copy(o.trxId);
    api("admin/orders/" + o.id, { method: "PATCH", body: { status: act } }).then(() => { toast("Status: " + STATUS_BN[act]); loadAdminOrders(); }).catch((er) => toast(er.message));
  };

  function renderAdminPackages() {
    $("adminPkgs").innerHTML = packages.map(pkgCard).join("") || `<p class="muted">কোনো প্যাকেজ নেই</p>`;
  }
  let editing = null;
  function openPkg(p) {
    editing = p;
    $("pkgModalTitle").textContent = p ? "প্যাকেজ এডিট" : "নতুন প্যাকেজ";
    $("pName").value = p ? p.name || "" : "";
    $("pDiamonds").value = p ? p.diamonds || 0 : "";
    $("pPrice").value = p ? p.price : "";
    $("pOld").value = p && p.oldPrice ? p.oldPrice : "";
    $("pBadge").value = p ? p.badge || "" : "";
    $("pSort").value = p ? p.sort || 0 : packages.length + 1;
    $("pHot").checked = p ? !!p.hot : false;
    $("pStock").checked = p ? p.inStock !== false : true;
    $("btnDeletePkg").classList.toggle("hidden", !p);
    open("pkgModal");
  }
  $("btnAddPkg").onclick = () => openPkg(null);
  $("adminPkgs").onclick = (e) => { const c = e.target.closest(".pkg"); if (c) openPkg(findPkg(c.dataset.id)); };
  $("btnSavePkg").onclick = () => {
    const name = $("pName").value.trim(), price = parseFloat($("pPrice").value);
    if (!name || isNaN(price)) return toast("নাম আর দাম দিতে হবে");
    const data = {
      name, price, diamonds: parseInt($("pDiamonds").value) || 0,
      oldPrice: parseFloat($("pOld").value) || 0, badge: $("pBadge").value.trim(),
      sort: parseInt($("pSort").value) || 0, hot: $("pHot").checked, inStock: $("pStock").checked
    };
    const req = editing ? api("admin/packages/" + editing.id, { method: "PUT", body: data }) : api("admin/packages", { method: "POST", body: data });
    req.then(() => { close("pkgModal"); toast("Save হয়েছে"); loadPublic(); }).catch((e) => toast(e.message));
  };
  $("btnDeletePkg").onclick = () => {
    if (!editing || !confirm(editing.name + " ডিলিট করবেন?")) return;
    api("admin/packages/" + editing.id, { method: "DELETE" }).then(() => { close("pkgModal"); toast("ডিলিট হয়েছে"); loadPublic(); }).catch((e) => toast(e.message));
  };

  $("payForm").innerHTML = "<h3>Payment নম্বর</h3>" + METHODS.map(([k, label]) => `
    <label class="check"><input type="checkbox" id="pay_${k}_on" /> ${label} চালু</label>
    <input id="pay_${k}_num" inputmode="tel" placeholder="${label} নম্বর" />
    <textarea id="pay_${k}_inst" placeholder="${label} নির্দেশনা"></textarea>`).join("");

  function fillSettingsForm() {
    api("public").then((d) => {
      const v = d.settings || {}, n = v.notice || {}, pay = v.payment || {};
      $("sMaint").checked = !!v.maintenance;
      $("sMaintMsg").value = v.maintenanceMessage || "";
      $("sNoticeOn").checked = !!n.enabled;
      $("sNoticeTitle").value = n.title || "";
      $("sNoticeMsg").value = n.message || "";
      $("sBanners").value = (v.banners ? Object.values(v.banners) : []).join("\n");
      METHODS.forEach(([k]) => {
        const m = pay[k] || {};
        $(`pay_${k}_on`).checked = m.enabled !== false;
        $(`pay_${k}_num`).value = m.number || "";
        $(`pay_${k}_inst`).value = m.instructions || "";
      });
    });
  }
  $("btnSaveSettings").onclick = () => {
    const u = {
      maintenance: $("sMaint").checked,
      maintenanceMessage: $("sMaintMsg").value.trim(),
      notice: { enabled: $("sNoticeOn").checked, title: $("sNoticeTitle").value.trim(), message: $("sNoticeMsg").value.trim() },
      banners: $("sBanners").value.split("\n").map((x) => x.trim()).filter(Boolean),
      payment: {}
    };
    METHODS.forEach(([k]) => {
      u.payment[k] = { enabled: $(`pay_${k}_on`).checked, number: $(`pay_${k}_num`).value.trim(), instructions: $(`pay_${k}_inst`).value.trim() };
    });
    const btn = $("btnSaveSettings"); btn.disabled = true;
    api("admin/settings", { method: "PUT", body: u }).then(() => { toast("Save হয়েছে, সবাই কয়েক সেকেন্ডের মধ্যে দেখতে পাবে"); loadPublic(); })
      .catch((e) => toast(e.message)).finally(() => (btn.disabled = false));
  };

  // ---------- restore session ----------
  if (token) api("me").then((d) => setSession(token, d.user)).catch(() => setSession(null, null));
  else route();
})();
