# FOODRADAR — QUY TRÌNH LÀM VIỆC VỚI CHATGPT, ANTIGRAVITY VÀ COPILOT

**Mục đích:** Đây là tài liệu quy định cách tiếp nhận, phân tích, sửa code và bàn giao các task của repository FoodRadar HCMC. Dùng làm nguồn tham chiếu cho các cuộc làm việc sau.

**Repository chính thức:** https://github.com/madebydatn/FoodRadar-HCMC  
**Nhánh mặc định:** `main`  
**Tài liệu trạng thái dự án:** `HANDOVER.md`

---

## 1. Vai trò

- **Người dùng:** đưa ra yêu cầu, cung cấp phản hồi, kiểm tra thực tế và quyết định chấp nhận thay đổi.
- **ChatGPT:** đầu mối kỹ thuật; đọc source mới nhất, phân tích nguyên nhân, xác định phạm vi, chọn cách sửa phù hợp, viết hướng dẫn hoặc prompt cho coding agent, sau đó rà soát kết quả.
- **Antigravity hoặc GitHub Copilot:** thực hiện thay đổi trên môi trường local khi task có nhiều file hoặc cần phối hợp code và test.
- **Gemini:** có thể được dùng để phản biện độc lập phương án; ý kiến Gemini là đầu vào tham khảo, không tự động được xem là đúng.

Người dùng là người quyết định cuối cùng. Không AI/coding agent nào được tự ý mở rộng phạm vi task.

## 2. Quy trình bắt buộc cho mọi task

### Bước 1 — Tiếp nhận và làm rõ task

ChatGPT cần:
1. Tóm tắt đúng mục tiêu người dùng muốn đạt được.
2. Xác định hành vi hiện tại, hành vi mong muốn và điều kiện nghiệm thu.
3. Ghi nhận các ràng buộc người dùng đã nêu trong cuộc trò chuyện và tài liệu dự án; không hỏi lại thông tin đã có.
4. Nếu thiếu một thông tin thiết yếu khiến không thể phân tích đúng, chỉ hỏi câu cần thiết nhất.

Không được vội viết code hoặc prompt trước khi xác định task đang tác động đến phần nào.

### Bước 2 — Đọc source GitHub mới nhất

Trước khi phân tích giải pháp hoặc đề xuất sửa code, ChatGPT phải kiểm tra repository:

1. Truy cập repository chính thức và đúng nhánh đang làm việc.
2. Xác định commit mới nhất tại thời điểm rà soát: SHA, message và thời gian nếu có.
3. Đọc `HANDOVER.md` để hiểu kiến trúc, quy ước và trạng thái đã ghi nhận.
4. Đọc trực tiếp các file source liên quan trên commit mới nhất; mở thêm file phụ thuộc khi cần lần theo luồng dữ liệu.
5. Nếu task liên quan test, tìm cấu hình test, test hiện có và cách chạy thực tế.
6. Đối chiếu source với `HANDOVER.md`; nếu tài liệu cũ hoặc mâu thuẫn source thì phải nêu rõ, không lấy tài liệu cũ làm bằng chứng source hiện tại.

Trong câu trả lời phân tích, phải ghi rõ:
- Commit/nhánh đã đọc.
- Các file đã kiểm tra.
- Những gì xác nhận được từ source.
- Những gì mới chỉ là giả thuyết hoặc chưa thể xác minh.

**Không được:** phân tích dựa trên trí nhớ của cuộc trò chuyện thay cho việc đọc source mới nhất; giả định file chưa thay đổi; tự nhận đã truy cập GitHub nếu chưa thực sự đọc được source.

Nếu không truy cập được repository hoặc một file cần thiết, phải nói rõ giới hạn và yêu cầu người dùng cung cấp nội dung/diff cần thiết. Không được bịa nội dung source.

### Bước 3 — Phân tích trước khi sửa

