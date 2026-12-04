# StudyVerse — Vũ trụ học tập

StudyVerse kết hợp quản lý việc học, lịch tổng hợp, nhóm kín và bài luyện từ tài liệu. Một tài khoản có thể dùng nhiều hồ sơ cùng lúc, ví dụ lớp 12 GDTX và một chương trình nghề.

## Chạy trên máy

Cần Node.js 26 LTS, npm và PostgreSQL 18. Docker Compose khởi động PostgreSQL phát triển. Nếu đã có PostgreSQL, hãy tạo cơ sở dữ liệu riêng và đặt chuỗi kết nối trong `apps/api/.env`.

```powershell
Copy-Item apps/api/.env.example apps/api/.env
docker compose up -d --wait db
npm.cmd ci
npm.cmd run db:deploy
npm.cmd run dev
```

Không dùng Docker? Có thể chạy PostgreSQL cài sẵn với thư mục dữ liệu riêng trong `.data/postgres` (đã gitignore), cổng 55432 khớp với `apps/api/.env` hiện tại:

```powershell
& "C:\Program Files\PostgreSQL\18\bin\pg_ctl.exe" -D .data/postgres -l .data/postgres.log -o "-h 127.0.0.1 -p 55432" start
```

Trên macOS và Linux, thay `Copy-Item` bằng `cp` và `npm.cmd` bằng `npm`. Mở `http://127.0.0.1:3000` để đăng ký. Swagger phát triển nằm ở `/api/docs`. Lệnh `npm.cmd run build` tạo bản build của cả NestJS và Next.js.

## Cấu trúc thư mục

```text
apps/
├── api/                      NestJS + Prisma
│   ├── prisma/               schema.prisma và migrations
│   ├── scripts/              demo, showcase, kiểm thử tích hợp (fixtures/ chứa PDF, DOCX mẫu)
│   └── src/                  module theo miền: auth, learning, documents, quizzes, community (nhóm + chat), ai, group-access, shared
└── web/                      Next.js + Ant Design
    ├── public/product/       ảnh sản phẩm cho trang giới thiệu
    └── app/
        ├── layout.tsx, page.tsx, globals.css
        └── studyverse/
            ├── workspace.tsx     khung chính, điều hướng các trang
            ├── lib/              api, model, lịch, theme, dữ liệu trình duyệt
            ├── components/       icon, glyph, ô nhập, mức ưu tiên dùng chung
            ├── features/         landing, overview, planner, tools, quiz, community, galaxy
            ├── space/            cảnh 3D (React Three Fiber)
            ├── motion/           GSAP: đăng ký plugin và các hook hiệu ứng
            └── styles/           CSS dùng chung cho workspace
.data/                        dữ liệu PostgreSQL cục bộ (không commit)
```

## Bốn cấp độ

Người mới chọn một trong bốn cấp độ, chọn chương trình hoặc lớp rồi mới đăng ký. Hồ sơ được tạo cùng tài khoản. Trang Hôm nay theo hồ sơ đang dùng, còn Lịch học tổng hợp các hồ sơ đang hoạt động. Trình duyệt ghi nhớ hồ sơ lần cuối bạn chọn.

| Cấp độ | Trải nghiệm |
| --- | --- |
| Tiểu học | Phụ huynh tạo hồ sơ lớp 1–5 và chuyển sang chế độ học sinh. Trẻ xem việc, đánh dấu hoàn thành và làm đề đã duyệt. Mở lại chế độ phụ huynh bằng mật khẩu. |
| THCS | Hồ sơ lớp 6–9, kế hoạch theo môn và cột mốc hướng học tiếp cho lớp 9. |
| THPT / GDTX | Hồ sơ lớp 10–12, gợi ý môn theo chương trình, mục tiêu ôn tập và đếm ngược tới kỳ thi tự nhập. |
| Nghề nghiệp / Cao đẳng–Đại học | Theo dõi mô-đun, thực hành, kỹ năng, thực tập ở nhánh nghề, hoặc tín chỉ, học phần và cột mốc ở nhánh cao đẳng–đại học. |

Trang Hôm nay gom buổi học, hạn nộp và mục tiêu. Lịch hỗ trợ ngày, tuần, tháng, báo trùng giờ giữa các hồ sơ và đổi riêng một buổi trong chuỗi lặp. Bản đồ tiến độ dùng cùng dữ liệu với kế hoạch theo môn.

## Không gian học tập

Frontend dùng Ant Design 6, font Be Vietnam Pro và bảng màu StudyVerse. Giao diện sáng mặc định, chế độ tối nằm trong Cài đặt. Trên máy nhỏ, menu mở từ thanh đầu trang để chừa chỗ cho nội dung.

