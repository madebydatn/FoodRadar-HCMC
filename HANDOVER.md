# FoodRadar HCMC - Tai lieu ban giao du an

Cap nhat: 2026-12-09
Branch hien tai: `main`
Remote: `https://github.com/madebydatn/FoodRadar-HCMC.git`
Trang tri deploy du kien: `https://madebydatn.github.io/FoodRadar-HCMC/`

## 1. Tom tat du an

FoodRadar HCMC la ung dung PWA frontend co ban do kham pha quan an TP. Ho Chi Minh va phan quan ly ca lam viec cho shipper.

Hien tai co 4283 ban ghi trong `restaurants.json` (doan chiem 3.908.091 bytes tai thoi diem ban giao).

Ba phan chinh:

1. **Frontend/website**: React 19, Vite 8, Leaflet va PWA.
2. **Mileage API**: Cloudflare Workers, Cloudflare D1, PBKDF2, bearer session va quan ly admin.
3. **Driver Dashboard**: modal tai xe voi Summary ca nhan va Demand aggregate.

## 2. Nguoi dung va chuc nang

### Kham pha quan an
- Tai va loc `restaurants.json`.
- Tim theo ten, dia chi, danh muc va am thuc.
- Loc theo Dang mo, Da dong hoac Chua ro gio.
- Trang thai duoc tinh tu `open_time`/`close_time`, ho tro gio qua dem.
- Xem vi tri tren ban do, marker, popup va heatmap toan ban do voi 2 che do (`density` - Mat do, `demand` - Da tung nhan), khong loc theo ban kinh GPS, an marker nha hang khi bat heatmap va khoi phuc khi tat.
- Lay vi tri hien tai cua nguoi dung.
- Hien thi thoi tiet hien tai qua Open-Meteo.
- Bat/tat che do sang/toi.
- PWA co the cai tren man hinh va co cache ngoai tuyen co ban.

