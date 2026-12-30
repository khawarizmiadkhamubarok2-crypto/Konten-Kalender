---
name: Update dashboard sidebar links every phase
description: Update dashboard sidebar with working href links to new pages each
  phase. Test in incognito mode after server restart to verify navigation
  bypasses browser cache and resolves to correct routes, not hash fragments.
---

## Procedure

### 1. Identify new routes from phase implementation
List all new page routes added (e.g., `/kalender`, `/dashboard/scripts`, `/dashboard/pesan-cep`). Pitfall: forgetting a route leaves orphaned menu items; audit the phase deliverables against sidebar entries.

### 2. Locate dashboard sidebar HTML in server code
Find the section rendering sidebar menu (search for `<sidebar>`, `<nav>`, or `<ul>` within dashboard route handler). Pitfall: sidebar duplicated across files; grep for all occurrences and update the one the route actually serves.

### 3. Replace hash-based links with full href paths
Change all `href="#page-name"` to `href="/page-route"` (e.g., `href="#kalender"` → `href="/kalender"`). Remove any JavaScript navigation handlers (`javascript:navigate(...)` or onclick handlers). Pitfall: mixing hash and full href breaks navigation; use only full href.

### 4. Verify no link fragments remain
Grep for `javascript:` and `#` in sidebar HTML. Remove all client-side navigation logic from sidebar links—Express will handle routing. Pitfall: leftover onclick code re-introduces hash navigation.

### 5. Restart server
Kill running process, restart with same port: `PORT=3005 node server.js`.

### 6. Test in incognito/private mode
Open new incognito window → navigate to `/login` → login → click sidebar menu item. Verify URL bar shows full path (`/kalender`), not hash (`#kalender`). Pitfall: testing in normal mode shows cached old HTML; incognito forces fresh load.

### 7. Verify page loads and renders
Confirm clicked route displays correct page content, no blank/404. If 404, check Express route exists for that path. Pitfall: route missing causes wrong error; add route handler before updating sidebar.

## Result format

Sidebar menu renders with standard `<a href="/full-route">Label</a>` links. Each menu item, when clicked, navigates to its page and URL updates in address bar without hash. Works first click after server restart and cache clear.

## How to verify

- Click each new menu item in sidebar → URL changes to full path (not `#hash`)
- Page content loads correctly
- Refresh page → same route still works
- Test in incognito mode to rule out cache
- No browser console errors about failed navigation
