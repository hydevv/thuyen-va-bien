# Hướng dẫn trình chiếu

Đề tài: **Tâm trạng của nhân vật trữ tình qua câu thơ kết bài *Dương phụ hành*** (Cao Bá Quát).
Văn bản (phiên âm, dịch nghĩa, dịch thơ Lê Tư Thực) chép theo SGK Ngữ văn 11, trang 107.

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
- Phong cách **thuỷ mặc trên lụa**: trời chàm, núi mực, sương, trăng, vân lụa mờ; điểm nhấn vàng đèn và đỏ son (dấu triện).
- Toàn bộ cảnh được vẽ bằng code (canvas), không dùng ảnh: tàu Tây sáng đèn có đôi vợ chồng ngồi ở đuôi tàu (vợ áo trắng, cầm cốc sữa); thuyền người Nam buồm cánh dơi, mắt thuyền, đèn le lói, một người ngồi lẻ loi ở mũi. Tàu và thuyền nổi theo đúng con sóng nên nhấp nhô, nghiêng tự nhiên.
- **Morph nền:** khi chuyển slide, cảnh biến đổi dần sang cảnh mới (đêm trăng → chiều tà → đêm lạnh sương gió → bình minh). Ở slide 8, tàu Tây trôi xa dần còn thuyền người Nam tiến lại gần; ở slide 15, con thuyền quay mũi về quê nhà.
- **Morph chữ (slide 1→2 và 6→10):** dòng chữ trượt và đổi cỡ từ slide này sang slide sau. Câu kết được tách làm hai: "Khởi thức Nam nhân" (slide 7 → tiêu đề slide 8) và "hữu biệt li" (slide 7 → chờ ở góc slide 8 → phóng to ở slide 9 → thành chú thích ở slide 10).
- Slide 3 là **tranh minh hoạ** dạng tranh cuộn, không phải chân dung thật của Cao Bá Quát.

## Âm thanh
Không có nhạc nền chạy suốt. Một số slide tự phát hiệu ứng riêng:

| Slide | Hiệu ứng |
|---|---|
| 1. Trang bìa | sóng vỗ, đàn tranh, tiếng đóng dấu khi con triện "Tổ 3" hiện ra |
| 3. Tác giả | lật trang |
| 4. Bài thơ | sóng vỗ, gỗ thuyền kẽo kẹt |
| 6. Mạch thơ | sóng dâng theo con thuyền, chuông ngân khi tới đỉnh |
| 7. Câu kết | tiếng đóng dấu khi chữ "Nam nhân" hiện ra |
| 8. "Khởi thức Nam nhân…" | hộp nhạc phương Tây (thế giới của thiếu phụ) |
| 9. "hữu biệt li" | gió bể, mưa bụi, đàn bầu |
| 10. Hai thế giới | gió; mỗi cung bậc có tiếng riêng (hộp nhạc, gảy dây, đàn bầu, chuông chùa) |
| 12. Liên hệ | tì bà (*Tỳ bà hành*) |
| 13. Tổng kết | chuông chùa xa |
| 14. Câu hỏi | tiếng "bíp" khi hiện câu hỏi, chuông khi đúng, "è è" khi chọn sai |
| 15. Cảm ơn | sóng, chim biển, vỗ tay |

Slide 2, 5, 11 để yên lặng cho người nói.

**Lưu ý:** trình duyệt chỉ cho phát âm thanh sau lần bấm phím hoặc chuột đầu tiên. Trước giờ thuyết trình, mở bài rồi bấm một phím (ví dụ ←) ở slide 1.

## Phần câu hỏi (slide 14)
Bấm → để hiện đáp án, bấm tiếp để sang câu sau. Có thể bấm chuột vào phương án lớp chọn: đáp án đúng sáng lên, phương án sai rung đỏ.
Có 3 câu trắc nghiệm. Đáp án: 1B, 2C, 3A.

## Sửa chữ
Mở `index.html` bằng Notepad hoặc VS Code và sửa trực tiếp. Màu trời, vị trí tàu và thuyền của từng slide nằm trong `js/scene.js` (mục `SCENES`).

## Thư mục
- `index.html`: nội dung 15 slide và ghi chú người trình bày
- `styles.css`: màu sắc, phông chữ, bố cục, hiệu ứng xuất hiện
- `js/scene.js`: bộ vẽ cảnh thuỷ mặc, tàu Tây, thuyền người Nam, morph nền
- `js/sound.js`: bộ tạo hiệu ứng âm thanh
- `js/quiz.js`: phần câu hỏi
- `vendor/`: reveal.js và phông chữ (chạy được khi không có mạng)
