# FoodRadar HCMC - Tài liệu bàn giao dự án

Cập nhật: 2026-12-24
Branch hiện tại: `main`
Remote: `https://github.com/madebydatn/FoodRadar-HCMC.git`
Trang triển khai (deploy) dự kiến: `https://madebydatn.github.io/FoodRadar-HCMC/`

## 1. Tóm tắt dự án

FoodRadar HCMC là ứng dụng PWA frontend có bản đồ khám phá quán ăn TP. Hồ Chí Minh và phần quản lý ca làm việc cho shipper.

Hiện có 4283 bản ghi trong `restaurants.json` (dung lượng 3.908.091 bytes tại thời điểm bàn giao).

Ba phần chính:

1. **Frontend/website**: React 19, Vite 8, Leaflet và PWA.
2. **Mileage API**: Cloudflare Workers, Cloudflare D1, PBKDF2, bearer session và quản lý admin.
3. **Driver Dashboard**: modal tài xế với Summary cá nhân và Demand aggregate.

## 2. Người dùng và chức năng

### Khám phá quán ăn
- Tải và lọc `restaurants.json`.
- Tìm theo tên, địa chỉ, danh mục và ẩm thực.
- Lọc theo Đang mở, Đã đóng hoặc Chưa rõ giờ.
- Trạng thái được tính từ `open_time`/`close_time`, hỗ trợ giờ qua đêm.
- Xem vị trí trên bản đồ, marker, popup và heatmap toàn bản đồ với 2 chế độ (`density` - Mật độ, `demand` - Đã từng nhận), không lọc theo bán kính GPS, ẩn marker nhà hàng khi bật heatmap và khôi phục khi tắt.
- Lấy vị trí hiện tại của người dùng.
- Hiển thị thời tiết hiện tại qua Open-Meteo.
- Bật/tắt chế độ sáng/tối.
- PWA có thể cài lên màn hình chính và có cache ngoại tuyến cơ bản.

### Shipper log
- Đăng ký, đăng nhập, đăng xuất và logout khi session hết hạn/bị thu hồi.
- Cấu hình tên xe, loại nhiên liệu và mức tiêu hao.
- Bắt đầu ca với số km bắt đầu.
- Thêm/sửa/xóa đơn hàng với tiền đơn, thưởng và tip.
- Kết thúc ca với km kết thúc.
- Lấy giá nhiên liệu từ API, hoặc cho phép giá nhiên liệu thủ công theo luồng xử lý hiện có.
- Xem lịch sử ca, khoảng cách, nhiên liệu và chi phí.
- Admin xem thống kê, quản lý tài khoản, reset mật khẩu, khóa/mở khóa và xóa ca.

## 3. Cấu trúc thư mục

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

### Công nghệ
- React 19.3
- React DOM 19.3
- Vite 8.3
- Recharts 3.11.3
- Leaflet 1.9.4
- leaflet.heat 1.0.1
- ESLint 10

### Cấu hình deploy
- Vite base path: `/FoodRadar-HCMC/`.
- GitHub Actions build bằng Node 22.
- Build output: `frontend-react/dist/`.
- GitHub Pages nhận artifact từ workflow `.github/workflows/deploy.yml`.
- Deploy tự động khi push lên `main`, hoặc chạy thủ công bằng workflow dispatch.

### Biến môi trường frontend
- `VITE_MILEAGE_API_URL`: origin hoặc base URL của Mileage API, có thể kết thúc bằng `/api`.
- Local `.env.local` hiện tại:

```text
VITE_MILEAGE_API_URL=http://127.0.0.1:8787/api
```

Biến này phải được cấu hình trong GitHub Actions Variables cho build production.

### Chạy local frontend

```powershell
cd D:\FoodRadar-HCMC\frontend-react
npm.cmd ci
npm.cmd run dev
```

Mặc định Vite dùng tại `http://localhost:5173/FoodRadar-HCMC/`.

### Build production

```powershell
cd D:\FoodRadar-HCMC\frontend-react
npm.cmd run build
npm.cmd run preview
```

### Dữ liệu quán ăn
- File nguồn nằm tại thư mục gốc `restaurants.json`.
- Vite dev plugin phục vụ `/FoodRadar-HCMC/restaurants.json`.
- Build plugin copy file này vào `dist/restaurants.json`.
- `restaurantService.js` chỉ nhận các bản ghi có latitude/longitude hợp lệ.

Khi cập nhật dữ liệu:
1. Sao lưu file cũ.
2. Xác minh JSON hợp lệ.
3. Kiểm tra các tọa độ nằm trong [-90, 90] và [-180, 180].
4. Build và deploy lại frontend.

## 5. Cloudflare Worker/API

### Cấu hình
- `cloudflare/wrangler.toml`
- Worker name: `foodradar-mileage-api`
- Binding D1: `DB`
- Database name: `foodradar-mileage`
- Migration directory: `cloudflare/migrations`
- D1 database ID hiện tại nằm trong `wrangler.toml`.

### API base
- Các route hiện tại có tiền tố `/api`.
- Health check: `GET /api/health`
- Auth: `/api/auth/register`, `/api/auth/login`, `/api/auth/me`, `/api/auth/logout`
- Vehicle: `/api/vehicle`
- Shift: `/api/shifts`, `/api/shifts/current`, `/api/shifts/start`, `/api/shifts/:id/end`
- Order: `/api/shifts/:id/orders`, `/api/orders/:id`
- Fuel preview: `/api/shifts/:id/preview`
- Admin: `/api/admin/overview`, `/api/admin/users`, `/api/admin/shifts`
- Dashboard: `GET /api/dashboard/summary?period=7d`, `GET /api/dashboard/demand?period=30d`

### Dashboard
- Dashboard mở bằng modal toàn màn hình, không tạo route mới.
- Summary yêu cầu Bearer token và chỉ trả dữ liệu của tài khoản trong session.
- Demand yêu cầu Bearer token và chỉ trả aggregate; không trả user ID hoặc tọa độ.
- Các order rows thể hiện thu nhập đã ghi nhận; schema hiện tại không xác nhận đã nhập đủ mọi đơn.
- Shift completed không có order rows có thu nhập chưa xác định, không mặc định bằng 0.
- API response không được cache; Worker đặt `Cache-Control: no-store`.

### Authentication
- Mật khẩu dùng PBKDF2-SHA256 với 100.000 iterations và salt ngẫu nhiên.
- Session dùng bearer token, token gốc không lưu trong database; chỉ lưu hash.
- Session TTL: 7 ngày.
- Session có thể bị revoked khi logout, hết hạn hoặc thay đổi/reset tài khoản.
- Bộ lọc CORS lấy origin từ `FRONTEND_ORIGINS`.
- Local allowed origin mặc định cho frontend: `http://localhost:5173`.

### Chạy local API

```powershell
cd D:\FoodRadar-HCMC\cloudflare
npx wrangler dev
```

Nếu command chưa có Wrangler, cài tạm thời bằng:

```powershell
npm.cmd exec --package wrangler -- wrangler dev
```

### Migration D1

Chạy từ thư mục `cloudflare`:

```powershell
npx wrangler d1 migrations apply foodradar-mileage
```

Kiểm tra migration local nếu cần:

```powershell
npx wrangler d1 migrations apply foodradar-mileage --local
```

Thứ tự migration bắt buộc:
1. `0001_initial_schema.sql`
2. `0002_vehicle_fuel_cost.sql`
3. `0003_shipper_orders.sql`
4. `0004_order_location_reports.sql`

### Deploy Worker

```powershell
cd D:\FoodRadar-HCMC\cloudflare
npx wrangler deploy
```

Trước deploy, đảm bảo đã đăng nhập Cloudflare và quyền truy cập đúng account/database.

## 6. Database

### Bảng
- `users`: tài khoản, role và trạng thái.
- `sessions`: bearer session, expiry và revoke state.
- `shifts`: ca làm việc, km, khoảng cách và snapshot chi phí nhiên liệu.
- `audit_logs`: lịch sử hành động quản trị.
- `rate_limits`: giới hạn thao tác đăng nhập/bootstrap.
- `user_vehicles`: cấu hình xe mặc định của từng người dùng.
- `shift_orders`: tiền đơn, thưởng, tip và tổng thu nhập của từng ca.
- `order_location_reports`: các lượt ghi nhận vị trí đã làm tròn theo grid.

### Quan hệ quan trọng
- `shifts.user_id -> users.id`
- `sessions.user_id -> users.id`
- `user_vehicles.user_id -> users.id`
- `shift_orders.shift_id -> shifts.id`

