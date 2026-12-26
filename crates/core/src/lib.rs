pub mod api;
mod calendar;
pub mod guide;
pub mod model;
mod operations;
mod recovery;
mod research;
mod store;
pub use model::*;
pub use store::*;
pub type Result<T> = std::result::Result<T, Error>;
#[derive(Debug, thiserror::Error)]
pub enum Error {
    #[error("validation: {0}")]
    Invalid(String),
    #[error("conflict: expected revision no longer current")]
    Conflict,
    #[error("not found")]
    NotFound,
    #[error("forbidden")]
    Forbidden,
    #[error("maintenance busy: close other Digidex processes")]
    Busy,
    #[error("database: {0}")]
    Sql(#[from] rusqlite::Error),
    #[error("io: {0}")]
    Io(#[from] std::io::Error),
    #[error("json: {0}")]
    Json(#[from] serde_json::Error),
}
impl Error {
    pub fn code(&self) -> &str {
        match self {
            Self::Invalid(_) | Self::Json(_) => "validation",
            Self::Conflict => "conflict",
            Self::NotFound => "not_found",
            Self::Forbidden => "forbidden",
            Self::Busy => "busy",
            _ => "internal",
        }
    }
}
pub fn now() -> String {
    calendar::format_utc(time::UtcDateTime::now())
}
pub fn default_profile() -> std::path::PathBuf {
    std::env::var_os("DIGIDEX_PROFILE")
        .map(Into::into)
        .unwrap_or_else(|| {
            std::path::PathBuf::from(std::env::var_os("HOME").expect("HOME required"))
                .join("Library/Application Support/Digidex/data")
        })
}