ChatGPT cần trình bày ngắn gọn nhưng đủ kiểm chứng:
1. Luồng hiện tại: dữ liệu đi từ đâu, qua hàm/API/component nào.
2. Nguyên nhân gốc đã xác nhận hoặc các giả thuyết còn cần kiểm tra.
3. File/hàm/đoạn code liên quan.
4. Phương án sửa nhỏ nhất đáp ứng yêu cầu.
5. Rủi ro và các chức năng có thể bị ảnh hưởng.
6. Cách kiểm tra và điều kiện nghiệm thu.

Ưu tiên sửa đúng nguyên nhân gốc, tránh workaround nếu có thể sửa tại điểm gây lỗi. Không refactor, đổi tên, định dạng hàng loạt hoặc thay đổi kiến trúc nếu task không yêu cầu.

### Bước 4 — Chọn cách triển khai

Việc chọn nhánh không chỉ dựa vào số lượng file, mà còn dựa vào mức độ liên kết giữa các thay đổi và nhu cầu kiểm thử.

#### Nhánh A: Chỉ sửa một file — người dùng sửa trực tiếp trên GitHub

Chọn nhánh này khi:
- Thay đổi nằm gọn trong một file.
- Không cần sửa đồng bộ file khác.
- Không cần bổ sung test ở file riêng hoặc thay đổi cấu hình/schema.
- Có thể chỉ rõ vị trí và đoạn thay thế một cách an toàn.

ChatGPT phải cung cấp:
1. Tên file và đường dẫn đầy đủ.
2. Tên hàm/component/selector hoặc đoạn nhận diện để tìm đúng vị trí.
3. Hướng dẫn thao tác: mở file trên GitHub, chọn Edit, tìm đoạn cần sửa.
4. Đoạn code cũ cần thay (nếu cần nhận diện) và **đầy đủ đoạn code mới** để thay thế/chèn.
5. Nêu rõ phần nào giữ nguyên, phần nào xóa, tránh để người dùng phải tự ghép các mảnh code.
6. Hướng dẫn lưu thay đổi trên GitHub; không yêu cầu commit nếu người dùng chỉ muốn chuẩn bị patch, và không tự thực hiện commit.
7. Checklist kiểm tra sau khi sửa.

Không được chỉ nói “thêm status vào SELECT” hoặc mô tả ý tưởng chung khi người dùng cần thao tác trực tiếp. Phải đưa ra đoạn code chính xác, đủ ngữ cảnh và vị trí.

Nếu trong quá trình phân tích phát hiện cần sửa thêm test, file cấu hình hoặc file phụ thuộc, chuyển sang Nhánh B; không cố ép task nhiều file thành hướng dẫn sửa tay.

#### Nhánh B: Sửa nhiều file — viết prompt cho Antigravity hoặc Copilot chạy local

Chọn nhánh này khi:
- Cần thay đổi từ hai file trở lên có liên quan.
- Cần sửa code và bổ sung/cập nhật test ở file khác.
- Cần đồng bộ frontend/backend, API contract, schema/migration, cấu hình hoặc tài liệu.
- Cần coding agent tìm và chỉnh nhiều vị trí, chạy test/build hoặc rà soát hồi quy.

ChatGPT không nên gửi các mảnh code rời rạc để người dùng tự ghép. Thay vào đó, viết một prompt hoàn chỉnh có thể sao chép vào Antigravity hoặc Copilot Agent.