Xóa shift không thể thực hiện nếu còn shift_orders vì foreign key dùng `ON DELETE RESTRICT`; phải xóa/xử lý đơn liên quan theo luồng API hiện có trước.

## 7. Tích hợp bên ngoài

- **Open-Meteo**: lấy nhiệt độ và weather code; refresh mỗi 10 phút.
- **Geoapify**: cung cấp tile và API key được khai báo trong frontend source.
- **Leaflet/Leaflet.heat**: bản đồ và heatmap.
- **Shopee CDN**: lấy ảnh banner/logo từ ID dữ liệu quán ăn.
- **API giá xăng dầu**: `https://xangdau.nhatkhanhtech.com/api/fuel-prices/giaxanghomnay`
- **GitHub Pages**: host frontend.
- **Cloudflare Workers/D1**: host API và dữ liệu mileage.

## 8. Secrets và cấu hình cần bảo vệ

Không commit các giá trị sau:
- `FUEL_QUOTE_SECRET`
- `BOOTSTRAP_SECRET`
- Cloudflare account credentials/token
- Geoapify API key nếu muốn giữ riêng và rotate
- `VITE_MILEAGE_API_URL` nếu deployment thay đổi và được xem là thông tin nhạy cảm

Cloudflare secrets hiện tại được tham chiếu bởi mã nguồn:
- `FUEL_QUOTE_SECRET`
- `BOOTSTRAP_SECRET`

Cấu hình bằng Wrangler:

```powershell
cd D:\FoodRadar-HCMC\cloudflare
npx wrangler secret put FUEL_QUOTE_SECRET
npx wrangler secret put BOOTSTRAP_SECRET
```

Local secret nằm trong `cloudflare/.dev.vars`, file này đã được ignore bởi Git. Bàn giao cần thay đổi các giá trị test/demo trước khi sử dụng production; không đọc lại secret qua tài liệu này hay log.

## 9. Trạng thái kiểm tra hiện tại

Ngày 2026-12-23 (tối ưu vòng đời iOS PWA, tách đồng hồ và cập nhật marker incremental):
- Nguyên nhân đã xác minh:
  - `App.jsx` chạy `setInterval(..., 1000)` cập nhật `currentTime` mỗi giây, khiến toàn bộ `<App />` (gồm danh sách ~4.283 quán và `<RestaurantMap>`) re-render mỗi giây.
  - `RestaurantMap.jsx` chạy `markersLayer.current.clearLayers()` và tạo lại toàn bộ ~4.283 marker + popup + listener mỗi khi `restaurants` đổi identity (mỗi 60s khi `statusTime` cập nhật); effect chọn quán cũng phụ thuộc `[restaurants]` nên bị `map.closePopup()` và `map.stop()` mỗi phút.
  - Chưa có cơ chế tạm dừng timer khi xuống nền, phục hồi kích thước/layer Leaflet khi quay lại foreground, hay lưu/khôi phục trạng thái giao diện khi iOS WebKit giải phóng tiến trình.
- Thay đổi đã thực hiện:
  - Thêm `frontend-react/src/features/navigation/pwaLifecycle.js` & `pwaLifecycle.test.js`: `getMsUntilNextMinute` căn chỉnh đúng mốc đầu phút, `formatVietnamClockHHmm` (`HH:mm`), `shouldRefreshStatus`, và `loadPersistedUiState`/`savePersistedUiState` (lưu `search`, `status`, `selectedRestaurantId`, `mapCenter`, `mapZoom`, `showHeatmap`, `heatMode` vào `localStorage`, không lưu dữ liệu nhạy cảm).
  - Thêm `frontend-react/src/components/HeaderClock.jsx` (`memo`): quản lý đồng hồ `HH:mm` độc lập bằng `setTimeout` đến đầu phút tiếp theo, tạm dừng khi `document.hidden`, đồng bộ ngay khi quay lại foreground (`visibilitychange`, `pageshow`, `focus`, `online`) và chỉ `setNow` khi đổi phút.
  - Cập nhật `frontend-react/src/App.jsx`: dùng `<HeaderClock />` (loại bỏ re-render mỗi giây của `App`), tạm dừng timer `statusTime` khi ẩn và đồng bộ lại theo thời gian thực khi quay lại foreground, lưu/khôi phục `search`, `status`, `selectedRestaurantId`.
  - Cập nhật `frontend-react/src/features/map/RestaurantMap.jsx`: cập nhật marker incremental trong `markersById` (chỉ tạo/xóa marker khi ID thay đổi, chỉ đổi style/badge khi `operatingStatus` đổi, giữ nguyên highlight quán đang chọn), bỏ `restaurants` khỏi dependency của effect chọn quán, lưu/khôi phục `mapCenter`/`mapZoom`/`showHeatmap`/`heatMode`, và thêm `recoverMapOnForeground` gọi `map.invalidateSize({ pan: false })` + kiểm tra gắn lại tile/markers/heatmap/GPS layer nếu bị tách khi quay lại foreground (không reload trang).
- Kết quả kiểm thử và build:
  - `node --test src/features/dashboard/*.test.js src/features/map/*.test.js src/features/navigation/*.test.js`: **54 pass, 0 fail** (gồm 4 test mới trong `pwaLifecycle.test.js`).
  - `npm.cmd exec -- eslint src/components/HeaderClock.jsx src/features/map/RestaurantMap.jsx src/features/navigation/pwaLifecycle.js src/features/navigation/pwaLifecycle.test.js`: **0 errors, 0 warnings**.
  - `npm.cmd run build`: **pass** (`✓ built in 875ms`, 648 modules transformed).
- Chưa kiểm chứng trên iPhone thật: chưa thử nghiệm PWA Standalone trên thiết bị iOS vật lý (chuyển qua lại ShopeeFood Driver / TikTok, để nền lâu, mất mạng khi ở nền, hoặc iOS WebKit kill tiến trình) nên không tuyên bố đã khắc phục hoàn toàn lỗi màn hình đen iOS.

Ngày 2026-12-23 (đổi Thu nhập/giờ thành Thực nhận/giờ và cải thiện nhãn biểu đồ):
- Công thức mới của **Thực nhận/giờ**: `SUM(income_after_fuel) / SUM(valid_shift_hours)` (trong đó `income_after_fuel = getIncome(row) - Number(row.fuel_cost)`), dùng chung quy tắc `income_after_fuel` hiện có, không tính trung bình cộng từng ca và giữ nguyên giá trị âm nếu thực nhận âm.
- Quy tắc dữ liệu hợp lệ & coverage: chỉ tính ca `completed` có đủ thu nhập hợp lệ, chi phí nhiên liệu (`fuel_cost` không null/undefined), và `started_at`/`ended_at` hợp lệ với `ended_at > started_at`. Ca thiếu xăng, thiếu timestamp, thời lượng `<= 0` hoặc `active` bị loại khỏi phép tính và phản ánh đúng trong `coverage`; ngày không có ca giữ là `0` (khác với ngày có ca nhưng thiếu dữ liệu là `null` / `incomplete`).
- Thay đổi backend (`cloudflare/worker/src/dashboard.js`):
  - `buildEfficiency`: cập nhật `income_per_hour` sử dụng `afterFuelAndHours` và `getAfterFuel`, trả về `total_after_fuel` và `total_hours`.
  - `summarizeDaily`: cập nhật `income_per_hour_total_after_fuel` đồng bộ với API và frontend cho cả 4 bộ lọc `today`, `7d`, `30d`, `month` theo giờ Việt Nam (`+07:00`).
- Thay đổi frontend:
  - `frontend-react/src/features/dashboard/DashboardModal.jsx`: đổi nhãn KPI, tiêu đề biểu đồ, legend, tooltip thành `Thực nhận/giờ`, `Thực nhận/giờ theo ngày`, `Tổng thực nhận`, `Tổng giờ làm việc` (`VND/giờ`); bật `showPointLabels: true` cho biểu đồ `Thực nhận/giờ theo ngày`.
  - `frontend-react/src/features/dashboard/incomeChartData.js`: cập nhật `prepareDailyHourlyIncomeData` dùng `income_per_hour_total_after_fuel`.
  - `frontend-react/src/features/dashboard/chartFormatters.js` & `frontend-react/src/features/dashboard/components/AreaLineChart.jsx`: thêm `selectVisiblePointLabelIndices` và `<LabelList>` hiển thị nhãn giá trị rút gọn (`85k`, `-15k`, `1,2 tr`) tự giảm mật độ trên màn hình hẹp (`320-430px`), có `stroke` nền để đọc trên Light/Dark Mode và né mép trên/trái/phải.
