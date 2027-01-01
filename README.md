# Thiệp đám hỏi bên nhà gái

Thiệp mời tĩnh viết bằng HTML, CSS và JavaScript thuần.

## Chạy thử

Mở `index.html` bằng Live Server trong VS Code hoặc phục vụ thư mục này bằng một web server tĩnh.

## Link gửi khách

Dùng chung một link cho mọi khách: https://thiep-moi-du-tiec-cuoi.github.io/. Khách tự nhập tên khi xác nhận tham dự; bìa hiển thị “Thân mời Quý khách”.

## Cấu hình

- `js/config.js`: URL Apps Script RSVP, giờ sự kiện, ảnh, địa điểm và lịch trình.
- `assets/`: ảnh đã tối ưu và nhạc MP3.

### Gửi hồi âm vào Google Sheets

Form gửi các trường `name`, `attend`, `count`, `guest` và `message` tới Google Apps Script Web App. Apps Script ghi một dòng vào tab `RSVP` với các cột:

`Thời gian | Tên | Tham dự | Số người | Tên trên link mời | Lời nhắn`

Để kết nối hoặc cập nhật:

1. Mở đúng Google Sheet cần nhận hồi âm, chọn **Tiện ích mở rộng → Apps Script**. Dự án phải gắn với Sheet đó vì mã dùng `SpreadsheetApp.getActiveSpreadsheet()`.
2. Cập nhật mã bằng `apps-script/Code.gs` trong repository rồi lưu. Khi có hồi âm đầu tiên, script tự tạo tab `RSVP`; nếu tab đã có 5 cột cũ, script thêm tiêu đề `Lời nhắn` ở cột F.
3. Trong Apps Script chọn **Triển khai → Quản lý các bản triển khai**, sửa Web App hiện tại, chọn **Phiên bản mới** rồi triển khai. Thực thi dưới tài khoản chủ Sheet và cho phép người dùng truy cập Web App.
4. Đảm bảo `js/config.js` có `rsvpUrl` trỏ tới URL `/exec` của bản triển khai đang dùng. Nếu URL thay đổi, cập nhật cấu hình và xuất bản lại trang.
5. Gửi thử một hồi âm. Kiểm tra tab `RSVP`: người tham dự có số người từ 1–5; người không tham dự có số người 0; lời nhắn được ghi ở cột F.

Đẩy mã lên GitHub không cập nhật Apps Script đang triển khai. Nếu chọn “không tham dự” mà gặp lỗi `invalid_count`, hãy cập nhật `Code.gs` và triển khai Web App với **Phiên bản mới**; phản hồi sẽ được ghi cùng tab `RSVP` với `Tham dự = no` và `Số người = 0`.

Không cần đưa mật khẩu hoặc token Google vào repository.

## Triển khai

Trang gốc được xuất bản bằng GitHub Pages từ nhánh `main`, thư mục gốc `/` trong repository `thiep-moi-du-tiec-cuoi.github.io`.
Link chính thức: https://thiep-moi-du-tiec-cuoi.github.io/