- **Qua API hiện có.** Nhiệm vụ và Kanban dùng trạng thái hoàn thành của máy chủ. Môn học, lịch, ghi chú, liên kết tài liệu, tệp tải lên, điểm, mục tiêu và luyện đề sử dụng dữ liệu đã lưu trên máy chủ.
- **Trên trình duyệt.** P1–P4, Pomodoro, thống kê phiên tập trung, Flashcards và giao diện sáng/tối dùng lưu trữ cục bộ. Nhiệm vụ cũ hiển thị P3 khi chưa chọn ưu tiên. Đổi mức ưu tiên không thay đổi trạng thái hoàn thành.
- **Cần API nếu mở rộng.** Đồng bộ ưu tiên, Pomodoro, thẻ ôn tập và tùy chọn giữa thiết bị cần hợp đồng dữ liệu mới. Giảng viên theo môn, tệp đính kèm trực tiếp với môn, trạng thái Kanban chi tiết, thông báo đẩy và GPA theo quy chế của từng trường cũng cần dữ liệu bổ sung. Trang Điểm số hiện tính trung bình tham khảo trên thang 10 từ dữ liệu người dùng nhập.

## Kiến trúc và cấu hình

- **Next.js và Ant Design** hiển thị giao diện. Rewrite `/api/*` chuyển yêu cầu đến NestJS cùng tên miền. Đặt `API_INTERNAL_URL` trước khi build nếu API nằm tại địa chỉ khác.
- **NestJS, Prisma và PostgreSQL** lưu tài khoản, phiên đăng nhập, hồ sơ, lịch học và nhóm. Migration StudyVerse đưa học kỳ cũ vào hồ sơ “Hồ sơ đã nhập”, giữ liên kết với các môn. Dữ liệu tài khoản có trước hệ thống đăng nhập cần được quản trị viên xử lý riêng nếu đã có người dùng thực tế.
- **Tài liệu** hỗ trợ PDF có lớp chữ, DOCX và TXT UTF-8 tối đa 10 MiB. Khi đặt `STUDYVERSE_S3_BUCKET`, nội dung nằm trong bucket riêng tương thích S3. Khi bỏ trống, tệp được lưu riêng trong PostgreSQL. NestJS kiểm tra quyền ở mỗi lần tải, kể cả sau khi thành viên bị gỡ.
- **OpenAI** dùng `OPENAI_API_KEY` và `OPENAI_MODEL` trong backend. Người dùng duyệt văn bản trước khi gửi. Đề sinh ra là bản nháp, người soạn kiểm tra rồi duyệt. Với bản thử dùng dữ liệu mẫu, có thể đặt `STUDYVERSE_AI_PROVIDER=demo` để chạy bộ tạo một câu cố định từ đoạn văn đã nhập. Hồ sơ chưa thành niên dùng đề đã duyệt hoặc soạn thủ công theo mặc định.
- **Bản bảo vệ riêng tư** chạy trên localhost hoặc máy chủ giới hạn truy cập. Với triển khai HTTPS, cấu hình `STUDYVERSE_ORIGIN`, `STUDYVERSE_INVITE_CODE` và `NODE_ENV=production` cho backend. Cấp mã mời cho người dùng thử và sử dụng dữ liệu học tập mẫu.

## Trình diễn và kiểm thử

Sau khi chạy ứng dụng, tạo tài khoản và dữ liệu mẫu bằng:

```powershell
node apps/api/scripts/demo-studyverse.mjs
```

Script in thông tin đăng nhập cho hai tài khoản mẫu trên localhost. Tài khoản chính có sáu hồ sơ, đủ bốn cấp. Dùng lịch tổng hợp để xem hai buổi GDTX và học nghề trùng giờ. Dùng tài khoản thứ hai để nhận công việc trong nhóm và làm đề đã chia sẻ. Nếu dùng cổng khác, đặt `STUDYVERSE_URL` trước khi chạy script. Nếu có mã mời, truyền cùng giá trị `STUDYVERSE_INVITE_CODE` qua môi trường.

Để có một tài khoản trông như đang dùng thật (thời khóa biểu cả tuần, 8 môn, nhiệm vụ P1–P4, điểm số, ghi chú, tài liệu, đề luyện, nhóm học và một hồ sơ đại học), chạy:

```powershell
node apps/api/scripts/showcase-studyverse.mjs
```

Mật khẩu mặc định là `StudyVerse@2026`, đổi bằng `STUDYVERSE_DEMO_PASSWORD`. Mức ưu tiên, lịch sử tập trung và flashcards chỉ lưu trên trình duyệt, nên script ghi chúng vào `apps/api/scripts/showcase-browser-data.js`: đăng nhập, mở Console (F12), dán nội dung file đó và nhấn Enter.

Bộ kiểm thử tích hợp tạo dữ liệu trong cơ sở dữ liệu của instance đang chạy. Dùng instance kiểm thử riêng với `STUDYVERSE_AI_PROVIDER=demo`.

```powershell
node apps/api/scripts/check-studyverse.mjs
```

Có thể truyền đường dẫn đến PDF và DOCX mẫu chứa từ `Photosynthesis` (có sẵn trong `apps/api/scripts/fixtures/`) để kiểm tra thêm hai bộ đọc tệp. Bộ kiểm thử xác minh phân quyền phụ huynh, lời mời nhóm, thu hồi quyền, quyền tải tài liệu và chấm đúng phiên bản đề.
