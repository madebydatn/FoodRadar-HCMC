# FoodRadar HCMC - Tai lieu ban giao du an

Cap nhat: 2026-12-01
Branch hien tai: `main`
Remote: `https://github.com/madebydatn/FoodRadar-HCMC.git`
Trang tri deploy du kien: `https://madebydatn.github.io/FoodRadar-HCMC/`

## 1. Tom tat du an

FoodRadar HCMC la ung dung PWA frontend co ban do kham pha quan an TP. Ho Chi Minh va phan quan ly ca lam viec cho shipper.

Hien tai co 4283 ban ghi trong `restaurants.json` (doan chiem 3.908.091 bytes tai thoi diem ban giao).

Hai phan chinh:

1. **Frontend/website**: React 19, Vite 8, Leaflet va PWA.
2. **Mileage API**: Cloudflare Workers, Cloudflare D1, PBKDF2, bearer session va quan ly admin.

## 2. Nguoi dung va chuc nang

### Kham pha quan an
- Tai va loc `restaurants.json`.
- Tim theo ten, dia chi, danh muc va am thuc.
- Loc theo Dang mo, Da dong hoac Chua ro gio.
- Trang thai duoc tinh tu `open_time`/`close_time`, ho tro gio qua dem.
- Xem vi tri tren ban do, marker, popup va heatmap.
- Lay vi tri hien tai cua nguoi dung.
- Hien thi thoi tiet hien tai qua Open-Meteo.
- Bat/tat che do sang/toi.
- PWA co the cai tren man hinh va co cache ngoai tuyen co ban.

### Shipper log
- Dang ky, dang nhap, dang xuat va logout khi session het han/bi thu hoi.
- Cau hinh ten xe, loai nhien lieu va muc tieu hao.
- Bat dau ca voi so km bat dau.
- Them/xoa don hang voi tien don, thuong va tip.
- Ket thuc ca voi km ket thuc.
- Lay gia nhien lieu tu API, hoac cho phep gia nhien lieu thu cong theo luong xu ly hien co.
- Xem lich su ca, khoang cach, nhien lieu va chi phi.
- Admin xem thong ke, quan ly tai khoan, reset mat khau, khoa/mo khoa va xoa ca.

## 3. Cau truc thu muc

```text
FoodRadar-HCMC/
|-- .github/workflows/deploy.yml
|-- cloudflare/
|   |-- .dev.vars
|   |-- migrations/
|   |   |-- 0001_initial_schema.sql
|   |   |-- 0002_vehicle_fuel_cost.sql
|   |   `-- 0003_shipper_orders.sql
|   |-- worker/src/index.js
|   `-- wrangler.toml
|-- frontend-react/
|   |-- public/
|   |   |-- manifest.json
|   |   |-- sw.js
|   |   `-- icon/favicon assets
|   |-- src/
|   |   |-- App.jsx
|   |   |-- App.css
|   |   |-- index.css
|   |   |-- main.jsx
|   |   |-- services/restaurantService.js
|   |   `-- features/
|   |       |-- map/RestaurantMap.jsx
|   |       `-- mileage/
|   |           |-- MileageProvider.jsx
|   |           |-- mileageService.js
|   |           `-- Mileage.css
|   |-- package.json
|   |-- package-lock.json
|   `-- vite.config.js
|-- restaurants.json
|-- GEMINI_WORKFLOW_TEST.md
`-- README.md
```

## 4. Frontend

### Cong nghe
- React 19.3
- React DOM 19.3
- Vite 8.3
- Leaflet 1.9.4
- leaflet.heat 1.0.1
- ESLint 10

### Cau hinh deploy
- Vite base path: `/FoodRadar-HCMC/`.
- GitHub Actions build bang Node 22.
- Build output: `frontend-react/dist/`.
- GitHub Pages nhan artifact tu workflow `.github/workflows/deploy.yml`.
- Deploy tu dong khi push len `main`, hoac chay thu cong bang workflow dispatch.

### Bien moi truong frontend
- `VITE_MILEAGE_API_URL`: origin hoac base URL cua Mileage API, co the ket thuc bang `/api`.
- Local `.env.local` hien tai:

```text
VITE_MILEAGE_API_URL=http://127.0.0.1:8787/api
```

Bien nay phai duoc cau hinh trong GitHub Actions Variables cho build production.

### Chay local frontend