- Test đã viết và kết quả thực tế:
  - `cloudflare/worker/test/dashboard.test.js`: kiểm tra 1 ca (180k/2h = 90k/h), 2 ca (400k/5h = 80k/h), trừ xăng 1 lần, thiếu xăng, thiếu/0/âm timestamp, `active`, thực nhận âm (-15k/h), ngày rỗng vs thiếu dữ liệu, và `handleDashboardSummary` qua SQLite với `today`/`7d`/`30d`/`month`. Kết quả `node --test test/*.test.js`: **35 pass, 0 fail**.
  - `frontend-react/src/features/dashboard/chartFormatters.test.js` & `incomeChartData.test.js`: kiểm tra số âm/nhỏ/lớn, `selectVisiblePointLabelIndices` giảm mật độ trên 320px/30 ngày và bỏ qua `null`/`incomplete`, `prepareDailyHourlyIncomeData`. Kết quả `node --test src/features/dashboard/*.test.js src/features/map/*.test.js src/features/navigation/*.test.js`: **50 pass, 0 fail**.
  - ESLint trên các file Dashboard sửa/thêm: **0 errors, 0 warnings**.
  - `npm.cmd run build`: **pass** (`✓ built in 891ms`, 646 modules transformed).
- Nội dung chưa kiểm thử thực tế: chưa kiểm thử trực quan trên trình duyệt với tài khoản đăng nhập thật ở các kích thước `320px`, `375px`, `390px`, `430px`, desktop `>=1024px` (Light/Dark Mode) và chưa kiểm thử trên iPhone/Safari iOS thật.
- Trạng thái: đã sửa và kiểm thử unit test/lint/build local trên `main`; không commit, push, merge hay deploy.

Ngày 2026-12-23 (bổ sung Thu nhập trung bình/giờ vào Dashboard):
- Đối chiếu `git fetch origin main`: local `main` và `origin/main` khớp nhau (`0 0`), chỉ chứa các thay đổi local chưa commit từ task cải thiện nhãn biểu đồ Dashboard ngày 2026-12-23.
- Backend (`cloudflare/worker/src/dashboard.js`):
  - Thêm `getShiftHours(row)` tính thời gian làm việc theo giờ từ `started_at` và `ended_at` của ca `completed` hợp lệ; loại trừ ca thiếu mốc thời gian, thời lượng `<= 0` hoặc timestamp không hợp lệ.
  - Bổ sung `efficiency.income_per_hour` (`value`, `unit: 'VND/giờ'`, `coverage`, `total_income`, `total_hours`) tính bằng `Tổng thu nhập / Tổng số giờ làm việc` (không lấy trung bình cộng từng ca).
  - Bổ sung vào `summarizeDaily`: `income_per_hour`, `income_per_hour_total_income`, `income_per_hour_total_hours`, `income_per_hour_coverage` theo từng ngày múi giờ Việt Nam (`+07:00`), đồng bộ với cả 4 bộ lọc (`today`, `7d`, `30d`, `month`).
- Frontend:
  - Thêm `prepareDailyHourlyIncomeData` trong `frontend-react/src/features/dashboard/incomeChartData.js` (giữ ngày không có ca là `0`, ngày có ca thiếu dữ liệu là `null` + `income_per_hour_incomplete: true`).
  - Bổ sung `getTooltipExtras` trong `frontend-react/src/features/dashboard/components/AreaLineChart.jsx` để tooltip hiển thị đầy đủ ngày, thu nhập trung bình/giờ, tổng thu nhập và tổng giờ làm việc.
  - Bổ sung thẻ KPI `Thu nhập trung bình/giờ` (`VND/giờ`) và biểu đồ `Thu nhập trung bình/giờ theo ngày` trong mục `Hiệu quả công việc` của `frontend-react/src/features/dashboard/DashboardModal.jsx`, cập nhật lưới `.dashboard-efficiency-grid` sang 3 cột trên desktop trong `frontend-react/src/features/dashboard/dashboard.css`.
- Test đã viết và kết quả thực tế:
  - `cloudflare/worker/test/dashboard.test.js`: thêm 4 test cases (tổng thu nhập / tổng giờ, loại trừ ca thiếu/không hợp lệ/active, tính độc lập theo ngày & phân biệt ngày rỗng với thiếu dữ liệu, và `handleDashboardSummary` qua SQLite với `today`/`7d`/`30d`/`month` theo giờ Việt Nam). Kết quả `node --test test/*.test.js`: **35 pass, 0 fail**.
  - `frontend-react/src/features/dashboard/incomeChartData.test.js`: thêm test `prepareDailyHourlyIncomeData`. Kết quả `node --test src/features/dashboard/*.test.js src/features/map/*.test.js src/features/navigation/*.test.js`: **49 pass, 0 fail**.
  - ESLint trên các file Dashboard sửa/thêm: **0 errors, 0 warnings**.
  - `npm.cmd run build`: **pass** (`✓ built in 865ms`, 646 modules transformed).
- Trạng thái: đã sửa và kiểm thử local trên `main`; không commit, push, merge hay deploy.

Ngày 2026-12-23 (cải thiện nhãn và khả năng đọc biểu đồ Dashboard):
- Xác nhận repository `D:\FoodRadar-HCMC`, branch `main`, commit nền `16fb8e1`, worktree sạch trước khi sửa. Recharts đang cài: `3.11.3`.
- Mục tiêu: rà soát và cải thiện toàn bộ nhãn trục X, trục Y, Tooltip, Legend và ma trận Thứ x giờ trên Dashboard (ưu tiên iPhone/iOS, giữ nguyên logic nghiệp vụ, không đổi công thức, không chuyển `null` thành `0`, không nối xuyên qua dữ liệu thiếu).
- Các vấn đề đã xác minh trong source:
  - Trục X (`AreaLineChart.jsx`): `minTickGap={24}` cố định và thiếu `padding`/`margin.right` phù hợp khiến nhãn ở hai đầu dễ bị cắt trên màn hình hẹp; biểu đồ theo giờ (`0:00`..`23:00`) và 30 ngày dễ chồng nhãn trên mobile; tuần 1 ngày (`7/12–7/12`) lặp ngày không cần thiết.
  - Trục Y (`AreaLineChart.jsx`): `width={64}` với `formatCurrency(value, '')` chiếm nhiều diện tích trên mobile và dễ cắt số lớn; thiếu `allowDecimals={false}` cho đơn vị `lượt` (có thể sinh mốc thập phân như `0,5`); chưa có chỉ báo đơn vị trục Y trên khung biểu đồ.
  - Tooltip (`AreaLineChart.jsx`): biểu đồ ngày, giờ, thứ chưa format tiêu đề tiếng Việt (hiện thô ISO date, số giờ `14` hoặc số thứ `1..7`); dùng màu chữ theo `item.color` (như `#f59e0b`) gây độ tương phản thấp trên Light/Dark Mode; thiếu `allowEscapeViewBox`/`maxWidth` dễ tràn viewport mobile.
  - Legend (`AreaLineChart.jsx` & `DashboardModal.jsx`): nhãn `Chi phí` chưa rõ là `Chi phí nhiên liệu`; `flex-wrap: nowrap` phải cuộn ngang khi có nhiều chuỗi.
  - Ma trận Thứ x giờ (`DemandMatrix.jsx`): `title` và `aria-label` dùng `${weekday}` số (`1..7`) thay vì `Thứ 2..Chủ nhật`; chưa có thao tác chạm xem chi tiết ô trên iPhone; có chữ `9px` nhỏ trên mobile.
