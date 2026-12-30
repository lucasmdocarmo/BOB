//! The connection to Claude: how it stands, a test of it, and the two pages about it.

use bob_core::{Result, now};
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager};

use super::{apart, open_in_browser};
use crate::asking::{Asking, ClaudeStatus, Tested};
use crate::library::Library;

/// The pages that BOB opens. The window names one of them, never an address.
#[derive(Debug, Clone, Copy, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ClaudePage {
    /// How to get Claude Code.
    Install,
    /// Where usage credits are turned off.
    Usage,
}

impl ClaudePage {
    const fn address(self) -> &'static str {
        match self {
            Self::Install => "https://claude.com/claude-code",
            Self::Usage => "https://claude.ai/settings/usage",
        }
    }
}

/// One of the pages.
#[derive(Debug, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct OneClaudePage {
    pub page: ClaudePage,
}

#[tauri::command]
pub async fn claude_status(app: AppHandle) -> Result<ClaudeStatus> {
    apart(app, |app| app.state::<Asking>().status(&app.state::<Library>(), now())).await
}

#[tauri::command]
pub async fn retry_claude(app: AppHandle) -> Result<ClaudeStatus> {
    apart(app, |app| app.state::<Asking>().retry(&app.state::<Library>(), now())).await
}

#[tauri::command]
pub async fn test_claude(app: AppHandle) -> Result<Tested> {
    apart(app, |app| app.state::<Asking>().test(&app.state::<Library>(), now())).await
}

#[tauri::command(async)]
pub fn open_claude_page(ask: OneClaudePage) -> Result<()> {
    open_in_browser(ask.page.address(), "this page")
}

#[cfg(test)]
mod tests {
    use serde_json::{from_value, json};

    use super::*;

    #[test]
    fn only_two_pages_can_be_opened_and_only_by_name() {
        let address = |ask| from_value::<OneClaudePage>(ask).map(|ask| ask.page.address()).ok();
        assert_eq!(address(json!({ "page": "install" })), Some("https://claude.com/claude-code"));
        assert_eq!(address(json!({ "page": "usage" })), Some("https://claude.ai/settings/usage"));
        for other in ["https://example.com", "Install", "", "--help"] {
            assert_eq!(address(json!({ "page": other })), None, "{other:?}");
        }
    }
}
