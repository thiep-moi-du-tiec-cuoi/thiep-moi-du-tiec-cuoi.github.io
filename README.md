# Thiệp đám hỏi & vu quy bên nhà gái

Thiệp mời tĩnh viết bằng HTML, CSS và JavaScript thuần.

## Chạy thử

Mở `index.html` bằng Live Server trong VS Code hoặc phục vụ thư mục này bằng một web server tĩnh.

## Link gửi khách

Dùng chung một link cho mọi khách: https://thiep-moi-du-tiec-cuoi.github.io/. Khách tự nhập tên khi xác nhận tham dự; bìa hiển thị “Thân mời Quý khách”.

## Cấu hình

- `js/config.js`: URL Apps Script RSVP, URL Firebase lưu bút, giờ sự kiện, ảnh, địa điểm và lịch trình.
- `assets/`: ảnh đã tối ưu và nhạc MP3.

Lưu bút cần cấu hình `dbUrl` và Firebase Realtime Database Rules cho nhánh `wishes`. RSVP được ghi vào tab `RSVP` bởi Apps Script Web App; `rsvpUrl` phải trỏ đến URL `/exec` đã triển khai.

## Triển khai

Trang gốc được xuất bản bằng GitHub Pages từ nhánh `main`, thư mục gốc `/` trong repository `thiep-moi-du-tiec-cuoi.github.io`.
Link chính thức: https://thiep-moi-du-tiec-cuoi.github.io/