- Thay đổi đã thực hiện:
  - Thêm `frontend-react/src/features/dashboard/chartFormatters.js` chứa các helper thuần túy: `formatShortDate`, `formatFullDate`, `formatWeekdayLabel`, `formatHourLabel`, `formatWeekTickLabel`, `formatCompactVnd`, `formatYAxisTick`, `formatChartValue`, `formatTooltipSeriesEntry`, `formatDefaultTooltipTitle`, `getYAxisWidth`, `getXAxisConfig`.
  - Cập nhật `frontend-react/src/features/dashboard/components/AreaLineChart.jsx`: đo chiều rộng thực tế qua `ResizeObserver` để tự điều chỉnh mật độ trục X (`ticks` theo giờ `0h/6h/12h/18h/23h` trên mobile, `preserveStartEnd` + `minTickGap` cho ngày/tuần, `interval={0}` cho `T2..CN`), `width` trục Y động (`34-58px`) với đơn vị gọn `k`/`tr` và `allowDecimals={unit !== 'lượt'}`, hiện nhãn `Đơn vị: ...`, Tooltip có tiêu đề tiếng Việt đầy đủ, color swatch + chữ tương phản cao cho Light/Dark Mode, giới hạn `allowEscapeViewBox={{ x: false, y: false }}` và `maxWidth`, giữ nguyên `filterNull={false}`, `connectNulls={false}` và trạng thái `Chưa đủ dữ liệu` / `Chưa xác định`.
  - Cập nhật `frontend-react/src/features/dashboard/components/DemandMatrix.jsx`: sửa `title`/`aria-label` sang `Thứ 2`..`Chủ nhật`, thêm trạng thái chạm/chọn ô trên mobile và thang cường độ `Ít` – `Nhiều`.
  - Cập nhật `frontend-react/src/features/dashboard/DashboardModal.jsx`: đổi nhãn chuỗi `Chi phí` thành `Chi phí nhiên liệu`, truyền `isWeekly={isWeeklyIncomeChart}` cho biểu đồ thu nhập theo tuần và dùng formatter thống nhất.
  - Cập nhật `frontend-react/src/features/dashboard/dashboard.css`: bố cục `.dashboard-chart-header` / `.dashboard-chart-legend` (`flex-wrap: wrap`), `.dashboard-chart-unit`, `.dashboard-chart-tooltip-*` an toàn viewport & Light/Dark Mode, nâng cỡ chữ ma trận lên `11px` và style `.dashboard-matrix-footer`.
- Test đã viết: `frontend-react/src/features/dashboard/chartFormatters.test.js` (7 test cases: ngày, tuần full/partial, giờ/thứ, giá trị lớn/nhỏ/0/null, incomplete, tooltip nhiều chuỗi, mật độ trục X/Y mobile vs desktop).
- Lệnh đã chạy và kết quả thực tế:
  - `node --test src/features/dashboard/*.test.js src/features/map/*.test.js src/features/navigation/*.test.js` (tại `frontend-react`): 48 pass, 0 fail (gồm 25 test dashboard, 5 test map, 18 test navigation).
  - `npm.cmd exec -- eslint src/features/dashboard/DashboardModal.jsx src/features/dashboard/components/AreaLineChart.jsx src/features/dashboard/components/DemandMatrix.jsx src/features/dashboard/chartFormatters.js src/features/dashboard/chartFormatters.test.js`: 0 errors, 0 warnings.
  - `npm.cmd run build`: pass (`✓ built in 1.19s`, 646 modules transformed).
- Kiểm tra giao diện & các phần cần kiểm thử thủ công:
  - Chưa thể chạy browser smoke test cho Dashboard authenticated vì không có tài khoản đăng nhập / local API session và `webview_browser` không hỗ trợ mock route (`page.route`) hay `localStorage` injection.
  - Cần kiểm thử thủ công trên dữ liệu thật ở các kích thước `320px`, `375px`, `390px`, `430px` và desktop `>=1024px` (Light Mode & Dark Mode), và trên iPhone/Safari iOS thật (vì chưa kiểm thử trên thiết bị iOS vật lý).
- Trạng thái: đã sửa và kiểm thử unit test/lint/build local trên `main`; không commit, push, merge hay deploy.

Ngày 2026-12-09 (bảo toàn GPS qua vòng đời map và đồng bộ overlay History):
- Xác nhận repository `D:/FoodRadar-HCMC`, branch `main`, commit nền `a71cdb8946780bbf3e54ab2fdf7b61eb85c29240`; worktree sạch trước khi sửa.
- Điều tra vòng đời: `MileageHeader` mở Auth/Mileage bằng portal, Dashboard là modal sibling, không đổi điều kiện render map. `App` vẫn render `RestaurantMap` trong cùng điều kiện `!loading && !error`; không có `key` thay đổi theo modal. `RestaurantMap` chỉ gọi `map.remove()` trong cleanup effect khởi tạo map. Do đó chuỗi mở/đóng Mileage không tự remount `App`/`RestaurantMap` theo source; browser smoke cũng giữ nguyên node map và Leaflet ID.
- GPS trước sửa nằm trong `useState` của `RestaurantMap`; `userLocationLayer` là ref cục bộ và marker/circle chỉ được vẽ trực tiếp trong callback `locationfound`. Nếu map bị remount/reinitialize, GPS state và layer có thể mất, và không có effect vẽ lại từ GPS đã lấy. `setGpsPosition(null)` chỉ được gọi sau khi `onMarkOrderLocation()` resolve thành công. GPS quá 2 phút/accuracy trên 1000m chỉ vô hiệu hóa thao tác đánh dấu; expiry không tự xóa GPS hay layer.
- Race History đã xác minh bằng regression test đỏ: X cleanup có thể đã chạy timer và gọi `history.back()`, nhưng `popstate` đến trễ. Nếu cùng overlay ID được đăng ký lại trước event, handler cũ dựa vào `event.state` và đóng nhầm overlay vừa mở. Race này có thể làm sai đóng mở overlay; source/mock test không chứng minh nó trực tiếp xóa GPS hay đã gây reload trên iOS.
- Giải pháp GPS: đưa `gpsPosition` lên state của `App`, truyền xuống `RestaurantMap`; effect đồng bộ `userLocationLayer` từ giá trị prop khi map mount lại và mỗi khi GPS thay đổi. Layer cũ được clear trước khi tạo accuracy circle và position marker nên không bị nhân đôi. Không gọi lại geolocation để phục hồi; giữ nguyên `enableHighAccuracy`, `timeout: 12000`, `maximumAge: 10000`, giới hạn 2 phút/1000m và chỉ xóa GPS sau khi ghi nhận vị trí thành công.
- Giải pháp History: mỗi lần đăng ký có registration generation; nếu overlay mở lại khi back cũ đang chờ, `popstate` cũ không đóng nhầm generation mới, phục hồi entry marker nếu cần và tiếp tục một Back mới đã được yêu cầu. Mở lại trước khi timer chạy vẫn hủy timer cũ. Không thêm delay mới.
- File sửa/thêm: `frontend-react/src/App.jsx`, `frontend-react/src/features/map/RestaurantMap.jsx`, thêm `frontend-react/src/features/map/userLocationLayer.js`, thêm `frontend-react/src/features/map/userLocationLayer.test.js`, `frontend-react/src/features/navigation/overlayBackManager.js`, `frontend-react/src/features/navigation/overlayBackManager.test.js`, và `HANDOVER.md`. Không sửa API, database, schema, GPS request options hay styles.
- Regression tests: `userLocationLayer.test.js` kiểm tra vẽ marker + accuracy circle trên layer map mới (phục hồi từ GPS state có sẵn), GPS update thay layer cũ không tạo duplicate, xóa layer khi state null, và giữ quy tắc GPS expiry/accuracy. `overlayBackManager.test.js` mô phỏng X -> timer/back đang pending -> mở lại cùng overlay -> vuốt/back, popstate trễ, mở lại trước timer, back stack thứ tự và 20 chu kỳ. Edge swipe tests hiện có tiếp tục kiểm tra gesture dọc, Leaflet/vùng cuộn/form và iOS/PWA detection.
- Lệnh đã chạy:
  - `node --test` (frontend-react): 44 pass, 0 fail.
  - `npm.cmd run build` (frontend-react): pass, Vite build 645 modules.
  - `npm.cmd exec -- eslint src/features/map/RestaurantMap.jsx src/features/map/userLocationLayer.js src/features/map/userLocationLayer.test.js src/features/navigation/edgeSwipeBack.js src/features/navigation/edgeSwipeBack.test.js src/features/navigation/overlayBackManager.js src/features/navigation/overlayBackManager.test.js src/features/navigation/useOverlayBack.js` (frontend-react): pass.
  - ESLint gồm tất cả file sửa, bao gồm `src/App.jsx`: còn 1 lỗi có sẵn tại effect gọi `setSuggestions` (line 665), không nằm trong thay đổi GPS/History. `npm.cmd run lint`: 10 errors, 2 warnings đã tồn tại trong `public/sw.js`, `App.jsx`, `MileageProvider.jsx`, `main.jsx`, `vite.config.js`.
  - `git -c core.whitespace=cr-at-eol diff --check`: pass (RestaurantMap.jsx dùng CRLF; plain `git diff --check` xem ký tự CR là whitespace).
