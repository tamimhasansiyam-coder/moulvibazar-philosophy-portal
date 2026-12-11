# মৌলভীবাজার সরকারি কলেজ — দর্শন বিভাগ পোর্টাল

দর্শন বিভাগের শিক্ষার্থী, শিক্ষক ও বিভাগীয় প্রশাসনের জন্য একটি বাংলা-ভিত্তিক একাডেমিক ব্যবস্থাপনা পোর্টাল।

**Production:** https://moulvibazar-philosophy-portal.pages.dev  
**Hosting:** Cloudflare Pages  
**Backend:** Supabase (PostgreSQL, Auth, RLS ও Realtime)

## কী কী কাজ করে

- শিক্ষার্থী ও শিক্ষক নিবন্ধন, লগইন এবং অনুমোদন-ভিত্তিক অ্যাকাউন্ট ব্যবস্থাপনা
- সেশন ও বর্ষভিত্তিক কোর্স নির্বাচন এবং কোর্স অফারিং ব্যবস্থাপনা
- ক্লাসের হাজিরা গ্রহণ, হাজিরার হার ও রিপোর্ট
- ক্লাস রুটিন, স্টাডি ম্যাটেরিয়াল ও নোটিশ
- শিক্ষক ডিরেক্টরি এবং শিক্ষক-শিক্ষার্থী যোগাযোগ
- প্রশাসনিক পরিবর্তনের অডিট লগ

জাতীয় বিশ্ববিদ্যালয়ের একাডেমিক কাঠামো অনুযায়ী UI-তে **সেশন** এবং **বর্ষ** ব্যবহার করা হয়; সেমিস্টারভিত্তিক UI নয়। পুরোনো ডেটাবেস কলাম বা ঐতিহাসিক রেকর্ডে `semester` নামটি সামঞ্জস্যের জন্য থাকতে পারে—এটি UI-তে সেমিস্টার চালু থাকার অর্থ নয়।

## প্রযুক্তি

- React, TypeScript, Vite
- Tailwind CSS, Lucide Icons
- Supabase PostgreSQL, Supabase Auth, Row Level Security (RLS), Realtime
- Cloudflare Pages

## অ্যাকাউন্টের ভূমিকা

| ভূমিকা | কাজের সীমা |
|---|---|
| Designated Developer / Super Admin | একমাত্র সর্বোচ্চ প্রশাসনিক পরিচয়; Department Admin নিয়োগ ও সিস্টেম-স্তরের নিয়ন্ত্রণ |
| Department Admin | বিভাগীয় প্রশাসন, শিক্ষক/শিক্ষার্থী ব্যবস্থাপনা ও একাডেমিক সেটিংস |
| Teacher | অনুমোদিত শিক্ষক-কার্যক্রম, শিক্ষার্থী ব্যবস্থাপনার নির্দিষ্ট কাজ ও একাডেমিক কনটেন্ট |
| Student | নিজের প্রোফাইল, হাজিরা, নোটিশ ও অনুমোদিত শিক্ষাসামগ্রী দেখা |

**গুরুত্বপূর্ণ:** Super Admin পরিচয় সাধারণ SQL দিয়ে তৈরি বা পরিবর্তন করা যাবে না। নির্ধারিত Developer identity ডেটাবেসে সুরক্ষিতভাবে bind করা আছে। কোনো শিক্ষার্থী বা শিক্ষক নিবন্ধন থেকে প্রশাসনিক Role পাওয়া যায় না।

শিক্ষক ও শিক্ষার্থীর নিবন্ধন প্রশাসনিক অনুমোদনের অধীন। অ্যাকাউন্টের Role এবং ডেটা-অ্যাক্সেস UI-তে লুকিয়ে রাখার ওপর নির্ভর করে না; Supabase RLS ও server-side function দিয়ে নিয়ন্ত্রিত হয়।

## হাজিরা নীতি

হাজিরার হিসাব:

\[
\text{উপস্থিতির হার} =
\frac{\text{Present} + (\text{Late} \times \text{Late Credit Weight})}
{\text{মোট অনুষ্ঠিত ক্লাস}} \times 100
\]

Late Credit Weight এবং ন্যূনতম হাজিরার হার বিভাগীয় সেটিংস থেকে নিয়ন্ত্রণ করা হয়। এগুলোকে জাতীয় বিশ্ববিদ্যালয়ের সর্বজনীন বাধ্যতামূলক নিয়ম হিসেবে এই README-তে দাবি করা হচ্ছে না। বাস্তব হাজিরা গ্রহণ শুরুর আগে বিভাগীয় প্রশাসনকে live settings যাচাই করে অনুমোদিত নীতি নিশ্চিত করতে হবে।

অভিভাবকের WhatsApp/SMS যোগাযোগ লিংক ব্যবহারকারীর ডিভাইসের মেসেজিং অ্যাপ খুলতে পারে; ব্যবহারকারী নিজে বার্তা যাচাই করে পাঠাবেন। পোর্টাল নিজে থেকে অননুমোদিত স্বয়ংক্রিয় SMS পাঠায় না।

