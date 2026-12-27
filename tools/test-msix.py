import importlib.util
import json
import os
import shutil
import sys
import tempfile
import zipfile
from pathlib import Path
from urllib.parse import quote
import unittest
from unittest.mock import patch
import xml.etree.ElementTree as ET

spec = importlib.util.spec_from_file_location("prepare_msix", Path(__file__).with_name("prepare-msix.py"))
msix = importlib.util.module_from_spec(spec)
spec.loader.exec_module(msix)

OLD = rf"""<Package xmlns="{msix.NS}">
<Identity Name="{msix.NAME}" Publisher="CN=Test Publisher" Version="0.4.1.0" ProcessorArchitecture="x64"/>
<Properties><PublisherDisplayName>PlayGloss Contributors</PublisherDisplayName></Properties>
<Dependencies><TargetDeviceFamily Name="Windows.Desktop" MinVersion="10.0.17763.0" MaxVersionTested="10.0.22621.0"/></Dependencies>
<Applications><Application Id="PlayGloss" Executable="VFS\ProgramFilesX64\PlayGloss\PlayGloss.exe"/></Applications>
</Package>"""


class Tests(unittest.TestCase):
    def test_publisher_hash(self):
        self.assertEqual(msix.publisher_id("CN=Microsoft Corporation, O=Microsoft Corporation, L=Redmond, S=Washington, C=US"), "8wekyb3d8bbwe")

    def test_wrong_identity(self):
        with self.assertRaisesRegex(ValueError, "package family"):
            msix.manifest(OLD, "0.4.2.0")

    @patch.object(msix, "PUBLISHER_ID", msix.publisher_id("CN=Test Publisher"))
    def test_version_and_application(self):
        root, exe = msix.manifest(OLD, "0.4.2.0")
        self.assertEqual(root.find(msix.q("Identity")).get("Version"), "0.4.2.0")
        self.assertEqual(root.find(f"{msix.q('Applications')}/{msix.q('Application')}").get("Id"), "PlayGloss")
        self.assertEqual(exe.as_posix(), "VFS/ProgramFilesX64/PlayGloss/PlayGloss.exe")
        self.assertIn("runFullTrust", ET.tostring(root).decode())

    @patch.object(msix, "PUBLISHER_ID", msix.publisher_id("CN=Test Publisher"))
    def test_stage_and_verify(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            (root / "package.json").write_text(json.dumps({"version": "0.4.2"}))
            (root / "native/src-tauri/target/release").mkdir(parents=True)
            (root / "native/src-tauri/target/release/playgloss.exe").write_bytes(b"test executable")
            (root / "native/src-tauri/icons").mkdir()
            for name in ("StoreLogo.png", "Square150x150Logo.png", "Square44x44Logo.png"):
                shutil.copy2(msix.ROOT / "native/src-tauri/icons" / name, root / "native/src-tauri/icons" / name)
            for name in ("LICENSE", "CREDITS.md"):
                (root / name).write_text("test notice")
            stage = root / "stage"
            package = root / "test.msix"
            with patch.object(msix, "ROOT", root), patch.dict(os.environ, {"MSIX_STORE_MANIFEST": OLD}):
                with patch.object(sys, "argv", ["prepare-msix.py", str(stage)]):
                    msix.main()
                with zipfile.ZipFile(package, "w") as archive:
                    for path in stage.rglob("*"):
                        if path.is_file():
                            archive.write(path, path.relative_to(stage).as_posix())
                    archive.writestr("AppxBlockMap.xml", "<test/>")
                with patch.object(sys, "argv", ["prepare-msix.py", "--verify", str(package)]):
                    msix.main()
                with zipfile.ZipFile(package, "a") as archive:
                    archive.writestr("AppxSignature.p7x", b"test signature")
                with patch.object(sys, "argv", ["prepare-msix.py", "--verify", str(package)]):
                    with self.assertRaisesRegex(ValueError, "Unexpectedly signed"):
                        msix.main()

    @patch.object(msix, "PUBLISHER_ID", msix.publisher_id("CN=Test Publisher"))
    def test_makeappx_encoded_paths(self):
        manifest, exe = msix.manifest(OLD.replace("ProgramFilesX64", "Local AppData"), "0.4.3.0")
        with tempfile.TemporaryDirectory() as directory:
            stage = Path(directory) / "stage"
            target = stage.joinpath(*exe.parts)
            target.parent.mkdir(parents=True)
            target.write_bytes(b"test executable")
            package = Path(directory) / "encoded.msix"

            def write_package(payload=b"test executable", version="0.4.3.0", include_blockmap=True):
                packed = ET.fromstring(ET.tostring(manifest))
                packed.find(msix.q("Identity")).set("ResourceId", "")
                packed.find(msix.q("Identity")).set("Version", version)
                with zipfile.ZipFile(package, "w") as archive:
                    archive.writestr("AppxManifest.xml", ET.tostring(packed))
                    archive.writestr(quote(exe.as_posix()), payload)
                    if include_blockmap:
                        archive.writestr("AppxBlockMap.xml", "<test/>")

            write_package()
            self.assertIn("%20", quote(exe.as_posix()))
            msix.verify_package(package, manifest, exe, stage)
            write_package(payload=b"wrong executable")
            with self.assertRaisesRegex(ValueError, "differs from the staged build"):
                msix.verify_package(package, manifest, exe, stage)
            write_package(version="0.4.4.0")
            with self.assertRaisesRegex(ValueError, "identity mismatch: Version"):
                msix.verify_package(package, manifest, exe, stage)
            write_package(include_blockmap=False)
            with self.assertRaisesRegex(ValueError, "Missing MSIX package entry: appxblockmap.xml"):
                msix.verify_package(package, manifest, exe, stage)

    @patch.object(msix, "PUBLISHER_ID", msix.publisher_id("CN=Test Publisher"))
    def test_downgrade(self):
        with self.assertRaisesRegex(ValueError, "exceed"):
            msix.manifest(OLD, "0.4.1.0")

    @patch.object(msix, "PUBLISHER_ID", msix.publisher_id("CN=Test Publisher"))
    def test_unsafe_path(self):
        with self.assertRaisesRegex(ValueError, "executable path"):
            msix.manifest(OLD.replace("VFS\\ProgramFilesX64\\PlayGloss\\PlayGloss.exe", "..\\outside.exe"), "0.4.2.0")


if __name__ == "__main__":
    unittest.main()