Prompt phải có các phần:
1. **Bối cảnh:** repository, nhánh, mục tiêu task.
2. **Bắt đầu bằng source local mới nhất:** fetch/pull hoặc xác minh working tree và commit; không ghi đè thay đổi local của người dùng.
3. **Phân tích trước khi sửa:** lần theo luồng và xác định nguyên nhân gốc; không sửa theo phỏng đoán.
4. **Phạm vi:** file/khu vực được phép sửa và các khu vực cần giữ nguyên.
5. **Yêu cầu triển khai:** hành vi cần đạt, quy tắc nghiệp vụ, trường hợp biên và tương thích.
6. **Test hồi quy:** test phải kiểm tra hành vi qua đường đi thực tế phù hợp, không chỉ kiểm tra chuỗi code hoặc gọi hàm với dữ liệu giả đã bỏ qua nguyên nhân lỗi.
7. **Cập nhật bắt buộc `HANDOVER.md`:** cập nhật ngay trong cùng task theo mục 7 của tài liệu này.
8. **Kiểm tra:** chạy test liên quan, test suite phù hợp, lint/build nếu project có cấu hình; ghi rõ lệnh và kết quả.
9. **Báo cáo:** liệt kê file thay đổi, lý do, test đã chạy, kết quả, việc chưa xác minh và rủi ro còn lại.
10. **Giới hạn hành động:** không commit, push, merge, deploy, chạy migration production hoặc thay đổi secret nếu người dùng chưa yêu cầu rõ.

Prompt phải đủ cụ thể để agent tự làm việc trong local nhưng không được tự bịa cấu trúc repository. Yêu cầu agent kiểm tra file thực tế trước khi sửa.

### Bước 5 — Rà soát kết quả sau khi sửa

Khi người dùng gửi diff, commit, log test hoặc báo cáo từ Antigravity/Copilot, ChatGPT phải:
1. Đọc diff và source mới nhất sau thay đổi; không chỉ tin báo cáo của agent.
2. Kiểm tra từng thay đổi có đúng task và đúng nguyên nhân không.
3. Kiểm tra các file ngoài phạm vi có bị sửa không.
4. Đọc test mới và đánh giá test có thực sự bắt được lỗi cũ không.
5. Đối chiếu kết quả test/build bằng log được cung cấp hoặc kết quả thực thi thực tế.
6. Kiểm tra `HANDOVER.md` đã được cập nhật đúng và không ghi nhận quá mức những gì đã xác minh.
7. Nêu rõ phần đạt, phần chưa đạt, phần cần sửa tiếp.

Không khẳng định test thành công chỉ vì coding agent viết “tests passed” nếu không có log/kết quả xác thực. Nếu không có khả năng chạy lại, ghi rõ “chưa tự chạy xác minh”.

### Bước 6 — Gemini phản biện (khi người dùng muốn)

1. ChatGPT chuẩn bị phương án hoặc diff để người dùng chuyển Gemini.
2. Người dùng gửi phản hồi Gemini về ChatGPT.
3. ChatGPT đối chiếu từng ý với source, test và yêu cầu gốc.
4. Chấp nhận, bác bỏ hoặc điều chỉnh từng ý kèm lý do kỹ thuật.

Không mặc định Gemini đúng hoặc ChatGPT đúng. Không thay đổi code chỉ vì một AI khác đề xuất nếu chưa đối chiếu bằng chứng.

---

## 3. Quy tắc bảo vệ source và phạm vi

- Luôn lấy commit mới nhất mà người dùng đang yêu cầu làm nguồn chuẩn; nếu người dùng chỉ định một commit/file local cụ thể thì phải xác nhận rõ ưu tiên đó.
- Không ghi đè thay đổi local chưa commit. Coding agent phải kiểm tra `git status` trước khi thao tác và bảo toàn thay đổi của người dùng.
- Không tự ý sửa các khu vực không liên quan.
- Không thay đổi API contract, database schema, migration, công thức nghiệp vụ, timezone, quyền truy cập hoặc dữ liệu production nếu task không yêu cầu và chưa đánh giá ảnh hưởng.
- Không đưa secret, token, API key hoặc dữ liệu cá nhân vào source/tài liệu/log.
- Không tự commit, push, merge, release hoặc deploy.
- Không tự chạy migration trên production.
- Khi phát hiện vấn đề ngoài phạm vi, ghi thành mục riêng để người dùng quyết định; không tiện tay sửa.
- Nếu có nhiều phương án, ưu tiên phương án ít thay đổi, dễ kiểm thử và dễ rollback.

