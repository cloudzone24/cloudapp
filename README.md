# CloudApp Top-Up — Free Fire Diamond

Cloudflare Pages + Pages Functions + D1 দিয়ে চলা Free Fire diamond top-up ওয়েবসাইট। Firebase লাগে না।

## গঠন
- `index.html`, `style.css`, `app.js` — ওয়েব পেজ
- `functions/api/[[path]].js` — API (login/signup, প্যাকেজ, অর্ডার, admin)
- `db/schema.sql` — D1 database এর টেবিল, `db/seed.sql` — শুরুর প্যাকেজ ও সেটিংস

## Cloudflare setup
- Pages project: `cloudapp`, GitHub repo এর `main` branch থেকে deploy হয়
- D1 database: `cloudapp-db`, Pages project এ binding নাম `DB`
- Build command নেই, output directory `/`

## Admin
সাইটে **প্রথম যে account খোলা হবে সেটাই admin** হবে। পরে অন্য কাউকে admin করতে D1 console এ:
`UPDATE users SET role='admin' WHERE email='someone@example.com';`

## UID name-check
`app.js` এর `checkPlayerName()` ফাংশনে আপনার API বসান।
