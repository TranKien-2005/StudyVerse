# Quản Lý Học Tập

Monorepo TypeScript cho đồ án quản lý việc học cá nhân, cộng tác nhóm và tạo bài luyện tập từ tài liệu.

## Chạy khung dự án

Cần Node.js 26 LTS, npm và PostgreSQL 18. Docker Compose khởi động PostgreSQL cục bộ để phát triển. Nếu đã có PostgreSQL, hãy tạo cơ sở dữ liệu phát triển riêng và sửa `DATABASE_URL` trong `apps/api/.env` cho phù hợp. Nếu cổng 5432 đang được dùng, cập nhật cổng công bố trong `compose.yaml` và trong chuỗi kết nối.

```powershell
Copy-Item apps/api/.env.example apps/api/.env
docker compose up -d --wait db
npm.cmd ci
npm.cmd run db:deploy
npm.cmd run dev
```

Trên macOS hoặc Linux, thay `Copy-Item` bằng `cp` và `npm.cmd` bằng `npm`.

- Trang web ở `http://localhost:3000`.
- Swagger ở `http://localhost:3000/api/docs` khi chạy development.
- `GET /api/health` trả HTTP 200 khi NestJS nhận được yêu cầu. `GET /api/health/ready` trả HTTP 200 khi truy vấn được bảng người dùng đã migrate và HTTP 503 khi cơ sở dữ liệu chưa sẵn sàng.
- Tạo bản build với `npm.cmd run build`. Sau khi đổi schema, dùng `npm.cmd run db:migrate -- --name ten_thay_doi` trên cơ sở dữ liệu phát triển. Đưa migration mới vào Git và dùng `db:deploy` khi triển khai.

## Kiến trúc

```mermaid
flowchart LR
    Browser["Trình duyệt"] --> Web["Next.js + Ant Design"]
    Web -->|/api| API["NestJS REST API"]
    API -->|Prisma| DB[(PostgreSQL)]
    API -. Tệp riêng .-> Storage["Kho tệp tương thích S3"]
    API -. Tạo đề .-> AI["OpenAI Responses API"]
```

| Thành phần | Trách nhiệm |
| --- | --- |
| `apps/web` | Trang, bố cục, biểu mẫu và trạng thái giao diện. Next.js chuyển tiếp `/api/*` đến NestJS trên cùng origin. |
| `apps/api` | Controller nhận và xác thực dữ liệu đầu vào, service xử lý nghiệp vụ, guard kiểm tra phiên và quyền truy cập. |
| `apps/api/prisma` | Schema, migration và quan hệ dữ liệu. Prisma Client được sinh vào `apps/api/src/generated`. |
| PostgreSQL | Lưu dữ liệu chính. Migration đầu tiên tạo `User → Semester → Subject`. |
| Kho tệp và AI | Tích hợp dự kiến ở backend qua giao diện dịch vụ để kiểm thử với bộ giả lập. |

Khi triển khai, giữ cùng origin cho web và API. Đặt `API_INTERNAL_URL` trước khi build Next.js nếu NestJS chạy ở máy chủ hoặc container riêng. Dùng `API_HOST` để cấu hình địa chỉ lắng nghe của NestJS. Giữ thông tin kết nối và khóa dịch vụ ở môi trường backend.

## Các mô-đun nghiệp vụ

| Mô-đun | Dữ liệu và quy tắc chính |
| --- | --- |
| **Auth và Users** | Đăng nhập và phiên đồng bộ giữa các thiết bị qua tài khoản. Dùng cookie phiên HttpOnly, Secure khi có HTTPS và kiểm tra yêu cầu thay đổi dữ liệu cùng origin. Tìm bạn theo tên tài khoản và chỉ trả về trường hồ sơ công khai. |
| **Study** | Học kỳ thuộc người dùng, môn học thuộc học kỳ. Buổi học lặp theo tuần, bài tập, kỳ thi, điểm, ghi chú và tài liệu liên kết gắn với môn. Mục tiêu được quản lý theo học kỳ. |
| **Friends và Groups** | Mỗi cặp tài khoản có một lời mời kết bạn. Chủ nhóm mời và gỡ thành viên. Chỉ thành viên đã chấp nhận mới xem bảng tin, lịch, tài liệu hay đề của nhóm. Người được giao việc có quyền cập nhật tiến độ của mình. |
| **Documents** | Lưu chủ sở hữu, tên, loại, kích thước và khóa tệp trong PostgreSQL, lưu nội dung trong kho tệp riêng. Chỉ cấp đường dẫn tải có thời hạn sau khi kiểm tra quyền. Chia sẻ tệp và chia sẻ đề là hai thao tác riêng. |
| **Quizzes** | Nhận văn bản được người dùng xác nhận từ PDF có lớp chữ, DOCX hoặc TXT. Gọi AI ở backend, kiểm tra cấu trúc và đoạn trích rồi lưu đề nháp. Người tạo sửa và duyệt. Mỗi lần chỉnh sửa đề đã duyệt tạo phiên bản mới. |
| **Attempts** | Khi mở đề, API trả câu hỏi và lựa chọn. Khi nộp, backend kiểm tra quyền, chấm theo đúng phiên bản đề và lưu kết quả. Chỉ người làm xem được lịch sử và kết quả của mình. |

Thứ tự triển khai tính năng là **tài khoản và học tập cá nhân → bạn bè và nhóm → tài liệu, tạo đề và chấm bài**. Mỗi giai đoạn nên có kiểm thử API cho quyền truy cập và kiểm thử trình duyệt cho luồng chính. Khung hiện tại cung cấp ứng dụng web, API trạng thái hệ thống, Prisma và migration nền.
