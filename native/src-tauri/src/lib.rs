// The game itself is the web/ folder. This opens a window around it, lets links to other sites open in the
// system browser, joins a game from inside the app (see guest.rs), and (only when the player turns it on and presses "Host a game") runs the small network
// server for online play on the same network. See lan.rs. memory.rs keeps the web view's memory use low.
mod guest;
mod lan;
mod memory;
mod quiz;

#[tauri::command]
async fn set_dock_icon(app: tauri::AppHandle, png: Option<Vec<u8>>) -> Result<(), String> {
    #[cfg(target_os = "macos")]
    {
        use objc2::{AllocAnyThread, MainThreadMarker};
        use objc2_app_kit::{NSApplication, NSImage};
        use objc2_foundation::NSData;

        if png.as_ref().is_some_and(|bytes| bytes.len() > 256 * 1024) {
            return Err("The icon is too large.".into());
        }
        let (sender, mut receiver) = tauri::async_runtime::channel(1);
        app.run_on_main_thread(move || {
            let apply = || -> Result<(), String> {
                let mtm = MainThreadMarker::new().ok_or("The Dock icon requires the main thread.")?;
                let image = png.as_ref().map(|bytes| {
                    let data = NSData::with_bytes(bytes);
                    NSImage::initWithData(NSImage::alloc(), &data)
                        .ok_or("The Dock icon could not be decoded.")
                }).transpose()?;
                unsafe { NSApplication::sharedApplication(mtm).setApplicationIconImage(image.as_deref()) };
                Ok(())
            };
            let _ = sender.try_send(apply());
        }).map_err(|error| error.to_string())?;
        receiver.recv().await.ok_or("The Dock icon could not be updated.")?
    }
    #[cfg(not(target_os = "macos"))]
    {
        let _ = (app, png);
        Err("The macOS Dock is unavailable on this platform.".into())
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let context = tauri::generate_context!();
    #[cfg(target_os = "linux")]
    // Wayland resolves the window icon using the app ID and the bundled desktop file name.
    gtk::glib::set_prgname(context.config().product_name.as_deref());

    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .manage(lan::Hub::default())
        .setup(|app| {
            memory::install(app);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            lan::lan_start,
            lan::lan_start_quiz,
            quiz::quiz_capacity,
            set_dock_icon,
            lan::lan_stop,
            lan::lan_send,
            lan::lan_close,
            lan::lan_status,
            guest::guest_post,
            guest::guest_poll
        ])
        .run(context)
        .expect("error while running PlayGloss");
}