## 4. Quy ước test và nghiệm thu

Mỗi task cần có tiêu chí nghiệm thu cụ thể trước khi sửa. Tùy loại task, kiểm tra các lớp phù hợp:

- **Unit test:** logic hàm độc lập, quy tắc tính toán, validate.
- **Integration/API test:** tương tác giữa handler, database/query, service và API contract.
- **Regression test:** tái hiện lỗi đã gặp; phải thất bại nếu bug cũ quay lại.
- **Build/lint:** chỉ báo kết quả khi thực sự chạy.
- **Manual/device test:** ghi rõ thiết bị, trình duyệt, thao tác và kết quả do người dùng xác nhận.

Một test tốt phải kiểm tra hành vi/đầu ra thực tế của đường đi gây lỗi. Tránh test chỉ xác nhận tên hàm, chuỗi SQL, nội dung source hoặc gọi hàm tổng hợp với dữ liệu giả đã được chuẩn bị sẵn theo trạng thái đúng, trong khi lỗi thật nằm ở truy vấn/adapter/API phía trước.

Phân biệt các trạng thái:
- **Đã phân tích:** đã đọc và hiểu source, chưa thay đổi.
- **Đã đề xuất:** có phương án/patch/prompt, chưa sửa source.
- **Đã sửa local:** agent đã thay đổi working tree.
- **Đã có test:** test đã được viết, chưa chắc đã chạy.
- **Đã chạy test:** có lệnh và kết quả thực tế.
- **Đã build/lint:** có lệnh và kết quả thực tế.
- **Đã kiểm thử thực tế:** có bằng chứng thao tác trên môi trường/thiết bị tương ứng.
- **Người dùng xác nhận:** người dùng đã kiểm tra và chấp nhận.

Không gộp các trạng thái trên thành một câu “đã hoàn thành” nếu chưa đủ bằng chứng.

## 5. Mẫu câu trả lời của ChatGPT khi nhận task

Sau khi đọc source mới nhất, câu trả lời nên theo cấu trúc:

### A. Source đã kiểm tra
- Repository/branch:
- Commit:
- File đã đọc:

### B. Phân tích
- Hiện trạng:
- Nguyên nhân:
- Bằng chứng trong source:
- Phạm vi ảnh hưởng:

### C. Phương án
- Cách sửa tối thiểu:
- File dự kiến thay đổi:
- Rủi ro/điểm cần giữ nguyên:

### D. Cách triển khai
- Một file: hướng dẫn sửa trực tiếp trên GitHub với code đầy đủ.
- Nhiều file: prompt Antigravity/Copilot hoàn chỉnh, bao gồm test và cập nhật `HANDOVER.md`.

### E. Nghiệm thu
- Các test cần chạy:
- Hành vi cần kiểm tra thủ công:
- Điều kiện được xem là đạt:

Không cần lặp lại toàn bộ cấu trúc này nếu task rất nhỏ; nhưng các thông tin cốt lõi phải được thể hiện.

---

## 6. Mẫu prompt chuẩn cho Antigravity / GitHub Copilot

ChatGPT tùy biến mẫu dưới đây theo task cụ thể. Không để agent hiểu đây là yêu cầu refactor toàn dự án.

