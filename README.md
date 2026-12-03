# Job Tracker Live

Describe the job you want, get a live tracker of matching roles, and track every application from saved to offer.

- **Email and password sign-in**, with a password reset by email.
- **Onboarding**: describe your search in a sentence, or pick an industry (17 options plus "Other") and fill in roles, location, job types and experience.
- **Live tracker**: roles from **JSearch (Google for Jobs)** plus free sources **The Muse**, **Remotive** (remote roles) and, optionally, **USAJOBS** and **Adzuna**, ranked by freshness and fit. Off-field roles are left out, and every link is opened first: dead or expired postings are removed.
- **Refreshes**: automatically once a day for everyone (Vercel Cron), on login if the last refresh is over 24 hours old, and whenever you press **Refresh now**.
- **Residency and fellowship mode** for medical students: pick a specialty and what you're applying for (residency, fellowship, research year or away rotation). Residency spots aren't posted on job boards, so the tracker lists official program lists from teaching hospitals, links to FREIDA, ACGME, ERAS, Thalamus, NRMP and VSLO, and keeps only real resident, fellow and research roles from live searches.
- **My applications**: a board with Saved, Applied, Interview, Offer and Closed columns, with drag and drop, dates, interview times, results and notes, a weekly goal and a response rate.
- **Schedule**: upcoming interviews, deadlines and follow-ups.

Built with Next.js 14 and Supabase (Postgres with row level security, so each person only ever sees their own data), and hosted on Vercel.

---

## Setup (about 15 minutes)

### 1. Supabase
1. In your Supabase project, open **SQL Editor → New query**, paste the contents of `supabase/schema.sql`, and press **Run**.
2. **Authentication → Sign In / Providers → Email**: make sure Email is enabled. To let people in straight after sign-up, turn **Confirm email** off (otherwise they must click a confirmation link first).
3. **Authentication → URL Configuration**:
   - **Site URL**: your Vercel address, e.g. `https://job-tracker-live-nyu.vercel.app`
   - **Redirect URLs**: add `https://job-tracker-live-nyu.vercel.app/auth/callback` and `http://localhost:3000/auth/callback`
4. **Project Settings → API**: copy the **Project URL**, the **anon public** key and the **service_role** key (keep the service role key secret).

> Supabase's built-in email sender is limited to a few sign-in emails per hour. Before sharing the site widely, add your own SMTP sender under **Authentication → Emails → SMTP Settings** (Resend or SendGrid have free tiers).

### 2. Job data keys
- **Adzuna**: sign up at <https://developer.adzuna.com>, create an app, and copy the **App ID** and **App Key** (free).
- **JSearch**: subscribe to JSearch on RapidAPI (<https://rapidapi.com/letscrape-6bRBa3QguO5/api/jsearch>) and copy your **X-RapidAPI-Key**. The free tier has a monthly request limit; each refresh uses about one request per role (up to 3).

JSearch is the main source. The Muse and Remotive need no key and are always on. USAJOBS (free key, government roles) and Adzuna are optional: leave their variables blank to skip them.

### 3. Vercel
1. **Add New → Project → Import** the `job-tracker-live` GitHub repo.
2. Under **Environment Variables**, add everything from `.env.example`:

| Name | Value |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase Project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase anon key |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase service role key |
| `ADZUNA_APP_ID` / `ADZUNA_APP_KEY` | from Adzuna |
| `JSEARCH_API_KEY` | from RapidAPI |
| `CRON_SECRET` | any long random string |

3. **Deploy**. The daily refresh in `vercel.json` runs at 11:00 UTC (6 am New York time). Vercel's free plan allows one scheduled run a day; people also get a refresh on login and with the Refresh button.
4. Put the final Vercel address into Supabase's **Site URL** and **Redirect URLs** (step 1.3) if it differs.

### 4. Run it locally (optional)
```bash
cp .env.example .env.local   # fill in the values
npm install
npm run dev                  # http://localhost:3000
npm test                     # scoring and parsing tests
```

---

## How refresh works
`lib/refresh.js` searches each of the person's roles (up to 3) on Adzuna and JSearch, removes duplicates and anything older than their "posted within" setting, scores each job (up to 50 points for freshness and 50 for fit), leaves out off-field roles, opens every link (`lib/links.js`) and removes dead or expired ones, then saves the rest. Jobs not seen for 14 days are cleared; tracked applications keep their own copy of the details.

## Files
- `app/` pages: landing, login, onboarding, dashboard, plus `api/refresh` (per person) and `api/cron` (daily, everyone)
- `lib/` sources, scoring, link checks, refresh, industries and Supabase clients
- `supabase/schema.sql` tables and row level security
