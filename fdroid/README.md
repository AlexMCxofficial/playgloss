# F-Droid source build

The metadata template follows existing F-Droid Tauri packages. It builds the Android application from this repository, not a downloaded PlayGloss APK. It uses the locked npm dependencies, the Android SDK 36, NDK 28.2.13676358, JDK 17 and Rust 1.96.0. The APK is unsigned; F-Droid handles signing. No publisher secrets are needed.

1. Commit these files along with the replacement artwork.
2. Run **Actions → Test F-Droid source build → Run workflow** on the branch you intend to release. The workflow produces an unsigned APK and verifies its package ID, version, target SDK and absence of a valid signature.
3. Release a new stable version with a higher Android versionCode than 1029. Do not use the old v0.4.2 tag.
4. After creating and pushing the release tag, run (replace the example tag if different):

   ```bash
   python3 tools/prepare-fdroid.py v0.4.3 > /tmp/io.github.alexmcxofficial.playgloss.yml
   ```

   The generator reads the config and recipe from the actual tagged commit, verifies the version and package ID, and pins the commit hash.
5. Attach the resulting YAML to the [packaging request](https://gitlab.com/fdroid/rfp/-/work_items/5126), or add it to `metadata/io.github.alexmcxofficial.playgloss.yml` in a fork of fdroiddata and open a merge request if the maintainers request one.

The proposed `UpdateCheckMode` and `UpdateCheckData` detect stable tags and read versionName/versionCode from Tauri's configuration. `AutoUpdateMode: Version` asks F-Droid to generate later build entries automatically. Initial inclusion and future builds remain subject to F-Droid's review; this is not an upload workflow.

The GitHub workflow tests the shared source-build script, not the actual F-Droid build server or scanner. The maintainers may require adjustments to the build dependencies or how the freely licensed vendored JavaScript dependencies are sourced, and may request an Anti-Feature disclosure for optional internet services. Do not add blanket scanner exclusions to suppress these findings. F-Droid's signature normally differs from the GitHub APK signature, so installing over an existing PlayGloss APK may require uninstalling it first. Export your profiles/data before uninstalling.