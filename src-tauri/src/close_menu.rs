// Modified by dalsoop for GUJO Chat; see NOTICE-KOREAN.
//! Cmd+W closes the active tab, or the window when no tab handles the request.
//! Cmd+Shift+W only clears the current channel's tabs.
//! The red button still closes the window directly.
//! Edit → Paste and Match Style (Cmd+Shift+V) pastes the clipboard as plain text.
//! Buzz → Settings… (Cmd+,) runs the app's Open Settings shortcut.
//! Buzz → Check for Updates… opens Settings → Software updates and checks.
//! Ctrl+Tab bypasses macOS menu highlighting latency. Menu commands and the
//! native key handler both work while a raw guest webview owns keyboard focus.
use std::{cell::RefCell, ptr::NonNull};

use block2::RcBlock;
use objc2::{rc::Retained, runtime::AnyObject, sel, MainThreadMarker};
use objc2_app_kit::{NSApplication, NSEvent, NSEventMask, NSEventModifierFlags};
use tauri::{
    menu::{
        AboutMetadata, Menu, MenuItem, PredefinedMenuItem, Submenu, HELP_SUBMENU_ID,
        WINDOW_SUBMENU_ID,
    },
    AppHandle, Manager, Runtime,
};

const CLOSE: &str = "buzz-close";
const CLOSE_ALL: &str = "buzz-close-all";
const NEXT: &str = "buzz-next-tab";
const PREVIOUS: &str = "buzz-previous-tab";
const PASTE_PLAIN: &str = "buzz-paste-plain";
const SETTINGS: &str = "buzz-settings";
const CHECK_UPDATES: &str = "buzz-check-for-updates";
// The focused composer marks the paste that follows as raw, whether or not a
// key fired. A focused guest browser takes the paste itself.
const PASTE_PLAIN_REQUEST: &str = "if (browserSessionId === null) document.activeElement?.dispatchEvent(new Event(\"buzz:paste-plain\"));";
const REQUEST: &str = include_str!("close-request.js");
const SWITCH: &str = include_str!("switch-tab-request.js");

pub(crate) fn build_menu<R: Runtime>(app: &AppHandle<R>) -> tauri::Result<Menu<R>> {
    use crate::app_language::{predefined, text};

    let pkg_info = app.package_info();
    let config = app.config();
    let app_name = config
        .product_name
        .as_deref()
        .filter(|name| !name.is_empty())
        .unwrap_or(&pkg_info.name);
    let about_metadata = AboutMetadata {
        name: Some(app_name.to_owned()),
        version: Some(pkg_info.version.to_string()),
        copyright: config.bundle.copyright.clone(),
        authors: config.bundle.publisher.clone().map(|p| vec![p]),
        ..Default::default()
    };

    let about_ko = format!("{app_name} 정보");
    let hide_ko = format!("{app_name} 가리기");
    let quit_ko = format!("{app_name} 종료");

    let close = MenuItem::with_id(
        app,
        CLOSE,
        text("Close", "닫기"),
        true,
        Some("CmdOrCtrl+W"),
    )?;
    let close_all = MenuItem::with_id(
        app,
        CLOSE_ALL,
        text("Close All Tabs", "모든 탭 닫기"),
        true,
        Some("CmdOrCtrl+Shift+W"),
    )?;
    // Tauri has no predefined Paste and Match Style. Cmd+Shift+V is the
    // chord Slack and Google Docs use for pasting without formatting.
    let paste_plain = MenuItem::with_id(
        app,
        PASTE_PLAIN,
        text("Paste and Match Style", "붙여넣고 스타일 일치시키기"),
        true,
        Some("CmdOrCtrl+Shift+V"),
    )?;

    Menu::with_items(
        app,
        &[
            &Submenu::with_items(
                app,
                app_name,
                true,
                &[
                    &PredefinedMenuItem::about(app, predefined(&about_ko), Some(about_metadata))?,
                    &MenuItem::with_id(
                        app,
                        CHECK_UPDATES,
                        text("Check for Updates…", "업데이트 확인…"),
                        true,
                        None::<&str>,
                    )?,
                    &PredefinedMenuItem::separator(app)?,
                    &MenuItem::with_id(
                        app,
                        SETTINGS,
                        text("Settings…", "설정…"),
                        true,
                        Some("CmdOrCtrl+,"),
                    )?,
                    &PredefinedMenuItem::separator(app)?,
                    &PredefinedMenuItem::services(app, predefined("서비스"))?,
                    &PredefinedMenuItem::separator(app)?,
                    &PredefinedMenuItem::hide(app, predefined(&hide_ko))?,
                    &PredefinedMenuItem::hide_others(app, predefined("기타 가리기"))?,
                    &PredefinedMenuItem::show_all(app, predefined("모두 보기"))?,
                    &PredefinedMenuItem::separator(app)?,
                    &PredefinedMenuItem::quit(app, predefined(&quit_ko))?,
                ],
            )?,
            &Submenu::with_items(
                app,
                text("File", "파일"),
                true,
                &[&close, &close_all],
            )?,
            &Submenu::with_items(
                app,
                text("Edit", "편집"),
                true,
                &[
                    &PredefinedMenuItem::undo(app, predefined("실행 취소"))?,
                    &PredefinedMenuItem::redo(app, predefined("다시 실행"))?,
                    &PredefinedMenuItem::separator(app)?,
                    &PredefinedMenuItem::cut(app, predefined("오려두기"))?,
                    &PredefinedMenuItem::copy(app, predefined("복사하기"))?,
                    &PredefinedMenuItem::paste(app, predefined("붙여넣기"))?,
                    &paste_plain,
                    &PredefinedMenuItem::select_all(app, predefined("모두 선택"))?,
                ],
            )?,
            &Submenu::with_items(
                app,
                text("View", "보기"),
                true,
                &[&PredefinedMenuItem::fullscreen(
                    app,
                    predefined("전체 화면 시작"),
                )?],
            )?,
            &Submenu::with_id_and_items(
                app,
                WINDOW_SUBMENU_ID,
                text("Window", "윈도우"),
                true,
                &[
                    &PredefinedMenuItem::minimize(app, predefined("최소화"))?,
                    &PredefinedMenuItem::maximize(app, predefined("확대/축소"))?,
                    &PredefinedMenuItem::separator(app)?,
                    &close,
                    &close_all,
                    &PredefinedMenuItem::separator(app)?,
                    &MenuItem::with_id(
                        app,
                        NEXT,
                        text("Show Next Tab", "다음 탭 보기"),
                        true,
                        Some("Ctrl+Tab"),
                    )?,
                    &MenuItem::with_id(
                        app,
                        PREVIOUS,
                        text("Show Previous Tab", "이전 탭 보기"),
                        true,
                        Some("Ctrl+Shift+Tab"),
                    )?,
                ],
            )?,
            &Submenu::with_id_and_items(app, HELP_SUBMENU_ID, text("Help", "도움말"), true, &[])?,
        ],
    )
}