```powershell
cd D:\FoodRadar-HCMC\frontend-react
npm.cmd ci
npm.cmd run dev
```

Mac dinh Vite dung tai `http://localhost:5173/FoodRadar-HCMC/`.

### Build production

```powershell
cd D:\FoodRadar-HCMC\frontend-react
npm.cmd run build
npm.cmd run preview
```

### Du lieu quan an
- File nguon nam tai thu muc goc `restaurants.json`.
- Vite dev plugin phuc vu `/FoodRadar-HCMC/restaurants.json`.
- Build plugin copy file nay vao `dist/restaurants.json`.
- `restaurantService.js` chi nhan cac ban ghi co latitude/longitude hop le.

Khi cap nhat du lieu:
1. Sao luu file cu.
2. Xac minh JSON hop le.
3. Kiem tra cac toa do nam trong [-90, 90] va [-180, 180].
4. Build va deploy lai frontend.

## 5. Cloudflare Worker/API

### Cau hinh
- `cloudflare/wrangler.toml`
- Worker name: `foodradar-mileage-api`
- Binding D1: `DB`
- Database name: `foodradar-mileage`
- Migration directory: `cloudflare/migrations`
- D1 database ID hien tai nam trong `wrangler.toml`.

### API base
- Cac route hien tai co tien to `/api`.
- Health check: `GET /api/health`
- Auth: `/api/auth/register`, `/api/auth/login`, `/api/auth/me`, `/api/auth/logout`
- Vehicle: `/api/vehicle`
- Shift: `/api/shifts`, `/api/shifts/current`, `/api/shifts/start`, `/api/shifts/:id/end`
- Order: `/api/shifts/:id/orders`, `/api/orders/:id`
- Fuel preview: `/api/shifts/:id/preview`
- Admin: `/api/admin/overview`, `/api/admin/users`, `/api/admin/shifts`

### Authentication
- Mat khau dung PBKDF2-SHA256 voi 100.000 iterations va salt ngau nhien.
- Session dung bearer token, token goc khong luu trong database; chi luu hash.
- Session TTL: 7 ngay.
- Session co the bi revoked khi logout, het han hoac thay doi/reset tai khoan.
- Bo loc CORS lay origin tu `FRONTEND_ORIGINS`.
- Local allowed origin mac dinh cho frontend: `http://localhost:5173`.

### Chay local API

```powershell
cd D:\FoodRadar-HCMC\cloudflare
npx wrangler dev
```

Neu command chua co Wrangler, cai tam thoi bang:

```powershell
npm.cmd exec --package wrangler -- wrangler dev
```

### Migration D1

Chay tu thu muc `cloudflare`:

```powershell
npx wrangler d1 migrations apply foodradar-mileage
```

Kiem tra migration local neu can:

```powershell
npx wrangler d1 migrations apply foodradar-mileage --local
```

Thu tu migration bat buoc:
1. `0001_initial_schema.sql`
2. `0002_vehicle_fuel_cost.sql`
3. `0003_shipper_orders.sql`

### Deploy Worker

```powershell
cd D:\FoodRadar-HCMC\cloudflare
npx wrangler deploy
```

Truoc deploy, dam bao da dang nhap Cloudflare va quyen truy cap dung account/database.

## 6. Database

### Bang
- `users`: tai khoan, role va trang thai.
- `sessions`: bearer session, expiry va revoke state.
- `shifts`: ca lam viec, km, khoang cach va snapshot chi phi nhien lieu.
- `audit_logs`: lich su hanh dong quan tri.
- `rate_limits`: gioi han thao tac dang nhap/bootstrap.
- `user_vehicles`: cau hinh xe mac dinh cua tung nguoi dung.
- `shift_orders`: tien don, thuong, tip va tong thu nhap cua tung ca.

### Quan he quan trong
- `shifts.user_id -> users.id`
- `sessions.user_id -> users.id`
- `user_vehicles.user_id -> users.id`
- `shift_orders.shift_id -> shifts.id`

Xoa shift khong the thuc hien neu con shift_orders vi foreign key dung `ON DELETE RESTRICT`; phai xoa/xu ly don lien quan theo luong API hien co truoc.

## 7. Tich hop ben ngoai

