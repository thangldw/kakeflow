# KakeFlow changelog / Lịch sử thay đổi / 変更履歴

## 1.5.1 — 2026-12-26

### English

- Fixed: the desktop app could not read any receipt picture or scanned PDF with PP-OCRv5. Its security policy refuses code compiled from strings, which the OCR library's OpenCV used; those parts are now ordinary functions and the policy is unchanged. v1.3.0, v1.4.0 and v1.5.0 are affected.
- `npm run test:ocr` now runs under the app's own security policy, and the packaged app check imports a card statement, a receipt picture and securities trades.

### Tiếng Việt

- Sửa lỗi: app desktop không đọc được ảnh biên lai và PDF scan bằng PP-OCRv5, vì chính sách bảo mật của app chặn một phần thư viện OCR. Các bản v1.3.0, v1.4.0 và v1.5.0 đều bị. Chính sách bảo mật giữ nguyên.

### 日本語

- 修正: デスクトップ版でレシート画像とスキャン PDF を PP-OCRv5 で読み取れませんでした。アプリのセキュリティ設定が OCR ライブラリの一部を止めていたためです。v1.3.0、v1.4.0、v1.5.0 が該当します。セキュリティ設定は変えていません。

## 1.5.0 — 2026-12-26

### English

- Receipts: the consumption tax is read when OCR returns 消費税 with a simplified character, as it did on a scanned PDF. `npm run test:ocr` now checks photos and a scanned PDF before a release.
- Investments: a line under the loan answers whether investing with borrowed money pays off: what the securities gained, less all loan interest up to the same day. It gives no figure while deposits from before the first trade are missing.
- Add data: a table shows, for every bank, card and wallet, which of the last 12 months have a statement file, and opens the download page or file picker for the ones that do not.
- Removed the three-month cash forecast and its what-if calculator. Months without card statements counted card bills as zero, so later balances looked better than they were. The list of things to do and the balance used by “safe to spend” stay.
- Receipts: a payment line (電子マネー read without its long vowel mark, or iD) is no longer listed as a purchased item, and a coupon line read as クポン is a coupon.

### Tiếng Việt

- Thêm dữ liệu: bảng cho thấy mỗi ngân hàng, thẻ và ví đã có tệp sao kê của tháng nào trong 12 tháng gần nhất, và mở trang tải hoặc hộp chọn tệp cho tháng còn thiếu.
- Đầu tư: một dòng dưới khoản vay cho biết vay tiền để đầu tư đang lãi hay lỗ, sau khi trừ toàn bộ lãi vay. Không hiện số khi còn thiếu dữ liệu.
- Bỏ dự báo ba tháng và công cụ tính giả định, vì tháng thiếu sao kê thẻ bị tính tiền thẻ bằng 0. Danh sách việc cần làm và số dư vẫn còn.
- Biên lai: dòng thanh toán không còn bị tính là món hàng, và đọc được thuế tiêu dùng trên PDF scan.

### 日本語

- データ追加: 銀行・カード・ウォレットごとに、直近12か月のどの月の明細ファイルがあるかを表で確認でき、足りない月はダウンロードページやファイル選択を開けます。
- 投資: ローンの下に、借りて投資した結果を利息をすべて引いて表示します。データが足りない間は金額を出しません。
- 3か月の資金予測と試算ツールをなくしました。カード明細のない月の請求額を0円と数えていたためです。対応が必要な項目と残高は残ります。
- レシート: 支払い方法の行を商品として数えなくなり、スキャン PDF の消費税も読み取れます。

## 1.4.0 — 2026-12-25

### English

- Add data: drop bank, card, wallet and securities files, or a receipt photo, and they are booked, with one-click undo. New files covered include MUFG, SMBC, PayPay Bank and other banks with the same columns, Rakuten Securities trades and Rakuten Bank's loan history.
- Own money moving (top-ups, transfers, card bills, loan money) is no longer counted as spending, and loans are a debt in net assets.
- Fixed wrong figures: card debt that was far too high, refunded PayPay purchases booked on the wrong day, unreadable balances below zero, and new accounts that could not be created. Scanned PDFs can be read in the desktop app.
- Simple mode is the default home. A household that was in Full opens in Simple once and needs Full picked again.
- New look with Kake-chan the cat, a one-page overview and a four-entry menu.
- Signed with a new updater key: every earlier desktop version, including v1.3.0, needs one manual installation of v1.4.0. Application identity, data locations and the database schema are unchanged.

### Tiếng Việt

- Thêm dữ liệu: thả tệp ngân hàng, thẻ, ví, chứng khoán hoặc ảnh biên lai là được ghi sổ, hoàn tác bằng một nút. Đọc thêm MUFG, SMBC, PayPay Bank và các ngân hàng có cùng cột, lịch sử giao dịch Rakuten Securities và lịch sử khoản vay Rakuten Bank.
- Tiền của mình chuyển qua lại (nạp ví, chuyển khoản, trả thẻ, tiền vay) không còn bị tính là chi tiêu; khoản vay là nợ trong tài sản ròng.
- Sửa số liệu sai: nợ thẻ cao hơn thực tế nhiều, khoản PayPay được hoàn bị ghi sai ngày, không đọc được số dư âm và không tạo được tài khoản mới. App desktop đọc được PDF scan.
- Chế độ Đơn giản là trang chủ mặc định. Hộ đang dùng chế độ Đầy đủ sẽ mở ở Đơn giản một lần và cần chọn lại.
- Giao diện mới với mèo Kake-chan, trang tổng quan gọn trong một trang và menu bốn mục.
- Ký bằng khóa cập nhật mới: mọi bản desktop trước, kể cả v1.3.0, cần cài v1.4.0 thủ công một lần. Định danh ứng dụng, vị trí dữ liệu và cấu trúc cơ sở dữ liệu không đổi.