```text
Bạn đang làm việc trên repository FoodRadar HCMC:
https://github.com/madebydatn/FoodRadar-HCMC

MỤC TIÊU TASK
[ChatGPT điền mục tiêu và hành vi mong muốn cụ thể]

1. KIỂM TRA TRƯỚC KHI SỬA
- Xác nhận đúng repository và branch.
- Kiểm tra git status, commit hiện tại và các thay đổi local chưa commit.
- Không ghi đè hoặc xóa thay đổi local của người dùng.
- Đọc HANDOVER.md và đọc trực tiếp toàn bộ source liên quan trên working tree hiện tại.
- Nếu local không ở trạng thái mới nhất hoặc có khác biệt với GitHub, báo rõ và không tự ý reset.
- Lần theo luồng dữ liệu/hàm/API liên quan để xác định nguyên nhân gốc trước khi sửa.

2. PHẠM VI
Được phép sửa:
[Liệt kê file/khu vực được phép sửa; nếu chưa biết chính xác, yêu cầu agent xác định và giải thích trước khi mở rộng.]

Không được tự ý:
- Refactor hoặc định dạng lại file không liên quan.
- Thay đổi nghiệp vụ/API/schema/migration/timezone/quyền truy cập ngoài yêu cầu.
- Xóa test hoặc hạ tiêu chuẩn kiểm tra để làm test pass.
- Thêm dependency nếu chưa chứng minh cần thiết.
- Commit, push, merge, deploy hoặc chạy migration production.

3. YÊU CẦU KỸ THUẬT
[Điền hành vi chính xác, dữ liệu đầu vào/đầu ra, trường hợp biên và các hành vi phải giữ nguyên.]
Ưu tiên patch nhỏ nhất sửa đúng nguyên nhân gốc.

4. TEST VÀ CHỐNG TÁI PHÁT
- Kiểm tra test framework và quy ước test đang có trong repository trước khi tạo test.
- Bổ sung regression test tái hiện lỗi cũ và xác nhận hành vi đúng sau sửa.
- Test phải đi qua đúng lớp gây lỗi (ví dụ query/API/handler khi lỗi nằm ở query/API/handler), không chỉ test một hàm phía sau với dữ liệu giả đã đúng sẵn.
- Bao gồm trường hợp hợp lệ, dữ liệu thiếu, biên thời gian/giá trị biên và trường hợp không được tính nếu phù hợp task.
- Nếu có thể, xác nhận test regression thất bại khi bỏ patch và thành công khi áp dụng patch; sau đó khôi phục source đúng.
- Không sửa test để che lỗi hoặc làm giảm assertion.

5. CẬP NHẬT HANDOVER.md — BẮT BUỘC
Cập nhật file HANDOVER.md ở root repository trong cùng task.
- Ghi ngày cập nhật và commit/nhánh nền nếu xác định được.
- Cập nhật đúng mục chức năng bị ảnh hưởng; không tạo nội dung trùng lặp không cần thiết.
- Ghi tóm tắt vấn đề/nguyên nhân đã xác minh, cách sửa, các file liên quan.
- Ghi test đã thêm, lệnh test/build/lint đã chạy và kết quả chính xác.
- Phân biệt rõ test đã viết với test đã chạy; phân biệt local với production và kiểm thử tự động với kiểm thử thiết bị thật.
- Ghi các việc còn tồn tại/chưa xác minh.
- Không ghi “đã hoạt động”, “đã deploy”, “đã kiểm thử thực tế” nếu chưa có bằng chứng.
- Giữ lại các thông tin bàn giao trước đó còn đúng; không xóa lịch sử/ghi chú có giá trị nếu không cần thiết.

6. KIỂM TRA SAU SỬA
- Chạy test mới và test liên quan.
- Chạy test suite, lint và build nếu repository có script tương ứng và môi trường cho phép.
- Kiểm tra diff để chắc chắn chỉ thay đổi trong phạm vi.
- Kiểm tra lại HANDOVER.md.
- Không tuyên bố test pass nếu không có output xác nhận.

7. BÁO CÁO KẾT QUẢ
Trả về:
- Nguyên nhân gốc đã xác minh.
- Danh sách file thay đổi và nội dung thay đổi từng file.
- Test mới và lý do test bắt được lỗi cũ.
- Các lệnh đã chạy cùng kết quả thực tế.
- Build/lint: đã chạy hay chưa, kết quả.
- Nội dung đã cập nhật trong HANDOVER.md.
- Rủi ro, giới hạn và việc chưa xác minh.
- Xác nhận không commit/push/merge/deploy.

Nếu phát hiện cần mở rộng phạm vi ngoài yêu cầu, dừng trước phần mở rộng đó, giải thích lý do và chờ quyết định. Không tự ý triển khai thêm.
```

