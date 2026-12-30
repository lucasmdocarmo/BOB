//! The second reading of a question that is no JSON for a small fault: a comma too many, or quotation marks inside a text that
//! Claude forgot to escape.
//!
//! Words in the wrong place would be worse than no question, because nobody would notice them. So a text ends only where what
//! follows goes on as a question does, and where that can be meant in two ways nothing is read.

/// What a value stands in.
#[derive(Clone, Copy, PartialEq)]
enum Within {
    Object,
    List,
}

/// How deep the lists and the objects of a question go: the points of a stage lie in the fourth.
const DEEPEST: usize = 4;
/// The fields of a question, and those of a stage or a deep dive.
const OUTER: &[&str] = &["title", "difficulty", "brief", "stages", "deep_dives"];
const INNER: &[&str] = &["question", "covers", "mistakes", "title"];

/// What may stand between two signs of JSON. Here every control sign may, as in the first reading.
fn is_gap(sign: char) -> bool {
    sign.is_whitespace() || sign.is_control()
}

fn is_gap_or_comma(sign: char) -> bool {
    is_gap(sign) || sign == ','
}

/// The question that begins with the first sign of `raw`, a brace, as the JSON that Claude meant. `None` when that is not clear.
/// What it gives need not be JSON: this looks only for its own two faults.
pub(super) fn mended(raw: &str) -> Option<String> {
    let mut out = String::new();
    let mut within = Vec::new();
    // The last sign that stands outside of a text.
    let mut last = ' ';
    let mut rest = raw;
    loop {
        let trimmed = rest.trim_start_matches(is_gap);
        if trimmed.len() < rest.len() {
            out.push(' ');
        }
        let sign = trimmed.chars().next()?;
        rest = trimmed.get(sign.len_utf8()..)?;
        match sign {
            '{' | '[' if within.len() < DEEPEST => {
                within.push(if sign == '{' { Within::Object } else { Within::List });
                out.push(sign);
            }
            '{' | '[' => return None,
            '}' | ']' => {
                within.pop()?;
                out.push(sign);
                if within.is_empty() {
                    return Some(out);
                }
            }
            ',' => {
                rest = rest.trim_start_matches(is_gap_or_comma);
                if matches!(last, '{' | '[') || rest.starts_with(['}', ']']) {
                    continue;
                }
                out.push(sign);
            }
            '"' if within.last() == Some(&Within::Object) && last != ':' => {
                let (name, after) = rest.split_once('"')?;
                rest = after;
                out.push_str(&format!("\"{name}\""));
            }
            '"' => rest = text(rest, &within, &mut out)?,
            _ => out.push(sign),
        }
        last = sign;
    }
}

/// Reads a text from behind its first quotation mark, writes it to `out` with all marks inside it escaped, and gives what
/// follows it.
///
/// In a list a comma and a mark may be the beginning of the next text, or go on with this one: `"free", "taken"`. So there the
/// marks inside a text have to come in pairs, one that opens and one that closes. Everywhere else a field or a bracket shows
/// where the text ends.
fn text<'a>(raw: &'a str, within: &[Within], out: &mut String) -> Option<&'a str> {
    let is_listed = within.last() == Some(&Within::List);
    let (mut is_open, mut is_escaped) = (false, false);
    // What a reader sees before a sign: nothing, at the beginning of the text.
    let mut before = None;
    out.push('"');
    for (at, sign) in raw.char_indices() {
        let after = raw.get(at.saturating_add(sign.len_utf8())..)?;
        if sign == '"' {
            // With a pair open, this mark closes it and the next one opens another. If the text ended here, both marks would
            // be without their partners.
            let is_between_pairs = is_listed && is_open && after.trim_start_matches(is_gap_or_comma).starts_with('"');
            if !is_escaped && !is_between_pairs && goes_on(after, within) {
                if is_listed && (is_open || before.is_none_or(char::is_whitespace)) {
                    return None;
                }
                out.push('"');
                return Some(after);
            }
            if !is_escaped {
                if is_value_after_colon(after) {
                    return None;
                }
                out.push('\\');
            }
            let opens = before.is_none_or(|before| before.is_whitespace() || "([{/-\u{2013}\u{2014}".contains(before))
                && after.chars().next().is_some_and(|next| !is_gap(next));
            if opens != is_open {
                is_open = opens;
            } else if is_listed {
                return None;
            }
        }
        out.push(if sign.is_control() { ' ' } else { sign });
        if sign == '\\' && !is_escaped {
            is_escaped = true;
            continue;
        }
        before = Some(if is_escaped && matches!(sign, 'n' | 'r' | 't') { ' ' } else { sign });
        is_escaped = false;
    }
    None
}

/// Whether `rest` goes on as it has to behind a value that has ended, in the last of `within`: with another one like it, or with
/// the end of what it stands in. Commas too many do not matter.
fn goes_on(rest: &str, within: &[Within]) -> bool {
    let Some((place, outer)) = within.split_last() else {
        // The question is over, unless its own last brace is still to come.
        return !rest.contains('}');
    };
    let next = rest.trim_start_matches(is_gap_or_comma);
    let is_next = rest.get(..rest.len().saturating_sub(next.len())).is_some_and(|gap| gap.contains(','));
    match place {
        Within::Object => {
            let fields = if outer.is_empty() { OUTER } else { INNER };
            next.strip_prefix('}').is_some_and(|rest| goes_on(rest, outer)) || (is_next && is_field(next, fields))
        }
        Within::List => {
            let is_null =
                next.strip_prefix("null").is_some_and(|rest| rest.starts_with(|sign| is_gap_or_comma(sign) || sign == ']'));
            next.strip_prefix(']').is_some_and(|rest| goes_on(rest, outer))
                || (is_next && (is_null || next.starts_with(['"', '{'])))
        }
    }
}

/// Whether the words before `rest` can be the name of a field, because a value follows. Prose has other words there:
/// `says "perhaps": about 7 GB`.
fn is_value_after_colon(rest: &str) -> bool {
    let value = rest.trim_start_matches(is_gap).strip_prefix(':').map(|rest| rest.trim_start_matches(is_gap));
    value.is_some_and(|value| value.starts_with(|sign: char| "\"[{-".contains(sign) || sign.is_ascii_digit()))
}

/// Whether one of these fields begins here.
fn is_field(text: &str, fields: &[&str]) -> bool {
    let name = text.strip_prefix('"').and_then(|text| text.split_once('"'));
    name.is_some_and(|(name, after)| fields.contains(&name) && after.trim_start_matches(is_gap).starts_with(':'))
}