## স্থানীয়ভাবে চালানো

প্রয়োজন: Node.js 20 বা পরবর্তী LTS সংস্করণ এবং npm।

```bash
npm install
npm run dev
```

TypeScript যাচাই ও Production build:

```bash
npm run lint
npm run build
npm run preview
```

## Environment variables

স্থানীয় development বা Cloudflare Pages build environment-এ প্রয়োজনীয় public client settings:

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_PUBLISHABLE_KEY` অথবা `VITE_SUPABASE_ANON_KEY`

**কখনোই** `SUPABASE_SERVICE_ROLE_KEY`, database password বা backup encryption key `VITE_*` variable হিসেবে, frontend code-এ বা Git repository-তে রাখবেন না। Server-side/backup ব্যবহারের secret কেবল অনুমোদিত GitHub Actions Secret বা নিরাপদ server environment-এ রাখতে হবে।

## Deployment

Production deploy হয় Cloudflare Pages-এর `main` branch থেকে।

- Build command: `npm run build`
- Build output directory: `dist`

GitHub Actions-এ TypeScript/build validation এবং Cloudflare Pages Preview checks চালানো হয়। Preview সফল হওয়া মানেই Supabase Production migration প্রয়োগ হয়েছে—এমন নয়।

## Database migrations — সতর্কতা

Migration ফাইলগুলো `supabase/migrations/`-এ রাখা আছে। তবে repository migration files এবং Supabase Production migration ledger পুরোপুরি reconciled নয়। বিশেষ করে কিছু পুরোনো migration file Git-এ থাকলেও remote ledger-এ নেই, এবং migration 029-এর SQL Production-এ যাচাই করা হলেও ledger entry নেই।

PR #55-এ প্রস্তাবিত migrations 030–034 এখনো Draft অবস্থায় আছে এবং Production-এ প্রয়োগ করা হয়নি। ওই migration-গুলোর ওপর নির্ভরশীল নতুন privacy, student-management ও attendance-retention পরিবর্তনকে বর্তমান Production-এ চালু হয়েছে বলে ধরে নেওয়া যাবে না।

তাই:

- Production-এ অন্ধভাবে `supabase db push` চালাবেন না।
- সব migration 001 থেকে ধারাবাহিকভাবে replay করবেন না।
- কোনো migration file GitHub-এ আছে মানেই সেটি Production-এ প্রয়োগ হয়েছে—এমন ধরে নেবেন না।
- নতুন migration প্রয়োগের আগে live schema, functions, triggers, grants, indexes ও RLS policy-এর সঙ্গে তুলনা করতে হবে।

বর্তমান ledger discrepancy ও নিরাপদ reconciliation ধাপের বিস্তারিত: `docs/PRODUCTION_MIGRATION_LEDGER_AUDIT.md`।

## নিরাপত্তা ও ডেটা নীতি

- Profile, attendance ও একাডেমিক ডেটার অ্যাক্সেস Supabase RLS ও অনুমোদিত RPC দ্বারা নিয়ন্ত্রিত।
- Developer/Super Admin-এর পরিচয় ও ব্যক্তিগত রেকর্ড সুরক্ষিত; অন্য কোনো Role তাকে দেখতে বা পরিবর্তন করতে পারে না।
- শিক্ষার্থীর হাজিরার ইতিহাস থাকলে অ্যাকাউন্ট নিষ্ক্রিয় করা স্থায়ী মুছে ফেলার চেয়ে নিরাপদ। Production-এ নতুন attendance-retention migration প্রয়োগের আগে migration ledger reconciliation আবশ্যক।
- কোনো বাস্তব শিক্ষার্থী-ডেটা, password, API secret বা ব্যক্তিগত backup key GitHub-এ commit করবেন না।

## Backup status

Encrypted database backup workflow এবং আলাদা Supabase Storage backup workflow রয়েছে; GitHub Actions artifact ৯০ দিন রাখা হয়। বর্তমান Supabase project-এ Storage bucket নেই। Database archive তৈরি ও archive-list validation সফল হয়েছে, কিন্তু isolated full database restore test এখনো পুনরায় সফলভাবে যাচাই করা হয়নি। তাই পূর্ণ disaster-recovery readiness দাবি করা হচ্ছে না।

Backup encryption passphrase-এর একটি নিরাপদ offline copy রাখতে হবে। শুধু GitHub Secret-এ রেখে দিলে repository access হারালে backup decrypt করা নাও যেতে পারে।

## Repository structure

- `src/` — React application, components, repositories ও Supabase client
- `supabase/migrations/` — database schema, functions, triggers ও RLS changes
- `supabase/tests/` — rollback-only SQL regression tests
- `supabase/diagnostics/` — read-only database diagnostics
- `.github/workflows/` — build, deployment, backup ও database audit workflows
- `docs/` — operational/security audit notes

