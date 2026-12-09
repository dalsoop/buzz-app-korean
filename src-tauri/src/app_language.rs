//! Native menu labels follow the frontend preference, defaulting to the macOS locale.
use std::sync::atomic::{AtomicU8, Ordering};
use tauri::{AppHandle, Runtime};

const UNSET: u8 = 0;
const OTHER: u8 = 1;
const KOREAN: u8 = 2;

static LANGUAGE: AtomicU8 = AtomicU8::new(UNSET);

fn locale_is_korean(tag: &str) -> bool {
    let lower = tag.trim().to_ascii_lowercase();
    lower == "ko" || lower.starts_with("ko-") || lower.starts_with("ko_")
}

#[cfg(target_os = "macos")]
fn system_prefers_korean() -> bool {
    let languages = objc2_foundation::NSLocale::preferredLanguages();
    languages
        .firstObject()
        .is_some_and(|first| locale_is_korean(&first.to_string()))
}

#[cfg(not(target_os = "macos"))]
fn system_prefers_korean() -> bool {
    ["LC_ALL", "LC_MESSAGES", "LANG"]
        .into_iter()
        .find_map(|key| std::env::var(key).ok())
        .is_some_and(|value| locale_is_korean(&value))
}

pub fn is_korean() -> bool {
    match LANGUAGE.load(Ordering::Relaxed) {
        KOREAN => true,
        OTHER => false,
        _ => {
            let detected = if system_prefers_korean() {
                KOREAN
            } else {
                OTHER
            };
            let _ =
                LANGUAGE.compare_exchange(UNSET, detected, Ordering::Relaxed, Ordering::Relaxed);
            LANGUAGE.load(Ordering::Relaxed) == KOREAN
        }
    }
}

pub fn text<'a>(english: &'a str, korean: &'a str) -> &'a str {
    if is_korean() {
        korean
    } else {
        english
    }
}

pub fn predefined(korean: &str) -> Option<&str> {
    is_korean().then_some(korean)
}

fn parse_supported_language(language: &str) -> Result<u8, String> {
    match language {
        "ko" => Ok(KOREAN),
        "en" | "zh-Hans" | "zh-Hant" => Ok(OTHER),
        _ => Err("Unsupported desktop language".into()),
    }
}

#[tauri::command]
pub fn set_desktop_language<R: Runtime>(app: AppHandle<R>, language: String) -> Result<(), String> {
    let next = parse_supported_language(&language)?;
    LANGUAGE.store(next, Ordering::Relaxed);
    #[cfg(target_os = "macos")]
    app.set_menu(crate::close_menu::build_menu(&app).map_err(|error| error.to_string())?)
        .map_err(|error| error.to_string())?;
    #[cfg(not(target_os = "macos"))]
    let _ = app;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn locale_tags_detect_korean() {
        assert!(locale_is_korean("ko"));
        assert!(locale_is_korean("ko-KR"));
        assert!(locale_is_korean("ko_KR.UTF-8"));
        assert!(locale_is_korean("KO-KR"));
        assert!(!locale_is_korean("en"));
        assert!(!locale_is_korean("en-US"));
        assert!(!locale_is_korean("kok-IN"));
        assert!(!locale_is_korean(""));
    }

    #[test]
    fn supported_languages_validate_and_toggle_korean() {
        assert_eq!(parse_supported_language("ko").unwrap(), KOREAN);
        assert_eq!(parse_supported_language("en").unwrap(), OTHER);
        assert_eq!(parse_supported_language("zh-Hans").unwrap(), OTHER);
        assert_eq!(parse_supported_language("zh-Hant").unwrap(), OTHER);
        assert!(parse_supported_language("fr").is_err());
        assert!(parse_supported_language("").is_err());
    }

    #[test]
    fn text_and_predefined_follow_active_language() {
        let prev = LANGUAGE.load(Ordering::Relaxed);
        LANGUAGE.store(KOREAN, Ordering::Relaxed);
        assert_eq!(text("Close", "닫기"), "닫기");
        assert_eq!(predefined("닫기"), Some("닫기"));

        LANGUAGE.store(OTHER, Ordering::Relaxed);
        assert_eq!(text("Close", "닫기"), "Close");
        assert_eq!(predefined("닫기"), None);

        LANGUAGE.store(prev, Ordering::Relaxed);
    }
}
