# Phase 2 Implementation Plan (30 min target)

## 1. Calendar Konten Page (5 min)
- Route: /dashboard/kalender
- Views: monthly, weekly, table (tabs)
- Display: content_plans by date
- Actions: add plan, view details, drag-drop (future)

## 2. Content Plan CRUD (8 min)
- API: POST /api/content-plans, GET, PUT, DELETE
- Form: date picker, account dropdown, product, funnel (TOFU/MOFU/BOFU), style
- DB: content_plans table

## 3. Content Detail Page (10 min)
- 6 sections: basic info, strategy, script, scene, production, references
- Edit inline or modal
- Save to content_details table
- Link from calendar

## 4. Bank Script & Bank CEP (5 min)
- Scripts page: table from script_versions
- CEP page: table from content_ceps + content_messages
- Search/filter basic

## 5. Dashboard Stats (2 min)
- Query: COUNT(*) from content_plans, content_details
- Display in ringkasan cards

---

## Priority: Calendar + Content Plan (most visible)
Then Detail page, then Banks, then stats.

Build incrementally. Test each API before UI.
