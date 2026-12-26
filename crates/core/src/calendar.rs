use std::borrow::Cow;
use time::{format_description::well_known::Rfc3339, Date, Month, OffsetDateTime, UtcDateTime};

/// Parse the date spellings accepted by earlier releases. Keep input spelling
/// in records and use the parsed date only for validation, comparison and math.
pub(crate) fn parse_date(text: &str) -> Option<Date> {
    let text = text.trim_start();
    let signed = text.starts_with(['+', '-']);
    let year_start = usize::from(signed);
    let year_end = year_start + text[year_start..].find('-')?;
    let year = &text[..year_end];
    let (month, day) = text[year_end + 1..].split_once('-')?;
    let month = month.trim_start();
    let day = day.trim_start();

    if (!signed && year.len() > 4)
        || month.len() > 2
        || day.len() > 2
        || ![&year[year_start..], month, day]
            .into_iter()
            .all(|part| part.bytes().all(|byte| byte.is_ascii_digit()))
    {
        return None;
    }
    let year: i32 = year.parse().ok()?;
    // Preserve the supported range of existing dossier dates.
    if !(-262_143..=262_142).contains(&year) {
        return None;
    }
    Date::from_calendar_date(
        year,
        Month::try_from(month.parse::<u8>().ok()?).ok()?,
        day.parse().ok()?,
    )
    .ok()
}

/// Keep generated timestamps in UTC with the established 0/3/6/9-digit precision.
pub(crate) fn format_utc(timestamp: UtcDateTime) -> String {
    let mut text = format!(
        "{}T{:02}:{:02}:{:02}",
        timestamp.date(),
        timestamp.hour(),
        timestamp.minute(),
        timestamp.second()
    );
    let nanos = timestamp.nanosecond();
    if nanos != 0 {
        use std::fmt::Write;
        let (fraction, width) = match (nanos % 1_000_000, nanos % 1_000) {
            (0, _) => (nanos / 1_000_000, 3),
            (_, 0) => (nanos / 1_000, 6),
            _ => (nanos, 9),
        };
        write!(text, ".{fraction:0width$}").expect("writing to a String cannot fail");
    }
    text.push_str("+00:00");
    text
}

pub(crate) fn review_time_key(text: &str) -> Option<Vec<u8>> {
    if !matches!(text.as_bytes().get(10), Some(b'T' | b't' | b' ')) {
        return None;
    }

    // The old parser accepted the Unicode minus in offsets and assigned leap
    // seconds their own fractional range after second 59. Keep both behaviors.
    let leap_second = text.get(17..19) == Some("60");
    let offset_minus = text.rfind('−').filter(|&index| index >= 19);
    let mut canonical = Cow::Borrowed(text);
    if let Some(index) = offset_minus {
        canonical
            .to_mut()
            .replace_range(index..index + '−'.len_utf8(), "-");
    }
    if leap_second {
        canonical.to_mut().replace_range(17..19, "59");
    }
    let timestamp = OffsetDateTime::parse(&canonical, &Rfc3339).ok()?;
    let nanos = timestamp.nanosecond() + u32::from(leap_second) * 1_000_000_000;
    // SQLite compares BLOBs bytewise. Bias signed Unix seconds before encoding.
    let seconds = timestamp.unix_timestamp() as u64 ^ (1 << 63);
    let mut key = Vec::with_capacity(12);
    key.extend_from_slice(&seconds.to_be_bytes());
    key.extend_from_slice(&nanos.to_be_bytes());
    Some(key)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn dossier_dates_keep_the_previous_validation_range() {
        for (input, expected) in [
            ("2000-2-29", "2000-02-29"),
            ("\u{2002}+2000- 2-\t29", "2000-02-29"),
            ("-0001-1-1", "-0001-01-01"),
            ("+10000-1-1", "+10000-01-01"),
            ("-262143-01-01", "-262143-01-01"),
            ("+262142-12-31", "+262142-12-31"),
        ] {
            assert_eq!(parse_date(input).unwrap().to_string(), expected, "{input}");
        }
        for input in [
            "1900-02-29",
            "2025-02-30",
            "2025-01-01 ",
            "2025- 001-01",
            "10000-01-01",
            "-262144-01-01",
            "+262143-01-01",
        ] {
            assert!(parse_date(input).is_none(), "{input}");
        }
    }

    #[test]
    fn generated_timestamp_precision_and_offset_are_stable() {
        for (nanos, time) in [
            (0, "00:00:00"),
            (100_000_000, "00:00:00.100"),
            (123_010_000, "00:00:00.123010"),
            (123_456_780, "00:00:00.123456780"),
            (-1, "23:59:59.999999999"),
        ] {
            let date = if nanos < 0 {
                "1969-12-31"
            } else {
                "1970-01-01"
            };
            let timestamp = UtcDateTime::from_unix_timestamp_nanos(nanos).unwrap();
            assert_eq!(format_utc(timestamp), format!("{date}T{time}+00:00"));
        }
    }
}