- Browser smoke trên integrated desktop browser với geolocation mock: lấy GPS một lần, sau đó lặp 20 chu kỳ đóng X -> mở lại -> history-back; cuối cùng vẫn có 1 position marker + 1 accuracy circle, geolocation chỉ được gọi 1 lần, `App`/map DOM và Leaflet ID vẫn giữ nguyên, modal đóng và URL không đổi. Kiểm tra thêm viewport responsive 390x844: map ID và hai layer GPS vẫn còn sau đóng/mở/back. Đây là browser automation với GPS giả lập, không phải GPS thật hay native iOS gesture.
- Chưa xác nhận trên iPhone/iPad thật: Safari iOS native edge swipe, standalone PWA, hoặc GPS thật. Chưa có tài khoản đăng nhập để chạy Mileage panel/Dashboard authenticated; browser flow dùng Auth modal của MileageHeader. Chưa thể kết luận race History là nguyên nhân trực tiếp của mất GPS trên máy người dùng; code trước sửa cho thấy state/layer có thể mất nếu map bị remount, nhưng chuỗi modal không remount map theo source và browser smoke.
- Trạng thái: đã sửa và kiểm thử local trên `main`; không commit, push, merge hay deploy.

Ngày 2026-12-09 (đồng bộ edge swipe back và quản lý History overlay):
- Xác nhận repository `D:/FoodRadar-HCMC`, branch `main`, commit nền `f271500e768edd75939ac7022a72d132757e6e6d`; worktree sạch trước khi sửa.
- Nguyên nhân gốc đã xác minh từ source: custom edge swipe được đăng ký trên `window` vô điều kiện trong khi iOS Safari cũng có native edge-back. Custom handler gọi `triggerTopOverlayBack()` -> `history.back()`, còn native edge-back có thể tự di chuyển browser history và phát `popstate`; trước thay đổi không có khóa một back đang chờ, nên hai nguồn có thể tranh chấp trước khi `popstate` cập nhật overlay stack. Đây là lỗi đồng bộ đã xác minh trong implementation; không có thiết bị iOS để tái hiện và khẳng định document reload cụ thể của người dùng.
- Phân biệt reload/remount/fetch theo source: `App` vẫn được render trực tiếp trong `MileageProvider` và không có `key`/conditional remount; Dashboard chỉ render modal bên cạnh `App`. Danh sách nhà hàng chỉ gọi `getRestaurants()` trong effect mount `[]` tại `App.jsx`. Vì vậy, overlay state change đơn thuần không gọi lại API; document navigation/reload hoặc remount `App` mới chạy lại fetch này. Service Worker chỉ network-first cho navigation và `restaurants.json`, không tự tạo request danh sách nhà hàng.
- Cơ chế sửa: tạo `createOverlayBackManager()` để quản lý stack và listener `popstate` duy nhất; khóa back đang chờ cho đến khi nhận `popstate`, chỉ đóng top overlay khi history state đã rời khỏi entry tương ứng, và hủy timer history back nếu overlay được mở lại. `useOverlayBack` cập nhật callback bằng `useLayoutEffect` để tránh callback cũ. Tắt custom touch gesture trên iOS browser (bao gồm iPadOS desktop mode) để native edge-back xử lý một lần qua history entry của overlay; vẫn giữ custom gesture trên PWA standalone, Android và các browser khác. **(Phần "giữ custom gesture trên PWA standalone" đã được thay thế bởi kết luận ngày 2026-12-24 bên dưới: iOS PWA standalone cũng có Back gốc.)**
- File thay đổi: `frontend-react/src/App.jsx`, `frontend-react/src/features/navigation/edgeSwipeBack.js`, `frontend-react/src/features/navigation/edgeSwipeBack.test.js`, `frontend-react/src/features/navigation/useOverlayBack.js`, thêm `frontend-react/src/features/navigation/overlayBackManager.js`, thêm `frontend-react/src/features/navigation/overlayBackManager.test.js`, và `HANDOVER.md`. Không thay đổi `App.css`, component Dashboard/Mileage, Provider dữ liệu nhà hàng, API hay Service Worker.
- Regression test: 13 test navigation pass; bao gồm một gesture/touchend chỉ gọi Back một lần, iOS browser dùng native trong khi standalone PWA dùng custom, khóa duplicate Back, `popstate` chỉ đóng top overlay khi entry mismatch, đóng X và cleanup history, 20 chu kỳ mở/đóng với một listener, callback mới thay callback cũ, hủy gesture dọc, và bỏ qua Leaflet/cuộn ngang/input.
- Lệnh đã chạy:
  - `node --test src/features/navigation/edgeSwipeBack.test.js src/features/navigation/overlayBackManager.test.js` (frontend-react): 13 pass, 0 fail.
  - `npm.cmd exec -- eslint src/features/navigation/edgeSwipeBack.js src/features/navigation/edgeSwipeBack.test.js src/features/navigation/useOverlayBack.js src/features/navigation/overlayBackManager.js src/features/navigation/overlayBackManager.test.js` (frontend-react): pass.
  - `npm.cmd run build` (frontend-react): pass, Vite build 644 modules.
  - `npm.cmd run lint` (frontend-react): fail với 10 errors và 2 warnings có sẵn ngoài phạm vi; gồm `public/sw.js`, `App.jsx` (effect tạo suggestions, hiện tại line 664), `MileageProvider.jsx`, `main.jsx`, `vite.config.js`. Lint trực tiếp các file navigation đã sửa pass.
  - `git diff --check`: pass.
- Browser smoke test trên integrated desktop browser: mở/đóng Mileage Auth modal 20 lần bằng X và 20 lần bằng history back; 0 request mới tới `restaurants.json`, số card giữ nguyên 1546, nút/modal đóng đúng, `main.app` vẫn là DOM node hiện hữu, và Performance chỉ có một navigation entry `navigate`. Lặp lại kiểm tra với tìm kiếm `Ốc Bươu Nhồi Thịt`: vẫn 1 kết quả và keyword được giữ sau cả hai kiểu Back. Chưa đăng nhập tài khoản nên không mở Dashboard/Mileage panel xác thực; không kiểm tra map zoom trực tiếp. Các lần browser history back là smoke test UI, không phải vuốt touch vật lý.
- iOS thực tế: chưa kiểm tra trên iPhone/iPad Safari hoặc iOS PWA standalone. Unit tests chỉ kiểm tra nhận diện platform và logic history; native gesture/device behavior và browser/PWA runtime vẫn cần xác minh trên thiết bị thật.
- Trạng thái: đã sửa và test local trên `main`; chưa commit, push, merge hay deploy.

Ngày 2026-12-09 (bổ sung chức năng sửa đơn hàng đã lưu):
- Mục tiêu và nguyên nhân: cho phép tài xế chỉnh sửa lại cuốc chuyến (`fare`), thưởng (`bonus`) và tip (`tip`) của đơn hàng đã lưu tại cả 2 vị trí: danh sách đơn hàng trong ca đang hoạt động và chi tiết lịch sử ca đã kết thúc.
- API mới: `PATCH /api/orders/:id` trong `cloudflare/worker/src/index.js`:
  - Yêu cầu Bearer token (`requireAuth`), kiểm tra quyền sở hữu qua `EXISTS (SELECT 1 FROM shifts s WHERE s.id = shift_orders.shift_id AND s.user_id = ?)` bằng SQL bind parameters.
  - Validate 3 khoản tiền (`fare`, `bonus`, `tip`) là số nguyên an toàn không âm (`Number.isSafeInteger(v) && v >= 0`) và tổng `total_income` là số nguyên an toàn; dùng chung helper `parseOrderAmounts()` với `handleCreateShiftOrder`.
  - Cập nhật trực tiếp `shift_orders` (`fare`, `bonus`, `tip`, `total_income`), không đổi `id`, `shift_id`, `created_at`, không tạo bản ghi mới; cho phép sửa đơn thuộc ca `active` và `completed`; trả 404 nếu đơn không tồn tại hoặc không thuộc người dùng.
  - Không thay đổi schema/migration, không thay đổi API thêm/xóa đơn và công thức tính chi phí nhiên liệu.
