// Shared helpers for user + admin pages
window.CA = (function () {
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const money = (n) => "৳" + (Number(n) % 1 === 0 ? Number(n) : Number(n).toFixed(2));
  const fmtDate = (ms) => (ms ? new Date(ms).toLocaleString("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "");
  const METHODS = [["bkash", "bKash"], ["nagad", "Nagad"], ["rocket", "Rocket"]];
  const methodLabel = (k) => (METHODS.find((m) => m[0] === k) || [, k])[1];
  const STATUS = { pending: "Pending", completed: "Completed", cancelled: "Cancelled" };

  // Free Fire নামে থাকা অদৃশ্য filler (ㅤ ইত্যাদি) অনেক ফন্টে বাক্স হয়ে দেখায় — স্পেস বানিয়ে দিই; বাকি সব সিম্বল অপরিবর্তিত থাকে
  const cleanName = (n) => String(n || "").normalize("NFC").replace(/[\u3164\u115F\u1160\uFFA0\u2800\u200B\uFEFF]/g, "\u00A0");

  // Avatar ছবি (Free Fire item icon) — কয়েকটি CDN চেষ্টা করে, না পেলে নামের প্রথম অক্ষর
  const AVATAR_SRC = [
    (id) => `https://cdn.jsdelivr.net/gh/I-SHOW-AKIRU200/AKIRU-ICONS@main/ICONS/${id}.png`,
    (id) => `https://cdn.jsdelivr.net/gh/ShahGCreator/icon@main/PNG/${id}.png`
  ];
  function avatarHtml(avatarId, name) {
    const letter = esc((Array.from(cleanName(name).trim())[0] || "?"));
    if (!avatarId) return `<span class="av-letter">${letter}</span>`;
    return `<img src="${AVATAR_SRC[0](avatarId)}" data-av="${esc(avatarId)}" data-i="0" alt="" onerror="CA.avFail(this)" /><span class="av-letter hidden">${letter}</span>`;
  }
  function avFail(img) {
    const i = Number(img.dataset.i) + 1;
    if (AVATAR_SRC[i]) { img.dataset.i = i; img.src = AVATAR_SRC[i](img.dataset.av); }
    else { img.remove(); const l = img.parentNode && img.parentNode.querySelector(".av-letter"); if (l) l.classList.remove("hidden"); }
  }

  let toastTimer;
  function toast(msg) {
    const t = $("toast"); t.textContent = msg; t.classList.remove("hidden");
    clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.add("hidden"), 2600);
  }
  function copy(text) {
    const done = () => toast("কপি হয়েছে: " + text);
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(String(text)).then(done, fallback); else fallback();
    function fallback() { const ta = document.createElement("textarea"); ta.value = text; document.body.appendChild(ta); ta.select(); try { document.execCommand("copy"); done(); } catch (e) {} ta.remove(); }
  }
  const open = (id) => $(id).classList.remove("hidden");
  const close = (id) => $(id).classList.add("hidden");
  function bindModals() {
    document.querySelectorAll(".modal").forEach((m) => {
      m.addEventListener("click", (e) => { if ((e.target === m && !m.dataset.sticky) || e.target.hasAttribute("data-close")) m.classList.add("hidden"); });
    });
  }

  async function api(path, opts = {}) {
    const res = await fetch("/api/" + path, {
      method: opts.method || "GET",
      headers: Object.assign({ "content-type": "application/json; charset=utf-8" }, opts.headers || {}),
      body: opts.body ? JSON.stringify(opts.body) : undefined
    });
    let data = {}; try { data = await res.json(); } catch (e) {}
    if (!res.ok) { const er = new Error(data.error || "সমস্যা হয়েছে (" + res.status + ")"); er.status = res.status; throw er; }
    return data;
  }

  const pkgImg = (p) => { const d = Number(p.diamonds) || 0; return d <= 0 ? "img/m.webp" : d <= 100 ? "img/d1.webp" : d <= 500 ? "img/d2.webp" : "img/d3.webp"; };
  function pkgCard(p) {
    const old = Number(p.oldPrice) > Number(p.price) ? Number(p.oldPrice) : 0;
    const off = old ? Math.round(((old - p.price) / old) * 100) : 0;
    const out = p.inStock === false;
    const isDia = Number(p.diamonds) > 0;
    const badges = [];
    if (p.badge) badges.push(`<span class="badge flash">${esc(p.badge)}</span>`);
    if (p.hot) badges.push(`<span class="badge hot">🔥 HOT</span>`);
    if (off) badges.push(`<span class="badge off">-${off}%</span>`);
    return `<div class="pkg ${out ? "out" : ""} ${p.hot ? "is-hot" : ""}" data-id="${esc(p.id)}" role="button" tabindex="0" aria-label="${esc(p.name)} ${money(p.price)}">
      <div class="badges">${badges.join("")}</div>
      <div class="pkg-img"><img src="${pkgImg(p)}" alt="" loading="lazy" /></div>
      <div class="pkg-title">${isDia ? `<span class="dia-n">${esc(p.diamonds)}</span><span class="dia-l">💎 Diamonds</span>` : `<span class="dia-n sm">${esc(p.name)}</span>`}</div>
      <div class="price">${money(p.price)}${old ? `<span class="old">${money(old)}</span>` : ""}</div>
      <span class="buy">${out ? "Stock শেষ" : "এখনই কিনুন →"}</span>
    </div>`;
  }

  return { $, esc, money, fmtDate, METHODS, methodLabel, STATUS, cleanName, avatarHtml, avFail, toast, copy, open, close, bindModals, api, pkgImg, pkgCard };
})();