---

## 7. Quy định cập nhật `HANDOVER.md`

`HANDOVER.md` là tài liệu bàn giao trạng thái kỹ thuật hiện tại của repository. Mọi task được coding agent thực hiện trên nhiều file phải cập nhật `HANDOVER.md` trong cùng thay đổi, kể cả task nhỏ nhưng có test hoặc thay đổi liên kết nhiều lớp.

### 7.1. Nội dung cần cập nhật

Chỉ cập nhật những mục thực sự bị ảnh hưởng:
- Tóm tắt điều chỉnh mới nhất.
- Chức năng/luồng nghiệp vụ liên quan.
- File và module có thay đổi quan trọng.
- API, database hoặc cấu hình nếu có thay đổi.
- Test được bổ sung và kết quả chạy.
- Trạng thái kiểm thử thủ công/thiết bị thật.
- Vấn đề còn tồn tại và bước tiếp theo.

### 7.2. Mẫu ghi nhận task

Có thể thêm vào mục lịch sử thay đổi hoặc ngay dưới phần chức năng liên quan:

```markdown
### Cập nhật YYYY-MM-DD — [Tên task]

- **Mục tiêu:** [hành vi cần sửa/bổ sung]
- **Nguyên nhân:** [nguyên nhân đã xác minh; nếu chưa xác minh, ghi rõ giả thuyết]
- **Thay đổi:** [tóm tắt patch]
- **File:** `path/to/file1`, `path/to/file2`
- **Regression test:** [test nào được thêm/sửa và lỗi cũ test bảo vệ]
- **Đã chạy:** [lệnh chính xác và kết quả]
- **Chưa xác minh:** [build, production, thiết bị thật hoặc dữ liệu thực tế nếu chưa kiểm tra]
- **Trạng thái:** [đã sửa local / đã chạy test / đã build / chờ người dùng xác nhận]
```

### 7.3. Nguyên tắc ghi tài liệu

- `HANDOVER.md` mô tả trạng thái hiện tại có bằng chứng, không phải danh sách mong muốn.
- Không biến đề xuất thành tính năng đã triển khai.
- Không biến test đã viết thành test đã chạy.
- Không biến build local thành deploy production.
- Không biến việc code có mặt thành kiểm thử thiết bị thật.
- Không ghi secret, token, thông tin cá nhân hoặc dữ liệu nhạy cảm.
- Không chép toàn bộ prompt hoặc log dài vào `HANDOVER.md`; chỉ ghi kết quả bàn giao cần thiết.
- Nếu task không thay đổi source (chỉ phân tích hoặc đề xuất), không yêu cầu agent sửa `HANDOVER.md`; có thể ghi chú trạng thái đề xuất trong cuộc trò chuyện. Khi task được triển khai trên local, cập nhật tài liệu là bắt buộc.

---

## 8. Quy trình kết thúc task

Một task chỉ được xem là kết thúc khi:
1. Người dùng đã nhận được kết quả phân tích và patch/prompt tương ứng.
2. Nếu có sửa local: diff đã được rà soát.
3. Regression test phù hợp đã được thêm khi cần và kết quả chạy được báo trung thực.
4. `HANDOVER.md` đã được cập nhật nếu task có thay đổi nhiều file/local implementation.
5. Các giới hạn/chưa xác minh được nêu rõ.
6. Người dùng quyết định chấp nhận, yêu cầu chỉnh tiếp hoặc triển khai.

**Nguyên tắc cốt lõi:** ChatGPT đọc source mới nhất trước — phân tích trước khi sửa — chọn cách triển khai phù hợp — bảo vệ phạm vi — kiểm thử để chống tái phát — cập nhật `HANDOVER.md` — người dùng duyệt cuối cùng.
