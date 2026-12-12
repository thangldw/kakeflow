# rusqlite_migration 2.9.0 dependency bump

Upstream crate: https://crates.io/crates/rusqlite_migration/2.9.0 (Apache-2.0; original license retained).

KakeFlow uses `rusqlite` 0.44, whose `libsqlite3-sys` 0.41 bundles SQLCipher 4.21 (`sqlcipher-src` 421.0.0). Upstream `rusqlite_migration` 2.9.0 requires `rusqlite` ^0.43, and Cargo allows only one crate linking `sqlite3`.

Only the `rusqlite` version requirement in Cargo.toml changes (`0.43.0` -> `0.44.0`); no source file is modified. Remove this vendor patch when a `rusqlite_migration` release accepts `rusqlite` 0.44.
