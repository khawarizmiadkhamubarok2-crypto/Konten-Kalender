---
name: AI Generate with context bank
description: Generate script dengan AI context dari bank konten winning dan
  riset TikTok. AI menghasilkan rekomendasi Pesan + CEP + Script berdasarkan
  video yang sudah convert, bukan asal-asalan. Output di-inject gaya bahasa
  human (dari bank) agar tidak robotic. User edit setelah untuk final polish.
---

## Procedure

### 1. Collect Winning Content Bank
**Why:** AI belajar dari pola sukses (hook, body, CTA), bukan membuat dari nol atau asal robotic.
- Gather TikTok videos yang convert tinggi (engagement, conversion, viral).
- Untuk setiap video: ekstrak hook, body, CTA, funnel stage, engagement score, language notes (gaya bahasa khas brand).
- Simpan ke `/api/bank/winning-content` CRUD endpoint (POST/GET/PATCH/DELETE).
- **Rule:** Tanpa engagement score atau language analysis, bank tidak lengkap—AI akan hasilkan generic.

### 2. Run Research (Optional Pre-Phase)
**Why:** AI context semakin kaya, generate lebih targeted.
- Gunakan Repliz API untuk fetch trending TikTok (keyword produk, funnel, account spesifik).
- Simpan trending videos + engagement stats ke `/api/research` (timestamp research, keyword, top 10 videos).
- **Rule:** Research harus fresh (tidak stale data)—set auto-refresh weekly atau on-demand.

### 3. Generate Script with AI Context
**Flow:**
1. User login → klik **✨ AI Generate** halaman.
2. Isi form:
   - Product (dropdown dari database)
   - Style Konten (Viral/Trendy/Educational/Promo/Testimoni)
   - Funnel (TOFU/MOFU/BOFU)
   - Account TikTok (dropdown, dari Repliz atau manual)
   - Brief/Topic/Keyword
3. Click **Generate**.
4. Backend aksi:
   - Query winning content bank (`/bank/winning-content`) → filter by: style, funnel, language notes.
   - Query research data (`/research`) → ambil top trending angle + hook pattern.
   - Compose **system prompt** untuk AI: "Gunakan gaya bahasa ini: [extracted from bank]. Tidak boleh robotic. Inject hook pattern dari winning videos: [pattern]". Tambahkan Pesan + CEP recommendation logic.
   - Call AI provider (atau placeholder) dengan product context + bank gaya bahasa + research trending.
   - Return: **Recommended Pesan ID**, **Recommended CEP ID**, **Generated Script**.
5. Display result: script preview + Pesan/CEP breakdown.
6. **Rule:** Output harus cite sumber bank ("Based on 5 winning videos, funnel MOFU") agar user percaya bukan asal.

### 4. User Edit & Polish
**Why:** Human judgment > AI alone. Gaya bahasa bank ≈ guidance, bukan absolute.
- User baca generated script.
- User edit gaya bahasa, detail, hook, CTA sesuka hati.
- Save/publish ke Calendar atau export.
- **Rule:** Edit trace optional (agar user tau perubahan apa).

### 5. Deploy to Calendar
- Generated script masuk ke Konten Kalender untuk schedule/publish.
- Track performance vs winning content bank (engagement score).
- Update bank jika new high-performer video muncul.

---

## Implementation Checklist

- [ ] **Winning Content Bank** → `/api/bank/winning-content`
  - POST: { tiktok_url, hook, body, cta, funnel_stage, engagement_score, language_notes, created_by }
  - GET: list all, filter by funnel/style
  - PATCH: update language_notes, engagement_score
  - DELETE: remove old entries

- [ ] **Research Data** → `/api/research`
  - POST: { keyword, funnel, account_id, trending_videos: [...], created_at }
  - GET: latest research by keyword/account
  - DELETE: old research (keep last 3)

- [ ] **AI Generate Endpoint** → `/api/generate` POST
  - Input: { product_id, style_id, funnel, account_id, brief, keyword }
  - Logic:
    1. Fetch winning content bank (by style + funnel).
    2. Fetch latest research (by keyword + account).
    3. Extract language_notes + hook patterns.
    4. Build AI prompt: "Gaya bahasa: [bank]. Trending angle: [research]. Generate Pesan + CEP + Script."
    5. Call AI → return { pesan_recommendation, cep_recommendation, script }.
  - Output: { id, product_id, generated_script, pesan_id, cep_id, source_bank_count, status: "draft" }
  - **Rule:** Log AI prompt + response untuk traceability.

- [ ] **UI: AI Generate Page** → `/dashboard/generate`
  - Form inputs: product, style, funnel, account, brief, keyword.
  - Button: "Generate Script".
  - Display: script preview, recommended Pesan/CEP, source count ("Based on 5 videos").
  - Buttons: Edit, Save to Calendar, Discard.

- [ ] **Data Models** (SQLite)
  - `winning_content` { id, url, hook, body, cta, funnel_stage, engagement_score, language_notes, created_by, created_at }
  - `research` [redacted-unscanned]