- **Open-Meteo**: lay nhiet do va weather code; refresh moi 10 phut.
- **Geoapify**: cung cap tile va API key duoc khai bao trong frontend source.
- **Leaflet/Leaflet.heat**: ban do va heatmap.
- **Shopee CDN**: lay anh banner/logo tu ID du lieu quan an.
- **API gia xang dau**: `https://xangdau.nhatkhanhtech.com/api/fuel-prices/giaxanghomnay`
- **GitHub Pages**: host frontend.
- **Cloudflare Workers/D1**: host API va du lieu mileage.

## 8. Secrets va cau hinh can bao ve

Khong commit cac gia tri sau:
- `FUEL_QUOTE_SECRET`
- `BOOTSTRAP_SECRET`
- Cloudflare account credentials/token
- Geoapify API key neu muon giu rieng va rotate
- `VITE_MILEAGE_API_URL` neu deployment thay doi va duoc xem la thong tin nhay cam

Cloudflare secrets hien tai duoc tham chieu boi ma nguon:
- `FUEL_QUOTE_SECRET`
- `BOOTSTRAP_SECRET`

Cau hinh bang Wrangler:

```powershell
cd D:\FoodRadar-HCMC\cloudflare
npx wrangler secret put FUEL_QUOTE_SECRET
npx wrangler secret put BOOTSTRAP_SECRET
```

Local secret nam trong `cloudflare/.dev.vars`, file nay da duoc ignore boi Git. Ban giao can thay doi cac gia tri test/demo truoc khi su dung production; khong doc lai secret qua tai lieu nay hay log.

## 9. Trang thai kiem tra hien tai

Ngay 2026-12-01:
- `npm.cmd run build`: thanh cong.
- `npm.cmd run lint`: that bai voi 13 loi va 1 warning.
- Git working tree: sach.
- Branch: `main`.

### Lint issues can xu ly
1. `mileageService.js` co 4 cap `duplicate key`: `lastCompletedShift`, `shiftOrders`, `createShiftOrder`, `deleteShiftOrder`.
2. `MileageProvider.jsx` co React rule violations lien quan state trong effect, `Date.now()` trong render.
3. `sw.js` co 2 bien `catch (error)` khong duoc dung.
4. `vite.config.js` can cau hinh globals hoac ESLint cho `process`.
5. `main.jsx` can tach component fast-refresh neu muon dat ESLint sach.
6. `RestaurantMap.jsx` co mot React exhaustive-deps warning ve cleanup.

Khong co test tu dong trong repository hien tai. Build Vite pass, nhung chua co smoke test cho:
- Dang ky/dang nhap
- Bat/ket thuc ca
- Them/xoa don
- Quang cao gia nhien lieu
- Admin
- PWA offline
- Ban do tren mobile

## 10. Quy trinh ban giao duy tri

Theo quy tac repo hien co:
1. Kiem tra `git status`.
2. Cap nhat `main`.
3. Tao branch rieng, khong push truc tiep len `main`.
4. Xem va khoanh vung file lien quan truoc khi sua.
5. Dung thay doi toi thieu.
6. Chay build va lint.
7. Review `git diff`.
8. Commit va push branch rieng.
9. Tao Draft PR ve `main`.
10. Chi merge sau khi duoc review.

Chi tiet workflow duoc ghi tai `GEMINI_WORKFLOW_TEST.md`.

## 11. Phieu handover nhanh

### Truoc khi giao du an
- [ ] Rotate BOOTSTRAP_SECRET va FUEL_QUOTE_SECRET neu moi truong production.
- [ ] Rotate Geoapify API key neu key hien tai da bi le lo.
- [ ] Tao tai khoan admin production bang bootstrap, sau do khoa endpoint bootstrap neu API ho tro.
- [ ] Kiem tra migration D1 production da apply het.
- [ ] Kiem tra GitHub Actions variable `VITE_MILEAGE_API_URL`.
- [ ] Kiem tra CORS `FRONTEND_ORIGINS`.
- [ ] Backup D1 va `restaurants.json`.
- [ ] Chay smoke test tren mobile va desktop.

### Khi tiep nhan
- [ ] Xac nhan quyen repo GitHub.
- [ ] Xac nhan quyen Cloudflare account va D1.
- [ ] Xac nhan quyen GitHub Pages.
- [ ] Xac nhan secret va bien moi truong.
- [ ] Xac nhan domain production va API origin.
- [ ] Lap ke hoach sua lint debt.