pub(crate) fn menu<R: Runtime>(app: &AppHandle<R>) -> tauri::Result<Menu<R>> {
    let menu = build_menu(app)?;
    install_tab_keys(app);
    crate::clipboard::observe_paste_actions();
    Ok(menu)
}

pub(crate) fn handle<R: Runtime>(app: &AppHandle<R>, event: tauri::menu::MenuEvent) {
    let script = match event.id().as_ref() {
        CLOSE => format!("{{ const tabEvent = \"buzz:close-active-tab\";\n{REQUEST}}}"),
        CLOSE_ALL => format!("{{ const tabEvent = \"buzz:close-all-tabs\";\n{REQUEST}}}"),
        // A block keeps the binding out of the page's global scope.
        NEXT => format!("{{ const tabEvent = \"buzz:next-tab\";\n{SWITCH}}}"),
        PREVIOUS => format!("{{ const tabEvent = \"buzz:previous-tab\";\n{SWITCH}}}"),
        SETTINGS => return show_and_request(app, "buzz:open-settings"),
        CHECK_UPDATES => return show_and_request(app, "buzz:check-for-updates"),
        PASTE_PLAIN => {
            // On the UI thread the script is sent to the page at once, so it
            // runs before the paste command that follows it.
            send_request(app, PASTE_PLAIN_REQUEST);
            return paste_plain();
        }
        _ => return,
    };
    dispatch_request(app, &script, event.id().as_ref());
}

// Unlike a tab request, Settings and Check for Updates bring back a hidden or
// minimized window, as the red button only hides it.
fn show_and_request<R: Runtime>(app: &AppHandle<R>, event: &str) {
    let Some(window) = app.get_webview_window("main") else {
        return;
    };
    if let Err(error) = crate::notifications::focus(&window) {
        eprintln!("Could not show GUJO Chat for {event}: {error}");
    }
    if let Err(error) = window.eval(format!("window.dispatchEvent(new Event(\"{event}\"));")) {
        eprintln!("Could not send GUJO Chat request: {error}");
    }
}

// As a native Paste and Match Style item does: the focused web view, main or
// guest, fires a paste event holding only the clipboard's plain text.
fn paste_plain() {
    let Some(marker) = MainThreadMarker::new() else {
        return;
    };
    // A nil target walks the key window's responder chain; none may answer.
    unsafe {
        NSApplication::sharedApplication(marker).sendAction_to_from(
            sel!(pasteAsPlainText:),
            None,
            None,
        )
    };
}

pub(crate) fn send_request<R: Runtime>(app: &AppHandle<R>, script: &str) -> bool {
    dispatch_request(app, script, "")
}

fn closes_window(action: &str, result: &str) -> bool {
    action == CLOSE && result == r#""unhandled""#
}

