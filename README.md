# CloudApp — Free Fire Diamond Top-Up (Web)

Live site: https://cloudzone24.github.io/cloudapp/

এটা একটা static ওয়েব পেজ (HTML/CSS/JS)। GitHub Pages এ চলে। Login আর live data এর জন্য Firebase Authentication আর Realtime Database ব্যবহার করে।

## Feature
- Email/Password দিয়ে Login / Signup
- Free Fire UID দেওয়ার জায়গা (`app.js` এর ভেতরে `checkPlayerName` হলো name-check API বসানোর placeholder)
- Database থেকে live diamond package grid, সাথে Hot / Flash Sale / ডিসকাউন্ট badge
- নিজে নিজে স্ক্রল হওয়া banner slider, pop-up notice, maintenance mode
- bKash / Nagad / Rocket দিয়ে manual payment। নম্বর আর নির্দেশনা database থেকে আসে, user Sender Number আর TrxID দেয়
- Order history, live status দেখায় (Pending / Completed / Cancelled)
- Admin Panel: package যোগ/এডিট/ডিলিট, payment নম্বর, banner, notice, maintenance, order দেখা ও খোঁজা, UID/TrxID কপি, status বদলানো

## Setup
1. https://console.firebase.google.com এ একটা project খুলুন।
2. **Authentication → Sign-in method** এ গিয়ে **Email/Password** চালু করুন।
3. **Realtime Database** খুলুন। **Rules** এ `firebase/database.rules.json` এর লেখা পেস্ট করে Publish করুন।
4. (ইচ্ছা হলে) Database এর ⋮ মেনু → **Import JSON** থেকে `firebase/sample-database.json` ইমপোর্ট করুন।
5. **Project settings → Your apps → Web app (</>)** যোগ করুন। যে config পাবেন সেটা `config.js` এ বসান।
6. **Authentication → Settings → Authorized domains** এ `cloudzone24.github.io` যোগ করুন।

## নিজেকে Admin বানানো
সাইটে একটা account খুলুন। তারপর Firebase Console → Realtime Database এ `users/<your-uid>/role` এর মান `"user"` থেকে বদলে `"admin"` করুন। পেজ রিফ্রেশ করলে মেনুতে **Admin** দেখাবে।
