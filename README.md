# ARC — AI Creation, Customisation, Evaluation & Deployment Infrastructure

**CREATE INTELLIGENCE. PROVE PERFORMANCE.**  
*One platform. The complete AI lifecycle.*

ARC unites two equally important capabilities in one workspace:
1. **CREATE AI** — Build custom AI assistants visually, ground them in documents (PDF, TXT, DOCX, CSV), version configurations, and deploy via shareable links or website widgets.
2. **TEST AI** — Evaluate ARC assistants or authorised external AI REST/JSON endpoints, benchmark models side-by-side in Model Arena, generate reproducible Quality Passports, and upgrade failing prompts through the Improvement Engine.

---

## Project Folder Structure

```text
arc/
├── public/
│   └── widget.js                 # Embeddable website chat widget
├── supabase/
│   └── migrations/               # Production PostgreSQL + pgvector + RLS SQL migrations
├── src/
│   ├── app/                      # Next.js App Router pages & REST API routes
│   │   ├── api/                  # Auth, Workspaces, Providers, Builder, Knowledge, Testing, Arena, Passports, Deployments
│   │   ├── dashboard/            # Protected workspace application (12 modules)
│   │   ├── docs/                 # Beginner & Operator guide
│   │   ├── legal/                # Launch-ready Privacy & Terms drafts
│   │   └── share/                # Public assistant chat & Quality Passport pages
│   ├── components/               # Brand logo, 3D WebGL Hero Core, Spatial Carousel, Dashboard Shell
│   └── lib/
│       ├── ai/                   # Provider adapters (Gemini, OpenAI, Anthropic, Custom) & Assistant Runner
│       ├── auth/                 # Cookie session & workspace RBAC verification
│       ├── db/                   # SQLite schema, types & safe starter seeder
│       ├── design/               # Reusable ARC color, typography & plan tokens
│       ├── eval/                 # Deterministic evaluator & Improvement Engine
│       ├── knowledge/            # PDF/DOCX/CSV/TXT extractor, chunker & RAG retrieval
│       └── security/             # AES-256-GCM vault, scrypt passwords, SSRF guard, rate limiter
├── tests/                        # Automated unit & integration tests
├── .env.example                  # Environment variables template (no secrets)
└── package.json
```

---

## Founder Operations Manual (No Coding Required)

### 1. How to Start ARC
Open a terminal in the `arc` folder and run:
```powershell
npm.cmd install
npm.cmd run dev
```
Then open `http://localhost:3000` in your browser.
*(For production mode after building: `npm.cmd run build` then `npm.cmd run start`.)*

### 2. How to Stop ARC
Click inside the terminal window where ARC is running and press **`Ctrl + C`** (and type `Y` if asked).

### 3. How to Restart ARC
1. Press **`Ctrl + C`** to stop the running server.
2. Run `npm.cmd run dev` (or `npm.cmd run start` for production) again.

### 4. How to Connect an AI API Key (BYOK)
1. Sign in to ARC (`http://localhost:3000/login` — or click **Fill Demo** on the login page to try the starter workspace locally).
2. Click **Integration Hub** in the left sidebar.
3. Select **Google Gemini** (free tier available via Google AI Studio), **OpenAI**, or **Anthropic**.
4. Paste your API key and click **Connect & Verify**. ARC encrypts your key on the server using AES-256-GCM.

### 5. How to Create an Assistant
1. Click **AI Builder** in the left sidebar.
2. Click **New Assistant**.
3. Give it a name and write clear **System Instructions**.
4. Switch to the **Model & Parameters** tab to choose your provider and model (e.g., `gemini-2.5-flash`).
5. Click **Save Configuration**, then test it immediately in the **Live Conversation Preview** panel on the right.

### 6. How to Upload Documents (Knowledge Studio)
1. Click **Knowledge Studio** in the left sidebar.
2. Create a **Knowledge Base** (e.g., `Company Handbook`).
3. Upload a `.pdf`, `.txt`, `.docx`, or `.csv` file (up to 10 MB).
4. Use the **Retrieval Inspector** at the bottom to test which text chunks match a question.
5. Attach that Knowledge Base to your assistant in **AI Builder → Knowledge Base**.

### 7. How to Test an External AI Endpoint
1. Click **Testing Lab** → **External Endpoints**.
2. Enter your application name, public `https://` URL, HTTP method, authentication header (if any), request JSON template (with `{{input}}`), and JSON response extraction path (e.g. `choices.0.message.content`).
3. Confirm ownership/authorisation and save. *(Note: Localhost and private network IPs are automatically blocked for SSRF safety.)*
4. Switch to **Test Suites & Runs**, create a suite linked to that endpoint, add test cases, and click **Run Evaluation Campaign**.

