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
  function pkgCard(p) {
    const old = Number(p.oldPrice) > Number(p.price) ? Number(p.oldPrice) : 0;
    const badge = p.badge || (p.hot ? "🔥 HOT" : old ? "-" + Math.round(((old - p.price) / old) * 100) + "%" : "");
    const title = Number(p.diamonds) > 0 ? "💎 " + p.diamonds : esc(p.name);
    const sub = Number(p.diamonds) > 0 ? esc(p.name) : "";
    return `<div class="pkg ${p.inStock === false ? "out" : ""}" data-id="${esc(p.id)}">
      ${badge ? `<span class="badge">${esc(badge)}</span>` : ""}
      <div class="dia">${title}</div><div class="muted">${sub}</div>
      <div class="price">${money(p.price)}${old ? `<span class="old">${money(old)}</span>` : ""}</div>
      ${p.inStock === false ? `<div class="stock">Stock শেষ</div>` : ""}
    </div>`;
  }
  function renderPackages() {
    $("pkgEmpty").textContent = "এই মুহূর্তে কোনো প্যাকেজ নেই।";
    $("pkgEmpty").classList.toggle("hidden", packages.length > 0);
    $("pkgGrid").innerHTML = packages.map(pkgCard).join("");
  }
  const validUid = (u) => /^\d{8,15}$/.test(u);
  let checkedUid = null, checkedName = null;
  $("ffUid").oninput = () => { if ($("ffUid").value.trim() !== checkedUid) { $("playerMsg").textContent = ""; $("playerMsg").style.color = ""; } };
  $("btnCheck").onclick = async () => {
    const u = $("ffUid").value.trim();
    const msg = $("playerMsg"), btn = $("btnCheck");
    msg.style.color = "";
    if (!validUid(u)) { msg.textContent = "সঠিক UID দিন (৮-১৫ সংখ্যা)।"; msg.style.color = "#ef4444"; return; }
    btn.disabled = true; const old = btn.textContent; btn.textContent = "...";
    msg.textContent = "যাচাই হচ্ছে... (প্রথমবার ২০-৩০ সেকেন্ড লাগতে পারে)";
    try {
      const r = await api("uid-check?uid=" + encodeURIComponent(u));
      if (r.found) {
        checkedUid = u; checkedName = r.name;
        msg.innerHTML = "✅ Player: <b>" + esc(r.name) + "</b>" + (r.level ? " · Level " + esc(r.level) : "") + (r.regionName || r.region ? " · " + esc(r.regionName || r.region) : "");
        msg.style.color = "#22c55e";
      } else {
        checkedUid = null; checkedName = null;
        msg.textContent = "❌ " + (r.error || "এই UID দিয়ে কোনো player পাওয়া যায়নি");
        msg.style.color = "#ef4444";
      }
    } catch (e) {
      msg.textContent = "⚠️ " + e.message; msg.style.color = "#f59e0b";
    } finally { btn.disabled = false; btn.textContent = old; }
  };
  $("ffUid").onkeydown = (e) => { if (e.key === "Enter") $("btnCheck").click(); };

  $("pkgGrid").onclick = (e) => {
    const card = e.target.closest(".pkg"); if (!card) return;
    const p = packages.find((x) => x.id === card.dataset.id); if (!p) return;
    const uid = $("ffUid").value.trim();
    if (!validUid(uid)) { toast("আগে আপনার Free Fire UID দিন"); $("ffUid").focus(); return; }
    if (p.inStock === false) { toast("এই প্যাকেজের stock শেষ"); return; }
    openCheckout(p, uid);
  };

  // ---------- checkout ----------
  let co = null;
  function openCheckout(p, uid) {
    co = { pkg: p, uid, method: null };
    $("coSummary").innerHTML = `প্যাকেজ: <b>${esc(p.name)}</b><br>দাম: <b>${money(p.price)}</b><br>Free Fire UID: <b>${esc(uid)}</b>` + (checkedUid === uid && checkedName ? `<br>Player: <b>${esc(checkedName)}</b>` : "");
    $("coSender").value = ""; $("coTrx").value = "";
    refreshCheckoutMethods(); open("checkoutModal");
  }
  function refreshCheckoutMethods() {
    if (!co) return;
    const pay = settings.payment || {};
    $("coMethods").innerHTML = METHODS.map(([k, label]) => {
      const m = pay[k] || {}; const ok = m.enabled !== false && !!m.number;
      if (!ok && co.method === k) co.method = null;
      return `<button data-m="${k}" class="${co.method === k ? "on" : ""}" ${ok ? "" : "disabled"}>${label}</button>`;
    }).join("");
    const m = co.method && pay[co.method];
    $("coPay").classList.toggle("hidden", !m);
    if (m) {
      $("coNumber").textContent = m.number;
      $("coInst").textContent = (m.instructions || "") + `\n\nঠিক ${money(co.pkg.price)} Send Money করুন, তারপর নিচে আপনার নম্বর আর TrxID দিন।`;
    }
  }
  $("coMethods").onclick = (e) => { const b = e.target.closest("button"); if (b && !b.disabled) { co.method = b.dataset.m; refreshCheckoutMethods(); } };
  $("btnCopyNum").onclick = () => copy($("coNumber").textContent);
  $("btnSubmitOrder").onclick = () => {
    if (!co.method) return toast("Payment method বাছাই করুন");
    const sender = $("coSender").value.trim(), trx = $("coTrx").value.trim().toUpperCase();
    if (!/^\d{11}$/.test(sender)) return toast("১১ সংখ্যার sender নম্বর দিন");
    if (trx.length < 6) return toast("সঠিক TrxID দিন");
    const btn = $("btnSubmitOrder"); btn.disabled = true;
    api("orders", { method: "POST", body: { ffUid: co.uid, packageId: co.pkg.id, method: co.method, senderNumber: sender, trxId: trx } }).then(() => {
      close("checkoutModal"); co = null; toast("অর্ডার জমা হয়েছে! শীঘ্রই প্রসেস করা হবে।"); location.hash = "#orders"; loadMyOrders(); if (isAdmin) loadAdminOrders();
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
    const o = allOrders.find((x) => x.id === b.closest(".order").dataset.id); if (!o) return;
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
  $("adminPkgs").onclick = (e) => { const c = e.target.closest(".pkg"); if (c) openPkg(packages.find((x) => x.id === c.dataset.id)); };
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
