# GTK Blog

## Triển khai site public

Build với vault Obsidian thật. `GTK_VAULT` trỏ đến thư mục chứa `Knowledge/` và `Resources/`. Tắt `GTK_INCLUDE_DRAFTS` trước khi chạy lệnh deploy. `npm run deploy` build site và đưa thư mục `dist/` lên Cloudflare Worker `gtk-web` cho `gtk.ai.vn` và `www.gtk.ai.vn`.

Sau deploy, kiểm tra danh sách URL tại [sitemap.xml](https://gtk.ai.vn/sitemap.xml) và khai báo sitemap tại [robots.txt](https://gtk.ai.vn/robots.txt). Trong Google Search Console, xác minh quyền sở hữu property `gtk.ai.vn` rồi gửi `https://gtk.ai.vn/sitemap.xml` trong mục **Sitemaps**. Canonical dùng domain `gtk.ai.vn`. Sitemap chỉ chứa trang public được lập chỉ mục.

## Thông báo Discord khi deploy

Mỗi lần `npm run deploy` thành công, site gửi **một** tin vào kênh Discord, liệt kê:

- bài viết mới (note vừa `publish: true`);
- tài nguyên mới, hoặc tài nguyên có chữ trên thẻ thay đổi (tên, link, mô tả, ghi chú, nhãn, chi tiết, loại, huy hiệu "Dùng"; sửa cột "Lọc" không tính);
- trang mới hoặc mục menu mới.

Không báo bài đã publish được sửa lại, và không báo mục bị gỡ.

**Cách hoạt động.** Mỗi bản build có file public `/content-manifest.json` (bản kê nội dung). `npm run deploy` chạy `node scripts/discord-notify.mjs wrangler deploy --domain …`: script tải bản kê đang chạy trên `https://gtk.ai.vn`, so với bản vừa build và dựng sẵn tin nhắn, rồi chạy chính lệnh `wrangler deploy`. Chỉ khi lệnh đó thành công tin mới được gửi; wrangler lỗi thì không gửi và `npm run deploy` vẫn báo lỗi như trước. Lần deploy đầu tiên site chưa có bản kê, nên lần đó chỉ lập mốc, không gửi gì. Discord lỗi hoặc thiếu cấu hình chỉ in một dòng cảnh báo; deploy vẫn thành công. Tin gửi hỏng không được gửi lại ở lần deploy sau.

Deploy xem trước (`wrangler deploy --name gtk-web-preview-…`) không gửi gì. Build có `GTK_INCLUDE_DRAFTS` chỉ ghi cờ nháp vào bản kê, không kê bài hay tài nguyên nào (bản kê không làm lộ bài nháp): script không gửi, và nếu bản nháp lỡ lên site chính thì lần deploy sau cũng không dùng nó làm mốc.

**Cài webhook (một lần trên mỗi máy deploy).**

1. Trong Discord: **Server Settings → Integrations → Webhooks → New Webhook**, chọn kênh, bấm **Copy Webhook URL**.
2. Mở (hoặc tạo) file `.env` ở thư mục gốc repo, thêm một dòng:

   ```
   DISCORD_WEBHOOK_URL=https://discord.com/api/webhooks/<id>/<token>
   ```

   `.env` đã nằm trong `.gitignore`. Có thể đặt biến môi trường `DISCORD_WEBHOOK_URL` thay cho file; biến môi trường được ưu tiên. Script không bao giờ in URL này ra log.
3. Deploy như thường: `npm run deploy`. Log có dòng `[discord] …` cho biết đã gửi, không có gì mới, hay vì sao bỏ qua.

Muốn xem thử nội dung tin mà không deploy và không gửi lên Discord thật: sau `npm run build`, chạy `node scripts/discord-notify.mjs node --version` (lệnh `node --version` đứng thay `wrangler deploy`) với `DISCORD_WEBHOOK_URL` tạm thời trỏ tới một server local (chỉ `http://127.0.0.1`, `localhost` hoặc `[::1]` được nhận khi không phải https). Kiểm thử tự động của luồng này nằm ở `src/lib/discord-notify.test.mjs`.

## Google Analytics 4

Tạo hoặc chọn web data stream cho `https://gtk.ai.vn` trong **Admin → Data streams**. Lấy Measurement ID dạng `G-…`, đặt vào `PUBLIC_GA_MEASUREMENT_ID` trong `.env` ở thư mục gốc hoặc biến môi trường của lệnh build, rồi build và deploy lại. Thẻ chỉ chạy trên hai hostname public trong cấu hình Workers. Bản build xem trước với `GTK_INCLUDE_DRAFTS` tắt thẻ trên toàn site.

GA4 ghi nhận `page_view` qua thẻ Google. Bật **Enhanced measurement → Outbound clicks** trong web stream để nhận sự kiện `click` cho liên kết ra ngoài. Repo gửi thêm `article_click` với `link_path` khi mở liên kết bài viết và `resource_filter_select` với `resource_category` khi chọn bộ lọc tài nguyên. Dùng **Realtime** hoặc **DebugView** để kiểm tra sau khi deploy.
