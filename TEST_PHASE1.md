# Phase 1 Testing Checklist

## ✅ Infrastructure Running
- Server: Express.js on port 3000
- Database: SQLite (alex.db) initialized with 19 tables + 5 brands
- API: Routes wired for auth + products CRUD

## 🧪 Test Cases

### 1. Register & Login
```bash
# Register new user
curl -X POST http://localhost:3000/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{"name":"Test User","email":"test@example.com","password":"password123"}'
# Expected: 201, JWT cookie set, user object returned

# Login
curl -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"test@example.com","password":"password123"}' \
  -c cookies.txt
# Expected: 200, JWT cookie set, user object returned
```

### 2. Products CRUD
```bash
# Get all products
curl http://localhost:3000/api/products
# Expected: 200, array of products (initially empty or with seeds)

# Create product
curl -X POST http://localhost:3000/api/products \
  -H "Content-Type: application/json" \
  -d '{"name":"Vitummy Gummy","variant":"Strawberry","brand":"Vitummy","price":49999}'
# Expected: 201, product object with ID

# Delete product
curl -X DELETE http://localhost:3000/api/products/{id}
# Expected: 200, { success: true }

# Verify deleted
curl http://localhost:3000/api/products
# Expected: product not in list
```

### 3. Database Persistence
```bash
# After restart, verify data remains:
npm stop
npm start
# Data should still exist in alex.db
```

### 4. Security
```bash
# API key not exposed in responses
curl http://localhost:3000/api/products | grep -i "key\|secret\|password"
# Expected: no secrets in output

# JWT validation
curl -X GET http://localhost:3000/api/dashboard -H "Authorization: Bearer invalid"
# Expected: 401 Unauthorized (when dashboard protected routes added)
```

## ✓ Manual Walkthrough
1. Open http://localhost:3000/login in browser
2. Register: test@example.com / password123
3. Login (should redirect or show dashboard skeleton)
4. Test product creation via UI form (dashboard page)
5. Verify product appears in list
6. Delete product, refresh, confirm removal

## Status
- **Auth:** Schema ✓, Hash ✓, JWT ✓, Routes ✓, DB ✓
- **Products:** Schema ✓, CRUD ✓, Routes ✓, DB ✓
- **Dashboard:** Skeleton ✓, Sidebar ✓, Menu ✓, Pages ✓
- **Testing:** Manual scripts ready

## Known Limitations (Phase 2)
- Express server: POC only, full Next.js stack ready in src/app
- Dashboard: Placeholder content, no data binding yet
- Workspace: Hardcoded "default-ws" for MVP
- Edit Product: UI ready, API endpoint pending
