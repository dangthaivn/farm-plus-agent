# Farm Plus Agent — Phòng ban AI (bản standalone)

App quản lý phòng ban AI của cửa hàng Farm Plus (13 Trần Quang Khải, TP Huế).
Bản độc lập có link riêng, mở được ở mọi máy tính / điện thoại, dữ liệu lưu
trên Firebase (khi đã nối) — theo đúng kiểu KOMATI.

## Link live

https://dangthaivn.github.io/farm-plus-agent/

## Đăng nhập

- Tên đăng nhập: `admin` (hoặc `admin@farmplus.local`)
- Mật khẩu: mật khẩu mặc định theo quy ước đã dùng cho KOMATI — **đổi ngay sau
  lần đăng nhập đầu tiên** (Cài đặt → Đổi mật khẩu đăng nhập).
- Tick "Ghi nhớ đăng nhập" để đóng trình duyệt rồi mở lại vẫn còn đăng nhập.

## 6 thẻ trong app

1. **Văn phòng** (mở đầu tiên) — công tắc tổng bật/tắt cả phòng; lưới "Ai đang
   trong phòng" (Trạm trưởng + 7 agent, mỗi người có công tắc riêng, trạng
   thái, việc vừa làm); bảng hoạt động trực tiếp; khung "Trao đổi với Trạm
   trưởng".
2. **Tổng quan** — hero chào theo giờ, 4 ô số liệu hôm nay, báo cáo ngày gần
   nhất, nhật ký hoạt động.
3. **Cơ hội** — thêm bài quét tay, chấm 0–10 theo thang Farm Plus (ý định mua
   0–4, đúng mặt hàng 0–3, ở Huế 0–2, có ngày cụ thể 0–1); từ 7 điểm là Cơ hội,
   4–6 Theo dõi, dưới 4 Loại; soạn nháp trả lời ngay trên từng bài.
4. **Chờ duyệt** — duyệt / sửa rồi duyệt / từ chối / đánh dấu đã gửi. Không có
   nội dung nào rời khỏi trạm khi chưa qua Sếp.
5. **Phòng ban** — thẻ từng agent với công tắc gạt.
6. **Cài đặt** — kênh đã kết nối, 20 nhóm Facebook để quét (tất cả đang TẮT),
   giới hạn trả lời mỗi ngày, khung giờ đăng bài, từ khóa, thông tin cửa hàng,
   đổi mật khẩu.

## Dữ liệu ban đầu (đã mang từ app mẫu trong Muse)

- 8 agent: Trạm trưởng, Quét bài, Chấm điểm, Soạn & Tư vấn, Đăng bài, Ý tưởng,
  Kho & Giá (nối KOMATI), Chăm sóc khách cũ — trạng thái "Chờ thiết lập".
- 20 nhóm Facebook ở Huế đề xuất ngày 29/11/2026 — tất cả đang TẮT, Sếp bật
  nhóm nào thì agent mới quét nhóm đó.
- Từ khóa quét, thông tin cửa hàng, 1 dòng nhật ký ("Sen đề xuất 20 hội nhóm…").
- Cơ hội, bản nháp, tin nhắn, báo cáo bắt đầu TRỐNG (không bịa dữ liệu thật).

## Nối Firebase (để dữ liệu đồng bộ mọi máy)

Xem file `HUONG-DAN-NOI-FIREBASE.md` — làm 1 lần khoảng 10 phút trên
console.firebase.google.com. Chưa nối thì app vẫn chạy đầy đủ ở chế độ demo
(dữ liệu lưu trên máy đang dùng).

## Cập nhật bản mới

Mỗi lần deploy: tăng số phiên bản trong `sw.js` (CACHE) và `version.json`
cùng lúc. Service worker ưu tiên mạng nên bản mới lên máy trong vài chục giây.
Nút "Kiểm tra bản mới" có ở màn hình đăng nhập và trong Cài đặt.

## Cấu trúc file

- `index.html` — khung app + màn hình đăng nhập
- `styles.css` — giao diện (xanh lá + hổ phách)
- `js/db.js` — tầng dữ liệu (Firestore / localStorage demo)
- `js/auth.js` — đăng nhập Firebase Auth / demo
- `js/app.js` — logic 6 thẻ
- `firebase-config.js` — cấu hình Firebase (dán config thật vào đây)
- `firestore.rules` — luật Firestore: chỉ người đã đăng nhập mới đọc/ghi
- `sw.js`, `version.json`, `manifest.webmanifest`, `icons/icon.svg`