fn dispatch_request<R: Runtime>(app: &AppHandle<R>, script: &str, action: &str) -> bool {
    let Some(window) = app.get_webview_window("main") else {
        return false;
    };
    // Unlike a predefined Close item, custom menu items stay enabled without
    // a key window. Never consume a retained tab in a hidden/background window.
    if !window.is_visible().unwrap_or(false)
        || window.is_minimized().unwrap_or(true)
        || !window.is_focused().unwrap_or(false)
    {
        return false;
    }
    // Evaluate only in the trusted main view, even when a raw guest webview
    // owns keyboard focus.
    let browser = serde_json::to_string(&crate::browser::focused_session())
        .expect("Browser session IDs are JSON strings");
    let script = format!("{{ const browserSessionId = {browser};\n{script}\n}}");
    let result = if action == CLOSE {
        let target = window.clone();
        window.eval_with_callback(script, move |result| {
            // Evaluation failures and handled tab/modal requests must never
            // cause a second, window-level close. Recheck focus after the reply.
            if closes_window(CLOSE, &result)
                && target.is_visible().unwrap_or(false)
                && !target.is_minimized().unwrap_or(true)
                && target.is_focused().unwrap_or(false)
            {
                if let Err(error) = target.close() {
                    eprintln!("Could not close GUJO Chat window: {error}");
                }
            }
        })
    } else {
        window.eval(script)
    };
    if let Err(error) = result {
        eprintln!("Could not send GUJO Chat request: {error}");
        return false;
    }
    true
}

struct TabKeys(Retained<AnyObject>);
impl Drop for TabKeys {
    fn drop(&mut self) {
        // This token came from addLocalMonitor; creation and drop stay on the UI thread.
        unsafe { NSEvent::removeMonitor(&self.0) };
    }
}
thread_local! {
    static TAB_KEYS: RefCell<Option<TabKeys>> = const { RefCell::new(None) };
}

fn tab_key(key: u16, modifiers: NSEventModifierFlags) -> Option<&'static str> {
    if key != 48
        || !modifiers.contains(NSEventModifierFlags::Control)
        || modifiers.intersects(NSEventModifierFlags::Command | NSEventModifierFlags::Option)
    {
        return None;
    }
    Some(if modifiers.contains(NSEventModifierFlags::Shift) {
        "buzz:previous-tab"
    } else {
        "buzz:next-tab"
    })
}

// Tauri constructs the menu on the UI thread. Monitor before AppKit performs
// menu key equivalents: its highlight flash otherwise delays successive actions.
fn install_tab_keys<R: Runtime>(app: &AppHandle<R>) {
    TAB_KEYS.with(|slot| {
        if slot.borrow().is_some() {
            return;
        }
        let app = app.clone();
        let handler = RcBlock::new(move |event: NonNull<NSEvent>| {
            // AppKit supplies a live event for the duration of this callback.
            let key = unsafe { event.as_ref() };
            let Some(name) = tab_key(key.keyCode(), key.modifierFlags()) else {
                return event.as_ptr();
            };
            let script = format!("{{ const tabEvent = \"{name}\";\n{SWITCH}}}");
            if send_request(&app, &script) {
                std::ptr::null_mut()
            } else {
                event.as_ptr()
            }
        });
        // The callback returns only the original event or null to consume it.
        let token = unsafe {
            NSEvent::addLocalMonitorForEventsMatchingMask_handler(NSEventMask::KeyDown, &handler)
        };
        if let Some(token) = token {
            *slot.borrow_mut() = Some(TabKeys(token));
        } else {
            eprintln!("Could not install GUJO Chat tab keys; using menu accelerators");
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_unhandled_close_falls_back_to_the_window() {
        assert!(closes_window(CLOSE, r#""unhandled""#));
        for result in [
            r#""handled""#,
            "null",
            "",
            "unhandled",
            r#"{"error":"failed"}"#,
        ] {
            assert!(!closes_window(CLOSE, result));
        }
        for action in [CLOSE_ALL, NEXT, PREVIOUS, PASTE_PLAIN, ""] {
            assert!(!closes_window(action, r#""unhandled""#));
        }
    }

    #[test]
    fn tab_keys_preserve_direction_and_leave_other_chords_to_appkit() {
        let control = NSEventModifierFlags::Control;
        assert_eq!(tab_key(48, control), Some("buzz:next-tab"));
        assert_eq!(
            tab_key(48, control | NSEventModifierFlags::Shift),
            Some("buzz:previous-tab")
        );
        assert_eq!(
            tab_key(48, control | NSEventModifierFlags::CapsLock),
            Some("buzz:next-tab")
        );
        for modifiers in [
            NSEventModifierFlags::empty(),
            NSEventModifierFlags::Shift,
            control | NSEventModifierFlags::Command,
            control | NSEventModifierFlags::Option,
        ] {
            assert_eq!(tab_key(48, modifiers), None);
        }
        assert_eq!(tab_key(49, control), None);
    }
}
