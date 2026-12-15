// CloudApp Top-Up — Admin panel (/admin)
(function () {
  const { $, esc, money, fmtDate, METHODS, methodLabel, STATUS, cleanName, toast, copy, open, close, bindModals, pkgCard } = CA;
  bindModals();
  let token = localStorage.getItem("ca_admin") || "";
  const api = (path, opts = {}) => CA.api(path, Object.assign({}, opts, { headers: token ? { authorization: "Bearer " + token } : {} }))
    .catch((e) => { if (e.status === 401 || e.status === 403) { if (path !== "login") logout(); } throw e; });

  let packages = [], allOrders = [], settings = {}, timers = [];

  function show(logged) {
    $("viewLogin").classList.toggle("hidden", logged);
    $("viewAdmin").classList.toggle("hidden", !logged);
    $("btnLogout").classList.toggle("hidden", !logged);
    $("adminEmail").classList.toggle("hidden", !logged);
  }
  function login() {
    const email = $("email").value.trim(), password = $("password").value;
    if (!email || !password) return ($("authMsg").textContent = "Email আর password দিন");
    $("btnLogin").disabled = true;
    CA.api("login", { method: "POST", body: { email, password } })
      .then((d) => { token = d.token; localStorage.setItem("ca_admin", token); start(d.user); })
      .catch((e) => ($("authMsg").textContent = e.message))
      .finally(() => ($("btnLogin").disabled = false));
  }
  function logout() {
    if (token) CA.api("logout", { method: "POST", headers: { authorization: "Bearer " + token } }).catch(() => {});
    token = ""; localStorage.removeItem("ca_admin"); timers.forEach(clearInterval); timers = []; show(false);
  }
  $("btnLogin").onclick = login;
  $("password").onkeydown = (e) => { if (e.key === "Enter") login(); };
  $("btnLogout").onclick = logout;

  function start(user) {
    $("adminEmail").textContent = user.email; show(true);
    timers.forEach(clearInterval); timers = [];
    loadOrders(); loadPublic(true);
    timers.push(setInterval(loadOrders, 10000), setInterval(() => loadPublic(false), 30000));
  }

  // ---------- tabs ----------
  document.querySelectorAll(".tab").forEach((t) => (t.onclick = () => {
    document.querySelectorAll(".tab").forEach((x) => x.classList.toggle("active", x === t));
    document.querySelectorAll(".tabpane").forEach((p) => p.classList.toggle("hidden", p.id !== t.dataset.tab));
    if (t.dataset.tab === "aPayment" || t.dataset.tab === "aSettings") loadPublic(true);
  }));

  // ---------- orders ----------
  function loadOrders() { return api("admin/orders").then((d) => { allOrders = d.orders; renderOrders(); renderStats(); }).catch(() => {}); }
  function renderStats() {
    const c = (s) => allOrders.filter((o) => o.status === s);
    const today = new Date().setHours(0, 0, 0, 0);
    const sales = c("completed").reduce((a, o) => a + Number(o.price || 0), 0);
    const todaySales = c("completed").filter((o) => o.createdAt >= today).reduce((a, o) => a + Number(o.price || 0), 0);
    $("pendingCount").textContent = c("pending").length;
    $("stats").innerHTML = [
      ["⏳", "Pending", c("pending").length], ["✅", "Completed", c("completed").length],
      ["💰", "আজকের বিক্রি", money(todaySales)], ["📈", "মোট বিক্রি", money(sales)]
    ].map(([i, l, v]) => `<div class="stat"><span>${i}</span><div><b>${v}</b><small>${l}</small></div></div>`).join("");
  }
  function renderOrders() {
    const f = $("orderFilter").value, q = $("orderSearch").value.trim().toLowerCase();
    const list = allOrders.filter((o) => (f === "all" || o.status === f) &&
      (!q || [o.ffUid, o.trxId, o.playerName, o.senderNumber, o.userEmail].some((v) => String(v || "").toLowerCase().includes(q))));
    $("adminOrders").innerHTML = list.length ? list.map((o) => `<div class="order" data-id="${esc(o.id)}">
      <div class="top"><span><b>#${esc(o.id)}</b> · ${esc(o.packageName)} · <b class="gold">${money(o.price)}</b></span><span class="status ${esc(o.status)}">${esc(STATUS[o.status] || o.status)}</span></div>
      <div class="o-player"><span class="ff-name pname" dir="auto">${o.playerName ? esc(cleanName(o.playerName)) : "<i class='muted'>নাম নেই</i>"}</span>
        <span class="uid-chip">UID <b>${esc(o.ffUid)}</b><button class="mini" data-act="copy">📋</button></span></div>
      <div class="o-pay"><span class="pm-tag pm-${esc(o.method)}">${esc(methodLabel(o.method))}</span> ${esc(o.senderNumber)} · TrxID <b>${esc(o.trxId)}</b><button class="mini" data-act="copytrx">📋</button></div>
      <div class="muted small">${fmtDate(o.createdAt)}${o.userEmail ? " · " + esc(o.userEmail) : ""}</div>
      <div class="actions">
        ${o.status !== "completed" ? `<button class="btn small ok" data-act="completed">✓ Completed</button>` : ""}
        ${o.status !== "cancelled" ? `<button class="btn small danger" data-act="cancelled">✕ Cancel</button>` : ""}
        ${o.status !== "pending" ? `<button class="btn small outline" data-act="pending">Pending</button>` : ""}
      </div>
    </div>`).join("") : `<p class="muted">কোনো অর্ডার নেই</p>`;
  }
  $("orderFilter").onchange = renderOrders;
  $("orderSearch").oninput = renderOrders;
  $("adminOrders").onclick = (e) => {
    const b = e.target.closest("button[data-act]"); if (!b) return;
    const o = allOrders.find((x) => String(x.id) === String(b.closest(".order").dataset.id)); if (!o) return;
    const act = b.dataset.act;
    if (act === "copy") return copy(o.ffUid);
    if (act === "copytrx") return copy(o.trxId);
    if (act === "cancelled" && !confirm("অর্ডার #" + o.id + " Cancel করবেন?")) return;
    api("admin/orders/" + o.id, { method: "PATCH", body: { status: act } }).then(() => { toast("Status: " + STATUS[act]); loadOrders(); }).catch((er) => toast(er.message));
  };

  // ---------- packages ----------
  function loadPublic(fillForm) {
    return CA.api("public").then((d) => {
      settings = d.settings || {}; packages = d.packages || [];
      $("adminPkgs").innerHTML = packages.map(pkgCard).join("") || `<p class="muted">কোনো প্যাকেজ নেই</p>`;
      if (fillForm) fillSettings();
    }).catch((e) => toast(e.message));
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
  $("adminPkgs").onclick = (e) => { const c = e.target.closest(".pkg"); if (c) openPkg(packages.find((x) => String(x.id) === c.dataset.id)); };
  $("btnSavePkg").onclick = () => {
    const name = $("pName").value.trim(), price = parseFloat($("pPrice").value);
    if (!name || isNaN(price)) return toast("নাম আর দাম দিতে হবে");
    const data = { name, price, diamonds: parseInt($("pDiamonds").value) || 0, oldPrice: parseFloat($("pOld").value) || 0, badge: $("pBadge").value.trim(), sort: parseInt($("pSort").value) || 0, hot: $("pHot").checked, inStock: $("pStock").checked };
    const req = editing ? api("admin/packages/" + editing.id, { method: "PUT", body: data }) : api("admin/packages", { method: "POST", body: data });
    req.then(() => { close("pkgModal"); toast("Save হয়েছে"); loadPublic(false); }).catch((e) => toast(e.message));
  };
  $("btnDeletePkg").onclick = () => {
    if (!editing || !confirm(editing.name + " ডিলিট করবেন?")) return;
    api("admin/packages/" + editing.id, { method: "DELETE" }).then(() => { close("pkgModal"); toast("ডিলিট হয়েছে"); loadPublic(false); }).catch((e) => toast(e.message));
  };

  // ---------- settings ----------
  $("payForm").innerHTML = "<h3>Payment নম্বর</h3><p class='muted small'>কাস্টমার চেকআউটের ধাপ ২ এ এই নম্বরগুলো Copy বাটনসহ দেখবে।</p>" + METHODS.map(([k, label]) => `
    <div class="pay-edit pm-${k}"><label class="check"><input type="checkbox" id="pay_${k}_on" /> <b>${label}</b> চালু</label>
    <input id="pay_${k}_num" inputmode="tel" maxlength="11" placeholder="${label} নম্বর (01XXXXXXXXX)" />
    <textarea id="pay_${k}_inst" placeholder="${label} নির্দেশনা (ঐচ্ছিক)"></textarea></div>`).join("");
  function fillSettings() {
    const v = settings, n = v.notice || {}, pay = v.payment || {};
    $("sMaint").checked = !!v.maintenance; $("sMaintMsg").value = v.maintenanceMessage || "";
    $("sNoticeOn").checked = !!n.enabled; $("sNoticeTitle").value = n.title || ""; $("sNoticeMsg").value = n.message || "";
    $("sBanners").value = (Array.isArray(v.banners) ? v.banners : []).join("\n");
    METHODS.forEach(([k]) => { const m = pay[k] || {}; $(`pay_${k}_on`).checked = m.enabled !== false; $(`pay_${k}_num`).value = m.number || ""; $(`pay_${k}_inst`).value = m.instructions || ""; });
  }
  document.querySelectorAll("[data-save]").forEach((btn) => (btn.onclick = () => {
    const u = {
      maintenance: $("sMaint").checked, maintenanceMessage: $("sMaintMsg").value.trim(),
      notice: { enabled: $("sNoticeOn").checked, title: $("sNoticeTitle").value.trim(), message: $("sNoticeMsg").value.trim() },
      banners: $("sBanners").value.split("\n").map((x) => x.trim()).filter(Boolean), payment: {}
    };
    METHODS.forEach(([k]) => { u.payment[k] = { enabled: $(`pay_${k}_on`).checked, number: $(`pay_${k}_num`).value.trim(), instructions: $(`pay_${k}_inst`).value.trim() }; });
    btn.disabled = true;
    api("admin/settings", { method: "PUT", body: u }).then(() => { toast("Save হয়েছে ✓"); loadPublic(true); }).catch((e) => toast(e.message)).finally(() => (btn.disabled = false));
  }));

  // ---------- restore session ----------
  if (token) api("me").then((d) => { if (d.user.role !== "admin") return logout(); start(d.user); }).catch(() => show(false));
  else show(false);
})();
