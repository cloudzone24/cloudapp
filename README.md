# CloudApp — Free Fire Diamond Top-Up (Android)

Kotlin + XML Android app. Firebase Authentication (Email/Password) আর Firebase Realtime Database ব্যবহার করে। Admin কোনো কিছু বদলালে সব user এর অ্যাপে সাথে সাথে দেখা যায়, অ্যাপ আপডেট লাগে না।

## Feature
- Email/Password দিয়ে Login / Signup
- Free Fire UID দেওয়ার জায়গা (UID name-check API এর জন্য `UidChecker` placeholder)
- Database থেকে live diamond package grid, সাথে Hot / Flash Sale / ডিসকাউন্ট badge
- নিজে নিজে স্ক্রল হওয়া banner slider, pop-up notice, maintenance mode
- bKash / Nagad / Rocket দিয়ে manual payment (নম্বর আর নির্দেশনা database থেকে আসে), user Sender Number আর TrxID দেয়
- Order history, live status দেখায় (Pending / Completed / Cancelled)
- অ্যাপের ভেতরেই Admin Panel: package যোগ/এডিট/ডিলিট, payment নম্বর, banner, notice, maintenance, order দেখা, UID কপি, status বদলানো

## Setup
1. https://console.firebase.google.com এ একটা project খুলুন।
2. একটা **Android app** যোগ করুন, package name দিন `com.cloudapp.fftopup`। এরপর `google-services.json` ডাউনলোড করুন।
3. **Authentication → Sign-in method** এ গিয়ে **Email/Password** চালু করুন।
4. **Realtime Database** খুলুন। **Rules** এ `firebase/database.rules.json` এর লেখা পেস্ট করে Publish করুন।
5. (ইচ্ছা হলে) Database এর ⋮ মেনু → **Import JSON** থেকে `firebase/sample-database.json` ইমপোর্ট করুন।
6. GitHub secret যোগ করুন: repo **Settings → Secrets and variables → Actions → New repository secret**
   - Name: `GOOGLE_SERVICES_JSON`
   - Value: `google-services.json` এর base64 রূপ:
     - Linux/Mac: `base64 -w 0 google-services.json`
     - Windows PowerShell: `[Convert]::ToBase64String([IO.File]::ReadAllBytes("google-services.json"))`
7. **Actions → Build APK → Run workflow** চালান (অথবা `main` এ কিছু push করুন)।
8. APK ডাউনলোড করুন **Releases** থেকে, অথবা workflow run এর **Artifacts** থেকে।

## নিজেকে Admin বানানো
অ্যাপে একটা account খুলুন। তারপর Firebase Console → Realtime Database এ `users/<your-uid>/role` এর মান `"user"` থেকে বদলে `"admin"` করুন। অ্যাপ আবার খুললে মেনুতে **Admin** দেখাবে।

## Database এর গঠন
```
settings/  maintenance, maintenanceMessage, notice{enabled,title,message}, banners[], payment{bkash|nagad|rocket{enabled,number,instructions}}
packages/{id}  name, diamonds, price, oldPrice, badge, hot, inStock, sort
orders/{id}    userId, userEmail, ffUid, packageId, packageName, price, method, senderNumber, trxId, status, createdAt
users/{uid}    email, role ("user" | "admin")
```

## নোট
- `google-services.json` কখনো repo তে commit করবেন না। এটা শুধু GitHub secret এ থাকবে।
- Release APK টা debug key দিয়ে sign করা, যাতে সরাসরি install করা যায়। Play Store এ দিতে হলে নিজের keystore লাগবে।
