# Hướng dẫn trình chiếu

## Mở bài
Nhấp đúp **`index.html`**, bài mở trong trình duyệt (nên dùng Edge hoặc Chrome). Không cần mạng.

Cách khác: nhấp đúp **`MO-BAI-THUYET-TRINH.bat`**, trình duyệt tự mở bài tại `http://localhost:8123/` (nếu cổng bận sẽ tự thử 8765, 9090, 5500, 8000, 18080). Giữ cửa sổ đen mở trong lúc trình chiếu.

## Phím tắt
| Phím | Tác dụng |
|---|---|
| → hoặc Space | Slide / ý tiếp theo |
| ← | Quay lại |
| F | Toàn màn hình |
| S | Cửa sổ người trình bày (ghi chú, đồng hồ, slide kế tiếp) |
| M | Tắt / bật âm thanh |
| Esc hoặc O | Xem tổng quan tất cả slide |

## Hình ảnh và chuyển cảnh
- Cảnh biển phía sau mọi slide được vẽ bằng code (canvas): trời, trăng, mặt trời, mây, sao, sóng nhiều lớp, hải âu, mưa, chớp. Con thuyền nổi theo đúng con sóng bên dưới nên nhấp nhô và nghiêng tự nhiên.
- **Morph nền:** khi chuyển slide, cảnh biển biến đổi dần sang cảnh mới (đêm → hoàng hôn → bão → bình minh), con thuyền tự chạy tới vị trí mới.
- **Morph chữ (slide 1→2 và 6→10):** dòng chữ trượt và đổi cỡ từ slide này sang slide sau. Ví dụ câu "Em chỉ còn bão tố" đi từ slide 7, chờ ở góc slide 8, phóng to thành câu chính ở slide 9, rồi thu nhỏ thành chú thích ở slide 10.
- Các slide còn lại dùng hiệu ứng chuyển cảnh riêng (phóng to, lật, mờ dần).
- Ảnh duy nhất là chân dung Xuân Quỳnh ở slide 3 (lấy từ Wikipedia tiếng Việt, gốc VnExpress).

## Âm thanh
Không có nút bật âm thanh và không có nhạc nền chạy suốt. Một số slide tự phát hiệu ứng riêng:

| Slide | Hiệu ứng |
|---|---|
| 1. Trang bìa | sóng vỗ, gỗ thuyền kẽo kẹt, hải âu |
| 3. Tác giả | lật trang |
| 4. Bài thơ | sóng vỗ |
| 6. Mạch cảm xúc | sóng dâng theo con thuyền, chuông ngân khi tới đỉnh |
| 7. Câu kết | gảy dây đàn khi dấu ngoặc kép đóng lại |
| 8. “Nếu phải cách xa anh” | tim đập (khớp nhịp với trái tim trên hình) |
| 9. Bão tố | mưa, gió bão; sấm nổ đúng lúc tia chớp loé |
| 10. Sóng gió → bão tố | gió; mỗi cung bậc có tiếng riêng (tim thắt, gió, sấm xa, hợp âm ấm) |
| 12. Liên hệ | hải âu |
| 13. Tổng kết | chuông |
| 14. Câu hỏi | tiếng "bíp" khi hiện câu hỏi, chuông khi đúng, "è è" khi chọn sai |
| 15. Cảm ơn | sóng, hải âu, vỗ tay |

Slide 2, 5, 11 để yên lặng cho người nói.

**Lưu ý:** trình duyệt chỉ cho phát âm thanh sau lần bấm phím hoặc chuột đầu tiên. Trước giờ thuyết trình, mở bài rồi bấm một phím (ví dụ ←) ở slide 1.

## Phần câu hỏi (slide 14)
Bấm → để hiện đáp án, bấm tiếp để sang câu sau. Có thể bấm chuột vào phương án lớp chọn: đáp án đúng sáng lên, phương án sai rung đỏ.
Có 3 câu trắc nghiệm. Đáp án: 1D, 2C, 3A.

## Sửa chữ
Mở `index.html` bằng Notepad hoặc VS Code và sửa trực tiếp. Màu trời, vị trí thuyền của từng slide nằm trong `js/scene.js` (mục `SCENES`).

## Thư mục
- `index.html`: nội dung 15 slide và ghi chú người trình bày
- `styles.css`: màu sắc, phông chữ, bố cục, hiệu ứng xuất hiện
- `js/scene.js`: bộ vẽ cảnh biển, thuyền, morph nền
- `js/sound.js`: bộ tạo hiệu ứng âm thanh
- `js/quiz.js`: phần câu hỏi
- `assets/xuan-quynh.jpg`: ảnh chân dung tác giả
- `vendor/`: reveal.js và phông chữ (chạy được khi không có mạng)
