# GTK 3 dependency patch

PlayGloss uses the [upstream GLib iterator fix](https://github.com/gtk-rs/gtk-rs-core/pull/1343) in a local copy of `glib` 0.18.5. This resolves the invalid Rust reference passed to a GLib C function in [GHSA-wrw7-89jp-8q8g](https://github.com/advisories/GHSA-wrw7-89jp-8q8g). The GTK 3 dependencies require GLib Rust bindings in the 0.18 series. Cargo uses this patched source through `[patch.crates-io]`, including for indirect GTK dependencies. Version-based advisory scanners may still report 0.18.5.

The source is the [crates.io 0.18.5 archive](https://static.crates.io/crates/glib/glib-0.18.5.crate), SHA-256 `233daaf6e83ae6a12a52055f568f9d7cf4671dabb78ff9560ab6da230ce00ee5`. The iterator backport is in `src/variant_iter.rs`. In `src/collections/ptr_slice.rs`, truncation clears a slot before dropping its value so the slice stays null-terminated if a destructor panics. The upstream license and copyright files ship with the backport. Remove the local override once the desktop dependency stack can use a supported GLib release with the upstream fix.

`src/collections/strv.rs` initializes the terminator on allocation and backports upstream GLib's null termination fixes for [clearing the array](https://github.com/gtk-rs/gtk-rs-core/commit/4a7463e84dd8) and [appending elements](https://github.com/gtk-rs/gtk-rs-core/commit/1cfeb9c4eb99).
