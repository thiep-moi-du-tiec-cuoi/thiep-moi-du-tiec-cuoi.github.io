# Thiệp đám hỏi & vu quy bên nhà gái

Thiệp mời tĩnh viết bằng HTML, CSS và JavaScript thuần.

## Chạy thử

Mở `index.html` bằng Live Server trong VS Code hoặc phục vụ thư mục này bằng một web server tĩnh.

## Cá nhân hóa khách mời

Apps Script tạo trang riêng cho từng khách bằng GitHub Contents API, dạng `https://thiep-moi-du-tiec-cuoi.github.io/<slug>/`. Trang lưu cố định tại `<slug>/index.html`; trang mới có tên đã escape an toàn, Open Graph riêng và `<base href="/">` để tải CSS, JavaScript, nhạc và ảnh từ gốc website. Tên khách hiển thị trên bìa, điền sẵn vào RSVP và sổ lưu bút.

Trong tab `KhachMoi`, nhập tên ở cột A rồi chọn **Tạo link → Tạo link và tin nhắn mời**. Script ghi link, tin nhắn và trạng thái vào cột B–D. Slug dùng chữ Latin không dấu; tên trùng được thêm `-2`, `-3`. Đặt fine-grained token vào **Apps Script → Project Settings → Script Properties** với tên `GITHUB_TOKEN`; token chỉ cần quyền **Contents: Read and write** trên repository Pages.

## Cấu hình

- `js/config.js`: URL Apps Script RSVP, URL Firebase lưu bút, giờ sự kiện, ảnh, địa điểm và lịch trình.
- `assets/`: ảnh đã tối ưu và nhạc MP3.

Lưu bút cần cấu hình `dbUrl` và Firebase Realtime Database Rules cho nhánh `wishes`. RSVP được ghi vào tab `RSVP` bởi Apps Script Web App; `rsvpUrl` phải trỏ đến URL `/exec` đã triển khai.

## Triển khai

Trang gốc được xuất bản bằng GitHub Pages từ nhánh `main`, thư mục gốc `/` trong repository `thiep-moi-du-tiec-cuoi.github.io`.
Link chính thức: https://thiep-moi-du-tiec-cuoi.github.io/
