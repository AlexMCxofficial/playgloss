import argparse
import hashlib
import json
import os
from pathlib import Path, PureWindowsPath
import re
import shutil
import xml.etree.ElementTree as ET
import zipfile
from urllib.parse import unquote

ROOT = Path(__file__).resolve().parents[1]
NS = "http://schemas.microsoft.com/appx/manifest/foundation/windows10"
UAP = "http://schemas.microsoft.com/appx/manifest/uap/windows10"
RESCAP = "http://schemas.microsoft.com/appx/manifest/foundation/windows10/restrictedcapabilities"
NAME = "PlayGlossContributors.PlayGloss"
PUBLISHER_ID = "nedfkxpkzd11m"

for prefix, uri in (("", NS), ("uap", UAP), ("rescap", RESCAP)):
    ET.register_namespace(prefix, uri)


def q(name, namespace=NS):
    return f"{{{namespace}}}{name}"


def publisher_id(publisher):
    alphabet = "0123456789abcdefghjkmnpqrstvwxyz"
    value = int.from_bytes(hashlib.sha256(publisher.encode("utf-16le")).digest()[:8], "big") << 1
    return "".join(alphabet[(value >> shift) & 31] for shift in range(60, -1, -5))


def version_tuple(version):
    if not re.fullmatch(r"\d+\.\d+\.\d+\.\d+", version):
        raise ValueError("Expected a four-part MSIX version.")
    parts = tuple(map(int, version.split(".")))
    if max(parts) > 65535:
        raise ValueError("MSIX version components must not exceed 65535.")
    return parts


def manifest(original, version):
    old = ET.fromstring(original)
    identity = old.find(q("Identity"))
    applications = old.findall(f"{q('Applications')}/{q('Application')}")
    if identity is None or len(applications) != 1:
        raise ValueError("Expected the original PlayGloss Store manifest with one application.")
    publisher = identity.get("Publisher", "")
    if identity.get("Name") != NAME or publisher_id(publisher) != PUBLISHER_ID:
        raise ValueError("The manifest does not match the existing PlayGloss Store package family.")
    if identity.get("ProcessorArchitecture") != "x64":
        raise ValueError("Use the existing x64 Store package manifest.")
    if version_tuple(version) <= version_tuple(identity.get("Version", "")):
        raise ValueError("The new version must exceed the original Store package version.")
    app = applications[0]
    app_id = app.get("Id", "")
    exe = PureWindowsPath(app.get("Executable", ""))
    if not app_id or exe.is_absolute() or exe.drive or ".." in exe.parts or not exe.parts or exe.suffix.lower() != ".exe":
        raise ValueError("Unexpected original application ID or executable path.")
    if any(not re.fullmatch(r"[A-Za-z0-9_. -]+", part) for part in exe.parts) or exe.parts[0].lower() == "assets":
        raise ValueError("Unexpected original executable path.")
    props = old.find(q("Properties"))
    publisher_display = props.findtext(q("PublisherDisplayName")) if props is not None else None
    if not publisher_display or publisher_display.startswith("ms-resource:"):
        publisher_display = "PlayGloss Contributors"
    family = old.find(f"{q('Dependencies')}/{q('TargetDeviceFamily')}")
    minimum = family.get("MinVersion", "10.0.17763.0") if family is not None else "10.0.17763.0"
    maximum = family.get("MaxVersionTested", "10.0.22621.0") if family is not None else "10.0.22621.0"
    version_tuple(minimum)
    version_tuple(maximum)
    root = ET.Element(q("Package"), {"IgnorableNamespaces": "uap rescap"})
    ET.SubElement(root, q("Identity"), Name=NAME, Publisher=publisher, Version=version, ProcessorArchitecture="x64")
    properties = ET.SubElement(root, q("Properties"))
    for key, value in (("DisplayName", "PlayGloss"), ("PublisherDisplayName", publisher_display), ("Logo", r"Assets\StoreLogo.png")):
        ET.SubElement(properties, q(key)).text = value
    dependencies = ET.SubElement(root, q("Dependencies"))
    ET.SubElement(dependencies, q("TargetDeviceFamily"), Name="Windows.Desktop", MinVersion=minimum, MaxVersionTested=maximum)
    resources = ET.SubElement(root, q("Resources"))
    ET.SubElement(resources, q("Resource"), Language="en-us")
    apps = ET.SubElement(root, q("Applications"))
    application = ET.SubElement(apps, q("Application"), Id=app_id, Executable=str(exe), EntryPoint="Windows.FullTrustApplication")
    ET.SubElement(application, q("VisualElements", UAP), DisplayName="PlayGloss", Description="PlayGloss vocabulary game", BackgroundColor="transparent", Square150x150Logo=r"Assets\Square150x150Logo.png", Square44x44Logo=r"Assets\Square44x44Logo.png")
    capabilities = ET.SubElement(root, q("Capabilities"))
    ET.SubElement(capabilities, q("Capability", RESCAP), Name="runFullTrust")
    ET.indent(root)
    return root, exe


