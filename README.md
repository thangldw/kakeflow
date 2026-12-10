# KakeFlow

[English](#english) · [Tiếng Việt](#tiếng-việt) · [日本語](#日本語)

Local-first household finance for Japan: review-first imports into an encrypted double-entry ledger, with budgets, reports and investments.

Version 1.3.0 is the current stable desktop milestone.

<a href="https://github.com/thangldw/kakeflow/releases/tag/v1.3.0">v1.3.0 release notes</a> · <a href="https://github.com/thangldw/kakeflow/releases/download/v1.3.0/KakeFlow_1.3.0_aarch64.dmg">Download for macOS (Apple Silicon)</a> · [Documentation](docs/README.md) · [Changelog](CHANGELOG.md)

> **Upgrading from v1.2.1 or earlier:** install v1.3.0 manually once (the old updater key was lost). Later updates arrive through the in-app updater. [Upgrade steps and data precautions](docs/releases/v1.3.0.md#install).

```mermaid
flowchart LR
    I["Files, receipts, connectors"] --> P["Local parsing & OCR"] --> E["Encrypted evidence"] --> V["Human review"] --> L["SQLCipher double-entry ledger"] --> R["Budgets, reports, investments"]
```

## English

**What it does**

- Imports bank, card, wallet, brokerage, spreadsheet, PDF, email and receipt data. Nothing is posted to the ledger until you approve it, and every row keeps its source evidence and lineage.
- Reads receipts on the device with bundled PP-OCRv5 models. It never invents a missing date; incomplete results wait for your review.
- Planning: monthly category budgets with envelope carry-over. An overspent category can be covered from the unassigned pool or from another category. It also has card-payment envelopes, a spend-until-month-end figure, a month-end checklist, reminders and what-if look-backs.
- Simple mode home: Kake-chan the piggy-bank mascot (tap her for a money-habit tip), what is left to spend this month, a within-budget streak, and savings goals with milestones and a small celebration when you cross one.
- Checks that only read the data: ledger integrity, duplicate charges, balance reconciliation, backup verification.
- Japan-specific estimates: furusato nozei limit, 高額療養費, and 確定申告 candidates. All are labelled as estimates.
- A sub-currency strip converts net worth, income and spending at a fixed reference rate, or at a rate you set on this device.
- UI in Japanese, English and Vietnamese, with light and dark themes and a Cmd/Ctrl+K command palette.

**Install.** The macOS Apple Silicon build is ad-hoc signed and not notarized, and SHA-256 sums are attached to the release. After the first blocked launch, open it from **System Settings → Privacy & Security → Open Anyway**. Do not disable Gatekeeper. The hosted web version has been retired. The account-free PWA (an encrypted browser vault) can still be built and run locally with `npm run build:pwa`.

**Privacy.** There is no account, telemetry or cloud sync. The app never initiates payments. Ambiguous data stays blocked until you review it.

**Build from source.** Requires Node.js 22.22.2, 24.15+ or 26+; Rust 1.97; and the Tauri 2 platform dependencies.

```bash
npm ci
npm run lint
npm test -- --run
npm run build            # desktop web bundle
npm run build:pwa        # local PWA
npm run test:pwa:e2e
cd src-tauri && cargo fmt --all -- --check && cargo clippy --all-targets -- -D warnings && cargo test
```

Release and updater procedures: [docs/OPERATIONS.md](docs/OPERATIONS.md). Architecture: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Tiếng Việt

**Chức năng**

- Nhập dữ liệu ngân hàng, thẻ, ví, chứng khoán, bảng tính, PDF, email và hóa đơn. Dữ liệu chỉ vào sổ kép sau khi bạn duyệt, và mỗi dòng giữ nguyên bằng chứng nguồn và lineage.
- OCR hóa đơn ngay trên máy bằng PP-OCRv5. Không tự bịa ngày khi ảnh không có; kết quả chưa đủ sẽ chờ bạn duyệt.
- Lập kế hoạch: ngân sách theo danh mục có chuyển dư kiểu phong bì. Danh mục bị vượt có thể bù từ khoản chưa phân bổ hoặc từ danh mục khác. Ngoài ra có phong bì thanh toán thẻ, số tiền còn tiêu được đến cuối tháng, checklist chốt tháng, nhắc nhở và "nếu… thì sao".
- Trang chủ chế độ Đơn giản: heo đất Kake-chan (chạm để xem mẹo chi tiêu), số còn tiêu được tháng này, chuỗi tháng trong ngân sách, mục tiêu tiết kiệm có cột mốc và lời chúc mừng khi vượt mốc.
- Các kiểm tra chỉ đọc: toàn vẹn sổ, khoản chi trùng, đối chiếu số dư, kiểm tra bản sao lưu.
- Ước tính riêng cho Nhật: hạn mức furusato nozei, 高額療養費, ứng viên khai 確定申告. Tất cả đều ghi rõ là ước tính.
- Dải tiền tệ phụ quy đổi theo tỷ giá tham khảo cố định, hoặc theo tỷ giá bạn tự đặt trên thiết bị này.
- Giao diện Nhật, Anh, Việt; có chế độ sáng/tối và bảng lệnh Cmd/Ctrl+K.

**Cài đặt.** Bản macOS Apple Silicon ký ad-hoc, chưa notarize, có kèm SHA-256 trong release. Nếu lần mở đầu bị chặn, vào **System Settings → Privacy & Security → Open Anyway**; đừng tắt Gatekeeper. Bản web hosted đã ngừng; PWA không cần tài khoản vẫn build và chạy cục bộ được bằng `npm run build:pwa`.

**Quyền riêng tư.** Không tài khoản, không telemetry, không đồng bộ cloud. Ứng dụng không thực hiện thanh toán. Dữ liệu mơ hồ bị khóa cho đến khi bạn duyệt. Lệnh build và test: xem phần English.

## 日本語

**主な機能**

- 銀行・カード・ウォレット・証券・表計算・PDF・メール・レシートのデータを取り込みます。台帳に反映されるのは承認後のみで、各行は原本証拠と来歴を保持します。
- レシートは同梱の PP-OCRv5 により端末内で処理します。日付がない場合は推測せず、不完全な結果は確認待ちになります。
- 計画: 繰越付きのカテゴリー予算（封筒方式）。超過したカテゴリーは、未割当または他のカテゴリーから補えます。ほかにカード支払いの確保、月末まで使える金額、月末締めチェックリスト、リマインダー、振り返りの試算があります。
- シンプルモードのホーム: 貯金箱のカケちゃん（タップでお金の習慣ヒント）、今月あと使える金額、予算内の連続月数、マイルストーン付きの貯蓄目標（達成時にお祝い表示）。
- 読み取り専用のチェック: 台帳の整合性、二重請求、実残高との照合、バックアップの検証。
- 日本向けの試算: ふるさと納税の上限、高額療養費、確定申告の候補。いずれも試算と明記しています。
- サブ通貨の換算は、固定の参考レート、またはこの端末で設定したレートを使います。
- 日本語・英語・ベトナム語の UI、ライト／ダークテーマ、Cmd/Ctrl+K コマンドパレットに対応しています。

**インストール.** macOS（Apple Silicon）版はアドホック署名・未公証で、release に SHA-256 を添付しています。初回起動がブロックされた場合は **システム設定 → プライバシーとセキュリティ → このまま開く** から開いてください。Gatekeeper は無効にしないでください。ホスト版 Web は終了しました。アカウント不要の PWA は `npm run build:pwa` でローカルにビルドして利用できます。

**プライバシー.** アカウント、テレメトリ、クラウド同期はありません。支払いを開始することはなく、曖昧なデータは確認まで台帳に入りません。ビルドとテストのコマンドは English セクションを参照してください。

---

[Apache License 2.0](LICENSE). Contributions: read [CONTRIBUTING.md](CONTRIBUTING.md). Report vulnerabilities privately through [GitHub Security Advisories](https://github.com/thangldw/kakeflow/security/advisories/new).
