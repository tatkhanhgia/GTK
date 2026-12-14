# GTK Blog

## Triển khai site public

Build với vault Obsidian thật. `GTK_VAULT` trỏ đến thư mục chứa `Knowledge/` và `Resources/`. Tắt `GTK_INCLUDE_DRAFTS` trước khi chạy lệnh deploy. `npm run deploy` build site và đưa thư mục `dist/` lên Cloudflare Worker `gtk-web` cho `gtk.ai.vn` và `www.gtk.ai.vn`.

Sau deploy, kiểm tra danh sách URL tại [sitemap.xml](https://gtk.ai.vn/sitemap.xml) và khai báo sitemap tại [robots.txt](https://gtk.ai.vn/robots.txt). Trong Google Search Console, xác minh quyền sở hữu property `gtk.ai.vn` rồi gửi `https://gtk.ai.vn/sitemap.xml` trong mục **Sitemaps**. Canonical dùng domain `gtk.ai.vn`. Sitemap chỉ chứa trang public được lập chỉ mục.

## Google Analytics 4

Tạo hoặc chọn web data stream cho `https://gtk.ai.vn` trong **Admin → Data streams**. Lấy Measurement ID dạng `G-…`, đặt vào `PUBLIC_GA_MEASUREMENT_ID` trong `.env` ở thư mục gốc hoặc biến môi trường của lệnh build, rồi build và deploy lại. Thẻ chỉ chạy trên hai hostname public trong cấu hình Workers. Bản build xem trước với `GTK_INCLUDE_DRAFTS` tắt thẻ trên toàn site.

GA4 ghi nhận `page_view` qua thẻ Google. Bật **Enhanced measurement → Outbound clicks** trong web stream để nhận sự kiện `click` cho liên kết ra ngoài. Repo gửi thêm `article_click` với `link_path` khi mở liên kết bài viết và `resource_filter_select` với `resource_category` khi chọn bộ lọc tài nguyên. Dùng **Realtime** hoặc **DebugView** để kiểm tra sau khi deploy.