- Frontend (`frontend-react/src/features/mileage/`):
  - Thêm `mileageApi.updateShiftOrder(token, orderId, order)` trong `mileageService.js`.
  - Thêm nút **Sửa** cạnh nút **Xóa** cho từng đơn hàng ở ca đang chạy và lịch sử ca; form sửa inline (`OrderCard`) điền sẵn `fare`, `bonus`, `tip`, có nút **Lưu thay đổi** và **Hủy**, tách biệt hoàn toàn với state form thêm đơn đang nhập.
  - Ca đang hoạt động gọi `invalidateOrderState()` và `loadOrders(currentShift.id)` (qua `replaceOrders`) để vô hiệu hóa preview chi phí nhiên liệu khi danh sách đơn thay đổi; lịch sử ca tải lại `historyOrders` mà giữ nguyên `selectedHistoryShiftId`, cập nhật tổng thu nhập tương ứng và giữ lại form/dữ liệu đang sửa nếu API lỗi.
- File thay đổi/thêm mới: `cloudflare/worker/src/index.js`, `cloudflare/worker/test/orders.test.js`, `frontend-react/src/features/mileage/mileageService.js`, `frontend-react/src/features/mileage/MileageProvider.jsx`, `frontend-react/src/features/mileage/Mileage.css`, `HANDOVER.md`.
- Regression test đã thêm (`cloudflare/worker/test/orders.test.js`): 5 test case qua `worker.fetch()` + SQLite `:memory:` bao phủ cả 15 tình huống (xác thực Bearer, chủ sở hữu sửa đơn ca active giữ nguyên `id`/`shift_id`/`created_at`/số bản ghi, sửa đơn ca `completed` + cập nhật `GET /api/shifts/:id/orders` và `GET /api/dashboard/summary`, chặn người dùng khác & đơn không tồn tại 404, từ chối số âm/thập phân/chuỗi/vượt `MAX_SAFE_INTEGER` mà không đổi DB).
- Kết quả lệnh kiểm tra:
  - `node --test test/orders.test.js test/dashboard.test.js test/dashboardTime.test.js` (`cloudflare/worker`): 31 pass, 0 fail.
  - `node --test src/features/map/heatmapUtils.test.js src/features/navigation/edgeSwipeBack.test.js src/features/dashboard/incomeChartData.test.js src/features/dashboard/comparisonHelpers.test.js src/features/mileage/odoValidation.test.js` (`frontend-react`): 32 pass, 0 fail.
  - `npx.cmd eslint src/features/mileage/mileageService.js src/features/mileage/MileageProvider.jsx` (`frontend-react`): 0 lỗi từ code mới thêm; `MileageProvider.jsx` còn 4 lỗi và 2 warning đã có sẵn ngoài phạm vi (lines 274, 716, 717, 843, 1325, 1326).
  - `npm.cmd run build` (`frontend-react`): thành công (`vite build`, 643 modules, built in 799ms).
- Chưa kiểm tra trên thiết bị thật: chưa test giao diện sửa đơn hàng trực tiếp trên trình duyệt desktop, iPhone Safari/PWA, Light/Dark mode, và chưa chạy end-to-end với Wrangler/D1 thật. Trạng thái: đã sửa local trên `main` (commit nền `187cb08`), chưa commit, push hay deploy.

Ngày 2026-12-08 (tinh gọn heatmap và bổ sung iOS edge swipe back):
- Loại bỏ hoàn toàn logic heatmap theo bán kính: xóa `heatRadiusKm`, giao diện chọn bán kính (1/3/5/10 km), `radiusMaskLayer`, `WORLD_OUTER_RING`, `createCircleHolePoints()`, `getDistanceKm` trong `RestaurantMap.jsx`, và thông báo bắt buộc lấy GPS khi bật heatmap. GPS vẫn giữ nguyên cho chức năng "Vị trí của tôi" và đánh dấu vị trí nhận đơn.
- Chỉ giữ 2 chế độ heatmap: `density` (Mật độ, hiển thị toàn bộ `restaurants` hợp lệ) và `demand` (Đã từng nhận, hiển thị toàn bộ `demandHeatmap.points` hợp lệ chuẩn hóa theo `log1p(count)`). Xóa các chế độ `open`, `quality`, `reviews`; giữ hành vi ẩn `markersLayer` khi bật heatmap và khôi phục khi tắt.
- Cấu hình `HeatLayer` mới trong `heatmapUtils.js`: `radius: 15`, `blur: 12`, `minOpacity: 0.22`, `maxZoom: 17`, `max: 1` (giảm từ `radius: 27`, `blur: 22`, `minOpacity: 0.3`) để giảm lan tỏa và giữ chữ dễ đọc hơn.
- Nhãn đường và giới hạn kỹ thuật: tile nền Geoapify `osm-bright/{z}/{x}/{y}.png` là ảnh raster gộp chung nền bản đồ và chữ tên đường, không có lớp nhãn đường độc lập. Đã giảm `radius`, `blur` và `minOpacity` của `HeatLayer` để hạn chế che chữ; muốn tách hẳn nhãn đường lên trên heatmap/marker cần chuyển sang vector tiles hoặc một lớp tile nhãn riêng (chưa thuộc phạm vi task này).
- iOS edge swipe back & History API: bổ sung `useOverlayBack` (đồng bộ stack modal/overlay với `window.history.pushState` và `popstate`, ưu tiên đóng hộp thoại xác nhận -> Dashboard / Mileage / Auth -> bỏ chọn quán) và `createEdgeSwipeController` (bắt vuốt từ sát cạnh trái `<= 24px` sang phải >= `64px` hoặc flick nhanh >= `40px`, hủy khi vuốt dọc/ngược chiều/`touchcancel`, bỏ qua `.leaflet-container`, vùng cuộn ngang và `input`/`textarea`/`select`, hỗ trợ `prefers-reduced-motion`).
- File thay đổi/thêm mới: `frontend-react/src/features/map/RestaurantMap.jsx`, `frontend-react/src/features/map/heatmapUtils.js`, `frontend-react/src/features/map/heatmapUtils.test.js`, `frontend-react/src/features/navigation/edgeSwipeBack.js`, `frontend-react/src/features/navigation/edgeSwipeBack.test.js`, `frontend-react/src/features/navigation/useOverlayBack.js`, `frontend-react/src/components/FeedbackProvider.jsx`, `frontend-react/src/features/mileage/MileageProvider.jsx`, `frontend-react/src/App.jsx`, `frontend-react/src/App.css`, `HANDOVER.md`.
- Regression test đã thêm: `heatmapUtils.test.js` (5 test: 2 chế độ hợp lệ, thông số `HeatLayer` gọn hơn, `density` và `demand` không lọc GPS, xử lý `demand` rỗng/thiếu) và `edgeSwipeBack.test.js` (6 test: vuốt cạnh trái, không có overlay, vuốt giữa màn hình, vuốt dọc, bỏ qua Leaflet/cuộn ngang/form, `touchcancel` và cleanup listener).
- Kết quả lệnh kiểm tra:
  - `node --test src/features/map/heatmapUtils.test.js src/features/navigation/edgeSwipeBack.test.js src/features/dashboard/incomeChartData.test.js src/features/dashboard/comparisonHelpers.test.js src/features/mileage/odoValidation.test.js` (frontend-react): 32 pass, 0 fail.
  - `npx.cmd eslint src/features/map/RestaurantMap.jsx src/features/map/heatmapUtils.js src/features/map/heatmapUtils.test.js src/features/navigation/edgeSwipeBack.js src/features/navigation/edgeSwipeBack.test.js src/features/navigation/useOverlayBack.js src/components/FeedbackProvider.jsx` (frontend-react): thành công (0 lỗi).
  - `npm.cmd run lint` (frontend-react): thất bại với 11 lỗi và 2 warning đã có sẵn ngoài phạm vi trong `public/sw.js`, `src/App.jsx` (dòng 648), `src/features/mileage/MileageProvider.jsx`, `src/main.jsx` và `vite.config.js` (không có lỗi nào từ code mới thêm).
  - `npm.cmd run build` (frontend-react): thành công (`vite build`, 643 modules).
- Chưa kiểm tra trên thiết bị thật: chưa test trực quan heatmap trên Desktop, iPhone Safari, iOS PWA standalone, Light mode / Dark mode, hoặc xác minh thực tế thao tác vuốt cạnh trái trên iPhone thật. Trạng thái: đã sửa local trên `main` (commit nền `f958528`), chưa commit/push/deploy.

