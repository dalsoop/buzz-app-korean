// Added by dalsoop for GUJO Chat; see NOTICE-KOREAN.
//! Clears a copied secret after its wait, also when GUJO Chat is gone by then.
//!
//! The wait in `clipboard.rs` ends with the app, so a sign-out (which restarts
//! it), a quit or a crash left the key on the clipboard. On macOS a second
//! process of this executable waits instead. It gets the clipboard's change
//! number and the time left, never the key, and it never reads the clipboard:
//! every write by any app moves the number, so the same number means that the
//! copy is still there.
use std::ffi::OsString;
use std::os::unix::process::CommandExt;
use std::process::{Command, Stdio};
use std::time::{Duration, Instant, SystemTime};

use objc2_app_kit::NSPasteboard;

const ARG: &str = "--clear-copied-secret";

/// The number of the copy the clipboard holds now.
pub(crate) fn current_copy() -> isize {
    NSPasteboard::generalPasteboard().changeCount()
}

/// Starts the process that clears `copy` after `seconds`. Its own process group
/// keeps it running when macOS ends the app's. If it is the one that ends early,
/// the app does the rest of the wait.
pub(crate) fn hand_over(copy: isize, seconds: u64) -> std::io::Result<()> {
    let started = Instant::now();
    let mut process = Command::new(std::env::current_exe()?)
        .arg(ARG)
        .arg(copy.to_string())
        .arg(seconds.to_string())
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .process_group(0)
        .spawn()?;
    std::thread::spawn(move || {
        if !process.wait().is_ok_and(|status| status.success()) {
            let left = Duration::from_secs(seconds).saturating_sub(started.elapsed());
            clear_after(&NSPasteboard::generalPasteboard(), copy, left);
        }
    });
    Ok(())
}

/// Whether `args` are those of `hand_over`; if so, returns once it is done.
pub(crate) fn run(mut args: impl Iterator<Item = OsString>) -> bool {
    if args.next().as_deref() != Some(ARG.as_ref()) {
        return false;
    }
    let mut number = || args.next()?.to_str()?.parse::<u32>().ok();
    if let (Some(copy), Some(seconds)) = (number(), number()) {
        clear_after(
            &NSPasteboard::generalPasteboard(),
            copy as isize,
            Duration::from_secs(seconds.into()),
        );
    }
    true
}

/// Two clocks, because one stops while the Mac sleeps and the other can be set back.
fn clear_after(board: &NSPasteboard, copy: isize, wait: Duration) {
    let (started, due) = (Instant::now(), SystemTime::now() + wait);
    while board.changeCount() == copy {
        if started.elapsed() >= wait || SystemTime::now() >= due {
            board.clearContents();
            return;
        }
        std::thread::sleep(Duration::from_millis(200));
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use objc2::rc::Retained;
    use objc2_app_kit::NSPasteboardTypeString;
    use objc2_foundation::NSString;

    /// A clipboard of the test's own, so the person's stays untouched.
    struct Board(Retained<NSPasteboard>);
    impl Board {
        fn holding(text: &str) -> Self {
            let board = Self(NSPasteboard::pasteboardWithUniqueName());
            board.copy(text);
            board
        }
        fn copy(&self, text: &str) {
            self.0.clearContents();
            assert!(self
                .0
                .setString_forType(&NSString::from_str(text), unsafe { NSPasteboardTypeString }));
        }
        fn text(&self) -> Option<String> {
            self.0
                .stringForType(unsafe { NSPasteboardTypeString })
                .map(|text| text.to_string())
        }
    }
    impl Drop for Board {
        fn drop(&mut self) {
            // SAFETY: takes no arguments and returns nothing.
            unsafe { objc2::msg_send![&*self.0, releaseGlobally] }
        }
    }

    #[test]
    fn a_copied_key_stays_for_its_wait_and_is_gone_after_it() {
        let board = Board::holding("nsec1key");
        let started = Instant::now();
        clear_after(&board.0, board.0.changeCount(), Duration::from_secs(1));
        assert!(started.elapsed() >= Duration::from_secs(1));
        assert_eq!(board.text(), None);
    }

    #[test]
    fn whatever_was_copied_after_the_key_stays() {
        let board = Board::holding("nsec1key");
        let key = board.0.changeCount();
        board.copy("a shopping list");
        clear_after(&board.0, key, Duration::ZERO);
        assert_eq!(board.text().as_deref(), Some("a shopping list"));
    }

    #[test]
    fn copying_the_key_again_restarts_the_wait() {
        let board = Board::holding("nsec1key");
        let first = board.0.changeCount();
        board.copy("nsec1key");
        clear_after(&board.0, first, Duration::ZERO);
        assert_eq!(board.text().as_deref(), Some("nsec1key"));
    }

    /// An older number than any copy this Mac holds, so nothing is cleared.
    #[test]
    fn the_app_ends_after_it_was_started_to_clear() {
        assert!(run([ARG.into(), "0".into(), "0".into()].into_iter()));
    }

    #[test]
    fn an_ordinary_start_is_no_request_to_clear() {
        assert!(!run(std::iter::empty()));
        assert!(!run(["gujo-chat://channel/general".into()].into_iter()));
    }
}
