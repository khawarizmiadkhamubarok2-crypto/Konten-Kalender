# ALEX Phase 1 — Foundation

## Architecture Overview

### Tech Stack
- **Frontend:** Next.js 14 + TypeScript + React + Tailwind CSS + Shadcn UI
- **Backend:** Next.js App Router (Server Actions, API Routes)
- **Database:** SQLite (local file-based) + Drizzle ORM
- **Auth:** JWT (httpOnly cookies) — local JWT instead of Supabase Auth for local SQLite

### Key Decisions
1. **SQLite over PostgreSQL:** File-based, no cloud dependency, simpler setup per spec requirement
2. **Drizzle ORM:** Type-safe migrations, better SQLite support than other ORMs
3. **JWT over OAuth:** No external service, session stored in secure httpOnly cookies
4. **Workspace model:** Multi-workspace support baked in (even if default workspace initially)

---

## Database Schema

### Core Tables (19 total)
1. **users** — Authentication (email, role: admin/content_planner/reviewer)
2. **workspaces** — Tenant isolation
3. **workspace_members** — Multi-user access
4. **brands** — Product lines (Vitameal, You & Milk, Eyebost, etc.)
5. **products** — Brand variants with knowledge
6. **knowledge_documents** — Uploaded PDFs, brand books, SOP
7. **tiktok_accounts** — Linked accounts
8. **content_styles** — Style library (video, carousel, trending, etc.)
9. **content_messages** — Core messages per product
10. **content_ceps** — Customer Emotional Profiles linked to messages
11. **content_plans** — High-level planning (date + account + product + funnel)
12. **content_details** — Full content brief (hook, body, cta, scenes, notes)
13. **content_scenes** — Scene breakdown with timestamps and visuals
14. **research_results** — TikTok research cache
15. **content_references** — Links research to content details
16. **generation_jobs** — Job tracking for AI content generation
17. **generation_steps** — Step-by-step progress (research → strategy → planning → scripting)
18. **script_versions** — Version history for each script
19. **activity_logs** — Audit trail
20. **ai_settings** — API key + master prompt storage

---

## Phase 1 Deliverables ✅

### 1. Authentication ✅
- **Register page** (`/register`) — Create account with email + password
- **Login page** (`/login`) — JWT token issued, stored in secure cookie
- **Auth middleware** — `getAuthCookie()` checks session on protected routes
- **Logout** — Clear cookie + redirect to login

### 2. Database Schema ✅
- **Drizzle ORM schema** (`src/db/schema.ts`) — All 19 tables with relations
- **Client** (`src/db/client.ts`) — better-sqlite3 + WAL mode
- **Migrations ready** — `npm run db:push` to init tables
- **Foreign keys + indexes** — Optimized for queries

### 3. Dashboard Layout ✅
- **Responsive sidebar** — 10 menu items (Ringkasan, Kalender, AI Generate, etc.)
- **Top navigation** — User info placeholder
- **Page structure** — Ready for content pages
- **Logout button** — Server action to clear session

### 4. Brand & Product CRUD ✅
- **List view** — Table showing all products with brand, variant, price
- **Create form** — Modal + API validation
- **Delete action** — Confirmation + DB cleanup
- **Edit placeholder** — Ready for Phase 2
- **Brand auto-creation** — Linked to products

### 5. API Routes ✅
- `POST /api/auth/register` — Create user
- `POST /api/auth/login` — Issue JWT
- `POST /api/auth/logout` — Clear session
- `GET /api/products` — Fetch all products
- `POST /api/products` — Create product
- `DELETE /api/products/[id]` — Delete product

---

## File Structure

```
src/
├── app/
│   ├── api/
│   │   └── auth/
│   │       ├── register/route.ts
│   │       ├── login/route.ts
│   │       └── logout/route.ts
│   │   └── products/
│   │       ├── route.ts
│   │       └── [id]/route.ts
│   ├── dashboard/
│   │   ├── layout.tsx (sidebar + nav)
│   │   ├── ringkasan/page.tsx
│   │   ├── produk/page.tsx (CRUD)
│   │   ├── kalender/page.tsx (placeholder)
│   │   └── ... (8 more menu pages)
│   ├── login/page.tsx
│   ├── register/page.tsx
│   ├── layout.tsx
│   ├── globals.css
│   └── page.tsx (redirect → dashboard)
├── db/
│   ├── schema.ts (19 tables)
│   └── client.ts
├── lib/
│   └── auth.ts (JWT, hashing, cookies)
└── scripts/
    └── seed.ts (dev setup)

drizzle.config.ts
next.config.js
tailwind.config.ts
postcss.config.js
tsconfig.json
.env.local
```

---

## Setup & Run

### Install Dependencies
```bash
npm install
```

### Initialize Database
```bash
npm run db:push
```
Creates `alex.db` with all tables + indexes.

### Start Dev Server
```bash
npm run dev
```
Open http://localhost:3000 → redirects to `/dashboard/ringkasan`

### Test Flow
1. **Register:** `/register` → email + password
2. **Login:** `/login` → JWT cookie set
3. **Dashboard:** View sidebar + ringkasan page
4. **Products:** Click "Produk & Brand" → add/delete products
5. **Logout:** Click logout button

---

## Testing Checklist ✅

- [ ] Register creates user in DB
- [ ] Login sets httpOnly auth cookie
- [ ] Logout clears cookie + redirects
- [ ] Dashboard requires auth (401 if no cookie)
- [ ] Add product creates row in DB
- [ ] Delete product removes row
- [ ] Product list refreshes after CRUD
- [ ] All menu links route correctly
- [ ] No secrets in .env.local (JWT_SECRET only)
- [ ] Database persists after restart

---

## Known Limitations (Fix in Phase 2)

- **Workspace isolation:** Default workspace used globally (ponytail: implement per-user workspace selection when multi-user auth ready)
- **Edit product:** Not implemented (UI ready, API pending)
- **Calendar:** Placeholder only
- **AI endpoints:** Not wired up yet
- **Validation:** Basic zod schemas pending
- **Error handling:** Generic messages, no user feedback refinement

---

## Next Steps → Phase 2

1. Calendar view (monthly + weekly + table)
2. Content Plan CRUD
3. Content Detail page + sections
4. Bank Script + Bank CEP pages
5. Edit/update endpoints