### Shipper log
- Dang ky, dang nhap, dang xuat va logout khi session het han/bi thu hoi.
- Cau hinh ten xe, loai nhien lieu va muc tieu hao.
- Bat dau ca voi so km bat dau.
- Them/sua/xoa don hang voi tien don, thuong va tip.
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
|   |   |-- 0003_shipper_orders.sql
|   |   `-- 0004_order_location_reports.sql
|   |-- worker/src/
|   |   |-- index.js
|   |   |-- dashboard.js
|   |   `-- dashboardTime.js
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
|   |       |-- dashboard/
|   |       |   |-- DashboardModal.jsx
|   |       |   `-- components/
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
- Recharts 3.11.3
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
- Dashboard: `GET /api/dashboard/summary?period=7d`, `GET /api/dashboard/demand?period=30d`

### Dashboard
- Dashboard mo bang modal toan man hinh, khong tao route moi.
- Summary yeu cau Bearer token va chi tra du lieu cua tai khoan trong session.
- Demand yeu cau Bearer token va chi tra aggregate; khong tra user ID hoac toa do.
- Cac order rows the hien thu nhap da ghi nhan; schema hien tai khong xac nhan da nhap du moi don.
- Shift completed khong co order rows co thu nhap chua xac dinh, khong mac dinh bang 0.
- API response khong duoc cache; Worker dat `Cache-Control: no-store`.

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
4. `0004_order_location_reports.sql`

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
- `order_location_reports`: cac luot ghi nhan vi tri da lam tron theo grid.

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

Ngay 2026-12-23 (toi uu vong doi iOS PWA, tach dong ho va cap nhat marker incremental):
- Nguyen nhan da xac minh:
  - `App.jsx` chay `setInterval(..., 1000)` cap nhat `currentTime` moi giay, khien toan bo `<App />` (gom danh sach ~4.283 quan va `<RestaurantMap>`) re-render moi giay.
  - `RestaurantMap.jsx` chay `markersLayer.current.clearLayers()` va tao lai toan bo ~4.283 marker + popup + listener moi khi `restaurants` doi identity (moi 60s khi `statusTime` cap nhat); effect chon quan cung phu thuoc `[restaurants]` nen bi `map.closePopup()` va `map.stop()` moi phut.
  - Chua co co che tam dung timer khi xuong nen, phuc hoi kich thuoc/layer Leaflet khi quay lai foreground, hay luu/khoi phuc trang thai giao dien khi iOS WebKit giai phong tien trinh.
- Thay doi da thuc hien:
  - Them `frontend-react/src/features/navigation/pwaLifecycle.js` & `pwaLifecycle.test.js`: `getMsUntilNextMinute` can chinh dung moc dau phut, `formatVietnamClockHHmm` (`HH:mm`), `shouldRefreshStatus`, va `loadPersistedUiState`/`savePersistedUiState` (luu `search`, `status`, `selectedRestaurantId`, `mapCenter`, `mapZoom`, `showHeatmap`, `heatMode` vao `localStorage`, khong luu du lieu nhay cam).
  - Them `frontend-react/src/components/HeaderClock.jsx` (`memo`): quan ly dong ho `HH:mm` doc lap bang `setTimeout` den dau phut tiep theo, tam dung khi `document.hidden`, dong bo ngay khi quay lai foreground (`visibilitychange`, `pageshow`, `focus`, `online`) va chi `setNow` khi doi phut.
  - Cap nhat `frontend-react/src/App.jsx`: dung `<HeaderClock />` (loai bo re-render moi giay cua `App`), tam dung timer `statusTime` khi an va dong bo lai theo thoi gian thuc khi quay lai foreground, luu/khoi phuc `search`, `status`, `selectedRestaurantId`.
  - Cap nhat `frontend-react/src/features/map/RestaurantMap.jsx`: cap nhat marker incremental trong `markersById` (chi tao/xoa marker khi ID thay doi, chi doi style/badge khi `operatingStatus` doi, giu nguyen highlight quan dang chon), bo `restaurants` khoi dependency cua effect chon quan, luu/khoi phuc `mapCenter`/`mapZoom`/`showHeatmap`/`heatMode`, va them `recoverMapOnForeground` goi `map.invalidateSize({ pan: false })` + kiem tra gan lai tile/markers/heatmap/GPS layer neu bi tach khi quay lai foreground (khong reload trang).
- Ket qua kiem thu va build:
  - `node --test src/features/dashboard/*.test.js src/features/map/*.test.js src/features/navigation/*.test.js`: **54 pass, 0 fail** (gom 4 test moi trong `pwaLifecycle.test.js`).
  - `npm.cmd exec -- eslint src/components/HeaderClock.jsx src/features/map/RestaurantMap.jsx src/features/navigation/pwaLifecycle.js src/features/navigation/pwaLifecycle.test.js`: **0 errors, 0 warnings**.
  - `npm.cmd run build`: **pass** (`✓ built in 875ms`, 648 modules transformed).
- Chua kiem chung tren iPhone that: chua thu nghiem PWA Standalone tren thiet bi iOS vat ly (chuyen qua lai ShopeeFood Driver / TikTok, nen lau, mat mang khi o nen, hoac iOS WebKit kill tien trinh) nen khong tuyen bo da khac phuc hoan toan loi man hinh den iOS.

Ngay 2026-12-23 (doi Thu nhap/gio thanh Thuc nhan/gio va cai thien nhan bieu do):
- Cong thuc moi cua **Thực nhận/giờ**: `SUM(income_after_fuel) / SUM(valid_shift_hours)` (trong do `income_after_fuel = getIncome(row) - Number(row.fuel_cost)`), dung chung quy tac `income_after_fuel` hien co, khong tinh trung binh cong tung ca va giu nguyen gia tri am neu thuc nhan am.
- Quy tac du lieu hop le & coverage: chi tinh ca `completed` co du thu nhap hop le, chi phi nhien lieu (`fuel_cost` khong null/undefined), va `started_at`/`ended_at` hop le voi `ended_at > started_at`. Ca thieu xang, thieu timestamp, thoi luong `<= 0` hoac `active` bi loai khoi phep tinh va phan anh dung trong `coverage`; ngay khong co ca giu la `0` (khac voi ngay co ca nhung thieu du lieu la `null` / `incomplete`).
- Thay doi backend (`cloudflare/worker/src/dashboard.js`):
  - `buildEfficiency`: cap nhat `income_per_hour` su dung `afterFuelAndHours` va `getAfterFuel`, tra ve `total_after_fuel` va `total_hours`.
  - `summarizeDaily`: cap nhat `income_per_hour_total_after_fuel` dong bo voi API va frontend cho ca 4 bo loc `today`, `7d`, `30d`, `month` theo gio Viet Nam (`+07:00`).
- Thay doi frontend:
  - `frontend-react/src/features/dashboard/DashboardModal.jsx`: doi nhan KPI, tieu de bieu do, legend, tooltip thanh `Thực nhận/giờ`, `Thực nhận/giờ theo ngày`, `Tổng thực nhận`, `Tổng giờ làm việc` (`VND/giờ`); bat `showPointLabels: true` cho bieu do `Thực nhận/giờ theo ngày`.
  - `frontend-react/src/features/dashboard/incomeChartData.js`: cap nhat `prepareDailyHourlyIncomeData` dung `income_per_hour_total_after_fuel`.
  - `frontend-react/src/features/dashboard/chartFormatters.js` & `frontend-react/src/features/dashboard/components/AreaLineChart.jsx`: them `selectVisiblePointLabelIndices` va `<LabelList>` hien thi nhan gia tri rut gon (`85k`, `-15k`, `1,2 tr`) tu giam mat do tren man hinh hep (`320-430px`), co `stroke` nen de doc tren Light/Dark Mode va ne mep tren/trai/phai.
- Test da viet va ket qua thuc te:
  - `cloudflare/worker/test/dashboard.test.js`: kiem tra 1 ca (180k/2h = 90k/h), 2 ca (400k/5h = 80k/h), tru xang 1 lan, thieu xang, thieu/0/am timestamp, `active`, thuc nhan am (-15k/h), ngay rong vs thieu du lieu, va `handleDashboardSummary` qua SQLite voi `today`/`7d`/`30d`/`month`. Ket qua `node --test test/*.test.js`: **35 pass, 0 fail**.
  - `frontend-react/src/features/dashboard/chartFormatters.test.js` & `incomeChartData.test.js`: kiem tra so am/nho/lon, `selectVisiblePointLabelIndices` giam mat do tren 320px/30 ngay va bo qua `null`/`incomplete`, `prepareDailyHourlyIncomeData`. Ket qua `node --test src/features/dashboard/*.test.js src/features/map/*.test.js src/features/navigation/*.test.js`: **50 pass, 0 fail**.
  - ESLint tren cac file Dashboard sua/them: **0 errors, 0 warnings**.
  - `npm.cmd run build`: **pass** (`✓ built in 891ms`, 646 modules transformed).
- Noi dung chua kiem thu thuc te: chua kiem thu truc quan tren trinh duyet voi tai khoan dang nhap that o cac kich thuoc `320px`, `375px`, `390px`, `430px`, desktop `>=1024px` (Light/Dark Mode) va chua kiem thu tren iPhone/Safari iOS that.
- Trang thai: da sua va kiem thu unit test/lint/build local tren `main`; khong commit, push, merge hay deploy.

Ngay 2026-12-23 (bo sung Thu nhap trung binh/gio vao Dashboard):
- Doi chieu `git fetch origin main`: local `main` va `origin/main` khop nhau (`0 0`), chi chua cac thay doi local chua commit tu task cai thien nhan bieu do Dashboard ngay 2026-12-23.
- Backend (`cloudflare/worker/src/dashboard.js`):
  - Them `getShiftHours(row)` tinh thoi gian lam viec theo gio tu `started_at` va `ended_at` cua ca `completed` hop le; loai tru ca thieu moc thoi gian, thoi luong `<= 0` hoac timestamp khong hop le.
  - Bo sung `efficiency.income_per_hour` (`value`, `unit: 'VND/giờ'`, `coverage`, `total_income`, `total_hours`) tinh bang `Tong thu nhap / Tong so gio lam viec` (khong lay trung binh cong tung ca).
  - Bo sung vao `summarizeDaily`: `income_per_hour`, `income_per_hour_total_income`, `income_per_hour_total_hours`, `income_per_hour_coverage` theo tung ngay mui gio Viet Nam (`+07:00`), dong bo voi ca 4 bo loc (`today`, `7d`, `30d`, `month`).
- Frontend:
  - Them `prepareDailyHourlyIncomeData` trong `frontend-react/src/features/dashboard/incomeChartData.js` (giu ngay khong co ca la `0`, ngay co ca thieu du lieu la `null` + `income_per_hour_incomplete: true`).
  - Bo sung `getTooltipExtras` trong `frontend-react/src/features/dashboard/components/AreaLineChart.jsx` de tooltip hien thi day du ngay, thu nhap trung binh/gio, tong thu nhap va tong gio lam viec.
  - Bo sung the KPI `Thu nhập trung bình/giờ` (`VND/giờ`) va bieu do `Thu nhập trung bình/giờ theo ngày` trong muc `Hiệu quả công việc` cua `frontend-react/src/features/dashboard/DashboardModal.jsx`, cap nhat luoi `.dashboard-efficiency-grid` sang 3 cot tren desktop trong `frontend-react/src/features/dashboard/dashboard.css`.
- Test da viet va ket qua thuc te:
  - `cloudflare/worker/test/dashboard.test.js`: them 4 test cases (tong thu nhap / tong gio, loai tru ca thieu/khong hop le/active, tinh doc lap theo ngay & phan biet ngay rong voi thieu du lieu, va `handleDashboardSummary` qua SQLite voi `today`/`7d`/`30d`/`month` theo gio Viet Nam). Ket qua `node --test test/*.test.js`: **35 pass, 0 fail**.
  - `frontend-react/src/features/dashboard/incomeChartData.test.js`: them test `prepareDailyHourlyIncomeData`. Ket qua `node --test src/features/dashboard/*.test.js src/features/map/*.test.js src/features/navigation/*.test.js`: **49 pass, 0 fail**.
  - ESLint tren cac file Dashboard sua/them: **0 errors, 0 warnings**.
  - `npm.cmd run build`: **pass** (`✓ built in 865ms`, 646 modules transformed).
- Trang thai: da sua va kiem thu local tren `main`; khong commit, push, merge hay deploy.

Ngay 2026-12-23 (cai thien nhan va kha nang doc bieu do Dashboard):
- Xac nhan repository `D:\FoodRadar-HCMC`, branch `main`, commit nen `16fb8e1`, worktree sach truoc khi sua. Recharts dang cai: `3.11.3`.
- Muc tieu: ra soat va cai thien toan bo nhan truc X, truc Y, Tooltip, Legend va ma tran Thu x gio tren Dashboard (uu tien iPhone/iOS, giu nguyen logic nghiep vu, khong doi cong thuc, khong chuyen `null` thanh `0`, khong noi xuyen qua du lieu thieu).
- Cac van de da xac minh trong source:
  - Truc X (`AreaLineChart.jsx`): `minTickGap={24}` co dinh va thieu `padding`/`margin.right` phu hop khien nhan o hai dau de bi cat tren man hinh hep; bieu do theo gio (`0:00`..`23:00`) va 30 ngay de chong nhan tren mobile; tuan 1 ngay (`7/12–7/12`) lap ngay khong can thiet.
  - Truc Y (`AreaLineChart.jsx`): `width={64}` voi `formatCurrency(value, '')` chiem nhieu dien tich tren mobile va de cat so lon; thieu `allowDecimals={false}` cho don vi `luot` (co the sinh moc thap phan nhu `0,5`); chua co chi bao don vi truc Y tren khung bieu do.
  - Tooltip (`AreaLineChart.jsx`): bieu do ngay, gio, thu chua format tieu de tieng Viet (hien tho ISO date, so gio `14` hoac so thu `1..7`); dung mau chu theo `item.color` (nhu `#f59e0b`) gay do tuong phan thap tren Light/Dark Mode; thieu `allowEscapeViewBox`/`maxWidth` de tran viewport mobile.
  - Legend (`AreaLineChart.jsx` & `DashboardModal.jsx`): nhan `Chi phi` chua ro la `Chi phi nhien lieu`; `flex-wrap: nowrap` phai cuon ngang khi co nhieu chuoi.
  - Ma tran Thu x gio (`DemandMatrix.jsx`): `title` va `aria-label` dung `${weekday}` so (`1..7`) thay vi `Thu 2..Chu nhat`; chua co thao tac cham xem chi tiet o tren iPhone; co chu `9px` nho tren mobile.
- Thay doi da thuc hien:
  - Them `frontend-react/src/features/dashboard/chartFormatters.js` chua cac helper thuan tuy: `formatShortDate`, `formatFullDate`, `formatWeekdayLabel`, `formatHourLabel`, `formatWeekTickLabel`, `formatCompactVnd`, `formatYAxisTick`, `formatChartValue`, `formatTooltipSeriesEntry`, `formatDefaultTooltipTitle`, `getYAxisWidth`, `getXAxisConfig`.
  - Cap nhat `frontend-react/src/features/dashboard/components/AreaLineChart.jsx`: do chieu rong thuc te qua `ResizeObserver` de tu dieu chinh mat do truc X (`ticks` theo gio `0h/6h/12h/18h/23h` tren mobile, `preserveStartEnd` + `minTickGap` cho ngay/tuan, `interval={0}` cho `T2..CN`), `width` truc Y dong (`34-58px`) voi don vi gon `k`/`tr` va `allowDecimals={unit !== 'luot'}`, hien nhan `Don vi: ...`, Tooltip co tieu de tieng Viet day du, color swatch + chu tuong phan cao cho Light/Dark Mode, gioi han `allowEscapeViewBox={{ x: false, y: false }}` va `maxWidth`, giu nguyen `filterNull={false}`, `connectNulls={false}` va trang thai `Chưa đủ dữ liệu` / `Chưa xác định`.
  - Cap nhat `frontend-react/src/features/dashboard/components/DemandMatrix.jsx`: sua `title`/`aria-label` sang `Thứ 2`..`Chủ nhật`, them trang thai cham/chon o tren mobile va thang cuong do `Ít` – `Nhiều`.
  - Cap nhat `frontend-react/src/features/dashboard/DashboardModal.jsx`: doi nhan chuoi `Chi phí` thanh `Chi phí nhiên liệu`, truyen `isWeekly={isWeeklyIncomeChart}` cho bieu do thu nhap theo tuan va dung formatter thong nhat.
  - Cap nhat `frontend-react/src/features/dashboard/dashboard.css`: bo cuc `.dashboard-chart-header` / `.dashboard-chart-legend` (`flex-wrap: wrap`), `.dashboard-chart-unit`, `.dashboard-chart-tooltip-*` an toan viewport & Light/Dark Mode, nang co chu ma tran len `11px` va style `.dashboard-matrix-footer`.
- Test da viet: `frontend-react/src/features/dashboard/chartFormatters.test.js` (7 test cases: ngay, tuan full/partial, gio/thu, gia tri lon/nho/0/null, incomplete, tooltip nhieu chuoi, mat do truc X/Y mobile vs desktop).
- Lenh da chay va ket qua thuc te:
  - `node --test src/features/dashboard/*.test.js src/features/map/*.test.js src/features/navigation/*.test.js` (tai `frontend-react`): 48 pass, 0 fail (gom 25 test dashboard, 5 test map, 18 test navigation).
  - `npm.cmd exec -- eslint src/features/dashboard/DashboardModal.jsx src/features/dashboard/components/AreaLineChart.jsx src/features/dashboard/components/DemandMatrix.jsx src/features/dashboard/chartFormatters.js src/features/dashboard/chartFormatters.test.js`: 0 errors, 0 warnings.
  - `npm.cmd run build`: pass (`✓ built in 1.19s`, 646 modules transformed).
- Kiem tra giao dien & cac phan can kiem thu thu cong:
  - Chua the chay browser smoke test cho Dashboard authenticated vi khong co tai khoan dang nhap / local API session va `webview_browser` khong ho tro mock route (`page.route`) hay `localStorage` injection.
  - Can kiem thu thu cong tren du lieu that o cac kich thuoc `320px`, `375px`, `390px`, `430px` va desktop `>=1024px` (Light Mode & Dark Mode), va tren iPhone/Safari iOS that (vi chua kiem thu tren thiet bi iOS vat ly).
- Trang thai: da sua va kiem thu unit test/lint/build local tren `main`; khong commit, push, merge hay deploy.

Ngay 2026-12-09 (bao toan GPS qua vong doi map va dong bo overlay History):
- Xac nhan repository `D:/FoodRadar-HCMC`, branch `main`, commit nen `a71cdb8946780bbf3e54ab2fdf7b61eb85c29240`; worktree sach truoc khi sua.
- Dieu tra vong doi: `MileageHeader` mo Auth/Mileage bang portal, Dashboard la modal sibling, khong doi dieu kien render map. `App` van render `RestaurantMap` trong cung dieu kien `!loading && !error`; khong co `key` thay doi theo modal. `RestaurantMap` chi goi `map.remove()` trong cleanup effect khoi tao map. Do do chuoi mo/dong Mileage khong tu remount `App`/`RestaurantMap` theo source; browser smoke cung giu nguyen node map va Leaflet ID.
- GPS truoc sua nam trong `useState` cua `RestaurantMap`; `userLocationLayer` la ref cuc bo va marker/circle chi duoc ve truc tiep trong callback `locationfound`. Neu map bi remount/reinitialize, GPS state va layer co the mat, va khong co effect ve lai tu GPS da lay. `setGpsPosition(null)` chi duoc goi sau khi `onMarkOrderLocation()` resolve thanh cong. GPS qua 2 phut/accuracy tren 1000m chi vo hieu hoa thao tac danh dau; expiry khong tu xoa GPS hay layer.
- Race History da xac minh bang regression test do: X cleanup co the da chay timer va goi `history.back()`, nhung `popstate` den tre. Neu cung overlay ID duoc dang ky lai truoc event, handler cu dua vao `event.state` va dong nham overlay vua mo. Race nay co the lam sai dong mo overlay; source/mock test khong chung minh no truc tiep xoa GPS hay da gay reload tren iOS.
- Giai phap GPS: dua `gpsPosition` len state cua `App`, truyen xuong `RestaurantMap`; effect dong bo `userLocationLayer` tu gia tri prop khi map mount lai va moi khi GPS thay doi. Layer cu duoc clear truoc khi tao accuracy circle va position marker nen khong bi nhan doi. Khong goi lai geolocation de phuc hoi; giu nguyen `enableHighAccuracy`, `timeout: 12000`, `maximumAge: 10000`, gioi han 2 phut/1000m va chi xoa GPS sau khi ghi nhan vi tri thanh cong.
- Giai phap History: moi lan dang ky co registration generation; neu overlay mo lai khi back cu dang cho, `popstate` cu khong dong nham generation moi, phuc hoi entry marker neu can va tiep tuc mot Back moi da duoc yeu cau. Mo lai truoc khi timer chay van huy timer cu. Khong them delay moi.
- File sua/them: `frontend-react/src/App.jsx`, `frontend-react/src/features/map/RestaurantMap.jsx`, them `frontend-react/src/features/map/userLocationLayer.js`, them `frontend-react/src/features/map/userLocationLayer.test.js`, `frontend-react/src/features/navigation/overlayBackManager.js`, `frontend-react/src/features/navigation/overlayBackManager.test.js`, va `HANDOVER.md`. Khong sua API, database, schema, GPS request options hay styles.
- Regression tests: `userLocationLayer.test.js` kiem tra ve marker + accuracy circle tren layer map moi (phuc hoi tu GPS state co san), GPS update thay layer cu khong tao duplicate, xoa layer khi state null, va giu quy tac GPS expiry/accuracy. `overlayBackManager.test.js` mo phong X -> timer/back dang pending -> mo lai cung overlay -> vuot/back, popstate tre, mo lai truoc timer, back stack thu tu va 20 chu ky. Edge swipe tests hien co tiep tuc kiem tra gesture doc, Leaflet/vung cuon/form va iOS/PWA detection.
- Lenh da chay:
  - `node --test` (frontend-react): 44 pass, 0 fail.
  - `npm.cmd run build` (frontend-react): pass, Vite build 645 modules.
  - `npm.cmd exec -- eslint src/features/map/RestaurantMap.jsx src/features/map/userLocationLayer.js src/features/map/userLocationLayer.test.js src/features/navigation/edgeSwipeBack.js src/features/navigation/edgeSwipeBack.test.js src/features/navigation/overlayBackManager.js src/features/navigation/overlayBackManager.test.js src/features/navigation/useOverlayBack.js` (frontend-react): pass.
  - ESLint gom tat ca file sua, bao gom `src/App.jsx`: con 1 loi co san tai effect goi `setSuggestions` (line 665), khong nam trong thay doi GPS/History. `npm.cmd run lint`: 10 errors, 2 warnings da ton tai trong `public/sw.js`, `App.jsx`, `MileageProvider.jsx`, `main.jsx`, `vite.config.js`.
  - `git -c core.whitespace=cr-at-eol diff --check`: pass (RestaurantMap.jsx dung CRLF; plain `git diff --check` xem ky tu CR la whitespace).
- Browser smoke tren integrated desktop browser voi geolocation mock: lay GPS mot lan, sau do lap 20 chu ky dong X -> mo lai -> history-back; cuoi cung van co 1 position marker + 1 accuracy circle, geolocation chi duoc goi 1 lan, `App`/map DOM va Leaflet ID van giu nguyen, modal dong va URL khong doi. Kiem tra them viewport responsive 390x844: map ID va hai layer GPS van con sau dong/mo/back. Day la browser automation voi GPS gia lap, khong phai GPS that hay native iOS gesture.
- Chua xac nhan tren iPhone/iPad that: Safari iOS native edge swipe, standalone PWA, hoac GPS that. Chua co tai khoan dang nhap de chay Mileage panel/Dashboard authenticated; browser flow dung Auth modal cua MileageHeader. Chua the ket luan race History la nguyen nhan truc tiep cua mat GPS tren may nguoi dung; code truoc sua cho thay state/layer co the mat neu map bi remount, nhung chuoi modal khong remount map theo source va browser smoke.
- Trang thai: da sua va kiem thu local tren `main`; khong commit, push, merge hay deploy.

Ngay 2026-12-09 (dong bo edge swipe back va quan ly History overlay):
- Xac nhan repository `D:/FoodRadar-HCMC`, branch `main`, commit nen `f271500e768edd75939ac7022a72d132757e6e6d`; worktree sach truoc khi sua.
- Nguyen nhan goc da xac minh tu source: custom edge swipe duoc dang ky tren `window` vo dieu kien trong khi iOS Safari cung co native edge-back. Custom handler goi `triggerTopOverlayBack()` -> `history.back()`, con native edge-back co the tu di chuyen browser history va phat `popstate`; truoc thay doi khong co khoa mot back dang cho, nen hai nguon co the tranh chap truoc khi `popstate` cap nhat overlay stack. Day la loi dong bo da xac minh trong implementation; khong co thiet bi iOS de tai hien va khang dinh document reload cu the cua nguoi dung.
- Phan biet reload/remount/fetch theo source: `App` van duoc render truc tiep trong `MileageProvider` va khong co `key`/conditional remount; Dashboard chi render modal ben canh `App`. Danh sach nha hang chi goi `getRestaurants()` trong effect mount `[]` tai `App.jsx`. Vi vay, overlay state change don thuan khong goi lai API; document navigation/reload hoac remount `App` moi chay lai fetch nay. Service Worker chi network-first cho navigation va `restaurants.json`, khong tu tao request danh sach nha hang.
- Co che sua: tao `createOverlayBackManager()` de quan ly stack va listener `popstate` duy nhat; khoa back dang cho cho den khi nhan `popstate`, chi dong top overlay khi history state da roi khoi entry tuong ung, va huy timer history back neu overlay duoc mo lai. `useOverlayBack` cap nhat callback bang `useLayoutEffect` de tranh callback cu. Tat custom touch gesture tren iOS browser (bao gom iPadOS desktop mode) de native edge-back xu ly mot lan qua history entry cua overlay; van giu custom gesture tren PWA standalone, Android va cac browser khac.
- File thay doi: `frontend-react/src/App.jsx`, `frontend-react/src/features/navigation/edgeSwipeBack.js`, `frontend-react/src/features/navigation/edgeSwipeBack.test.js`, `frontend-react/src/features/navigation/useOverlayBack.js`, them `frontend-react/src/features/navigation/overlayBackManager.js`, them `frontend-react/src/features/navigation/overlayBackManager.test.js`, va `HANDOVER.md`. Khong thay doi `App.css`, component Dashboard/Mileage, Provider du lieu nha hang, API hay Service Worker.
- Regression test: 13 test navigation pass; bao gom mot gesture/touchend chi goi Back mot lan, iOS browser dung native trong khi standalone PWA dung custom, khoa duplicate Back, `popstate` chi dong top overlay khi entry mismatch, dong X va cleanup history, 20 chu ky mo/dong voi mot listener, callback moi thay callback cu, huy gesture doc, va bo qua Leaflet/cuon ngang/input.
- Lenh da chay:
  - `node --test src/features/navigation/edgeSwipeBack.test.js src/features/navigation/overlayBackManager.test.js` (frontend-react): 13 pass, 0 fail.
  - `npm.cmd exec -- eslint src/features/navigation/edgeSwipeBack.js src/features/navigation/edgeSwipeBack.test.js src/features/navigation/useOverlayBack.js src/features/navigation/overlayBackManager.js src/features/navigation/overlayBackManager.test.js` (frontend-react): pass.
  - `npm.cmd run build` (frontend-react): pass, Vite build 644 modules.
  - `npm.cmd run lint` (frontend-react): fail voi 10 errors va 2 warnings co san ngoai pham vi; gom `public/sw.js`, `App.jsx` (effect tao suggestions, hien tai line 664), `MileageProvider.jsx`, `main.jsx`, `vite.config.js`. Lint truc tiep cac file navigation da sua pass.
  - `git diff --check`: pass.
- Browser smoke test tren integrated desktop browser: mo/dong Mileage Auth modal 20 lan bang X va 20 lan bang history back; 0 request moi toi `restaurants.json`, so card giu nguyen 1546, nut/modal dong dung, `main.app` van la DOM node hien huu, va Performance chi co mot navigation entry `navigate`. Lap lai kiem tra voi tim kiem `Ốc Bươu Nhồi Thịt`: van 1 ket qua va keyword duoc giu sau ca hai kieu Back. Chua dang nhap tai khoan nen khong mo Dashboard/Mileage panel xac thuc; khong kiem tra map zoom truc tiep. Cac lan browser history back la smoke test UI, khong phai vuot touch vat ly.
- iOS thuc te: chua kiem tra tren iPhone/iPad Safari hoac iOS PWA standalone. Unit tests chi kiem tra nhan dien platform va logic history; native gesture/device behavior va browser/PWA runtime van can xac minh tren thiet bi that.
- Trang thai: da sua va test local tren `main`; chua commit, push, merge hay deploy.

Ngay 2026-12-09 (bo sung chuc nang sua don hang da luu):
- Muc tieu va nguyen nhan: cho phep tai xe chinh sua lai cuoc chuyen (`fare`), thuong (`bonus`) va tip (`tip`) cua don hang da luu tai ca 2 vi tri: danh sach don hang trong ca dang hoat dong va chi tiet lich su ca da ket thuc.
- API moi: `PATCH /api/orders/:id` trong `cloudflare/worker/src/index.js`:
  - Yeu cau Bearer token (`requireAuth`), kiem tra quyen so huu qua `EXISTS (SELECT 1 FROM shifts s WHERE s.id = shift_orders.shift_id AND s.user_id = ?)` bang SQL bind parameters.
  - Validate 3 khoan tien (`fare`, `bonus`, `tip`) la so nguyen an toan khong am (`Number.isSafeInteger(v) && v >= 0`) va tong `total_income` la so nguyen an toan; dung chung helper `parseOrderAmounts()` voi `handleCreateShiftOrder`.
  - Cap nhat truc tiep `shift_orders` (`fare`, `bonus`, `tip`, `total_income`), khong doi `id`, `shift_id`, `created_at`, khong tao ban ghi moi; cho phep sua don thuoc ca `active` va `completed`; tra 404 neu don khong ton tai hoac khong thuoc nguoi dung.
  - Khong thay doi schema/migration, khong thay doi API them/xoa don va cong thuc tinh chi phi nhien lieu.
- Frontend (`frontend-react/src/features/mileage/`):
  - Them `mileageApi.updateShiftOrder(token, orderId, order)` trong `mileageService.js`.
  - Them nut **Sua** canh nut **Xoa** cho tung don hang o ca dang chay va lich su ca; form sua inline (`OrderCard`) dien san `fare`, `bonus`, `tip`, co nut **Luu thay doi** va **Huy**, tach biet hoan toan voi state form them don dang nhap.
  - Ca dang hoat dong goi `invalidateOrderState()` va `loadOrders(currentShift.id)` (qua `replaceOrders`) de vo hieu hoa preview chi phi nhien lieu khi danh sach don thay doi; lich su ca tai lai `historyOrders` ma giu nguyen `selectedHistoryShiftId`, cap nhat tong thu nhap tuong ung va giu lai form/du lieu dang sua neu API loi.
- File thay doi/them moi: `cloudflare/worker/src/index.js`, `cloudflare/worker/test/orders.test.js`, `frontend-react/src/features/mileage/mileageService.js`, `frontend-react/src/features/mileage/MileageProvider.jsx`, `frontend-react/src/features/mileage/Mileage.css`, `HANDOVER.md`.
- Regression test da them (`cloudflare/worker/test/orders.test.js`): 5 test case qua `worker.fetch()` + SQLite `:memory:` bao phu ca 15 tinh huong (xac thuc Bearer, chu so huu sua don ca active giu nguyen `id`/`shift_id`/`created_at`/so ban ghi, sua don ca `completed` + cap nhat `GET /api/shifts/:id/orders` va `GET /api/dashboard/summary`, chan nguoi dung khac & don khong ton tai 404, tu choi so am/thap phan/chuoi/vuot `MAX_SAFE_INTEGER` ma khong doi DB).
- Ket qua lenh kiem tra:
  - `node --test test/orders.test.js test/dashboard.test.js test/dashboardTime.test.js` (`cloudflare/worker`): 31 pass, 0 fail.
  - `node --test src/features/map/heatmapUtils.test.js src/features/navigation/edgeSwipeBack.test.js src/features/dashboard/incomeChartData.test.js src/features/dashboard/comparisonHelpers.test.js src/features/mileage/odoValidation.test.js` (`frontend-react`): 32 pass, 0 fail.
  - `npx.cmd eslint src/features/mileage/mileageService.js src/features/mileage/MileageProvider.jsx` (`frontend-react`): 0 loi tu code moi them; `MileageProvider.jsx` con 4 loi va 2 warning da co san ngoai pham vi (lines 274, 716, 717, 843, 1325, 1326).
  - `npm.cmd run build` (`frontend-react`): thanh cong (`vite build`, 643 modules, built in 799ms).
- Chua kiem tra tren thiet bi that: chua test giao dien sua don hang truc tiep tren trinh duyet desktop, iPhone Safari/PWA, Light/Dark mode, va chua chay end-to-end voi Wrangler/D1 that. Trang thai: da sua local tren `main` (commit nen `187cb08`), chua commit, push hay deploy.

Ngay 2026-12-08 (tinh gon heatmap va bo sung iOS edge swipe back):
- Loai bo hoan toan logic heatmap theo ban kinh: xoa `heatRadiusKm`, giao dien chon ban kinh (1/3/5/10 km), `radiusMaskLayer`, `WORLD_OUTER_RING`, `createCircleHolePoints()`, `getDistanceKm` trong `RestaurantMap.jsx`, va thong bao bat buoc lay GPS khi bat heatmap. GPS van giu nguyen cho chuc nang "Vi tri cua toi" va danh dau vi tri nhan don.
- Chi giu 2 che do heatmap: `density` (Mat do, hien thi toan bo `restaurants` hop le) va `demand` (Da tung nhan, hien thi toan bo `demandHeatmap.points` hop le chuan hoa theo `log1p(count)`). Xoa cac che do `open`, `quality`, `reviews`; giu hanh vi an `markersLayer` khi bat heatmap va khoi phuc khi tat.
- Cau hinh `HeatLayer` moi trong `heatmapUtils.js`: `radius: 15`, `blur: 12`, `minOpacity: 0.22`, `maxZoom: 17`, `max: 1` (giam tu `radius: 27`, `blur: 22`, `minOpacity: 0.3`) de giam lan toa va giu chu de doc hon.
- Nhan duong va gioi han ky thuat: tile nen Geoapify `osm-bright/{z}/{x}/{y}.png` la anh raster gop chung nen ban do va chu ten duong, khong co lop nhan duong doc lap. Da giam `radius`, `blur` va `minOpacity` cua `HeatLayer` de han che che chu; muon tach han nhan duong len tren heatmap/marker can chuyen sang vector tiles hoac mot lop tile nhan rieng (chua thuoc pham vi task nay).
- iOS edge swipe back & History API: bo sung `useOverlayBack` (dong bo stack modal/overlay voi `window.history.pushState` va `popstate`, uu tien dong hop thoai xac nhan -> Dashboard / Mileage / Auth -> bo chon quan) va `createEdgeSwipeController` (bat vuot tu sat canh trai `<= 24px` sang phai >= `64px` hoac flick nhanh >= `40px`, huy khi vuot doc/nguoc chieu/`touchcancel`, bo qua `.leaflet-container`, vung cuon ngang va `input`/`textarea`/`select`, ho tro `prefers-reduced-motion`).
- File thay doi/them moi: `frontend-react/src/features/map/RestaurantMap.jsx`, `frontend-react/src/features/map/heatmapUtils.js`, `frontend-react/src/features/map/heatmapUtils.test.js`, `frontend-react/src/features/navigation/edgeSwipeBack.js`, `frontend-react/src/features/navigation/edgeSwipeBack.test.js`, `frontend-react/src/features/navigation/useOverlayBack.js`, `frontend-react/src/components/FeedbackProvider.jsx`, `frontend-react/src/features/mileage/MileageProvider.jsx`, `frontend-react/src/App.jsx`, `frontend-react/src/App.css`, `HANDOVER.md`.
- Regression test da them: `heatmapUtils.test.js` (5 test: 2 che do hop le, thong so `HeatLayer` gon hon, `density` va `demand` khong loc GPS, xu ly `demand` rong/thieu) va `edgeSwipeBack.test.js` (6 test: vuot canh trai, khong co overlay, vuot giua man hinh, vuot doc, bo qua Leaflet/cuon ngang/form, `touchcancel` va cleanup listener).
- Ket qua lenh kiem tra:
  - `node --test src/features/map/heatmapUtils.test.js src/features/navigation/edgeSwipeBack.test.js src/features/dashboard/incomeChartData.test.js src/features/dashboard/comparisonHelpers.test.js src/features/mileage/odoValidation.test.js` (frontend-react): 32 pass, 0 fail.
  - `npx.cmd eslint src/features/map/RestaurantMap.jsx src/features/map/heatmapUtils.js src/features/map/heatmapUtils.test.js src/features/navigation/edgeSwipeBack.js src/features/navigation/edgeSwipeBack.test.js src/features/navigation/useOverlayBack.js src/components/FeedbackProvider.jsx` (frontend-react): thanh cong (0 loi).
  - `npm.cmd run lint` (frontend-react): that bai voi 11 loi va 2 warning da co san ngoai pham vi trong `public/sw.js`, `src/App.jsx` (dong 648), `src/features/mileage/MileageProvider.jsx`, `src/main.jsx` va `vite.config.js` (khong co loi nao tu code moi them).
  - `npm.cmd run build` (frontend-react): thanh cong (`vite build`, 643 modules).
- Chua kiem tra tren thiet bi that: chua test truc quan heatmap tren Desktop, iPhone Safari, iOS PWA standalone, Light mode / Dark mode, hoac xac minh thuc te thao tac vuot canh trai tren iPhone that. Trang thai: da sua local tren `main` (commit nen `f958528`), chua commit/push/deploy.

Ngay 2026-12-07 (mo rong tong hop tuan cho bo loc Thang nay):
- `30d` va `month` cung dung helper `prepareIncomeChartData()` de hien thi theo tuan lich thu Hai-Chu nhat; `today` va `7d` van theo ngay.
- Khong thay doi API. `getDashboardRanges('month')` tao danh sach `daily` tu ngay dau thang den ngay hien tai; helper chi nhom cac ngay co trong danh sach nay, khong bo sung ngay thang truoc, ngay tuong lai hay tuan rong. Nhan va tooltip dua tren ngay dau/cuoi thuc te co trong moi nhom.
- Bao toan tong tien va cac trang thai incomplete/Coverage nhu quy tac da ghi nhan o task 30d truoc; ngay khong co ca van la 0, gia tri null/undefined/khong co khong bi doi thanh 0.
- File thay doi trong task nay: `frontend-react/src/features/dashboard/DashboardModal.jsx`, `frontend-react/src/features/dashboard/incomeChartData.js`, `frontend-react/src/features/dashboard/incomeChartData.test.js`, `HANDOVER.md`. Thay doi local truoc do trong `frontend-react/src/features/dashboard/components/AreaLineChart.jsx` duoc giu nguyen.
- Them regression test thang 12/2026 voi du lieu 01–07/12: tuan dau chi gom 01–06/12, nhom tiep theo chi gom 07/12, khong co nhom/thoi diem tuong lai. Test helper bao gom ca `today`, `7d`, `30d`, `month`, du lieu thieu, so 0, tong tien va khong mutate.
- `node --test src/features/dashboard/incomeChartData.test.js src/features/dashboard/comparisonHelpers.test.js src/features/mileage/odoValidation.test.js` (frontend-react): 21 pass, 0 fail.
- `node --test test/dashboard.test.js test/dashboardTime.test.js` (cloudflare/worker): 26 pass, 0 fail; Worker/API khong bi sua.
- `npm.cmd run build` (frontend-react): thanh cong.
- ESLint cac file Dashboard/frontend da sua: thanh cong.
- `npm.cmd run lint` (frontend-react): that bai voi 10 loi va 2 warning ngoai pham vi trong `public/sw.js`, `src/App.jsx`, `src/features/mileage/MileageProvider.jsx`, `src/main.jsx` va `vite.config.js`.
- Chua kiem tra tuong tac tooltip/legend cua Dashboard tren browser, mobile viewport, Dark/Light Mode hoac iPhone that; browser local chua dang nhap va API local gap loi CORS. Trang thai: da sua local tren `main`, commit nen `e2c3c84`; chua commit/push/deploy. Can nguoi dung nghiem thu giao dien voi Dashboard/API hoat dong.

Ngay 2026-12-07 (tong hop bieu do 30 ngay):
- Muc tieu: giam do day cua Combo Chart "Thu nhap va chi phi" tren bo loc 30 ngay.
- `period === '30d'` hien thi tong theo tuan lich tu thu Hai den Chu nhat; nhan truc X va tooltip chi dung cac ngay thuc te co trong moi nhom. Tooltip co khoang ngay day du; du lieu 7 ngay, hom nay va thang nay van theo ngay.
- Tong thu nhap, chi phi nhien lieu va thuc nhan doc lap theo tung series. Neu mot ngay co trang thai `*_incomplete` hoac gia tri `null`/`undefined`/khong co, tong tuan cua series do la `null` va danh dau chua du du lieu. Ngay khong co ca giu so 0 theo `summarizeDaily()`. Cac thong tin Coverage van duoc tao tu Coverage API hien co; khong sua API hay suy dien them ca/coverage.
- Giu Combo Chart va legend; tat cham mac dinh cua duong trong che do 30 ngay, van giu activeDot. Khong doi layout, CSS, backend hoac dependency.
- File thay doi: `frontend-react/src/features/dashboard/DashboardModal.jsx`, `frontend-react/src/features/dashboard/components/AreaLineChart.jsx`, `frontend-react/src/features/dashboard/incomeChartData.js`, `frontend-react/src/features/dashboard/incomeChartData.test.js`, `HANDOVER.md`.
- Regression tests moi: 8 test cho tuan thu Hai-Chu nhat, nhom tuan rieng, tuan dau/cuoi mot phan, tong tien, ngay khong co ca, cac trang thai missing theo tung series, khong mutate va giu nguyen 7 ngay.
- `node --test src/features/dashboard/incomeChartData.test.js src/features/dashboard/comparisonHelpers.test.js src/features/mileage/odoValidation.test.js` (frontend-react): 20 pass, 0 fail.
- `node --test test/dashboard.test.js test/dashboardTime.test.js` (cloudflare/worker): 26 pass, 0 fail; dung de doi chieu semantics tong hop va date range API.
- `npm.cmd run build` (frontend-react): thanh cong.
- `npm.cmd exec -- eslint src/features/dashboard/DashboardModal.jsx src/features/dashboard/components/AreaLineChart.jsx src/features/dashboard/incomeChartData.js src/features/dashboard/incomeChartData.test.js` (frontend-react): thanh cong.
- `npm.cmd run lint` (frontend-react): that bai voi 10 loi va 2 warning ngoai pham vi trong `public/sw.js`, `src/App.jsx`, `src/features/mileage/MileageProvider.jsx`, `src/main.jsx` va `vite.config.js`.
- Chua xac minh giao dien/tooltip/legend tren Dashboard bang browser: trang local hien o trang thai chua dang nhap va browser ghi nhan loi CORS voi API local. Chua kiem tra viewport mobile, Dark/Light Mode hoac iPhone that. Trang thai: da sua local tren `main` tai commit nen `e2c3c84`; cac test va build neu tren da chay; chua commit, push hay deploy. Can nghiem thu giao dien sau khi co phien Dashboard/API local hoat dong.

Ngay 2026-12-07:
- Da chuyen rieng bieu do "Thu nhap va chi phi" sang Combo Chart: Thu nhap va Chi phi la cot nhom canh nhau; Thuc nhan la duong.
- Su dung `ComposedChart` cua Recharts, giu nguyen mau sac, thu tu series, tooltip VND, dinh dang ngay, ResponsiveContainer va legend bat/tat.
- Bao toan cac bieu thuc tinh `*_incomplete` tu coverage. Du lieu goc khong bi sua; voi series Thuc nhan, diem co `income_after_fuel_incomplete` duoc render thanh `null` trong data rieng cua chart de tao khoang dut, khong noi duong qua ngay thieu va khong chuyen null thanh 0. Tooltip van doc co incomplete flag tu payload.
- Cac bieu do Hieu qua va Nhu cau van dung `line`/`area` nhu truoc; khong thay doi API, backend, cong thuc hay coverage.
- File thay doi: `frontend-react/src/features/dashboard/DashboardModal.jsx`, `frontend-react/src/features/dashboard/components/AreaLineChart.jsx`, `frontend-react/src/features/dashboard/dashboard.css`, `HANDOVER.md`.
- Khong them test UI vi repository khong co framework test UI. Khong them test moi; cac test Node hien co: `node --test src/features/dashboard/comparisonHelpers.test.js src/features/mileage/odoValidation.test.js` (chay tu `frontend-react`): 12 pass, 0 fail.
- `npm.cmd run build` (chay tu `frontend-react`): thanh cong.
- `npm.cmd exec -- eslint src/features/dashboard/DashboardModal.jsx src/features/dashboard/components/AreaLineChart.jsx` (chay tu `frontend-react`): thanh cong.
- `npm.cmd run lint` (chay tu `frontend-react`): that bai voi 10 loi va 2 warning co san ngoai pham vi trong `public/sw.js`, `src/App.jsx`, `src/features/mileage/MileageProvider.jsx`, `src/main.jsx` va `vite.config.js`; khong sua cac file nay.
- Chua kiem tra giao dien tren iPhone that, dark mode, hoac tuong tac legend/tooltip bang UI test. Trang thai: da sua local, build va test hien co thanh cong; lint tong the con loi ngoai pham vi; chua commit, push hay deploy. Can nguoi dung nghiem thu giao dien tren mobile/desktop va light/dark mode.

Ngay 2026-12-07:
- Da dieu chinh Dashboard de an toan Coverage chi tiet mac dinh bang mot state chung `showCoverageDetails = false`.
- Nut duy nhat nam ngay duoi cac the thong ke Overview: mac dinh hien `Xem chi tiết Coverage` voi mui ten xuong, khi bat hien `Thu gọn Coverage` voi mui ten len.
- Da thu gon nut thanh kich thuoc inline, chieu cao 34px, padding va typography nho hon de tranh lam noi bat khoi thong tin Dashboard.
- Cung mot state dieu khien 8 dong Coverage trong cac card Overview/Efficiency va 8 dong Coverage trong phan so sanh.
- Khong thay doi `formatCoverage`, `assessComparisonPercent`, `formatComparisonPercent`, so sanh hai ky, tinh Coverage hoac cac logic dinh tinh data quality.
- File thay doi: `frontend-react/src/features/dashboard/DashboardModal.jsx`, `frontend-react/src/features/dashboard/dashboard.css`.
- `npm.cmd run build`: thanh cong.
- Node test `node --test src/features/dashboard/comparisonHelpers.test.js src/features/mileage/odoValidation.test.js`: 12 test pass, 0 fail.
- ESLint truc tiep tren hai file Dashboard thay doi: pass.
- `npm.cmd run lint`: that bai do 10 loi va 2 warning co san ngoai pham vi Dashboard (chi tiet cu da ghi trong muc nay).
- Mo local frontend thanh cong tai `http://127.0.0.1:5173/FoodRadar-HCMC/`. Smoke test browser khong vao duoc Dashboard vi API local/CORS hien tai khong cho phep phien da dang nhap; khong co thao tac Dashboard tu dong duoc xac nhan qua browser trong phien nay.
- Chua chay test UI tuong tac co ban cho nut mo/thu Coverage vi repo hien khong co framework/UI test dependency cho Dashboard.
- Chua kiem tra iPhone that, chua deploy production va chua thay doi backend/API/schema.

Ngay 2026-12-02:
- `npm.cmd run build`: thanh cong; Dashboard chart duoc code-split.
- Khong co automated test cho Dashboard Worker (cac test da duoc go bo theo yeu cau).
- Lint rieng Dashboard va `mileageService.js`: pass; `npm.cmd run lint` van that bai voi cac loi co san trong repository.
- `npm.cmd audit`: canh bao critical `cross-spawn@7.0.6`, da co trong lockfile truoc khi them Recharts.
- Local D1 schema duoc doc read-only va khop cac cot can dung; production schema chua duoc truy van read-only trong phien nay.
- Local query plan cho Demand phai scan index covering hien co theo user; can danh gia lai tren production truoc khi release. Khong chay migration hay deploy.

Ngay 2026-12-23 - Dieu tra ban do "reload" khi vuot canh trai dong Cau hinh xe (iOS PWA standalone):
- Ket qua doc code: `RestaurantMap` KHONG bi unmount/remount khi dong MileagePanel. Effect khoi tao `L.map()` co deps `[]`, khong co `key` doi, `loading` chi doi mot lan; `map.remove()` chi chay o cleanup khi unmount that. MileagePanel render qua portal vao `document.body` nen dong no khong dong vao cay cua map.
- Nguyen nhan kha nghi (CHUA xac nhan tren thiet bi that): (1) touchmove cua edge swipe tu trien khai la `passive: true` nen iOS van xu ly cu chi cuon/overscroll cung luc voi swipe; (2) sau khi dong overlay, cac su kien `focus`/`pageshow`/`visibilitychange` trong RestaurantMap luon goi `invalidateSize()` ke ca khi kich thuoc container khong doi.
- Da sua (tu phien Antigravity, da review): `edgeSwipeBack.js` goi `preventDefault()` tren touchmove ngang da khoa huong va dang ky touchmove `{ passive: false }` (them test); `RestaurantMap.jsx` chi `invalidateSize({ pan: false })` khi container doi kich thuoc >1px hoac sau khi trang tung bi an (`wasHidden`), cac buoc phuc hoi layer van giu nguyen. Khong sua `overlayBackManager`, khong them timeout/reload/khoi tao lai map.
- File: `frontend-react/src/features/navigation/edgeSwipeBack.js`, `edgeSwipeBack.test.js`, `frontend-react/src/features/map/RestaurantMap.jsx`.
- Da kiem tra: `node --test src/features/navigation/` 20 test pass; ESLint tren RestaurantMap.jsx + navigation: khong loi; `npm run build` thanh cong.
- CHUA kiem tra: iPhone PWA that (tile/marker/heatmap/vi tri/quan dang chon sau khi vuot), dem mount/unmount/`L.map()`/`map.remove()` bang log tam, 10 ca regression thu cong. Khong ghi PASS cho cac muc nay. Neu van nhay ban do tren iPhone, buoc tiep theo la them log tam dem mount/`L.map`/`remove` va `invalidateSize` de xac dinh nguon.

Ngay 2026-12-24 - NGUYEN NHAN GOC DA XAC NHAN (bang log tren iPhone PWA):
- Hien tuong khong phai Leaflet reload ma la CA TRANG bi tai lai (nav type `back_forward`, bo dem L.map ve 0). Log: `history.back` (app) -> `popstate` -> 30ms sau `pagehide` -> LOAD back_forward.
- Mot lan vuot tao hai lan Back: (1) `history.back()` cua `edgeSwipeBack` tu trien khai, (2) cu chi Back goc cua iOS (iOS PWA standalone cung co vuot canh Back). Lan thu hai o entry dau tien nen roi khoi trang va tai lai app. Gia dinh cu "standalone khong co Back goc" la sai.
- Sua: `hasNativeIOSBackGesture` tra ve true cho moi thiet bi iOS (ca standalone) nen `App.jsx` khong tao controller vuot tu trien khai tren iOS; Back goc di qua `popstate` -> `overlayBackManager` dong overlay. Android/desktop giu controller tu trien khai. Test cap nhat: 20 pass.
- Cac thay doi truoc do trong `RestaurantMap.jsx` (invalidateSize co dieu kien) va `preventDefault` touchmove khong phai nguyen nhan; van giu.
- Da xoa code debug tam (`mapDebug.js` va cac dong `dbg(...)` trong `RestaurantMap.jsx`).
- Nguoi dung xac nhan tren iPhone PWA (2026-12-24): vuot canh trai dong Cau hinh xe khong con tai lai trang. Cac ca regression con lai (Dashboard, overlay khac, dang nhap/xuat) chua kiem tra co he thong.

### Lint issues can xu ly
1. `App.jsx`, `MileageProvider.jsx` va `main.jsx` con cac React ESLint rule violations.
2. `sw.js` co hai bien catch khong duoc dung; `vite.config.js` chua khai bao global `process`.
3. Mot so hook warning co san trong Mileage va RestaurantMap.

Chua co smoke test tu dong cho:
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
