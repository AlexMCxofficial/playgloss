import json
import os
from pathlib import Path
import re
import sys
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[1]
REPO = 'AlexMCxofficial/playgloss'


def release_asset(release, expected=''):
    tag = release.get('tag_name', '')
    if release.get('draft') or release.get('prerelease') or not re.fullmatch(r'v\d+\.\d+\.\d+', tag):
        raise ValueError('Expected a published stable vX.Y.Z release')
    if expected and expected != tag:
        raise ValueError(f'{expected} is not the latest stable release ({tag})')
    version = tag[1:]
    name = f'PlayGloss_{version}_amd64.deb'
    url = f'https://github.com/{REPO}/releases/download/{tag}/{name}'
    matches = [a for a in release['assets'] if a['name'] == name]
    if len(matches) != 1 or matches[0].get('browser_download_url') != url:
        raise ValueError(f'Missing exact release asset: {name}')
    digest = matches[0].get('digest') or ''
    if not re.fullmatch(r'sha256:[0-9a-f]{64}', digest) or matches[0].get('state') != 'uploaded':
        raise ValueError(f'Missing verified SHA-256 digest for {name}')
    return version, digest[7:]


def prepare(root, version, digest):
    paths = ['snap/snapcraft.yaml', 'linux/aur/PKGBUILD', 'linux/aur/.SRCINFO']
    patterns = [r"(?m)^version: '(\d+\.\d+\.\d+)'$", r'(?m)^pkgver=(\d+\.\d+\.\d+)$', r'(?m)^\s*pkgver = (\d+\.\d+\.\d+)$']
    updates = []
    for path, pattern in zip(paths, patterns):
        file = root / path
        text = file.read_text()
        matches = re.findall(pattern, text)
        if len(matches) != 1:
            raise ValueError(f'Invalid package version in {path}')
        old = matches[0]
        text, count = re.subn(r'\b[0-9a-f]{64}\b', digest, text)
        if count != 1:
            raise ValueError(f'Invalid package checksum in {path}')
        text = text.replace(old, version)
        if old != version and 'aur/' in path:
            text = re.sub(r'(?m)^(\s*pkgrel\s*=\s*)\d+$', r'\g<1>1', text)
        updates.append((file, text))
    for file, text in updates:
        file.write_text(text)


def main():
    expected = os.environ.get('RELEASE_TAG', '')
    headers = {'Accept': 'application/vnd.github+json', 'User-Agent': 'PlayGloss release packaging'}
    token = os.environ.get('GH_TOKEN')
    if token:
        headers['Authorization'] = f'Bearer {token}'
    request = Request(f'https://api.github.com/repos/{REPO}/releases/latest', headers=headers)
    with urlopen(request, timeout=30) as response:
        version, digest = release_asset(json.load(response), expected)
    if '--check-only' not in sys.argv:
        prepare(ROOT, version, digest)
    print(f'Verified latest Linux release: {version} ({digest})')
    if os.environ.get('GITHUB_OUTPUT'):
        with open(os.environ['GITHUB_OUTPUT'], 'a') as output:
            output.write(f'tag=v{version}\nversion={version}\n')


if __name__ == '__main__':
    main()
