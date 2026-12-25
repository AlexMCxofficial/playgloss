import importlib.util
from pathlib import Path
import shutil
import tempfile
import unittest
import sys

sys.dont_write_bytecode = True
spec = importlib.util.spec_from_file_location('prepare', Path(__file__).with_name('prepare-linux-release.py'))
prepare = importlib.util.module_from_spec(spec)
spec.loader.exec_module(prepare)


class LinuxReleaseTests(unittest.TestCase):
    def release(self):
        return {'tag_name': 'v99.1.2', 'draft': False, 'prerelease': False, 'assets': [{'name': 'PlayGloss_99.1.2_amd64.deb', 'browser_download_url': 'https://github.com/AlexMCxofficial/playgloss/releases/download/v99.1.2/PlayGloss_99.1.2_amd64.deb', 'digest': 'sha256:' + 'a' * 64, 'state': 'uploaded'}]}

    def test_asset(self):
        self.assertEqual(prepare.release_asset(self.release()), ('99.1.2', 'a' * 64))
        for release in [dict(self.release(), prerelease=True), dict(self.release(), draft=True), dict(self.release(), assets=[]), dict(self.release(), tag_name='invalid')]:
            with self.assertRaises(ValueError):
                prepare.release_asset(release)
        for key, value in [('digest', None), ('state', 'new'), ('browser_download_url', 'https://example.com/file.deb')]:
            release = self.release()
            release['assets'][0][key] = value
            with self.assertRaises(ValueError):
                prepare.release_asset(release)
        with self.assertRaises(ValueError):
            prepare.release_asset(self.release(), 'v99.1.1')

    def test_rollover(self):
        files = ['snap/snapcraft.yaml', 'linux/aur/PKGBUILD', 'linux/aur/.SRCINFO']
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            for name in files:
                file = root / name
                file.parent.mkdir(parents=True, exist_ok=True)
                shutil.copyfile(prepare.ROOT / name, file)
            for version, digest in [('99.1.2', 'a' * 64), ('99.1.3', 'b' * 64)]:
                prepare.prepare(root, version, digest)
                for name in files:
                    text = (root / name).read_text()
                    self.assertIn(version, text)
                    self.assertIn(digest, text)
            self.assertNotIn('99.1.2', (root / 'linux/aur/.SRCINFO').read_text())
            self.assertNotIn('99.1.2', (root / 'snap/snapcraft.yaml').read_text())


if __name__ == '__main__':
    unittest.main()