def package_path(name):
    return name.replace("\\", "/").casefold()


def verify_package(path, expected, exe, stage=None):
    with zipfile.ZipFile(path) as package:
        names = {}
        for item in package.infolist():
            if item.is_dir():
                continue
            key = package_path(unquote(item.filename))
            if key in names:
                raise ValueError(f"Ambiguous package path: {key}")
            names[key] = item
        for required in ("appxmanifest.xml", "appxblockmap.xml", package_path(exe.as_posix())):
            if required not in names:
                raise ValueError(f"Missing MSIX package entry: {required}")
        if "appxsignature.p7x" in names:
            raise ValueError("Unexpectedly signed MSIX; Store upload must be unsigned.")
        actual = ET.fromstring(package.read(names["appxmanifest.xml"]))
        expected_identity = expected.find(q("Identity"))
        identity = actual.find(q("Identity"))
        if identity is None:
            raise ValueError("Packed MSIX has no Identity element.")
        for key, value in expected_identity.attrib.items():
            if identity.get(key) != value:
                raise ValueError(f"Packed MSIX identity mismatch: {key} (expected {value!r}, got {identity.get(key)!r})")
        if identity.get("ResourceId", ""):
            raise ValueError("Packed MSIX has an unexpected nonempty ResourceId.")
        app_path = f"{q('Applications')}/{q('Application')}"
        apps = actual.findall(app_path)
        if len(apps) != 1:
            raise ValueError(f"Expected one application, found {len(apps)}.")
        app = apps[0]
        for key, value in expected.find(app_path).attrib.items():
            packed = app.get(key, "")
            matches = package_path(packed) == package_path(value) if key == "Executable" else packed == value
            if not matches:
                raise ValueError(f"Packed MSIX application mismatch: {key} (expected {value!r}, got {packed!r})")
        if stage is not None:
            target = stage.joinpath(*exe.parts)
            with package.open(names[package_path(exe.as_posix())]) as packed, target.open("rb") as source:
                if hashlib.file_digest(packed, "sha256").digest() != hashlib.file_digest(source, "sha256").digest():
                    raise ValueError("Packed executable differs from the staged build.")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("stage", type=Path, nargs="?")
    parser.add_argument("--check", action="store_true")
    parser.add_argument("--verify", type=Path)
    args = parser.parse_args()
    version = json.loads((ROOT / "package.json").read_text())["version"] + ".0"
    original = os.environ.get("MSIX_STORE_MANIFEST", "")
    if not original:
        parser.error("Set the MSIX_STORE_MANIFEST repository variable to the original AppxManifest.xml.")
    root, exe = manifest(original, version)
    if args.check:
        print(f"Store identity and version {version} verified.")
        return
    if args.verify:
        verify_package(args.verify, root, exe, args.stage)
        print(f"Verified unsigned {NAME}_{version}_x64__{PUBLISHER_ID}")
        return
    stage = args.stage
    if stage is None:
        parser.error("Provide a staging directory.")
    stage.mkdir(parents=True, exist_ok=False)
    target = stage.joinpath(*exe.parts)
    target.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(ROOT / "native/src-tauri/target/release/playgloss.exe", target)
    for name in ("LICENSE", "CREDITS.md"):
        shutil.copy2(ROOT / name, target.parent / name)
    assets = stage / "Assets"
    assets.mkdir()
    for name in ("StoreLogo.png", "Square150x150Logo.png", "Square44x44Logo.png"):
        shutil.copy2(ROOT / "native/src-tauri/icons" / name, assets / name)
    ET.ElementTree(root).write(stage / "AppxManifest.xml", encoding="utf-8", xml_declaration=True)
    print(f"Prepared {NAME}_{version}_x64__{PUBLISHER_ID}")


if __name__ == "__main__":
    main()