### 8. How to Publish an Assistant
1. Click **Deployment Centre** in the left sidebar.
2. Choose your assistant, set a daily message limit, optionally restrict allowed website domains, and click **Publish Deployment**.
3. Copy the **Shareable Link** or paste the 1-line `<script>` **Widget Snippet** before `</body>` on any webpage.

### 9. How to View Logs
- **Security & Action Logs**: Open **Usage and Analytics** in the dashboard to see workspace audit events and model usage.
- **Server Logs**: View live server output directly in the terminal running `npm.cmd run dev` / `start`.

### 10. How to Back Up the Database
In local mode, all ARC data (database, uploaded documents, and local runtime keys) lives in `arc/.arc-data/`:
1. Stop ARC (`Ctrl + C`) for a clean snapshot.
2. Copy the entire `arc/.arc-data/` folder to a secure backup drive or cloud folder.
*(Never upload `.arc-data/` or `.env.local` to a public GitHub repository.)*

### 11. How to Deploy an Update
1. Pull or copy the updated project files (keeping your `.env.local` and `.arc-data/` safe).
2. Run:
   ```powershell
   npm.cmd install
   npm.cmd run build
   ```
3. Restart ARC (or push to GitHub connected to Vercel free tier).

### 12. How to Recover From Common Errors
- **"No active API key found"**: Go to **Integration Hub** and verify a key is connected with status `connected`.
- **"Destination host blocked by ARC SSRF policy"**: External endpoints must be public internet domains; `localhost`, `127.0.0.1`, and `192.168.x.x` are blocked by security policy.
- **"PDF did not yield extractable text"**: The PDF may be a scanned image without embedded text. Convert or export it as searchable PDF, DOCX, or TXT.
- **Port 3000 already in use**: Close the previous terminal running ARC, or run `npx.cmd next dev -p 3001`.

---

## Moving to Cloud Production (Supabase Auth + Google OAuth + Vercel)

### Connecting Supabase Authentication & Google OAuth
1. Create a project in the [Supabase Dashboard](https://supabase.com/dashboard).
2. In **Project Settings → API**, copy your Project URL and `anon` public key into `.env.local`:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY` (server-side only; never expose in browser code)
3. In **Authentication → URL Configuration**, set:
   - **Site URL**: `http://localhost:3000` (or your production domain)
   - **Redirect URLs**: `http://localhost:3000/auth/callback` and `https://your-domain.com/auth/callback`
4. In **Google Cloud Console → APIs & Services → Credentials**, create an **OAuth 2.0 Client ID (Web application)** with Authorized Redirect URI set to Supabase's callback (`https://<your-project-ref>.supabase.co/auth/v1/callback`).
5. In **Supabase → Authentication → Providers → Google**, enable Google and paste your Google Client ID and Client Secret.

### Optional: Moving Workspace Storage to Cloud Supabase
1. Keep your Supabase project from above.
2. Open Supabase **SQL Editor** and run the three migration files in order:
   - `supabase/migrations/001_initial_schema.sql`
   - `supabase/migrations/002_rls_policies.sql`
   - `supabase/migrations/003_pgvector_functions.sql`
3. Copy `.env.example` to `.env.local` (or set environment variables in Vercel):
   - `NEXT_PUBLIC_APP_URL`
   - `ARC_SESSION_SECRET` (random 32+ char string)
   - `ARC_ENCRYPTION_KEY` (random 32+ char string)
   - `ARC_ENABLE_DEMO_SEED=false` (recommended for public production)
   - `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`

---

## Auto-Commit & Push Updates to GitHub

Whenever you update the site, you can automatically commit and push safe changes (while ignoring `node_modules`, `.next`, `.arc-data`, and `.env.local`) in either of two ways:

1. **Watch mode (automatic on every save)**:
   - Double-click **`auto-sync-github.cmd`** in the project folder, **or** run:
     ```powershell
     npm.cmd run git:watch
     ```
   - Waits 6 seconds after your last edit, checks for sensitive files, commits with a file summary, and pushes to `origin/main`.
2. **One-shot sync**:
   ```powershell
   npm.cmd run git:sync
   ```

---

## Automated Tests

Run all unit and integration tests:
```powershell
npm.cmd test
npm.cmd run typecheck
npm.cmd run build
```
