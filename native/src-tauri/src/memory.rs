use tauri::{App, Manager};

pub fn install(app: &App) {
    let Some(window) = app.get_webview_window("main") else {
        return;
    };

    #[cfg(target_os = "linux")]
    {
        let _ = window.with_webview(|webview| {
            use webkit2gtk::{CacheModel, WebContextExt, WebViewExt};
            if let Some(context) = webview.inner().context() {
                context.set_cache_model(CacheModel::DocumentViewer);
            }
        });
    }

    #[cfg(windows)]
    {
        use std::sync::atomic::{AtomicBool, Ordering};
        use std::sync::Arc;
        use tauri::WindowEvent;

        let low = Arc::new(AtomicBool::new(false));
        let target = window.clone();
        window.on_window_event(move |event| {
            if !matches!(event, WindowEvent::Resized(_) | WindowEvent::Focused(_)) {
                return;
            }
            let minimized = target.is_minimized().unwrap_or(false);
            if low.swap(minimized, Ordering::SeqCst) != minimized {
                windows_target::set(&target, minimized);
            }
        });
    }

    #[cfg(not(any(target_os = "linux", windows)))]
    let _ = window;
}

#[cfg(windows)]
mod windows_target {
    use webview2_com::Microsoft::Web::WebView2::Win32::{
        ICoreWebView2_19, COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_LOW, COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_NORMAL,
    };
    use windows_core::Interface;

    pub fn set(window: &tauri::WebviewWindow, low: bool) {
        let _ = window.with_webview(move |webview| {
            // SAFETY: the controller and its CoreWebView2 belong to this window and are used on the window's thread,
            // which is where with_webview runs this closure. An older WebView2 runtime without ICoreWebView2_19
            // simply fails the cast and nothing happens.
            unsafe {
                let Ok(core) = webview.controller().CoreWebView2() else {
                    return;
                };
                let Ok(core) = core.cast::<ICoreWebView2_19>() else {
                    return;
                };
                let level = if low {
                    COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_LOW
                } else {
                    COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_NORMAL
                };
                let _ = core.SetMemoryUsageTargetLevel(level);
            }
        });
    }
}
