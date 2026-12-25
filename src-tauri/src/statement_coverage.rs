//! Which months of each bank, card and wallet are backed by that account's own statement files.
//!
//! A payment booked by the other side (a wallet top-up read from the wallet's file, a card bill read from the bank's)
//! says nothing about whether this account's statement was ever added. So this looks at the imported files themselves:
//! every row a file held, duplicates included, belongs to the account the file was read for. Receipts are not
//! statements and are left out. Read-only.

use rusqlite::{params, Connection};
use serde::Serialize;
use std::collections::BTreeMap;
use thiserror::Error;

#[derive(Debug, Error)]
pub enum StatementCoverageError {
    #[error("statement coverage database operation failed")]
    Database(#[from] rusqlite::Error),
    #[error("statement coverage request is invalid")]
    InvalidRequest,
}

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct StatementMonthDto {
    pub month: String,
    pub rows: u64,
    pub last_on: String,
}

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct StatementFileDto {
    /// The day the file was added, in Japan.
    pub imported_on: String,
    /// Months with at least one row, oldest first; never empty.
    pub months: Vec<StatementMonthDto>,
}

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct AccountCoverageDto {
    pub account_id: String,
    /// The first payment in the ledger that touches the account; opening balances do not count.
    pub first_posted_on: Option<String>,
    pub files: Vec<StatementFileDto>,
}

const ACCOUNTS_SQL: &str = "
SELECT a.id,
       (SELECT MIN(t.occurred_on) FROM journal_entries je
          JOIN transactions t ON t.id = je.transaction_id
         WHERE je.account_id = a.id AND t.status = 'POSTED' AND t.transaction_type <> 'ADJUSTMENT')
  FROM accounts a
 WHERE a.household_id = ?1 AND a.is_archived = 0
   AND a.account_subtype IN ('BANK', 'WALLET', 'CREDIT_CARD')
 ORDER BY a.id";

const FILES_SQL: &str = "
SELECT sd.id, date(sd.imported_at, '+9 hours'), tc.account_id, substr(tc.occurred_on, 1, 7),
       COUNT(DISTINCT tc.id), MAX(tc.occurred_on)
  FROM source_documents sd
  JOIN import_runs ir ON ir.id = sd.import_run_id
  JOIN source_records sr ON sr.source_document_id = sd.id
  JOIN candidate_sources cs ON cs.source_record_id = sr.id
  JOIN transaction_candidates tc ON tc.id = cs.candidate_id
 WHERE sd.household_id = ?1 AND ir.status = 'POSTED' AND tc.account_id IS NOT NULL
   AND sd.media_type NOT LIKE 'image/%' AND COALESCE(ir.adapter_id, '') NOT LIKE 'receipt%'
 GROUP BY sd.id, tc.account_id, substr(tc.occurred_on, 1, 7)
 ORDER BY sd.id, tc.account_id, 4";

/// Accounts with a file or at least one payment. An account nothing ever touched is not in use.
pub fn statement_coverage(
    connection: &Connection,
    household_id: &str,
) -> Result<Vec<AccountCoverageDto>, StatementCoverageError> {
    if household_id.trim().is_empty() || household_id.len() > 128 {
        return Err(StatementCoverageError::InvalidRequest);
    }
    // One file can name a second account, such as the card that paid for a wallet purchase. It is a statement of the
    // account most of its rows belong to.
    let mut documents: BTreeMap<String, (String, BTreeMap<String, Vec<StatementMonthDto>>)> =
        BTreeMap::new();
    let mut statement = connection.prepare(FILES_SQL)?;
    let rows = statement.query_map(params![household_id], |row| {
        Ok((
            row.get::<_, String>(0)?,
            row.get::<_, String>(1)?,
            row.get::<_, String>(2)?,
            StatementMonthDto {
                month: row.get(3)?,
                rows: u64::try_from(row.get::<_, i64>(4)?).unwrap_or(0),
                last_on: row.get(5)?,
            },
        ))
    })?;
    for row in rows {
        let (document_id, imported_on, account_id, month) = row?;
        documents
            .entry(document_id)
            .or_insert_with(|| (imported_on, BTreeMap::new()))
            .1
            .entry(account_id)
            .or_default()
            .push(month);
    }
    let mut files: BTreeMap<String, Vec<StatementFileDto>> = BTreeMap::new();
    for (imported_on, accounts) in documents.into_values() {
        let main = accounts
            .into_iter()
            .max_by_key(|(_, months)| months.iter().map(|month| month.rows).sum::<u64>());
        if let Some((account_id, months)) = main {
            files.entry(account_id).or_default().push(StatementFileDto {
                imported_on,
                months,
            });
        }
    }
    let mut statement = connection.prepare(ACCOUNTS_SQL)?;
    let accounts = statement
        .query_map(params![household_id], |row| {
            Ok((row.get::<_, String>(0)?, row.get::<_, Option<String>>(1)?))
        })?
        .collect::<Result<Vec<_>, _>>()?;
    Ok(accounts
        .into_iter()
        .filter_map(|(account_id, first_posted_on)| {
            let files = files.remove(&account_id).unwrap_or_default();
            (first_posted_on.is_some() || !files.is_empty()).then_some(AccountCoverageDto {
                account_id,
                first_posted_on,
                files,
            })
        })
        .collect())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn database() -> Connection {
        let connection = Connection::open_in_memory().unwrap();
        connection
            .execute_batch(
                "CREATE TABLE accounts(id TEXT PRIMARY KEY, household_id TEXT, account_subtype TEXT, is_archived INTEGER);
                 CREATE TABLE transactions(id TEXT PRIMARY KEY, occurred_on TEXT, status TEXT, transaction_type TEXT);
                 CREATE TABLE journal_entries(transaction_id TEXT, account_id TEXT);
                 CREATE TABLE import_runs(id TEXT PRIMARY KEY, status TEXT, adapter_id TEXT);
                 CREATE TABLE source_documents(id TEXT PRIMARY KEY, household_id TEXT, import_run_id TEXT, media_type TEXT, imported_at TEXT);
                 CREATE TABLE source_records(id TEXT PRIMARY KEY, source_document_id TEXT);
                 CREATE TABLE candidate_sources(candidate_id TEXT, source_record_id TEXT);
                 CREATE TABLE transaction_candidates(id TEXT PRIMARY KEY, account_id TEXT, occurred_on TEXT);
                 INSERT INTO accounts VALUES
                   ('bank','h1','BANK',0),('card','h1','CREDIT_CARD',0),('wallet','h1','WALLET',0),
                   ('unused','h1','BANK',0),('closed','h1','BANK',1),('cash','h1','CASH',0),('foreign','h2','BANK',0);",
            )
            .unwrap();
        connection
    }

    fn file(
        c: &Connection,
        id: &str,
        household: &str,
        status: &str,
        adapter: &str,
        media: &str,
        rows: &[(&str, &str)],
    ) {
        c.execute(
            "INSERT INTO import_runs VALUES (?1, ?2, ?3)",
            params![id, status, adapter],
        )
        .unwrap();
        c.execute(
            "INSERT INTO source_documents VALUES (?1, ?2, ?1, ?3, '2026-12-01T16:00:00.000Z')",
            params![id, household, media],
        )
        .unwrap();
        for (index, (account, on)) in rows.iter().enumerate() {
            let row = format!("{id}-{index}");
            c.execute(
                "INSERT INTO source_records VALUES (?1, ?2)",
                params![row, id],
            )
            .unwrap();
            c.execute(
                "INSERT INTO candidate_sources VALUES (?1, ?1)",
                params![row],
            )
            .unwrap();
            c.execute(
                "INSERT INTO transaction_candidates VALUES (?1, ?2, ?3)",
                params![row, account, on],
            )
            .unwrap();
        }
    }

    fn posted(c: &Connection, id: &str, kind: &str, on: &str, account: &str) {
        c.execute(
            "INSERT INTO transactions VALUES (?1, ?2, 'POSTED', ?3)",
            params![id, on, kind],
        )
        .unwrap();
        c.execute(
            "INSERT INTO journal_entries VALUES (?1, ?2)",
            params![id, account],
        )
        .unwrap();
    }

    fn of<'a>(found: &'a [AccountCoverageDto], id: &str) -> Option<&'a AccountCoverageDto> {
        found.iter().find(|item| item.account_id == id)
    }

    #[test]
    fn a_file_belongs_to_the_account_most_of_its_rows_are_for() {
        let c = database();
        file(
            &c,
            "wallet-file",
            "h1",
            "POSTED",
            "paypay",
            "text/csv",
            &[
                ("wallet", "2026-10-05"),
                ("wallet", "2026-10-28"),
                ("wallet", "2026-11-30"),
                ("card", "2026-11-02"),
            ],
        );
        posted(&c, "p1", "CARD_PURCHASE", "2026-11-02", "card");
        let found = statement_coverage(&c, "h1").unwrap();
        let wallet = of(&found, "wallet").unwrap();
        assert_eq!(wallet.files.len(), 1);
        // 16:00 UTC is already the next day in Japan.
        assert_eq!(wallet.files[0].imported_on, "2026-12-02");
        assert_eq!(
            wallet.files[0].months,
            vec![
                StatementMonthDto {
                    month: "2026-10".into(),
                    rows: 2,
                    last_on: "2026-10-28".into()
                },
                StatementMonthDto {
                    month: "2026-11".into(),
                    rows: 1,
                    last_on: "2026-11-30".into()
                },
            ]
        );
        let card = of(&found, "card").unwrap();
        assert!(card.files.is_empty());
        assert_eq!(card.first_posted_on.as_deref(), Some("2026-11-02"));
    }

    #[test]
    fn leaves_out_receipts_undone_files_other_households_and_unused_accounts() {
        let c = database();
        let row = [("bank", "2026-11-02")];
        file(
            &c,
            "photo",
            "h1",
            "POSTED",
            "receipt-text-v2",
            "image/jpeg",
            &row,
        );
        file(
            &c,
            "scan",
            "h1",
            "POSTED",
            "receipt-text-v2",
            "application/pdf",
            &row,
        );
        file(&c, "undone", "h1", "ROLLED_BACK", "bank", "text/csv", &row);
        file(
            &c,
            "other",
            "h2",
            "POSTED",
            "bank",
            "text/csv",
            &[("foreign", "2026-11-02")],
        );
        posted(&c, "opening", "ADJUSTMENT", "2026-01-01", "unused");
        posted(&c, "old", "EXPENSE", "2026-01-01", "closed");
        posted(&c, "coffee", "EXPENSE", "2026-01-01", "cash");
        assert_eq!(statement_coverage(&c, "h1").unwrap(), vec![]);
        assert!(statement_coverage(&c, " ").is_err());
    }

    #[test]
    fn runs_on_the_real_schema() {
        let mut c = Connection::open_in_memory().unwrap();
        crate::persistence::migrate(&mut c).unwrap();
        assert_eq!(statement_coverage(&c, "h1").unwrap(), vec![]);
    }
}
