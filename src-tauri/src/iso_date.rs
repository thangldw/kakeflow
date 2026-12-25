//! Calendar dates as `YYYY-MM-DD` text, months as `YYYY-MM`, and days counted from 1970-01-01.

pub(crate) fn is_iso_date(value: &str) -> bool {
    let bytes = value.as_bytes();
    if bytes.len() != 10 || bytes[4] != b'-' || bytes[7] != b'-' {
        return false;
    }
    let (Ok(year), Ok(month), Ok(day)) = (
        value[..4].parse::<u16>(),
        value[5..7].parse::<u32>(),
        value[8..].parse::<u32>(),
    ) else {
        return false;
    };
    (1..=12).contains(&month) && (1..=days_in_month(i32::from(year), month)).contains(&day)
}

pub(crate) fn is_iso_month(month: &str) -> bool {
    let bytes = month.as_bytes();
    bytes.len() == 7
        && bytes[4] == b'-'
        && bytes[..4].iter().all(u8::is_ascii_digit)
        && matches!(
            &month[5..],
            "01" | "02" | "03" | "04" | "05" | "06" | "07" | "08" | "09" | "10" | "11" | "12"
        )
}

pub(crate) fn parse_iso_day(value: &str) -> Option<i64> {
    let bytes = value.as_bytes();
    if bytes.len() != 10 || bytes[4] != b'-' || bytes[7] != b'-' {
        return None;
    }
    let year = value[..4].parse::<i32>().ok()?;
    let month = value[5..7].parse::<u32>().ok()?;
    let day = value[8..].parse::<u32>().ok()?;
    if !(1..=12).contains(&month) || day == 0 || day > days_in_month(year, month) {
        return None;
    }
    Some(days_from_civil(year, month, day))
}

pub(crate) fn format_iso_day(day: i64) -> String {
    let (year, month, day) = civil_from_days(day);
    format!("{year:04}-{month:02}-{day:02}")
}

pub(crate) fn shift_month(value: &str, offset: i64) -> Result<String, String> {
    let invalid = || "Invalid month".to_owned();
    if value.len() != 7 || value.as_bytes()[4] != b'-' {
        return Err(invalid());
    }
    let year = value[..4].parse::<i64>().map_err(|_| invalid())?;
    let month = value[5..].parse::<i64>().map_err(|_| invalid())?;
    if !(1..=12).contains(&month) {
        return Err(invalid());
    }
    let index = (year * 12 + month - 1).saturating_add(offset);
    Ok(format!(
        "{:04}-{:02}",
        index.div_euclid(12),
        index.rem_euclid(12) + 1
    ))
}

pub(crate) fn end_of_month(month: &str) -> Result<String, String> {
    let next = shift_month(month, 1)?;
    let day = parse_iso_day(&format!("{next}-01")).ok_or_else(|| "Invalid month".to_owned())?;
    Ok(format_iso_day(day - 1))
}

pub(crate) fn days_in_month(year: i32, month: u32) -> u32 {
    match month {
        4 | 6 | 9 | 11 => 30,
        2 if year % 400 == 0 || (year % 4 == 0 && year % 100 != 0) => 29,
        2 => 28,
        _ => 31,
    }
}

// Howard Hinnant's civil-calendar conversion, shifted to Unix epoch days.
fn days_from_civil(year: i32, month: u32, day: u32) -> i64 {
    let year = year - i32::from(month <= 2);
    let era = (year as i64).div_euclid(400);
    let yoe = year as i64 - era * 400;
    let adjusted_month = month as i64 + if month > 2 { -3 } else { 9 };
    let doy = (153 * adjusted_month + 2) / 5 + day as i64 - 1;
    let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
    era * 146_097 + doe - 719_468
}

pub(crate) fn civil_from_days(day: i64) -> (i32, u32, u32) {
    let shifted = day + 719_468;
    let era = shifted.div_euclid(146_097);
    let doe = shifted - era * 146_097;
    let yoe = (doe - doe / 1_460 + doe / 36_524 - doe / 146_096) / 365;
    let mut year = (yoe + era * 400) as i32;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let day = (doy - (153 * mp + 2) / 5 + 1) as u32;
    let month = (mp + if mp < 10 { 3 } else { -9 }) as u32;
    year += i32::from(month <= 2);
    (year, month, day)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_day_of_four_centuries_survives_the_round_trip() {
        let first = parse_iso_day("1900-01-01").unwrap();
        let last = parse_iso_day("2299-12-31").unwrap();
        assert_eq!(last - first + 1, 146_097);
        assert_eq!(parse_iso_day("1970-01-01"), Some(0));
        for day in first..=last {
            let text = format_iso_day(day);
            assert_eq!(parse_iso_day(&text), Some(day));
            assert!(is_iso_date(&text));
        }
    }

    #[test]
    fn dates_that_do_not_exist_are_refused() {
        for value in [
            "",
            "2026-02-29",
            "2100-02-29",
            "2026-04-31",
            "2026-13-01",
            "2026-00-10",
            "2026-01-00",
            "2026/01/01",
            "2026-1-1",
            "2026-01-01T",
            "あああ-",
            "年20-01-01",
        ] {
            assert!(!is_iso_date(value), "{value}");
            assert_eq!(parse_iso_day(value), None, "{value}");
        }
    }

    #[test]
    fn months_shift_across_years_and_end_on_their_last_day() {
        assert_eq!(shift_month("2026-01", -1).unwrap(), "2025-12");
        assert_eq!(shift_month("2026-11", 14).unwrap(), "2028-01");
        assert_eq!(end_of_month("2024-02").unwrap(), "2024-02-29");
        assert_eq!(end_of_month("2026-12").unwrap(), "2026-12-31");
        for value in ["", "2026-13", "2026-00", "2026/01", "ああ-"] {
            assert!(shift_month(value, 1).is_err(), "{value}");
            assert!(!is_iso_month(value), "{value}");
        }
        assert!(is_iso_month("2026-12"));
    }
}
