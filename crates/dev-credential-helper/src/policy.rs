// Modified by dalsoop for GUJO Chat; see NOTICE-KOREAN.
//! What the helper may be asked for. Everything here is pure, so it is tested
//! on every platform; the macOS adapter only runs requests this module accepts.

/// Bumped when the request format or the set of served items changes.
/// `just desktop me` installs one helper per protocol, so checkouts on
/// different protocols each keep a helper that understands them.
pub const PROTOCOL: u32 = 7;

/// Largest value read or written, in either direction.
#[cfg_attr(not(target_os = "macos"), allow(dead_code))]
pub const LIMIT: usize = 2 * 1024 * 1024;

#[cfg_attr(not(target_os = "macos"), allow(dead_code))]
pub const ABSENT: i32 = 10;
pub const DENIED: i32 = 11;
#[cfg_attr(not(target_os = "macos"), allow(dead_code))]
pub const CORRUPT: i32 = 12;
#[cfg_attr(not(target_os = "macos"), allow(dead_code))]
pub const OCCUPIED: i32 = 13;
pub const UNAVAILABLE: i32 = 1;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Operation {
    Read,
    Add,
    Replace,
    Delete,
}

impl Operation {
    fn parse(text: &str) -> Option<Self> {
        Some(match text {
            "read" => Self::Read,
            "add" => Self::Add,
            "replace" => Self::Replace,
            "delete" => Self::Delete,
            _ => return None,
        })
    }
    /// Whether the app sends a value for this operation.
    #[cfg_attr(not(target_os = "macos"), allow(dead_code))]
    pub fn takes_value(self) -> bool {
        matches!(self, Self::Add | Self::Replace)
    }
}

#[derive(Debug, PartialEq, Eq)]
pub struct Request {
    /// Whether a Keychain dialog may be shown for an item not yet approved.
    pub authorize: bool,
    pub operation: Operation,
    pub service: String,
    pub account: String,
}

#[derive(Debug, PartialEq, Eq)]
pub enum Command {
    Version,
    Item(Request),
}

/// `--version`, or `[--authorize] --item <operation> <service> <account>`.
/// A request for an item outside [`allowed`] is refused here, before any
/// peer check or Keychain call.
pub fn parse(args: &[String]) -> Result<Command, i32> {
    match args {
        [flag] if flag == "--version" => return Ok(Command::Version),
        _ => {}
    }
    let (authorize, rest) = match args.split_first() {
        Some((flag, rest)) if flag == "--authorize" => (true, rest),
        _ => (false, args),
    };
    let [mode, operation, service, account] = rest else {
        return Err(UNAVAILABLE);
    };
    if mode != "--item" {
        return Err(UNAVAILABLE);
    }
    let operation = Operation::parse(operation).ok_or(UNAVAILABLE)?;
    if !allowed(operation, service, account) {
        return Err(DENIED);
    }
    Ok(Command::Item(Request {
        authorize,
        operation,
        service: service.clone(),
        account: account.clone(),
    }))
}

fn hex64(account: &str) -> bool {
    account.len() == 64
        && account
            .bytes()
            .all(|byte| byte.is_ascii_digit() || (b'a'..=b'f').contains(&byte))
}

/// An MCP slot id: 16 upper-case hex digits.
fn mcp_slot(slot: &str) -> bool {
    slot.len() == 16
        && slot
            .bytes()
            .all(|byte| byte.is_ascii_digit() || (b'A'..=b'F').contains(&byte))
}

/// Accounts the app derives itself: ASCII letters, digits and `.-_:`, bounded.
fn plain(account: &str, prefix: &str) -> bool {
    account.len() > prefix.len()
        && account.len() <= 256
        && account.starts_with(prefix)
        && account[prefix.len()..]
            .bytes()
            .all(|byte| byte.is_ascii_alphanumeric() || b".-_:".contains(&byte))
}