Ngày 2026-12-07 (mở rộng tổng hợp tuần cho bộ lọc Tháng này):
- `30d` và `month` cùng dùng helper `prepareIncomeChartData()` để hiển thị theo tuần lịch Thứ Hai-Chủ nhật; `today` và `7d` vẫn theo ngày.
- Không thay đổi API. `getDashboardRanges('month')` tạo danh sách `daily` từ ngày đầu tháng đến ngày hiện tại; helper chỉ nhóm các ngày có trong danh sách này, không bổ sung ngày tháng trước, ngày tương lai hay tuần rỗng. Nhãn và tooltip dựa trên ngày đầu/cuối thực tế có trong mỗi nhóm.
- Bảo toàn tổng tiền và các trạng thái incomplete/Coverage như quy tắc đã ghi nhận ở task 30d trước; ngày không có ca vẫn là 0, giá trị null/undefined/không có không bị đổi thành 0.
- File thay đổi trong task này: `frontend-react/src/features/dashboard/DashboardModal.jsx`, `frontend-react/src/features/dashboard/incomeChartData.js`, `frontend-react/src/features/dashboard/incomeChartData.test.js`, `HANDOVER.md`. Thay đổi local trước đó trong `frontend-react/src/features/dashboard/components/AreaLineChart.jsx` được giữ nguyên.
- Thêm regression test tháng 12/2026 với dữ liệu 01–07/12: tuần đầu chỉ gồm 01–06/12, nhóm tiếp theo chỉ gồm 07/12, không có nhóm/thời điểm tương lai. Test helper bao gồm cả `today`, `7d`, `30d`, `month`, dữ liệu thiếu, số 0, tổng tiền và không mutate.
- `node --test src/features/dashboard/incomeChartData.test.js src/features/dashboard/comparisonHelpers.test.js src/features/mileage/odoValidation.test.js` (frontend-react): 21 pass, 0 fail.
- `node --test test/dashboard.test.js test/dashboardTime.test.js` (cloudflare/worker): 26 pass, 0 fail; Worker/API không bị sửa.
- `npm.cmd run build` (frontend-react): thành công.
- ESLint các file Dashboard/frontend đã sửa: thành công.
- `npm.cmd run lint` (frontend-react): thất bại với 10 lỗi và 2 warning ngoài phạm vi trong `public/sw.js`, `src/App.jsx`, `src/features/mileage/MileageProvider.jsx`, `src/main.jsx` và `vite.config.js`.
- Chưa kiểm tra tương tác tooltip/legend của Dashboard trên browser, mobile viewport, Dark/Light Mode hoặc iPhone thật; browser local chưa đăng nhập và API local gặp lỗi CORS. Trạng thái: đã sửa local trên `main`, commit nền `e2c3c84`; chưa commit/push/deploy. Cần người dùng nghiệm thu giao diện với Dashboard/API hoạt động.

Ngày 2026-12-07 (tổng hợp biểu đồ 30 ngày):
- Mục tiêu: giảm độ dày của Combo Chart "Thu nhập và chi phí" trên bộ lọc 30 ngày.
- `period === '30d'` hiển thị tổng theo tuần lịch từ thứ Hai đến Chủ nhật; nhãn trục X và tooltip chỉ dùng các ngày thực tế có trong mỗi nhóm. Tooltip có khoảng ngày đầy đủ; dữ liệu 7 ngày, hôm nay và tháng này vẫn theo ngày.
- Tổng thu nhập, chi phí nhiên liệu và thực nhận độc lập theo từng series. Nếu một ngày có trạng thái `*_incomplete` hoặc giá trị `null`/`undefined`/không có, tổng tuần của series đó là `null` và đánh dấu chưa đủ dữ liệu. Ngày không có ca giữ số 0 theo `summarizeDaily()`. Các thông tin Coverage vẫn được tạo từ Coverage API hiện có; không sửa API hay suy diễn thêm ca/coverage.
- Giữ Combo Chart và legend; tắt chấm mặc định của đường trong chế độ 30 ngày, vẫn giữ activeDot. Không đổi layout, CSS, backend hoặc dependency.
- File thay đổi: `frontend-react/src/features/dashboard/DashboardModal.jsx`, `frontend-react/src/features/dashboard/components/AreaLineChart.jsx`, `frontend-react/src/features/dashboard/incomeChartData.js`, `frontend-react/src/features/dashboard/incomeChartData.test.js`, `HANDOVER.md`.
- Regression tests mới: 8 test cho tuần thứ Hai-Chủ nhật, nhóm tuần riêng, tuần đầu/cuối một phần, tổng tiền, ngày không có ca, các trạng thái missing theo từng series, không mutate và giữ nguyên 7 ngày.
- `node --test src/features/dashboard/incomeChartData.test.js src/features/dashboard/comparisonHelpers.test.js src/features/mileage/odoValidation.test.js` (frontend-react): 20 pass, 0 fail.
- `node --test test/dashboard.test.js test/dashboardTime.test.js` (cloudflare/worker): 26 pass, 0 fail; dùng để đối chiếu semantics tổng hợp và date range API.
- `npm.cmd run build` (frontend-react): thành công.
- `npm.cmd exec -- eslint src/features/dashboard/DashboardModal.jsx src/features/dashboard/components/AreaLineChart.jsx src/features/dashboard/incomeChartData.js src/features/dashboard/incomeChartData.test.js` (frontend-react): thành công.
- `npm.cmd run lint` (frontend-react): thất bại với 10 lỗi và 2 warning ngoài phạm vi trong `public/sw.js`, `src/App.jsx`, `src/features/mileage/MileageProvider.jsx`, `src/main.jsx` và `vite.config.js`.
- Chưa xác minh giao diện/tooltip/legend trên Dashboard bằng browser: trang local hiện ở trạng thái chưa đăng nhập và browser ghi nhận lỗi CORS với API local. Chưa kiểm tra viewport mobile, Dark/Light Mode hoặc iPhone thật. Trạng thái: đã sửa local trên `main` tại commit nền `e2c3c84`; các test và build nêu trên đã chạy; chưa commit, push hay deploy. Cần nghiệm thu giao diện sau khi có phiên Dashboard/API local hoạt động.

Ngày 2026-12-07:
- Đã chuyển riêng biểu đồ "Thu nhập và chi phí" sang Combo Chart: Thu nhập và Chi phí là cột nhóm cạnh nhau; Thực nhận là đường.
- Sử dụng `ComposedChart` của Recharts, giữ nguyên màu sắc, thứ tự series, tooltip VND, định dạng ngày, ResponsiveContainer và legend bật/tắt.
- Bảo toàn các biểu thức tính `*_incomplete` từ coverage. Dữ liệu gốc không bị sửa; với series Thực nhận, điểm có `income_after_fuel_incomplete` được render thành `null` trong data riêng của chart để tạo khoảng đứt, không nối đường qua ngày thiếu và không chuyển null thành 0. Tooltip vẫn đọc cờ incomplete từ payload.
- Các biểu đồ Hiệu quả và Nhu cầu vẫn dùng `line`/`area` như trước; không thay đổi API, backend, công thức hay coverage.
- File thay đổi: `frontend-react/src/features/dashboard/DashboardModal.jsx`, `frontend-react/src/features/dashboard/components/AreaLineChart.jsx`, `frontend-react/src/features/dashboard/dashboard.css`, `HANDOVER.md`.
- Không thêm test UI vì repository không có framework test UI. Không thêm test mới; các test Node hiện có: `node --test src/features/dashboard/comparisonHelpers.test.js src/features/mileage/odoValidation.test.js` (chạy từ `frontend-react`): 12 pass, 0 fail.
- `npm.cmd run build` (chạy từ `frontend-react`): thành công.
- `npm.cmd exec -- eslint src/features/dashboard/DashboardModal.jsx src/features/dashboard/components/AreaLineChart.jsx` (chạy từ `frontend-react`): thành công.
- `npm.cmd run lint` (chạy từ `frontend-react`): thất bại với 10 lỗi và 2 warning có sẵn ngoài phạm vi trong `public/sw.js`, `src/App.jsx`, `src/features/mileage/MileageProvider.jsx`, `src/main.jsx` và `vite.config.js`; không sửa các file này.
- Chưa kiểm tra giao diện trên iPhone thật, dark mode, hoặc tương tác legend/tooltip bằng UI test. Trạng thái: đã sửa local, build và test hiện có thành công; lint tổng thể còn lỗi ngoài phạm vi; chưa commit, push hay deploy. Cần người dùng nghiệm thu giao diện trên mobile/desktop và light/dark mode.

