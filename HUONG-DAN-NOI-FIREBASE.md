# Nối Firebase cho Farm Plus Agent (làm 1 lần, khoảng 10 phút)

> Làm các bước này xong thì dữ liệu trong app (nhóm quét, cơ hội, bản nháp,
> tin nhắn, báo cáo) sẽ lưu trên đám mây — mở app ở máy tính hay điện thoại
> nào cũng thấy như nhau. Chưa làm thì app vẫn chạy ở chế độ demo trên máy
> đang dùng.

## Bước 1 — Tạo project Firebase

1. Mở https://console.firebase.google.com (đăng nhập bằng tài khoản Google
   của cửa hàng: dangkimbaothai@gmail.com).
2. Bấm **Add project** (Thêm dự án) → đặt tên **`farm-plus-agent`** → Continue.
3. Tắt Google Analytics nếu hỏi (không cần cho app này) → **Create project**.

## Bước 2 — Bật đăng nhập Email/Mật khẩu

1. Trong project mới: menu trái **Build → Authentication** → bấm **Get started**.
2. Tab **Sign-in method** → bấm **Email/Password** → bật **Enable** → Save.

## Bước 3 — Tạo Firestore Database

1. Menu trái **Build → Firestore Database** → **Create database**.
2. Chọn **Start in production mode** → Next.
3. Vị trí: chọn **`asia-southeast1 (Singapore)`** → Enable.
   (Singapore là nơi dữ liệu KOMATI đang đặt; giữ chung một nơi cho dễ quản lý.)

## Bước 4 — Đăng ký Web app & lấy cấu hình

1. Bấm bánh răng ⚙️ (Project settings) → mục **Your apps** → bấm biểu tượng
   Web **`</>`** → đặt tên **`farm-plus-agent-web`** → **Register app**.
2. Copy đoạn `firebaseConfig` hiện ra — gồm 6 giá trị: `apiKey`,
   `authDomain`, `projectId`, `storageBucket`, `messagingSenderId`, `appId`.
3. Mở file `firebase-config.js` trong repo, thay các giá trị `PASTE_*` bằng
   đúng 6 giá trị vừa copy rồi deploy lại app.

## Bước 5 — Tạo tài khoản admin

1. **Authentication → Users → Add user**.
2. Email: **`admin@farmplus.local`**
3. Mật khẩu: mật khẩu mặc định theo quy ước đã dùng cho KOMATI
   (Sếp đã biết mật khẩu này).
4. Bấm **Add user**. Đăng nhập lần đầu xong thì **đổi mật khẩu ngay**
   (trong app: Cài đặt → Đổi mật khẩu đăng nhập).

## Bước 6 — Dán Firestore Rules

1. **Firestore Database → Rules** (tab Rules).
2. Xóa hết nội dung cũ, dán toàn bộ nội dung file `firestore.rules` đi kèm
   trong repo (chỉ cho người đã đăng nhập mới đọc/ghi).
3. Bấm **Publish**.

## Bước 7 — Kiểm tra

1. Mở link app, đăng nhập bằng `admin` + mật khẩu vừa tạo.
2. Kiểm tra thấy đúng 20 nhóm ở Cài đặt (đang tắt), 8 agent ở Phòng ban.
3. Bật thử 1 nhóm rồi tắt lại — tải lại trang, trạng thái vẫn giữ nguyên
   là dữ liệu đã lên Firebase thành công.

## Nếu đăng nhập báo lỗi

- "Tên đăng nhập hoặc mật khẩu chưa đúng": kiểm tra lại tài khoản ở Bước 5
  (đúng email `admin@farmplus.local`).
- "Chưa bật đăng nhập Email/Mật khẩu": xem lại Bước 2.
- "Không tải được dịch vụ đăng nhập": kiểm tra mạng, hoặc xem lại Bước 4
  (config dán sai / thiếu).
