"""Apply PlayGloss's manifest and target SDK settings after Tauri Android init."""
import argparse
from pathlib import Path
import re
import xml.etree.ElementTree as ET

ANDROID = "http://schemas.android.com/apk/res/android"
ROOT = Path(__file__).resolve().parents[1]


def configure(project):
    app = project / "app"
    gradle = app / "build.gradle.kts"
    manifest = app / "src/main/AndroidManifest.xml"

    # SDK 36 keeps LAN sockets available under INTERNET on Android 17.
    # Raising the target to 37 requires a local-network permission flow for hosts and guests.
    config = gradle.read_text()
    for setting in ("compileSdk", "targetSdk"):
        config, replacements = re.subn(rf"^(\s*{setting}\s*=\s*)\d+(?=\s*$)", r"\g<1>36", config, flags=re.M)
        if replacements != 1:
            raise SystemExit(f"Expected one {setting} setting in the generated Android project.")

    ET.register_namespace("android", ANDROID)
    ET.register_namespace("tools", "http://schemas.android.com/tools")
    document = ET.parse(manifest, parser=ET.XMLParser(target=ET.TreeBuilder(insert_comments=True)))
    root = document.getroot()
    name = f"{{{ANDROID}}}name"
    for tag, value, attributes in (
        ("uses-permission", "android.permission.INTERNET", {}),
        ("uses-permission", "android.permission.CAMERA", {}),
        ("uses-feature", "android.hardware.camera", {f"{{{ANDROID}}}required": "false"}),
    ):
        item = next((child for child in root.findall(tag) if child.get(name) == value), None)
        if item is None:
            item = ET.Element(tag, {name: value})
            root.insert(list(root).index(root.find("application")), item)
        item.attrib.update(attributes)

    activity = next((app / "src/main").rglob("MainActivity.kt"))
    source = activity.read_text()
    if "setOnApplyWindowInsetsListener" not in source:
        insets = """
        val content = findViewById<android.view.View>(android.R.id.content)
        androidx.core.view.ViewCompat.setOnApplyWindowInsetsListener(content) { view, insets ->
            val bars = insets.getInsets(androidx.core.view.WindowInsetsCompat.Type.systemBars() or
                androidx.core.view.WindowInsetsCompat.Type.displayCutout())
            view.setPadding(bars.left, bars.top, bars.right, bars.bottom)
            insets.inset(bars.left, bars.top, bars.right, bars.bottom)
        }
        androidx.core.view.ViewCompat.requestApplyInsets(content)"""
        if "super.onCreate(" in source:
            source = re.sub(r"super\.onCreate\([^)]*\)", lambda m: m[0] + insets, source, count=1)
        else:
            source = re.sub(r"(class MainActivity\s*:\s*TauriActivity\(\))\s*\Z", r"\1 {}", source)
            start = re.search(r"class MainActivity\s*:\s*TauriActivity\(\)\s*\{", source)
            if not start:
                raise SystemExit("Unexpected MainActivity declaration.")
            source = source[:start.end()] + """
    override fun onCreate(savedInstanceState: android.os.Bundle?) {
        super.onCreate(savedInstanceState)""" + insets + """
    }
""" + source[start.end():]
        activity.write_text(source)

    gradle.write_text(config)
    ET.indent(document)
    document.write(manifest, encoding="utf-8", xml_declaration=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("project", type=Path, nargs="?", default=ROOT / "native/src-tauri/gen/android")
    configure(parser.parse_args().project)