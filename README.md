# CloudApp Top-Up — Free Fire Diamond

Cloudflare Pages + Pages Functions + D1 দিয়ে চলা Free Fire ডায়মন্ড টপ-আপ সাইট।

- **User panel** (`/`): login লাগে না। প্রথমবার ঢুকলেই UID পপ-আপ → নাম, avatar অটো আসে → উপরের header এ প্রোফাইল (Change ID সহ)। কার্ডে ক্লিক করে ৩ ধাপে চেকআউট: কনফার্ম → পেমেন্ট মেথড ও নম্বর কপি → Sender নম্বর ও TrxID দিয়ে সাবমিট।
- **Admin panel** (`/admin`): আলাদা login (শুধু `role = admin` account)। অর্ডার দেখা/স্ট্যাটাস বদলানো, প্যাকেজ ও দাম, পেমেন্ট নম্বর, notice, banner, maintenance।

ফাইল: `index.html` + `app.js` (user), `admin.html` + `admin.js` (admin), `common.js`, `style.css`, `functions/api/[[path]].js` (API), `db/schema.sql`.

GitHub `main` এ commit করলে Cloudflare Pages নিজে থেকেই deploy করে।
