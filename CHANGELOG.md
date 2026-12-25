# KakeFlow changelog / Lịch sử thay đổi / 変更履歴

## 1.5.1 — 2026-12-26

### English

- Fixed: the desktop app could not read any receipt picture or scanned PDF with PP-OCRv5. Its security policy refuses code compiled from strings, which the OCR library's OpenCV used; those parts are now ordinary functions and the policy is unchanged. v1.3.0, v1.4.0 and v1.5.0 are affected.
- `npm run test:ocr` now runs under the app's own security policy, and the packaged app check imports a card statement, a receipt picture and securities trades.

### Tiếng Việt

- Sửa lỗi: app desktop không đọc được ảnh biên lai và PDF scan bằng PP-OCRv5, vì chính sách bảo mật của app chặn một phần thư viện OCR. Các bản v1.3.0, v1.4.0 và v1.5.0 đều bị. Chính sách bảo mật giữ nguyên.

### 日本語

- 修正: デスクトップ版でレシート画像とスキャン PDF を PP-OCRv5 で読み取れませんでした。アプリのセキュリティ設定が OCR ライブラリの一部を止めていたためです。v1.3.0、v1.4.0、v1.5.0 が該当します。セキュリティ設定は変えていません。