### 日本語

- データ追加: 銀行・カード・ウォレット・証券のファイルやレシート写真をドロップすると記帳され、ワンクリックで取り消せます。MUFG、SMBC、PayPay銀行など同じ列構成の銀行、楽天証券の取引履歴、楽天銀行のローン取引履歴に新しく対応しました。
- 自分のお金の移動（チャージ、振替、カード引き落とし、借入金）を支出に数えなくなり、ローンは純資産の負債として扱います。
- 誤った数字を修正しました: 過大なカード負債、返金された PayPay 支払いの日付、マイナス残高の読み取り、新しい口座を作成できない問題。デスクトップ版でスキャン PDF を読み取れます。
- シンプルモードが標準のホームになりました。フルモードを使っていた世帯は一度シンプルで開くため、フルを選び直してください。
- 猫のカケちゃん、1ページの概要、4項目のメニューによる新しいデザイン。
- 新しい更新鍵で署名しています。v1.3.0 を含むすべての旧デスクトップ版は v1.4.0 の手動インストールが一度必要です。アプリ識別子、データの保存場所、データベース構造は変わりません。

### Detailed changes (English)

- Fixed: scanned PDFs, which hold pictures instead of text, could not be read in the desktop app.
- Add data: Rakuten Bank's loan history (取引履歴照会, saved as a PDF) can be dropped in. The debt then agrees with the lender, and the interest in each repayment is booked as spending in its month.
- PayPay top-ups are booked from the bank PayPay's history names, when an account of that name exists; they used to come from the first bank account every time.
- Fixed: a card owed far too much when its statements go back further than the bank file, or when points lowered a bill. After each bank or card file the debt is set to what was bought since the last bill that was paid. The difference is an adjustment outside income and spending.
- Cards: one button marks every bill as paid that matches a payment at the bank to the yen.
- Fixed: a PayPay purchase that was refunded later was booked on the day of the refund. Purchases already booked move back to their own day when the PayPay Card is separated or a file is dropped again.
- PayPay Card: payments PayPay's history lists as paid by card can be moved from the wallet to the card (offered on Assets). The wallet no longer sinks below zero, the card shows what is still to be billed, and later files are sorted by themselves.
- Loans: money to and from Rakuten Bank can be marked as a loan, when a bank file asks about it or on Assets for lines already booked. It is a debt in net assets, not income or spending. Enter what you owe on Assets; from the second time on, the difference is booked as interest.
- Fixed: when any wallet, cash or bank account was below zero in the ledger, account balances could not be read, so a bank file did not set the opening balance and the balance check in Reports stayed empty.
- Fixed: new accounts could not be created in households made on this device (their id was longer than the ledger allows), which also made every file that needs a new account fail.
- Add data: securities files (holdings, and trade histories from Rakuten Securities for Japanese shares, US shares and funds) can be dropped in like any other file. Trades that are already kept are not counted twice.
- Add data: statements of MUFG, Rakuten Bank, SMBC, PayPay Bank and other banks with the same columns. Top-ups, transfers to the securities account, cash withdrawals and card bills are recognised as own money moving, not spending, and a transfer told by both the bank and PayPay is booked once.
- Add data: when a bank file shows money going to Rakuten Bank or back and forth with one person, KakeFlow asks once whether that is another account of yours; if so it is a transfer, not spending or income.
- Add data: a bank file with running balances also sets what the account held before its first line, so the account shows the bank's own balance. The entry is outside income and spending, and moves back when an older file is added.
- Add data: a PayPay Card bill at the bank is no longer counted as spending when the PayPay history already lists those payments (the bill is about what the wallet paid the month before).
- Add data: lines that name Rakuten Bank can be answered with "Rakuten Securities", which receives deposits through that bank.
- Overview (desktop): net assets count securities at the value of the latest holdings file instead of the money sent to the broker.
- Home: the finished month in three lines from Kake-chan; money waiting for a refund (marked in the payment's details), matched by itself when it comes back and flagged after 30 days; and which statements should be ready, with a system notification at most twice a month while the app is open.
- Settings: one column under Kake-chan, drawn choices for theme and mode, four features as tiles and the five rarely used ones folded away; the bar above no longer shows month, search and import there.
- Transactions: one search field instead of two. It understands months, amounts and category names as shown ("ăn uống tháng trước", "over 5000", "先月の食費"); the amount filter can be cleared and now covers the whole month. One button for manual entry, and category drawings on every row.
- Category icons are now small pastel drawings with faces; the savings menu entry shows coins.
- Look: desktop and PWA now use the blue palette shared with thangldw.github.io (cool blue-white canvas, white cards, blue #3f57d1 primary and hero banner, pastel green/amber/red kept as signal colors) in light and dark themes. Layout, content and features are unchanged.
- UI refresh (all in `src/refresh.css`, loaded last): rounded cards, soft shadows and pill-shaped controls; the Simple home headline card is now a hero banner in the primary colour; Full-mode KPI cards carry a colour tint per position (green, blue, amber, peach; red is left for expense and errors).
- Desktop navigation: from 981px wide the sidebar becomes a horizontal top bar. Home, Import, Transactions, Budgets, Assets and Calendar/Reports stay inline; Capture, Card reconciliation, Rules, Recurring, Audit and Family Space are under "そのほか" (the capture count shows on that button). Below 981px the slide-in drawer is unchanged. Sidebar collapsing and group folding have no effect in the top bar, where every page stays listed.
- Simple mode is now the default home. A household opens in Simple unless Full was picked for it on this device; picking Full (in More or Settings) is remembered. Because Full used to be the default and was not stored, a household that was in Full before this update opens in Simple once and needs Full picked again.
- Simple home: tap Kake-chan for one of eight money-habit tips.
- Simple home: Kake-chan, the cat from the logo, who reacts to the month (happy, calm or worried) with a short daily line in Japanese, English or Vietnamese.
- Simple home: a "months in a row within budget" streak card (last six finished months), 25/50/75/100 % goal milestones, and a celebration when an update crosses one.
- Envelope budgets: an overspent category can now be covered from the unassigned pool (offered first), not only by moving budget from another category.
- Sub-currency strip: set your own reference rate per currency on this device; the note shows whether the fixed or your rate is in use.
- PWA: styled tax-year and income controls on the More screen.
- Dependencies: Tauri patch group, argon2 0.6 (verified to produce identical Argon2id output to 0.5), Vite/Vitest tooling.
- Security: removed the vendored `glib` 0.18.5 backport and its CI step; Tauri now resolves `glib` 0.22, which carries the upstream fix for GHSA-wrw7-89jp-8q8g.
- Repository: the retired website files were removed; the README now carries the release links checked by `npm run check:versions`.
- Repository: removed the retired landing page's GIF generator (`landing:demo`), its `sharp` dev dependency and the landing section of the design notes.

## 1.3.0 — 2026-11-20

### English

- Added desktop checks that read the ledger without changing it: a ledger integrity check (also run quietly once a week), "Evidence behind spending", duplicate-charge flags, "Check against the real balance", backup-file integrity, "Verify a backup", and a reminder to test-restore a backup. None asks for or stores a passphrase.
- Added planning aids: "What you can spend until month end", "This month's to-do", month-end close checklist, payment reminders, "What if…? A look back", credit-card payment envelopes, transfer-pair review and merge, and budget copy/move.
- Added a warranty list, a big-decisions journal, a furusato nozei limit estimator, a 高額療養費 estimate and tax return (確定申告) support. Estimates are labelled as such and must be confirmed.
- Added printable PDFs: an evidence dossier per transaction, a self-prepared income and spending summary, and an emergency sheet. None contains a passphrase.
- Added Simple mode, passkey quick unlock and backup reminders to the account-free PWA, and a Cmd/Ctrl+K command palette on the desktop.
- Quality: React 19.3, frontend coverage measured in CI, fuzzing of all import adapters, a PWA UI contract test, synthetic household profiles, and `unwrap()`/`expect()` forbidden in production Rust. Database migrations extend to 0078; the newest tables (reminders, backup fingerprints, decisions, warranties) are device-local.
- The detailed English list of these changes follows the three summaries below.

- Rotated the updater key after loss of the previous private key. All earlier desktop versions, including v1.2.1, require one manual installation of v1.3.0; future releases use the new trust root. Application identity and data locations are unchanged by the rotation.

- Added a read-only Connector Control Center that inventories native sources and makes account bindings an explicit posting-authorization boundary.
- Added durable refresh batches with per-source cursors, backoff, version and generation fencing, fail-closed recovery, and redacted operational summaries.
- Hardened the isolated macOS ARM64 release wrapper with canonical path checks, atomic physical-path locks, source/resource identity digests, and packaged artifact verification.
- Removed two test-only CodeQL data flows at their source and documented the remaining generated-macro false positive; the Linux-only `glib` advisory remains disclosed.
- Kept connector provider clients and credentials out of the PWA. This release does not claim direct bank aggregation or Money Forward parity.
- Published the macOS ARM64 desktop build as an ad-hoc-signed, non-notarized community artifact; the account-free PWA remains the no-Gatekeeper option.

### Tiếng Việt

- Bổ sung các kiểm tra trên desktop chỉ đọc sổ mà không thay đổi: kiểm tra toàn vẹn sổ (cũng chạy ngầm mỗi tuần), "Bằng chứng cho chi tiêu", cảnh báo khoản chi trùng, "Đối chiếu với số dư thực", toàn vẹn tệp sao lưu, "Kiểm tra bản sao lưu" và nhắc thử khôi phục sao lưu. Không tính năng nào hỏi hay lưu mật khẩu.
- Bổ sung công cụ lập kế hoạch: "Số tiền có thể tiêu đến cuối tháng", "Việc cần làm tháng này", checklist chốt tháng, nhắc thanh toán, "Nếu… thì sao? Nhìn lại", phong bì thanh toán thẻ, rà soát và gộp cặp chuyển khoản, sao chép/chuyển ngân sách.
- Bổ sung danh sách bảo hành, nhật ký quyết định lớn, ước tính hạn mức furusato nozei, ước tính 高額療養費 và hỗ trợ khai thuế (確定申告). Các ước tính đều được ghi rõ là ước tính và cần xác nhận lại.
- Bổ sung PDF có thể in: hồ sơ bằng chứng cho từng giao dịch, bản tổng hợp thu chi tự lập và phiếu khẩn cấp. Không có mật khẩu trong các tệp này.
- Bổ sung chế độ Đơn giản, mở khóa nhanh bằng passkey và nhắc sao lưu cho PWA không cần tài khoản; bảng lệnh Cmd/Ctrl+K trên desktop.
- Chất lượng: React 19.3, đo độ phủ test frontend trong CI, fuzz toàn bộ adapter nhập, test hợp đồng UI cho PWA, hồ sơ hộ gia đình tổng hợp, cấm `unwrap()`/`expect()` trong Rust production. Migration cơ sở dữ liệu tới 0078; các bảng mới nhất (nhắc nhở, dấu vân tay sao lưu, quyết định, bảo hành) chỉ nằm trên thiết bị.

- Đổi khóa updater do mất private key cũ. Mọi bản desktop trước đó, kể cả v1.2.1, cần cài v1.3.0 thủ công một lần; các bản tiếp theo dùng khóa mới. Việc đổi khóa giữ nguyên định danh ứng dụng và vị trí dữ liệu.

- Bổ sung Connector Control Center chỉ đọc để kiểm kê nguồn native và dùng account binding làm ranh giới cấp quyền ghi sổ rõ ràng.
- Bổ sung refresh batch bền vững với cursor/backoff theo nguồn, version/generation fencing, khôi phục fail-closed và summary vận hành đã che dữ liệu nhạy cảm.
- Củng cố wrapper release macOS ARM64 cô lập bằng kiểm tra canonical path, khóa nguyên tử theo physical path, digest nhận dạng source/resource và xác minh artifact đã đóng gói.
- Loại hai data flow CodeQL chỉ xuất hiện trong test và ghi lại false positive còn lại từ macro sinh mã; advisory `glib` chỉ áp dụng Linux vẫn được công khai.
- Không đưa provider client hoặc credential connector vào PWA. Bản này không tuyên bố kết nối ngân hàng trực tiếp hay tương đương Money Forward.
- Phát hành desktop macOS ARM64 dưới dạng community artifact được ký ad-hoc và chưa notarize; PWA không cần account vẫn là lựa chọn không gặp Gatekeeper.

### 日本語

- 台帳を変更せずに読み取るデスクトップの検査を追加しました: 台帳の整合性チェック（週1回の静かなバックグラウンド実行を含む）、「支出の裏付け」、二重請求の可能性の表示、「実際の残高との照合」、バックアップファイルの完全性、「バックアップの検証」、復元テストのリマインダー。いずれもパスフレーズを求めたり保存したりしません。
- 計画支援を追加しました: 「月末まで使える額」、「今月のやること」、月末締めチェックリスト、支払いリマインダー、「もしも…？ 振り返り」、カード支払い用の封筒、振替ペアの確認と統合、予算のコピー／移動。
- 保証期間の一覧、大きな決断の記録、ふるさと納税の上限額の目安、高額療養費の目安、確定申告のサポートを追加しました。目安はその旨を明記しており、必ず確認が必要です。
- 印刷用 PDF を追加しました: 取引ごとの証跡資料、自分で作成する収支のまとめ、緊急シート。いずれにもパスフレーズは含まれません。
- アカウント不要の PWA にシンプルモード、パスキーによるクイックロック解除、バックアップのリマインダーを追加し、デスクトップに Cmd/Ctrl+K のコマンドパレットを追加しました。
- 品質面: React 19.3、CI でのフロントエンドのカバレッジ計測、全インポートアダプターのファジング、PWA の UI コントラクトテスト、合成世帯プロファイル、本番 Rust での `unwrap()`/`expect()` 禁止。データベースのマイグレーションは 0078 まで拡張され、最新のテーブル（リマインダー、バックアップのフィンガープリント、決断、保証）はこの端末のみに保存されます。

- 旧秘密鍵の紛失により updater 鍵を更新しました。v1.2.1 を含む旧 desktop 版からは v1.3.0 の手動インストールが一度必要です。以降の更新は新しい鍵を使用し、今回の鍵更新によるアプリ識別子とデータ保存先の変更はありません。

- native source を一覧化し、account binding を明示的な記帳承認境界として扱う read-only Connector Control Center を追加しました。
- source ごとの cursor／backoff、version／generation fencing、fail-closed recovery、秘匿化済み運用 summary を備えた durable refresh batch を追加しました。
- canonical path 検査、physical path 単位の atomic lock、source／resource identity digest、packaged artifact 検証により、分離された macOS ARM64 release wrapper を強化しました。
- test のみに存在した CodeQL data flow を 2 件除去し、生成 macro に残る false positive を記録しました。Linux のみ該当する `glib` advisory は引き続き開示します。
- PWA には connector provider client と credential を含めません。本 release は銀行への直接接続や Money Forward 同等性を主張しません。
- macOS ARM64 desktop build を ad-hoc 署名済み・未公証の community artifact として公開しました。account 不要の PWA は Gatekeeper を必要としない選択肢です。

### Detailed changes (English)

- Add a 高額療養費 estimate to the Annual report: pick an income band, type what you paid at the counter in a month, and see the monthly self-pay cap and the amount that may come back (under 70, 30% copay). It is labelled an estimate to confirm with your health insurer, and nothing typed is saved.
- Add a warranty list to the Calendar report (desktop): record an item, where and when you bought it and the warranty length in months; KakeFlow works out the last day of cover and flags cover that has ended or ends within 60 days. Stored only on this device (migration 0078) and never touches the ledger.
- Add a big-decisions journal to the Calendar report (desktop): write down a decision with its reason, expectation and a review date (six months by default), then record how it turned out once the date has come. Stored only on this device (migration 0077) and never touches the ledger.
- Remind you to test-restore a backup (desktop): if this device has written backups but none has been proven restorable with "Verify backup" for 90 days, a quiet toast points to Settings, then waits two weeks before asking again. It never asks for or stores a passphrase.
- Add "Check against the real balance" to the monthly report (desktop): type the balance your bank app or purse shows today and see whether KakeFlow's ledger agrees, and if not, by how much and which way. Nothing typed is saved and the ledger is never changed.
- Add a furusato nozei limit estimator to the Annual report: enter the taxable income and the resident tax income portion and get a rough yearly limit (and what is left after donations already made). It is labelled an estimate throughout and tells you to confirm with a simulator before donating.
- Check that backup files are still intact without a passphrase (desktop): each backup's SHA-256 and size are remembered when it is created, Settings can re-read them on demand (unchanged, missing, changed, unreadable), and the app does so quietly once a week, speaking up only about a problem. This proves the file is intact, not that the passphrase is remembered; "Verify backup" still does that.
- Flag possible duplicate charges in the monthly report (desktop): two posted spending entries with the same payee and amount (¥1,000 or more) within 3 days. It only points them out; nothing is changed or merged.
- Add a self-prepared income and spending summary PDF to Settings (desktop): income and spending by month for the last 3, 6 or 12 months, and the largest income entries each with the original file name and SHA-256 when one is linked. The document states it is the household's own record, not a third-party certificate.
- Add an emergency sheet to Settings (desktop): a one-page PDF listing the household's accounts and confirmed regular payments, how to restore a backup, and blank handwritten fields for contacts and where the backup and passphrase are kept. It never contains a passphrase or key.
- Add "What you can spend from today to month end" to the Calendar report (desktop): cash on hand minus the card payments and amounted payment reminders already on record, spread over the days left (or the shortfall when they exceed cash). It counts known commitments only — not income still to come or bills with no amount — and says so.
- Add synthetic household profiles (single, family, freelancer; two years each, with refunds, transfers, drafts, voids and receipts) to the Rust test suite. Each is generated deterministically into the real migrated schema and checked against an independent in-memory oracle: the ledger audit, the category history and the evidence summary must match it to the yen. Test-only; no shipped behaviour changes.
- List, under "Evidence behind spending" in the monthly report (desktop), the month's largest posted spending (¥3,000 and over, up to eight) that has no receipt or scan linked, marking whether an imported statement row is linked, so you know which receipts to attach. Read-only; it reports what is linked, not whether the amount is right.
- Add "What if…? A look back" to the monthly report (desktop): pick a percentage to spend less on a category and see, from your real posted history over the last 3, 6 or 12 months, how much would have stayed with you. Plain arithmetic on actual transactions, not a forecast; refunds count as no spending and amounts are floored to whole yen.
- Add "This month's to-do" to the Calendar report (desktop): up to three actions, most urgent first — overdue or soon-due bills and card payments (with their amounts), imports waiting for review, categories already over budget, a clearly labelled straight-line spending pace once the month is under way, and goals due soon. Every figure comes from data already on the page.
- Check the ledger quietly in the background (desktop, at most once a week while the app is open) using the existing read-only ledger audit. Nothing is shown when it is clean; if it finds a problem a notice links to Settings. Backup verification is not run in the background because it needs your passphrase.
- Add an evidence dossier PDF to the transaction detail (desktop): the entry, its journal lines and, for every linked source, the original file's name, type, size, SHA-256, import time and the source row's hash, so the original can be re-hashed and compared. States provenance only; it does not vouch for the amount.
- Add payment reminders to the Calendar report: confirm a bill's deadline (and optional amount) and see days left or overdue. When a scanned bill's text has a deadline such as お支払期限 or 振替日 (including Reiwa dates), the import row offers to add it; nothing is added automatically. Reminders are stored on this device only and never change the ledger.
- Add "Evidence behind spending" to the desktop monthly report: for the month's posted spending (expenses, card purchases, fees) it shows how much, by count and yen, has a receipt or scan (image/PDF) linked, an imported statement row linked, both, or nothing (typed by hand), and the share that has any evidence. It reports provenance only: a linked document is not proof an amount is right, and nothing claims a transaction was matched to a bank statement. Read-only (`data_confidence_query`).
- Add tax return support (確定申告) to the account-free PWA, under More: pick a year (this year and the two before) and list medical-expense, hometown-tax and other donation candidates from the encrypted vault, with the 医療費控除 reference amount when the annual income is typed, and download the CSV (BOM, formula-safe). It reuses the desktop report, so the same candidate rules apply; candidates only, nothing is filed. The PWA catalog generator now also scans the shared tax panel so the strings appear in en/vi.
- Upgrade the React stack to React 19.3 (react, react-dom, types, testing-library). No production code changed; five tests that raced React 18's eager state flushing now wait for the state they assert on (stored dashboard layout, async checkbox state, quick-add sheet fields). Typecheck, lint, build and the full suite pass three runs in a row.
- Add "Verify a backup" to desktop Settings: choose a backup file and its passphrase and KakeFlow unpacks it into a private scratch copy, then runs the checks a real restore would (SQLCipher integrity, foreign keys, schema, every stored source document) plus the double-entry ledger audit for every household, and reports counts. Nothing live is touched or staged, the scratch copy is always removed (stale ones from a crash are cleaned on the next run), and a wrong passphrase or corrupted archive is rejected.
- Raise the Vitest default timeout to 20s: the synthetic source-to-provenance journey timed out at 5s under coverage on a shared CI runner and failed an unrelated PR.
- Make CI survive Ubuntu mirror outages: Rust and Poppler jobs install apt packages through `scripts/ci-apt-install.sh` (IPv4, per-request retries, up to four attempts with backoff) instead of a single `apt-get install` that failed three PRs at once.
- Add a read-only ledger integrity check to desktop Settings (`ledger_audit_run`): every posted transaction must balance, have at least two journal lines and use only accounts of its own household; findings are capped and listed with their totals. SQLite's integrity check only proves the file is not corrupt; this proves the books still make sense.
- Add a Cmd/Ctrl+K command palette: jump to any page or find a transaction by typing (debounced, desktop ledger); arrow keys, Enter and Esc, ARIA combobox/listbox, en/vi.
- Add a PWA UI contract test (Playwright + axe-core): every Simple tab, at 375/768/1440 px in light and dark, must not scroll sideways and must have no serious or critical WCAG A/AA violation. It found one real defect, fixed here: the header logo link's accessible name did not contain its visible text.
- Measure frontend coverage in CI (`npm run test:coverage`, V8): 81.4% statements, 75.9% branches, 81.9% functions and 88.4% lines today, with floors just below so it cannot quietly erode.
- Fuzz all 24 import adapters with fast-check (random text, random delimited rows, corrupted real fixtures, empty/BOM/200k-character input): none may throw, and every result keeps its shape. A one-off run of 1,500 cases per adapter found no failures.
- Add a month-end close checklist to the Calendar report (imports waiting, failed or in progress, stale data, budget set, overspent categories, with progress and a link to fix each) and the next yearly tax and filing dates (確定申告, 予定納税, ふるさと納税 cutoff; municipality- or employer-dependent dates are marked as a guide) to the Annual report.
- Add tax return support (確定申告) to the desktop Annual page: posted transactions of the selected year that look like medical expenses, hometown-tax donations (ふるさと納税) or other donations, with a reference 医療費控除 amount when the annual income is typed, and a CSV (BOM, formula-safe) to copy out. Candidates only: insurance reimbursements and eligibility are for the user to check.
- Forbid `unwrap()` and `expect()` in production Rust (`clippy::unwrap_used`/`expect_used` denied outside tests). The 23 existing sites became error handling or carry a stated invariant; a connector page with a zero limit can no longer panic.
- Remind PWA users on Today, after a week without a downloaded encrypted archive, to back up because browser storage can be cleared. A new vault is counted from its first use, downloading an archive restarts the clock, and the reminder opens the Backup page. Stored per vault in localStorage and best effort.
- Add an optional passkey quick unlock to the account-free PWA: after the vault exists, "Quick unlock with fingerprint, face or PIN" under More (and in the classic overview) asks for the passphrase once and one passkey confirmation, then the unlock screen offers "Unlock with passkey" above the passphrase form, also offline. The passkey's WebAuthn PRF secret wraps the vault key on this device only (no server, nothing in archives); up to three passkeys per vault, each can be turned off. The passphrase stays mandatory and is still needed to restore a backup. Browsers or authenticators without PRF see a short message and keep the passphrase. Verified in Chromium with a virtual authenticator; Safari/iOS and real authenticators are not verified yet.
- Copy an earlier month's budgets into an empty month in one atomic operation (`budget_copy` on the desktop, one vault write in the PWA) when the first budget of that month is saved, so a failed or interrupted copy no longer leaves the month with only some categories.
- Add Simple mode to the account-free PWA: the same Today, History, Budget, Savings and More tabs, the "+ Add spending" quick-add sheet and the amount left to spend this month, served from the encrypted browser vault, which now stores monthly budgets per category, savings goals and monthly income/spending totals. Screens are in Japanese, English or Vietnamese (chosen from the browser language, switchable on More and on the setup screen); the language choice is remembered, and existing users now also see the create, unlock and header text in their language. In a month without budgets the Budget tab starts from the last budgeted month and keeps all of its categories on the first save. New vaults start in Simple with a starter set of accounts and spending categories; existing vaults keep the classic screens until switched, and the classic receipt import, ledger with evidence and backup stay reachable from More.
- Add a Simple mode, switchable per household on the new More page or in Settings; existing households stay on Full and households created through onboarding start on Simple. It has a Home with the amount left to spend this month (budgets minus accrual spending, or income minus spending when no budget is set), the most over-budget category and the nearest savings goal with its monthly pace; a three-tap quick-add sheet (amount keypad, frequent category chips, Save) with an Edit action on the saved toast; five-entry navigation (Today, Transactions, Budget, Savings, More) as a bottom tab bar on narrow screens and in the sidebar on wide ones. Nothing in the ledger changes when switching modes.
- Add credit-card payment envelopes to the envelope panel: per card, the cash set aside from budgeted card spending (reduced by card payments), the balance owed and the part not set aside. Read-only planning estimate backed by a new `envelope_card_activity_query` command.
- Add "merge into one entry" for transfer pairs: one transfer journal on the paying transaction, the receiving transaction voided with its evidence kept and copied, and an exact undo that refuses if either side was edited afterwards (migration 0074).
- Add "cover shortfall" to the envelope panel: move this month's budget between expense categories atomically (`budget_move`); the source can never be pushed into overspend.
- Add a shared whole-yen input (thousands separators, 円 mark, invalid text flagged) to the budgets simulators.
- Add own-account transfer review on the desktop Transactions page: possible pairs can be confirmed (both legs become calculation-excluded transfers, journals unchanged) or dismissed, with undo. Decisions are stored in a new append-only, device-local table (migration 0073).
- Add a read-only carry-over and unassigned-pool panel to the desktop Budgets page, rolling budgets and accrual income forward from the first budgeted month.
- Fix overspent budget bars rendering green on the desktop runtime; raise Home and PWA text to 12px, darken low-contrast light-mode colours, add 44px touch targets and `prefers-reduced-motion`.
- Label the sub-currency strip as using fixed reference rates.
- Add a read-only what-if scenario panel to the cash forecast (income/spending deltas and a first-month one-time outflow); nothing is saved or posted.
- Block Amazon Mastercard statements whose explicitly labelled total disagrees with the detail sum (a guessed last-row total still only warns); record `statementTotalSource` for Amazon and Rakuten.
- Add fail-closed OFX/QFX (bank `STMTRS`, JPY only, durable FITID identity) and QIF (`!Type:Bank`, file-proven date order) import adapters; credit-card/investment statements, multi-account files, fractional yen, splits and corrections are blocked for review.
- Upgrade the Vite/React-plugin/jsdom toolchain as a compatible group and align the development Node baseline.
- Upgrade ZIP and X25519/ChaCha dependencies; use fixed-size nonce construction and verify legacy cipher/key compatibility.

## 1.2.1 — 2026-08-25

### English

- Added an installable account-free PWA foundation with an Argon2id/AES-GCM browser vault, encrypted IndexedDB/OPFS storage, local PP-OCRv5 receipt review, explicit approval, balanced posting, provenance, offline reload, and authenticated atomic export/restore.
- Extracted platform-neutral Rust posting invariants into `kakeflow-core`, consumed natively and through a reproducible pinned WASM build.
- Added production PWA scope/service-worker contracts, offline Playwright E2E, GitHub Pages artifact deployment, and an 85-second synthetic public evidence video with SHA-256.
- Removed the Nano ID advisory, documented the applicable Linux-only `glib` path, pinned every GitHub Action by immutable SHA, isolated Poppler visual QA with machine/human artifacts, and settled React `act(...)` warnings.
- Published the macOS ARM64 desktop build as an explicitly ad-hoc-signed, non-notarized community artifact; the account-free PWA remains the no-Gatekeeper option.
- Added an end-to-end synthetic Tanaka-family demo and localized Japanese, English and Vietnamese animations.
- Expanded the architecture and operations documentation with current runtime, trust, posting and compatibility boundaries.
- Removed the completed design-port handoff, obsolete comparison images, v1.1.1 social campaign page/assets and the superseded single-language demo GIF.
- Renamed the active application style layers to `theme.css` and `ui-polish.css`; no accounting or compatibility behavior changed.

### Tiếng Việt

- Bổ sung PWA cài đặt được, không cần account, với vault Argon2id/AES-GCM, lưu trữ IndexedDB/OPFS mã hóa, PP-OCRv5 local, duyệt rõ ràng, bút toán cân bằng, provenance, reload offline và export/restore nguyên tử có xác thực.
- Tách invariant ghi sổ trung lập nền tảng vào `kakeflow-core`, dùng trực tiếp trong native và qua WASM build tái lập được, có pin version.
- Bổ sung contract scope/service worker production, E2E Playwright offline, deploy artifact GitHub Pages và video evidence tổng hợp 85 giây kèm SHA-256.
- Loại advisory Nano ID, ghi rõ affected path `glib` chỉ áp dụng Linux, pin GitHub Actions bằng immutable SHA, tách Poppler visual QA cùng artifact machine/human và dọn warning React `act(...)`.
- Phát hành desktop macOS ARM64 dưới dạng community artifact được ký ad-hoc và chưa notarize; PWA không cần account vẫn là lựa chọn không gặp Gatekeeper.
- Bổ sung demo end-to-end bằng dữ liệu tổng hợp của gia đình Tanaka và GIF riêng cho Nhật, Anh, Việt.
- Cập nhật tài liệu kiến trúc/vận hành theo runtime, trust boundary, quy tắc ghi sổ và compatibility hiện tại.
- Xoá handoff thiết kế đã hoàn thành, ảnh so sánh cũ, trang/asset social v1.1.1 và GIF demo một ngôn ngữ đã được thay thế.
- Đổi tên layer giao diện đang dùng thành `theme.css` và `ui-polish.css`; không thay đổi logic kế toán hoặc compatibility.

### 日本語

- account 不要で install 可能な PWA foundation を追加しました。Argon2id／AES-GCM browser vault、暗号化 IndexedDB／OPFS、端末内 PP-OCRv5、明示的承認、貸借一致、provenance、offline reload、認証付き原子的 export／restore に対応します。
- platform-neutral な記帳 invariant を `kakeflow-core` へ抽出し、native と再現可能な pinned WASM build の両方から利用します。
- production scope／service worker contract、offline Playwright E2E、GitHub Pages artifact deploy、SHA-256 付き 85 秒合成 evidence video を追加しました。
- Nano ID advisory を除去し、Linux のみ該当する `glib` path を明記し、全 GitHub Actions を immutable SHA へ pin し、Poppler visual QA と machine／human artifact を分離し、React `act(...)` warning を解消しました。
- macOS ARM64 desktop build を ad-hoc 署名済み・未公証の community artifact として公開しました。account 不要の PWA は Gatekeeper を必要としない選択肢です。
- 田中家の合成データを使う end-to-end demo と、日本語・英語・ベトナム語別 GIF を追加しました。
- 現行 runtime、trust boundary、記帳条件、compatibility 方針に合わせて architecture／operations 文書を更新しました。
- 完了済み design port handoff、旧比較画像、v1.1.1 social page／asset、置換済み単一言語 GIF を削除しました。
- 現行 style layer を `theme.css` と `ui-polish.css` へ改名しました。会計・compatibility 動作は変更していません。

## 1.2.0 — 2026-08-04

### English

- Added signed Tauri auto-update checks after startup plus manual update controls in Settings.
- Added anonymized synthetic PP-OCRv5 receipt fixtures, parser contracts and an in-browser model regression gate for dates, totals, taxes and item prices.
- Rebuilt the public landing page in Japanese, English and Vietnamese with a real product GIF covering OCR, budgets and investments.
- Added an optional Support my work dialog with GitHub Sponsors and MB Bank VietQR.

### Tiếng Việt

- Bổ sung auto-update Tauri có chữ ký, tự kiểm tra sau khi mở app và có nút kiểm tra thủ công trong Cài đặt.
- Bổ sung fixture biên lai PP-OCRv5 tổng hợp đã ẩn danh, test parser và trang regression model cho ngày, tổng tiền, thuế và giá từng món.
- Làm lại landing page Nhật–Anh–Việt với GIF màn hình thật giới thiệu OCR, ngân sách và đầu tư.
- Thêm modal Support my work tùy chọn qua GitHub Sponsors và MB Bank VietQR.

### 日本語

- 署名済み Tauri auto-update を追加し、起動後の自動確認と設定画面からの手動確認に対応しました。
- 匿名の合成 PP-OCRv5 レシート fixture、parser contract、日付・合計・税・品目価格を確認する browser model regression gate を追加しました。
- OCR・予算・投資の実画面 GIF を使い、公開 landing page を日本語・英語・ベトナム語対応へ刷新しました。
- GitHub Sponsors と MB Bank VietQR に対応する任意の Support my work dialog を追加しました。

## 1.1.1 — 2026-08-04

### English

- Fixed the Settings layout at narrower desktop widths so preferences no longer overlap account and category controls.
- Completed Vietnamese rendering for canonical account names and visible OCR, parser and source-evidence issue messages without rewriting custom user names.
- Hardened the bundled PP-OCRv5 receipt pipeline for wide-spaced yen totals such as `￥23 3`, tax-marked prices such as `*138`, and AEON Pay settlement rows.
- Added precise review guidance when OCR succeeds but a receipt image contains no transaction date; no date is invented and nothing is posted automatically.
- Verified the fixes against the supplied supermarket, AEON and Seven-Eleven receipt images, with full frontend tests, lint, production build and model checksum gates.

### Tiếng Việt

- Sửa layout Cài đặt ở chiều rộng desktop hẹp để khối Tùy chọn không còn chồng lên phần tài khoản và danh mục.
- Hoàn thiện hiển thị tiếng Việt cho tên tài khoản mặc định và các thông báo OCR, parser, bằng chứng nguồn mà không ghi đè tên người dùng tự đặt.
- Củng cố pipeline biên lai PP-OCRv5 đóng gói để nhận tổng tiền có khoảng cách như `￥23 3`, giá có dấu thuế như `*138` và dòng thanh toán AEON Pay.
- Hiển thị hướng dẫn chính xác khi OCR thành công nhưng ảnh biên lai không có ngày; ứng dụng không tự tạo ngày và không tự ghi sổ.
- Xác minh bản sửa với ba ảnh biên lai siêu thị, AEON và Seven-Eleven được cung cấp, cùng toàn bộ test frontend, lint, production build và checksum model.

### 日本語

- 狭いデスクトップ幅の設定画面で、環境設定が口座・カテゴリ操作へ重ならないようレイアウトを修正しました。
- カスタム口座名を書き換えず、標準口座名と OCR・parser・原本証跡の問題表示をベトナム語へ完全に切り替えます。
- 同梱 PP-OCRv5 レシート処理を強化し、`￥23 3` のような桁間スペース、`*138` のような税率マーカー付き価格、AEON Pay 支払行に対応しました。
- OCR 成功後も原本画像に取引日がない場合は、日付を推測せず、台帳へ自動反映しない明確な案内を表示します。
- 提供されたスーパー、AEON、セブン‐イレブンの画像で修正を確認し、frontend 全テスト、lint、production build、model checksum を検証しました。

## 1.1.0 — 2026-08-04

### English

- Adopted the Gemini-inspired warm-paper, green and coral visual system across the production application, including the navigation rail, command bar, dashboard, investments and responsive layouts.
- Added production-backed recurring-cost and audit-readiness workspaces, global ledger search, quick entry/import actions, debt payoff and future-spending simulations, currency context and monthly notes.
- Completed Japanese, English and Vietnamese localization for the newly ported UI and fixed mixed-language menus and selected-state contrast.
- Added explainable on-device category suggestions using saved rules, confirmed transaction history, merchant similarity, amount consistency and deterministic keywords without AI tokens.
- Preserved explicit review before approval or ledger posting for imports, receipts and category suggestions.

### Tiếng Việt

- Áp dụng hệ thống giao diện giấy ấm, xanh lá và san hô lấy cảm hứng từ Gemini cho ứng dụng production, bao gồm thanh điều hướng, command bar, dashboard, đầu tư và responsive layout.
- Bổ sung màn hình chi phí định kỳ và audit readiness dùng dữ liệu production, tìm kiếm sổ cái toàn cục, thao tác nhập nhanh, mô phỏng trả nợ/chi tiêu, quy đổi tiền tệ và ghi chú tháng.
- Hoàn thiện bản địa hóa Nhật–Anh–Việt cho giao diện mới, sửa menu lẫn ngôn ngữ và độ tương phản của trạng thái được chọn.
- Bổ sung đề xuất danh mục có giải thích, chạy trên thiết bị từ rule đã lưu, lịch sử xác nhận, merchant tương tự, độ nhất quán số tiền và từ khóa xác định mà không cần AI token.
- Giữ bước duyệt thủ công trước khi xác nhận hoặc ghi sổ đối với import, biên lai và đề xuất danh mục.

### 日本語

- Gemini を参考にした温かい紙面、グリーン、コーラルのデザインを、ナビゲーション、コマンドバー、ダッシュボード、投資、レスポンシブ画面を含む production アプリ全体へ適用しました。
- production データを使う定期費用・監査準備ワークスペース、台帳横断検索、クイック入力、返済・将来支出シミュレーション、通貨表示、月次メモを追加しました。
- 新しい UI の日英越ローカライズを完成させ、言語混在メニューと選択状態のコントラストを修正しました。
- 保存済みルール、確定取引履歴、支払先類似度、金額整合性、決定的キーワードを使う説明可能な端末内カテゴリー候補を追加し、AI token を不要にしました。
- 取込、レシート、カテゴリー候補は承認・台帳反映前の明示的な確認を維持します。

## 1.0.0 — 2026-07-26

### English

- Consolidated all merged import, evidence, review, double-entry ledger, card settlement, investment, report and family-delivery features.
- Preserved fail-closed accounting, source lineage and local encrypted storage.
- Removed hosted CI and release workflows; release verification now runs locally.

### Tiếng Việt

- Hợp nhất toàn bộ tính năng import, bằng chứng, duyệt, sổ kép, đối soát thẻ, đầu tư, báo cáo và chia sẻ gia đình đã merge.
- Giữ kế toán fail-closed, lineage nguồn và lưu trữ mã hóa local.
- Xóa CI/release workflow hosted; kiểm tra release được chạy local.

### 日本語

- マージ済みの取込、証拠、確認、複式簿記、カード決済照合、投資、レポート、家族共有を統合しました。
- fail-closed 会計、ソース来歴、ローカル暗号化保存を維持しました。
- hosted CI と release workflow を削除し、リリース検証をローカル実行へ統一しました。
