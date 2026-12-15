// CloudApp Top-Up — User panel
(function () {
  const { $, esc, money, fmtDate, METHODS, methodLabel, STATUS, cleanName, avatarHtml, toast, copy, open, close, bindModals, api, pkgImg, pkgCard } = CA;
  bindModals();

  // ---------- guest key (এই ডিভাইসের অর্ডার চেনার জন্য) ----------
  let guestKey = localStorage.getItem("ca_guest");
  if (!/^[a-f0-9]{32}$/.test(guestKey || "")) {
    guestKey = [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, "0")).join("");
    localStorage.setItem("ca_guest", guestKey);
  }
  const gh = { "x-guest-key": guestKey };

  // ---------- profile ----------
  let profile = null;
  try { profile = JSON.parse(localStorage.getItem("ca_profile") || "null"); } catch (e) {}
  function saveProfile(p) { profile = p; if (p) localStorage.setItem("ca_profile", JSON.stringify(p)); else localStorage.removeItem("ca_profile"); renderProfile(); loadMyOrders(); }
  function renderProfile() {
    $("profileBar").classList.toggle("hidden", !profile);
    $("btnSetId").classList.toggle("hidden", !!profile);
    if (!profile) return;
    $("pbAvatar").innerHTML = avatarHtml(profile.avatarId, profile.name);
    $("pbName").textContent = profile.name ? cleanName(profile.name) : "অযাচাইকৃত ID";
    $("pbUid").textContent = profile.uid;
  }

  // ---------- UID modal ----------
  const validUid = (u) => /^\d{8,15}$/.test(u);
  let pending = null; // যাচাই হওয়া কিন্তু এখনো কনফার্ম না করা প্রোফাইল
  let afterProfile = null; // প্রোফাইল সেভের পরে যা করতে হবে (যেমন চেকআউট খোলা)
  function showRes(state, html) { const el = $("uidResult"); el.className = "player-msg " + state; el.innerHTML = html; }
  function openUidModal(then) {
    afterProfile = then || null; pending = null;
    $("uidInput").value = profile ? profile.uid : "";
    showRes("", ""); $("uidActions").classList.add("hidden");
    open("uidModal"); setTimeout(() => $("uidInput").focus(), 50);
  }
  async function verifyUid() {
    const u = $("uidInput").value.trim();
    pending = null; $("uidActions").classList.add("hidden");
    if (!validUid(u)) return showRes("bad", "সঠিক UID দিন (৮-১৫ সংখ্যা)।");
    const btn = $("uidSubmit"); btn.disabled = true; btn.textContent = "...";
    showRes("wait", `<span class="spin"></span> খোঁজা হচ্ছে... (প্রথমবার ২০-৩০ সেকেন্ড লাগতে পারে)`);
    try {
      const r = await api("uid-check?uid=" + encodeURIComponent(u));
      if (r.found) {
        pending = { uid: r.uid, name: r.name, avatarId: r.avatarId || null, level: r.level, region: r.regionName || r.region || "", verified: true };
        const meta = [r.level ? "Level " + r.level : "", r.regionName || r.region || ""].filter(Boolean).map(esc).join(" · ");
        showRes("ok", `<div class="avatar lg">${avatarHtml(pending.avatarId, pending.name)}</div><div><div class="pname ff-name" dir="auto">${esc(cleanName(r.name))}</div><div class="pmeta">UID ${esc(r.uid)}${meta ? " · " + meta : ""}</div></div>`);
        $("uidConfirm").textContent = "✓ হ্যাঁ, এটাই আমার ID";
        $("uidActions").classList.remove("hidden");
      } else {
        showRes("bad", "❌ " + esc(r.error || "এই UID দিয়ে কোনো player পাওয়া যায়নি"));
      }
    } catch (e) {
      if (e.status === 503) {
        pending = { uid: u, name: "", avatarId: null, verified: false };
        showRes("warn", "⚠️ " + esc(e.message) + "<br><span class='small'>চাইলে নাম ছাড়াই এই UID দিয়ে চালিয়ে যেতে পারেন — UID ভালো করে মিলিয়ে নিন।</span>");
        $("uidConfirm").textContent = "এই UID দিয়ে চালিয়ে যান";
        $("uidActions").classList.remove("hidden");
      } else showRes("bad", "⚠️ " + esc(e.message));
    } finally { btn.disabled = false; btn.textContent = "যাচাই করুন"; }
  }
  $("uidSubmit").onclick = verifyUid;
  $("uidInput").oninput = () => { $("uidInput").value = $("uidInput").value.replace(/\D/g, ""); pending = null; $("uidActions").classList.add("hidden"); showRes("", ""); };
  $("uidInput").onkeydown = (e) => { if (e.key === "Enter") verifyUid(); };
  $("uidConfirm").onclick = () => {
    if (!pending) return;
    saveProfile(pending); close("uidModal"); toast("✅ প্রোফাইল সেভ হয়েছে");
    const f = afterProfile; afterProfile = null; if (f) f(); else showNotice();
  };
  $("uidClose").onclick = () => { close("uidModal"); afterProfile = null; showNotice(); };
  $("btnChangeId").onclick = () => openUidModal();
  $("btnSetId").onclick = () => openUidModal();

  // ---------- routing ----------
  function route() {
    const r = location.hash === "#orders" ? "orders" : "home";
    $("viewHome").classList.toggle("hidden", r !== "home");
    $("viewOrders").classList.toggle("hidden", r !== "orders");
    $("navOrders").classList.toggle("active", r === "orders");
    if (r === "orders") loadMyOrders();
    window.scrollTo(0, 0);
  }
  window.addEventListener("hashchange", route);

  // ---------- public data ----------
  let settings = {}, packages = [], loaded = false;
  function loadPublic() {
    return api("public").then((d) => {
      settings = d.settings || {};
      const pj = JSON.stringify(d.packages);
      if (pj !== JSON.stringify(packages) || !loaded) { packages = d.packages; renderPackages(); }
      loaded = true;
      applyMaintenance(); renderBanners(); if (!$("uidModal").classList.contains("hidden")) return; showNotice(); refreshMethods();
    }).catch((e) => toast(e.message));
  }
  function applyMaintenance() {
    const m = !!settings.maintenance;
    $("maintenance").classList.toggle("hidden", !m);
    $("maintMsg").textContent = settings.maintenanceMessage || "সাইট এখন maintenance এ আছে। একটু পরে আবার চেষ্টা করুন।";
  }
  let lastBanners = null, slideIdx = 0, slideTimer = null;
  function renderBanners() {
    const list = (Array.isArray(settings.banners) ? settings.banners : []).filter(Boolean);
    if (JSON.stringify(list) === lastBanners) return; lastBanners = JSON.stringify(list);
    $("slider").classList.toggle("hidden", list.length === 0);
    $("slides").innerHTML = list.map((u) => `<img src="${esc(u)}" alt="" loading="lazy" />`).join("");
    $("dots").innerHTML = list.map((_, i) => `<span data-i="${i}"></span>`).join("");
    goSlide(0); clearInterval(slideTimer);
    if (list.length > 1) slideTimer = setInterval(() => goSlide(slideIdx + 1), 3500);
  }
  function goSlide(i) {
    const n = $("slides").children.length; if (!n) return;
    slideIdx = (i + n) % n;
    $("slides").style.transform = `translateX(-${slideIdx * 100}%)`;
    [...$("dots").children].forEach((d, k) => d.classList.toggle("on", k === slideIdx));
  }
  $("dots").onclick = (e) => { if (e.target.dataset.i) goSlide(+e.target.dataset.i); };
  let noticeShown = sessionStorage.getItem("ca_notice") || "";
  function showNotice() {
    const n = settings.notice || {};
    if (n.enabled && n.message && n.message !== noticeShown && !settings.maintenance && $("uidModal").classList.contains("hidden") && $("checkoutModal").classList.contains("hidden")) {
      noticeShown = n.message; sessionStorage.setItem("ca_notice", n.message);
      $("noticeTitle").textContent = n.title || "Notice";
      $("noticeMsg").textContent = n.message;
      open("noticeModal");
    }
  }

  // ---------- packages ----------
  function renderPackages() {
    $("pkgEmpty").textContent = "এই মুহূর্তে কোনো প্যাকেজ নেই।";
    $("pkgEmpty").classList.toggle("hidden", packages.length > 0);
    $("pkgGrid").innerHTML = packages.map(pkgCard).join("");
  }
  const findPkg = (id) => packages.find((x) => String(x.id) === String(id));
  function pickPkg(card) {
    const p = findPkg(card.dataset.id); if (!p) return;
    if (p.inStock === false) return toast("এই প্যাকেজের stock শেষ");
    if (!profile) { toast("আগে আপনার Free Fire UID দিন"); return openUidModal(() => openCheckout(p)); }
    openCheckout(p);
  }
  $("pkgGrid").onclick = (e) => { const c = e.target.closest(".pkg"); if (c) pickPkg(c); };
  $("pkgGrid").onkeydown = (e) => { const c = e.target.closest(".pkg"); if (c && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); pickPkg(c); } };

  // ---------- checkout (৩ ধাপ) ----------
  let co = null;
  const PAY_STEPS = {
    bkash: ["bKash অ্যাপ খুলুন (অথবা *247# ডায়াল করুন)", "<b>Send Money</b> অপশনে যান"],
    nagad: ["Nagad অ্যাপ খুলুন (অথবা *167# ডায়াল করুন)", "<b>Send Money</b> অপশনে যান"],
    rocket: ["Rocket অ্যাপ খুলুন (অথবা *322# ডায়াল করুন)", "<b>Send Money</b> অপশনে যান"]
  };
  function playerCard() {
    const meta = [profile.level ? "Level " + profile.level : "", profile.region || ""].filter(Boolean).map(esc).join(" · ");
    return `<div class="avatar">${avatarHtml(profile.avatarId, profile.name)}</div>
      <div class="cp-text"><div class="pname ff-name" dir="auto">${profile.name ? esc(cleanName(profile.name)) : "অযাচাইকৃত ID"}</div>
      <div class="pmeta">UID: <b>${esc(profile.uid)}</b>${meta ? " · " + meta : ""}</div></div>
      <button class="chg-btn" id="coChange">Change</button>`;
  }
  function miniSum() {
    return `<img src="${pkgImg(co.pkg)}" alt="" /><div><b>${esc(co.pkg.name)}</b> · <span class="gold">${money(co.pkg.price)}</span><div class="pmeta ff-name" dir="auto">${profile.name ? esc(cleanName(profile.name)) + " · " : ""}UID ${esc(profile.uid)}</div></div>`;
  }
  function setStep(n) {
    co.step = n;
    document.querySelectorAll("#checkoutModal .co-step").forEach((s) => s.classList.toggle("hidden", Number(s.dataset.step) !== n));
    document.querySelectorAll("#stepper .st").forEach((s) => { const k = Number(s.dataset.s); s.classList.toggle("on", k === n); s.classList.toggle("done", k < n || n === 4); });
    if (n === 2) { $("coMini2").innerHTML = miniSum(); refreshMethods(); }
    if (n === 3) { $("coMini3").innerHTML = miniSum() + `<span class="pm-tag pm-${co.method}">${esc(methodLabel(co.method))}</span>`; setTimeout(() => $("coSender").focus(), 50); }
  }
  function openCheckout(p) {
    co = { pkg: p, method: null, step: 1 };
    const old = Number(p.oldPrice) > Number(p.price) ? Number(p.oldPrice) : 0;
    $("coPlayer1").innerHTML = playerCard();
    $("coSummary").innerHTML = `<div class="co-img"><img src="${pkgImg(p)}" alt="" /></div>
      <div class="co-info"><div class="co-label">আপনার বাছাই করা প্যাকেজ</div>
        <div class="co-name">${esc(p.name)}</div>
        <div class="co-rows">
          ${Number(p.diamonds) > 0 ? `<div><span>ডায়মন্ড</span><b>💎 ${esc(p.diamonds)}</b></div>` : ""}
          ${old ? `<div><span>আগের দাম</span><s>${money(old)}</s></div>` : ""}
          <div class="total"><span>মোট টাকা</span><b>${money(p.price)}</b></div>
        </div></div>`;
    $("coSender").value = ""; $("coTrx").value = "";
    setStep(1); open("checkoutModal");
  }
  $("coPlayer1").onclick = (e) => { if (e.target.id === "coChange") { const p = co.pkg; close("checkoutModal"); openUidModal(() => openCheckout(p)); } };
  $("toStep2").onclick = () => setStep(2);
  document.querySelectorAll("[data-back]").forEach((b) => (b.onclick = () => setStep(Number(b.dataset.back))));
  function refreshMethods() {
    if (!co || co.step !== 2) return;
    const pay = settings.payment || {};
    $("coMethods").innerHTML = METHODS.map(([k, label]) => {
      const m = pay[k] || {}; if (m.enabled === false) { if (co.method === k) co.method = null; return ""; }
      return `<button data-m="${k}" class="pm pm-${k} ${co.method === k ? "on" : ""}"><i></i>${label}</button>`;
    }).join("") || `<p class="muted">এখন কোনো পেমেন্ট মেথড চালু নেই।</p>`;
    const m = co.method && pay[co.method];
    $("coPayBox").classList.toggle("hidden", !m);
    $("toStep3").disabled = !(m && m.number);
    if (!m) return;
    const label = methodLabel(co.method);
    if (!m.number) { $("coPayBox").innerHTML = `<p class="warn-text">⚠️ ${esc(label)} নম্বর এখনো সেট করা হয়নি। অন্য মেথড বাছুন অথবা কিছুক্ষণ পর চেষ্টা করুন।</p>`; return; }
    const steps = (PAY_STEPS[co.method] || []).concat([
      `এই নম্বরে পাঠান: <span class="copyline"><b>${esc(m.number)}</b><button class="mini" data-copy="${esc(m.number)}">📋 Copy</button></span>`,
      `টাকার পরিমাণ: <span class="copyline"><b>${money(co.pkg.price)}</b><button class="mini" data-copy="${esc(co.pkg.price)}">📋 Copy</button></span>`,
      "PIN দিয়ে Confirm করুন",
      "SMS থেকে <b>TrxID</b> কপি করে রাখুন, পরের ধাপে লাগবে"
    ]);
    $("coPayBox").innerHTML = `<div class="pay-hd pm-${co.method}">${esc(label)} — Send Money</div>
      <div class="pay-num"><div><span class="muted small">${esc(label)} নম্বর (Personal)</span><b>${esc(m.number)}</b></div><button class="btn small" data-copy="${esc(m.number)}">📋 Copy</button></div>
      <ol class="pay-steps">${steps.map((x) => `<li>${x}</li>`).join("")}</ol>
      ${m.instructions ? `<p class="muted small pre">${esc(m.instructions)}</p>` : ""}`;
  }
  $("coMethods").onclick = (e) => { const b = e.target.closest("button[data-m]"); if (b) { co.method = b.dataset.m; refreshMethods(); } };
  $("coPayBox").onclick = (e) => { const b = e.target.closest("[data-copy]"); if (b) copy(b.dataset.copy); };
  $("toStep3").onclick = () => setStep(3);
  $("coSender").oninput = () => { $("coSender").value = $("coSender").value.replace(/\D/g, ""); };
  $("btnSubmitOrder").onclick = () => {
    const sender = $("coSender").value.trim(), trx = $("coTrx").value.trim().toUpperCase();
    if (!/^01\d{9}$/.test(sender)) { $("coSender").focus(); return toast("১১ সংখ্যার sender নম্বর দিন (01XXXXXXXXX)"); }
    if (trx.length < 6) { $("coTrx").focus(); return toast("সঠিক TrxID দিন"); }
    const btn = $("btnSubmitOrder"); btn.disabled = true; btn.textContent = "জমা হচ্ছে...";
    api("orders", { method: "POST", headers: gh, body: { ffUid: profile.uid, playerName: profile.name || "", packageId: co.pkg.id, method: co.method, senderNumber: sender, trxId: trx } })
      .then(() => { setStep(4); loadMyOrders(); })
      .catch((e) => toast(e.message))
      .finally(() => { btn.disabled = false; btn.textContent = "✓ অর্ডার সাবমিট করুন"; });
  };
  $("goOrders").onclick = () => { close("checkoutModal"); co = null; location.hash = "#orders"; };

  // ---------- my orders ----------
  function loadMyOrders() {
    const q = profile ? "?uid=" + encodeURIComponent(profile.uid) : "";
    return api("my-orders" + q, { headers: gh }).then((d) => renderMyOrders(d.orders || [])).catch(() => {});
  }
  function renderMyOrders(list) {
    $("ordersEmpty").textContent = profile ? "এখনো কোনো অর্ডার নেই" : "অর্ডার দেখতে আগে আপনার UID দিন";
    $("ordersEmpty").classList.toggle("hidden", list.length > 0);
    $("ordersList").innerHTML = list.map((o) => `<div class="order">
      <div class="top"><span class="o-pkg"><img src="${pkgImg({ diamonds: parseInt(o.packageName) || 0 })}" alt="" />${esc(o.packageName)} · <b class="gold">${money(o.price)}</b></span>
        <span class="status ${esc(o.status)}">${esc(STATUS[o.status] || o.status)}</span></div>
      <div class="o-meta"><span class="ff-name" dir="auto">${o.playerName ? esc(cleanName(o.playerName)) + " · " : ""}UID ${esc(o.ffUid)}</span></div>
      <div class="muted small">${esc(methodLabel(o.method))} · ${esc(o.senderNumber)} · TrxID: ${esc(o.trxId)} · ${fmtDate(o.createdAt)}</div>
    </div>`).join("");
  }

  // ---------- start ----------
  renderProfile(); route();
  if (!profile) openUidModal();
  loadPublic();
  setInterval(loadPublic, 20000);
  setInterval(() => { if (location.hash === "#orders") loadMyOrders(); }, 15000);
})();