/// The exact debug-build items `just desktop me` reads and writes, and the
/// release human key and sign-ins, which it may only read.
pub fn allowed(operation: Operation, service: &str, account: &str) -> bool {
    use Operation::*;
    match service {
        // The release build's key, for `me`: read only, never copied or changed.
        "net.ranode.gujo-chat.identity" | "net.ranode.gujo-chat.legacy.identity" => {
            operation == Read && account == "human"
        }
        // The debug build's own key is create-only; paired-tool records beside it are mutable.
        "net.ranode.gujo-chat.identity.debug" | "net.ranode.gujo-chat.legacy.identity.debug" => {
            if account == "human" {
                operation != Replace
            } else {
                plain(account, "credential-pairings.v1.")
            }
        }
        "net.ranode.gujo-chat.agents" | "net.ranode.gujo-chat.legacy.agents" => {
            account == "agent-bundle-v1" || plain(account, "agent:")
        }
        // The release build's sign-ins, for `me`: read only, like its key.
        "net.ranode.gujo-chat.federated-session" => operation == Read && hex64(account),
        "net.ranode.gujo-chat.federated-session.debug" => hex64(account),
        // `me`'s own sign-ins, apart from plain debug builds'.
        "net.ranode.gujo-chat.federated-session.debug-me" => hex64(account),
        "net.ranode.gujo-chat.claude-api-key.debug" => account == "anthropic",
        // The device-wide environment variables for every local agent.
        "net.ranode.gujo-chat.agent-env.debug" => account == "default",
        // Each local agent's own environment variables, by its pubkey, and its
        // owning plugin tag, by `owner:<pubkey>`.
        "net.ranode.gujo-chat.agent-env.agent.debug" => {
            hex64(account) || account.strip_prefix("owner:").is_some_and(hex64)
        }
        // Each local agent's MCP slot index, by its pubkey, and each slot's
        // values, by `<pubkey>:<slot>`.
        "net.ranode.gujo-chat.agent-env.mcp.debug" => match account.split_once(':') {
            None => hex64(account),
            Some((pubkey, slot)) => hex64(pubkey) && mcp_slot(slot),
        },
        "net.ranode.gujo-chat.external-app-pairing.v1" => hex64(account),
        _ => false,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn args(text: &str) -> Vec<String> {
        text.split(' ').map(String::from).collect()
    }

    #[test]
    fn parses_version_and_items() {
        assert_eq!(parse(&args("--version")), Ok(Command::Version));
        assert_eq!(
            parse(&args(
                "--authorize --item read net.ranode.gujo-chat.identity human"
            )),
            Ok(Command::Item(Request {
                authorize: true,
                operation: Operation::Read,
                service: "net.ranode.gujo-chat.identity".into(),
                account: "human".into(),
            }))
        );
        assert!(matches!(
            parse(&args(
                "--item add net.ranode.gujo-chat.identity.debug human"
            )),
            Ok(Command::Item(Request {
                authorize: false,
                operation: Operation::Add,
                ..
            }))
        ));
    }

    #[test]
    fn rejects_malformed_requests() {
        for bad in [
            "",
            "--item",
            "--item read net.ranode.gujo-chat.identity",
            "--item read net.ranode.gujo-chat.identity human extra",
            "--agent-store read net.ranode.gujo-chat.agents agent-bundle-v1",
            "--session-store read net.ranode.gujo-chat.federated-session.debug x",
            "--item copy net.ranode.gujo-chat.identity human",
            "--authorize --authorize --item read net.ranode.gujo-chat.identity human",
            "--item read net.ranode.gujo-chat.identity human --authorize",
        ] {
            assert_eq!(parse(&args(bad)), Err(UNAVAILABLE), "{bad}");
        }
    }

    #[test]
    fn serves_only_the_listed_items() {
        use Operation::*;
        let hex = "0123456789abcdef".repeat(4);
        let owner = format!("owner:{hex}");
        let mcp_slot = format!("{hex}:0123456789ABCDEF");
        for (operation, service, account) in [
            (Read, "net.ranode.gujo-chat.identity", "human"),
            (Read, "net.ranode.gujo-chat.legacy.identity", "human"),
            (Read, "net.ranode.gujo-chat.identity.debug", "human"),
            (Add, "net.ranode.gujo-chat.identity.debug", "human"),
            (Delete, "net.ranode.gujo-chat.identity.debug", "human"),
            (Read, "net.ranode.gujo-chat.legacy.identity.debug", "human"),
            (
                Replace,
                "net.ranode.gujo-chat.identity.debug",
                "credential-pairings.v1.main-1",
            ),
            (Replace, "net.ranode.gujo-chat.agents", "agent-bundle-v1"),
            (Read, "net.ranode.gujo-chat.legacy.agents", "agent:abc-def"),
            (
                Replace,
                "net.ranode.gujo-chat.federated-session.debug",
                hex.as_str(),
            ),
            (
                Delete,
                "net.ranode.gujo-chat.federated-session.debug",
                hex.as_str(),
            ),
            (
                Replace,
                "net.ranode.gujo-chat.federated-session.debug-me",
                hex.as_str(),
            ),
            (
                Read,
                "net.ranode.gujo-chat.federated-session",
                hex.as_str(),
            ),
            (
                Replace,
                "net.ranode.gujo-chat.claude-api-key.debug",
                "anthropic",
            ),
            (Replace, "net.ranode.gujo-chat.agent-env.debug", "default"),
            (Read, "net.ranode.gujo-chat.agent-env.debug", "default"),
            (
                Replace,
                "net.ranode.gujo-chat.agent-env.agent.debug",
                hex.as_str(),
            ),
            (
                Read,
                "net.ranode.gujo-chat.agent-env.agent.debug",
                hex.as_str(),
            ),
            (
                Delete,
                "net.ranode.gujo-chat.agent-env.agent.debug",
                hex.as_str(),
            ),
            (
                Replace,
            (
                Replace,
                "net.ranode.gujo-chat.agent-env.agent.debug",
                owner.as_str(),
            ),
            (
                Read,
                "net.ranode.gujo-chat.agent-env.agent.debug",
                owner.as_str(),
            ),
            (
                Delete,
                "net.ranode.gujo-chat.agent-env.agent.debug",
                owner.as_str(),
            ),
            (
                Replace,
                "net.ranode.gujo-chat.agent-env.mcp.debug",
                hex.as_str(),
            ),
            (Read, "net.ranode.gujo-chat.agent-env.mcp.debug", &mcp_slot),
            (
                Delete,
                "net.ranode.gujo-chat.agent-env.mcp.debug",
                &mcp_slot,
            ),
            (
                Replace,
                "net.ranode.gujo-chat.external-app-pairing.v1",
                hex.as_str(),
            ),
        ] {
            assert!(
                allowed(operation, service, account),
                "{operation:?} {service} {account}"
            );
        }
        let upper = "0123456789ABCDEF".repeat(4);
        for (operation, service, account) in [
            // The release key is never written, copied over or deleted.
            (Add, "net.ranode.gujo-chat.identity", "human"),
            (Replace, "net.ranode.gujo-chat.identity", "human"),
            (Delete, "net.ranode.gujo-chat.identity", "human"),
            (Delete, "net.ranode.gujo-chat.legacy.identity", "human"),
            (
                Read,
                "net.ranode.gujo-chat.identity",
                "credential-pairings.v1.main",
            ),
            // The debug key is create-only.
            (Replace, "net.ranode.gujo-chat.identity.debug", "human"),
            (Read, "net.ranode.gujo-chat.identity.debug", "other"),
            (
                Read,
                "net.ranode.gujo-chat.identity.debug",
                "credential-pairings.v1.",
            ),
            (
                Read,
                "net.ranode.gujo-chat.identity.debug",
                "credential-pairings.v1.a/b",
            ),
            (Read, "net.ranode.gujo-chat.agents", "secrets"),
            (Read, "net.ranode.gujo-chat.agents", "agent:"),
            // Release-build sessions and keys belong to the release app.
            (Read, "net.ranode.gujo-chat.federated-session", hex.as_str()),
            (
            (
                Replace,
                "net.ranode.gujo-chat.federated-session",
                hex.as_str(),
            ),
            (
                Delete,
                "net.ranode.gujo-chat.federated-session",
                hex.as_str(),
            ),
            (
                Read,
                "net.ranode.gujo-chat.federated-session",
                upper.as_str(),
            ),
            (
                Read,
                "net.ranode.gujo-chat.federated-session.debug",
                upper.as_str(),
            ),
            (
                Read,
                "net.ranode.gujo-chat.federated-session.debug",
                "human",
            ),
            (
                Read,
                "net.ranode.gujo-chat.federated-session.debug-me",
                "human",
            ),
            (Read, "net.ranode.gujo-chat.claude-api-key", "anthropic"),
            (Read, "net.ranode.gujo-chat.agent-env.agent", hex.as_str()),
            (Read, "net.ranode.gujo-chat.agent-env", "default"),
            (Read, "net.ranode.gujo-chat.agent-env.debug", "other"),
            (
                Read,
                "net.ranode.gujo-chat.agent-env.agent.debug",
                upper.as_str(),
            ),
            (
                Read,
                "net.ranode.gujo-chat.agent-env.agent.debug",
                &format!("owner:{upper}"),
            ),
            (
                Read,
                "net.ranode.gujo-chat.claude-api-key.debug",
                "openai",
            ),
            // MCP values: the release list, or accounts that are not an
            // agent's index or one of its slots.
            (Read, "net.ranode.gujo-chat.agent-env.mcp", hex.as_str()),
            (
                Read,
                "net.ranode.gujo-chat.agent-env.mcp.debug",
                upper.as_str(),
            ),
            (
                Read,
                "net.ranode.gujo-chat.agent-env.mcp.debug",
                &format!("{hex}:0123456789abcdef"),
            ),
            (
                Read,
                "net.ranode.gujo-chat.agent-env.mcp.debug",
                &format!("{hex}:0123"),
            ),
            (
                Read,
                "net.ranode.gujo-chat.agent-env.mcp.debug",
                &format!("{hex}:0123456789ABCDEF:x"),
            ),
            (
                Read,
                "net.ranode.gujo-chat.agent-env.mcp.debug",
                &format!("mcp:{hex}"),
            ),
            (Read, "net.ranode.gujo-chat.agent-env.mcp.debug", ""),
            // Old Buzz and anything else.
            (Read, "net.ranode.gujo-chat.legacy-desktop", "secrets"),
            (Read, "app.buzz.onedotzero", "identity"),
            (Read, "", ""),
        ] {
            assert!(
                !allowed(operation, service, account),
                "{operation:?} {service} {account}"
            );
        }
        assert_eq!(
            parse(&args("--item read buzz-desktop secrets")),
            Err(DENIED)
        );
    }
}
