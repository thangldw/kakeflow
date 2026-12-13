# KakeFlow security / Bảo mật / セキュリティ

## Supported versions

Security fixes are provided for the latest stable release only. Upgrade to the newest version before reporting an issue that may already be resolved.

## Reporting a vulnerability

Use [GitHub Security Advisories](https://github.com/thangldw/kakeflow/security/advisories/new) to report vulnerabilities privately. Include the affected version, reproducible steps, impact and a minimal proof using invented data. Do not open a public issue before the maintainer has had a reasonable opportunity to investigate.

Never submit financial records, account numbers, OAuth tokens, encryption keys, updater signing keys or local KakeFlow databases. KakeFlow does not operate a bug bounty program and cannot promise payment for reports.

KakeFlow's authoritative ledger and evidence vault are local. Gmail, Google Drive, family relay, mobile capture and the signed update channel are optional network boundaries; reports involving them should state whether the issue occurs before evidence is staged, during review, or after ledger posting. Compatibility readers for older encrypted backups and evidence formats remain in scope while supported by tests.

### Resolved upstream risk: `glib` on Linux

GHSA-wrw7-89jp-8q8g (RUSTSEC-2024-0429) affected `glib` below 0.20.0 in the Linux GUI path `tauri -> webkit2gtk/gtk -> glib`. The Tauri dependency graph now resolves `glib` 0.22, which includes the upstream fix, so the former vendored 0.18.5 backport was removed. Verify with `cargo tree --manifest-path src-tauri/Cargo.toml -i glib --target x86_64-unknown-linux-gnu` before any Linux release.

The current CodeQL findings and their source-level disposition are recorded in [the 31 August 2026 triage](evidence/codeql-triage-2026-08-31.md). Test-only findings are removed at source rather than treated as production vulnerabilities; macro-expansion false positives require an exact-analysis trace before dismissal.

### PWA vault and browser boundary

PWA records use Argon2id-derived, non-extractable AES-GCM keys and authenticated per-record envelopes. Export archives encrypt their manifest and every event, projection, and evidence payload; restore validates all entries in a staging vault before atomic activation. The passphrase and unwrapped key are not persisted or service-worker cached.

At-rest encryption does not protect an unlocked vault from code already executing in the KakeFlow origin, a compromised browser or extension, or a compromised device session. Browser storage can be evicted even after persistent storage is requested. Keep a verified encrypted archive outside browser storage before clearing site data, changing browser profiles, or relying on the PWA as the only copy.

The production CSP keeps scripts and connections same-origin and disallows inline script, but the bundled PP-OCRv5/OpenCV runtime currently requires `script-src 'unsafe-eval'`. This increases the impact of any same-origin script injection. No third-party runtime script is loaded; dependency removal or replacement must be re-evaluated before claiming an eval-free CSP.

### Connector control and credential boundary

Connector summaries, refresh batches, and binding projections are redacted by construction: they contain stable public states and safe connector keys, not credentials, authorization codes, durable cursors, raw local paths, provider folder or label identifiers, financial rows, or provider response bodies. Provider authorization and detailed configuration remain in the existing native source-specific panels. The PWA does not bundle native provider clients or credential state.

Bindings are an authorization boundary for posting. Review records snapshot the exact connector identity, optional binding version, and monotonic lifecycle generation. A durable generation tombstone advances on create, update, and delete, so a review staged while unbound can commit only if no transient binding existed, and a bound review cannot accept a deleted-and-recreated version with the same number. Replacement, ambiguity, cross-household scope, or an account/parser mismatch also blocks commit. Rejection never deletes immutable evidence or already posted entries. Retryable refresh failures retain the last durable source cursor and isolate backoff to that source; the application must not publish success or freshness unless the source result and redacted batch outcome commit durably.

## Tiếng Việt

Chỉ phiên bản ổn định mới nhất được nhận bản sửa bảo mật. Báo cáo lỗ hổng riêng tư qua [GitHub Security Advisories](https://github.com/thangldw/kakeflow/security/advisories/new), sử dụng dữ liệu giả lập và không đăng issue công khai trước khi maintainer có thời gian xử lý.

Không gửi chứng từ tài chính, số tài khoản, OAuth token, khóa mã hóa, updater signing key hoặc database KakeFlow. Dự án không vận hành chương trình bug bounty và không cam kết trả thưởng.

Sổ cái authoritative và evidence vault nằm trên thiết bị. Gmail, Google Drive, family relay, mobile capture và kênh update có chữ ký là các network boundary tùy chọn; báo cáo nên nêu lỗi xảy ra trước khi lưu evidence, trong lúc duyệt hay sau khi ghi sổ. Compatibility reader cho backup/evidence mã hóa cũ vẫn thuộc phạm vi hỗ trợ khi còn test tương ứng.

### Rủi ro upstream đã xử lý: `glib` trên Linux

GHSA-wrw7-89jp-8q8g (RUSTSEC-2024-0429) ảnh hưởng `glib` dưới 0.20.0 trong dependency path của Linux GUI: `tauri -> webkit2gtk/gtk -> glib`. Dependency graph của Tauri hiện resolve `glib` 0.22, đã có bản vá upstream, nên bản backport 0.18.5 vendor trước đây đã được gỡ. Kiểm tra bằng `cargo tree --manifest-path src-tauri/Cargo.toml -i glib --target x86_64-unknown-linux-gnu` trước mọi bản phát hành Linux.

### Vault PWA và browser boundary

Record PWA dùng key AES-GCM non-extractable dẫn xuất bằng Argon2id cùng authenticated envelope riêng cho từng record. Archive export mã hóa manifest, event, projection và evidence; restore kiểm tra toàn bộ trong staging vault trước khi activate nguyên tử. Passphrase và key đã mở không được persist hoặc cache bởi service worker.

Mã hóa at rest không bảo vệ vault đang unlock trước code đã chạy trong origin KakeFlow, browser/extension bị xâm nhập hoặc device session bị chiếm quyền. Browser storage vẫn có thể bị eviction dù đã request persistence. Cần giữ một encrypted archive đã kiểm tra ở ngoài browser storage trước khi xóa site data, đổi profile hoặc dùng PWA làm bản duy nhất.

CSP production giữ script và kết nối cùng origin, đồng thời cấm inline script, nhưng runtime PP-OCRv5/OpenCV đóng gói hiện cần `script-src 'unsafe-eval'`. Điều này làm tăng tác động của lỗ hổng same-origin script injection. Không tải runtime script bên thứ ba; phải đánh giá lại dependency trước khi tuyên bố CSP không dùng eval.

### Ranh giới connector control và credential

Summary, refresh batch và binding projection của connector được redaction theo contract; chúng không chứa credential, authorization code, durable cursor, raw local path, provider folder/label identifier, financial row hay provider response body. Binding thiếu, mơ hồ, khác household hoặc sai version sẽ chặn commit mà không xóa immutable evidence. PWA không đóng gói native provider client hay credential state.

## 日本語

セキュリティ修正は最新の安定版のみを対象とします。[GitHub Security Advisories](https://github.com/thangldw/kakeflow/security/advisories/new) から非公開で報告し、再現には架空データを使用してください。maintainer が調査する前に公開 issue を作成しないでください。

金融記録、口座番号、OAuth token、暗号鍵、updater signing key、KakeFlow の local database を送信しないでください。本 project は bug bounty を運営しておらず、報酬を保証しません。

authoritative ledger と evidence vault は端末内にあります。Gmail、Google Drive、family relay、mobile capture、署名済み update channel は任意の network boundary です。報告では、問題が evidence 保存前、確認中、台帳反映後のどこで発生するかを明記してください。test で対応する旧暗号化 backup／evidence format の compatibility reader も support scope に含まれます。

### 解消済みの upstream risk: Linux の `glib`

GHSA-wrw7-89jp-8q8g（RUSTSEC-2024-0429）は、Linux GUI の dependency path `tauri -> webkit2gtk/gtk -> glib` に含まれる 0.20.0 未満の `glib` に該当していました。現在の Tauri dependency graph は upstream 修正を含む `glib` 0.22 を解決するため、vendor していた 0.18.5 backport は削除しました。Linux release の前に `cargo tree --manifest-path src-tauri/Cargo.toml -i glib --target x86_64-unknown-linux-gnu` で確認してください。

### PWA vault と browser boundary

PWA record は Argon2id で導出した non-extractable AES-GCM key と record ごとの authenticated envelope を使用します。export archive は manifest、event、projection、evidence を暗号化し、restore は staging vault 全体を検証してから原子的に activate します。passphrase と unwrapped key は永続化せず、service worker に cache しません。

at-rest 暗号化は、unlock 中の vault を KakeFlow origin 内で実行中の code、侵害された browser／extension、侵害された device session から保護しません。persistent storage を要求しても browser storage は eviction される可能性があります。site data の削除、profile 変更、PWA を唯一の copy とする前に、検証済み encrypted archive を browser storage 外へ保管してください。

production CSP は script／connection を same-origin に限定し inline script を禁止しますが、同梱 PP-OCRv5／OpenCV runtime は現在 `script-src 'unsafe-eval'` を必要とします。そのため same-origin script injection の影響が増えます。third-party runtime script は読み込まず、eval-free CSP を主張する前に dependency の除去または置換を再評価します。

### Connector control と credential の境界

connector summary、refresh batch、binding projection は contract 上 redaction され、credential、authorization code、durable cursor、raw local path、provider folder／label identifier、financial row、provider response body を含みません。binding が欠落・曖昧・cross-household・version 不一致なら immutable evidence を削除せず commit を防ぎます。PWA は native provider client や credential state を同梱しません。

## Document-vault content identifiers

Vault v1 uses a public SHA-256 plaintext digest for immutable object addressing, deduplication and integrity. This is not password storage or key derivation: an HKDF-derived document key and fresh XChaCha20-Poly1305 nonce protect each object, and duplicate objects are authenticated before reuse. Changing this address algorithm would break existing document/backup references.

Object names and headers permit equality checks and matching a known document's digest. Encryption does not conceal that metadata from a party who can read the vault directory. The directory must retain owner-only access, and the format must not be advertised as hiding document existence. CodeQL weak-sensitive-data-hashing at this content-checksum operation is a purpose mismatch; encryption, wrong-key, tamper and private-permission tests remain required.
