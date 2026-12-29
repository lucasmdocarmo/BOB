//! Every way the library can fail, as sentences the learner can read.

use serde::{Serialize, Serializer};

/// What the functions of this crate return.
pub type Result<T> = std::result::Result<T, Error>;

/// A failure, worded for the learner: the screens show the sentence as it is.
#[derive(Debug, thiserror::Error)]
pub enum Error {
    /// SQLite could not do it, for example because the file is locked, the disk is full, or the file is
    /// no database.
    #[error("BOB could not read or write its library: {0}")]
    Db(rusqlite::Error),
    /// The folder of the library could not be made or used.
    #[error("BOB could not use its folder: {0}")]
    Io(std::io::Error),
    /// The thing asked for, named in the sentence, is not in the library.
    #[error("That {0} is no longer there.")]
    NotFound(&'static str),
    /// What was given cannot be taken, for example a name that is too long or a file that is no library.
    /// The sentence says why.
    #[error("{0}")]
    Invalid(String),
    /// The tables are of a version that this BOB does not know.
    #[error("This library was made by a newer BOB. Update BOB to open it.")]
    NewerLibrary,
    /// The library could not be opened, and the sentence says why. Nothing in this crate returns it:
    /// it is for the caller that keeps a library it could not open.
    #[error("{0}")]
    Closed(String),
    /// Claude gave no answer, and the sentence says why.
    #[error("{0}")]
    Claude(String),
    /// The plan no longer covered the answer, and usage credits, which cost money, were paying for it.
    #[error(
        "Usage credits were paying for this answer, so BOB stopped it at once. Turn them off on Claude's usage page, then \
         press Try again in Settings."
    )]
    Credits,
    /// Claude Code found an API key or another account that is billed, and used it in place of the plan.
    #[error(
        "An API key was paying for this answer, not your Claude plan, so BOB stopped it at once. Open Settings to see what \
         to do."
    )]
    Key,
    /// Claude Code did not say in a way that BOB knows who pays, so it may not have been the plan.
    #[error(
        "BOB could not see who paid for this answer, so BOB stopped it. Claude Code may have changed with an update. Open \
         Settings to see what to do."
    )]
    Unseen,
}

// The two conversions are written out, not derived with `#[from]`: that would also give the cause
// as `source()`, and the sentence holds it already, so a report that walks the chain would show it twice.
impl From<rusqlite::Error> for Error {
    fn from(cause: rusqlite::Error) -> Self {
        Self::Db(cause)
    }
}

impl From<std::io::Error> for Error {
    fn from(cause: std::io::Error) -> Self {
        Self::Io(cause)
    }
}

/// The screens get the sentence alone, a plain string, so they need not know the variants to show it.
impl Serialize for Error {
    fn serialize<S: Serializer>(&self, serializer: S) -> std::result::Result<S::Ok, S::Error> {
        serializer.collect_str(self)
    }
}

#[cfg(test)]
mod tests {
    use serde_json::{Value, json, to_value};

    use super::*;

    #[test]
    fn the_screens_get_each_failure_as_its_sentence() {
        assert_eq!(to_value(Error::NotFound("board")).unwrap(), json!("That board is no longer there."));
        assert_eq!(to_value(Error::NewerLibrary).unwrap(), json!("This library was made by a newer BOB. Update BOB to open it."));
        assert_eq!(to_value(Error::Invalid("A board needs a name.".into())).unwrap(), json!("A board needs a name."));
        assert_eq!(to_value(Error::Closed("The disk is full.".into())).unwrap(), json!("The disk is full."));
        assert_eq!(to_value(Error::Claude("Claude said nothing.".into())).unwrap(), json!("Claude said nothing."));
        assert_eq!(
            to_value(Error::Credits).unwrap(),
            json!(
                "Usage credits were paying for this answer, so BOB stopped it at once. Turn them off on Claude's usage page, \
                 then press Try again in Settings."
            )
        );
        assert_eq!(
            to_value(Error::Key).unwrap(),
            json!(
                "An API key was paying for this answer, not your Claude plan, so BOB stopped it at once. Open Settings to \
                 see what to do."
            )
        );
        assert_eq!(
            to_value(Error::Unseen).unwrap(),
            json!(
                "BOB could not see who paid for this answer, so BOB stopped it. Claude Code may have changed with an update. \
                 Open Settings to see what to do."
            )
        );
        assert_eq!(
            to_value(Error::Io(std::io::Error::other("no such folder"))).unwrap(),
            json!("BOB could not use its folder: no such folder")
        );
        let Value::String(sentence) = to_value(Error::Db(rusqlite::Error::InvalidQuery)).unwrap() else {
            panic!("a failure of SQLite is no plain string");
        };
        assert!(sentence.starts_with("BOB could not read or write its library: "), "{sentence}");
    }
}