Ngày 2026-12-07:
- Đã điều chỉnh Dashboard để ẩn Coverage chi tiết mặc định bằng một state chung `showCoverageDetails = false`.
- Nút duy nhất nằm ngay dưới các thẻ thống kê Overview: mặc định hiện `Xem chi tiết Coverage` với mũi tên xuống, khi bật hiện `Thu gọn Coverage` với mũi tên lên.
- Đã thu gọn nút thành kích thước inline, chiều cao 34px, padding và typography nhỏ hơn để tránh làm nổi bật khỏi thông tin Dashboard.
- Cùng một state điều khiển 8 dòng Coverage trong các card Overview/Efficiency và 8 dòng Coverage trong phần so sánh.
- Không thay đổi `formatCoverage`, `assessComparisonPercent`, `formatComparisonPercent`, so sánh hai kỳ, tính Coverage hoặc các logic định tính data quality.
- File thay đổi: `frontend-react/src/features/dashboard/DashboardModal.jsx`, `frontend-react/src/features/dashboard/dashboard.css`.
- `npm.cmd run build`: thành công.
- Node test `node --test src/features/dashboard/comparisonHelpers.test.js src/features/mileage/odoValidation.test.js`: 12 test pass, 0 fail.
- ESLint trực tiếp trên hai file Dashboard thay đổi: pass.
- `npm.cmd run lint`: thất bại do 10 lỗi và 2 warning có sẵn ngoài phạm vi Dashboard (chi tiết cũ đã ghi trong mục này).
- Mở local frontend thành công tại `http://127.0.0.1:5173/FoodRadar-HCMC/`. Smoke test browser không vào được Dashboard vì API local/CORS hiện tại không cho phép phiên đã đăng nhập; không có thao tác Dashboard tự động được xác nhận qua browser trong phiên này.
- Chưa chạy test UI tương tác cơ bản cho nút mở/thu Coverage vì repo hiện không có framework/UI test dependency cho Dashboard.
- Chưa kiểm tra iPhone thật, chưa deploy production và chưa thay đổi backend/API/schema.

Ngày 2026-12-02:
- `npm.cmd run build`: thành công; Dashboard chart được code-split.
- Không có automated test cho Dashboard Worker (các test đã được gỡ bỏ theo yêu cầu).
- Lint riêng Dashboard và `mileageService.js`: pass; `npm.cmd run lint` vẫn thất bại với các lỗi có sẵn trong repository.
- `npm.cmd audit`: cảnh báo critical `cross-spawn@7.0.6`, đã có trong lockfile trước khi thêm Recharts.
- Local D1 schema được đọc read-only và khớp các cột cần dùng; production schema chưa được truy vấn read-only trong phiên này.
- Local query plan cho Demand phải scan index covering hiện có theo user; cần đánh giá lại trên production trước khi release. Không chạy migration hay deploy.

Ngày 2026-12-23 - Điều tra bản đồ "reload" khi vuốt cạnh trái đóng Cấu hình xe (iOS PWA standalone):
- Kết quả đọc code: `RestaurantMap` KHÔNG bị unmount/remount khi đóng MileagePanel. Effect khởi tạo `L.map()` có deps `[]`, không có `key` đổi, `loading` chỉ đổi một lần; `map.remove()` chỉ chạy ở cleanup khi unmount thật. MileagePanel render qua portal vào `document.body` nên đóng nó không đụng vào cây của map.
- Nguyên nhân khả nghi ban đầu (**sau đó đã được chứng minh là KHÔNG phải nguyên nhân thật**, xem mục 2026-12-24 bên dưới): (1) touchmove của edge swipe tự triển khai là `passive: true` nên iOS vẫn xử lý cử chỉ cuộn/overscroll cùng với swipe; (2) sau khi đóng overlay, các sự kiện `focus`/`pageshow`/`visibilitychange` trong RestaurantMap luôn gọi `invalidateSize()` kể cả khi kích thước container không đổi.
- Đã sửa (từ phiên Antigravity, đã review): `edgeSwipeBack.js` gọi `preventDefault()` trên touchmove ngang đã khóa hướng và đăng ký touchmove `{ passive: false }` (thêm test); `RestaurantMap.jsx` chỉ `invalidateSize({ pan: false })` khi container đổi kích thước >1px hoặc sau khi trang từng bị ẩn (`wasHidden`), các bước phục hồi layer vẫn giữ nguyên. Không sửa `overlayBackManager`, không thêm timeout/reload/khởi tạo lại map.
- File: `frontend-react/src/features/navigation/edgeSwipeBack.js`, `edgeSwipeBack.test.js`, `frontend-react/src/features/map/RestaurantMap.jsx`.
- Đã kiểm tra: `node --test src/features/navigation/` 20 test pass; ESLint trên RestaurantMap.jsx + navigation: không lỗi; `npm run build` thành công.

Ngày 2026-12-24 - NGUYÊN NHÂN GỐC ĐÃ XÁC NHẬN (bằng log trên iPhone PWA):
- Hiện tượng không phải Leaflet reload mà là CẢ TRANG bị tải lại (nav type `back_forward`, bộ đếm L.map về 0). Log: `history.back` (app) -> `popstate` -> 30ms sau `pagehide` -> LOAD back_forward.
- Một lần vuốt tạo hai lần Back: (1) `history.back()` của `edgeSwipeBack` tự triển khai, (2) cử chỉ Back gốc của iOS (iOS PWA standalone cũng có vuốt cạnh Back). Lần thứ hai ở entry đầu tiên nên rời khỏi trang và tải lại app. Giả định cũ "standalone không có Back gốc" là sai.
- Sửa: `hasNativeIOSBackGesture` trả về true cho mọi thiết bị iOS (cả standalone) nên `App.jsx` không tạo controller vuốt tự triển khai trên iOS; Back gốc đi qua `popstate` -> `overlayBackManager` đóng overlay. Android/desktop giữ controller tự triển khai. Test cập nhật: 20 pass.
- Các thay đổi trước đó trong `RestaurantMap.jsx` (invalidateSize có điều kiện) và `preventDefault` touchmove không phải nguyên nhân; vẫn giữ.
- Đã xóa code debug tạm (`mapDebug.js` và các dòng `dbg(...)` trong `RestaurantMap.jsx`).
- Người dùng xác nhận trên iPhone PWA (2026-12-24): vuốt cạnh trái đóng Cấu hình xe không còn tải lại trang. Các ca regression còn lại (Dashboard, overlay khác, đăng nhập/đăng xuất) chưa kiểm tra có hệ thống.

### Lint issues cần xử lý
1. `App.jsx`, `MileageProvider.jsx` và `main.jsx` còn các React ESLint rule violations.
2. `sw.js` có hai biến catch không được dùng; `vite.config.js` chưa khai báo global `process`.
3. Một số hook warning có sẵn trong Mileage và RestaurantMap.

Chưa có smoke test tự động cho:
- Đăng ký/đăng nhập
- Bắt đầu/kết thúc ca
- Thêm/xóa đơn
- Quảng cáo giá nhiên liệu
- Admin
- PWA offline
- Bản đồ trên mobile

## 10. Quy trình bàn giao duy trì

Theo quy tắc repo hiện có:
1. Kiểm tra `git status`.
2. Cập nhật `main`.
3. Tạo branch riêng, không push trực tiếp lên `main`.
4. Xem và khoanh vùng file liên quan trước khi sửa.
5. Dùng thay đổi tối thiểu.
6. Chạy build và lint.
7. Review `git diff`.
8. Commit và push branch riêng.
9. Tạo Draft PR về `main`.
10. Chỉ merge sau khi được review.

Chi tiết workflow được ghi tại `GEMINI_WORKFLOW_TEST.md`.

## 11. Phiếu handover nhanh

### Trước khi giao dự án
- [ ] Rotate BOOTSTRAP_SECRET và FUEL_QUOTE_SECRET nếu môi trường production.
- [ ] Rotate Geoapify API key nếu key hiện tại đã bị lộ.
- [ ] Tạo tài khoản admin production bằng bootstrap, sau đó khóa endpoint bootstrap nếu API hỗ trợ.
- [ ] Kiểm tra migration D1 production đã apply hết.
- [ ] Kiểm tra GitHub Actions variable `VITE_MILEAGE_API_URL`.
- [ ] Kiểm tra CORS `FRONTEND_ORIGINS`.
- [ ] Backup D1 và `restaurants.json`.
- [ ] Chạy smoke test trên mobile và desktop.

### Khi tiếp nhận
- [ ] Xác nhận quyền repo GitHub.
- [ ] Xác nhận quyền Cloudflare account và D1.
- [ ] Xác nhận quyền GitHub Pages.
- [ ] Xác nhận secret và biến môi trường.
- [ ] Xác nhận domain production và API origin.
- [ ] Lập kế hoạch sửa lint debt.
