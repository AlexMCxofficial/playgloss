import argparse
import json
from pathlib import Path
import re
import subprocess

ROOT = Path(__file__).resolve().parents[1]
APP_ID = "io.github.alexmcxofficial.playgloss"


def git(*args):
    return subprocess.check_output(["git", *args], cwd=ROOT, text=True).strip()


def main():
    parser = argparse.ArgumentParser(description="Generate F-Droid metadata from a committed stable release tag.")
    parser.add_argument("tag")
    tag = parser.parse_args().tag
    if not re.fullmatch(r"v[0-9]+\.[0-9]+\.[0-9]+", tag):
        parser.error("Use a stable release tag such as v0.4.3.")
    try:
        commit = git("rev-parse", "--verify", f"refs/tags/{tag}^{{commit}}")
        config = json.loads(git("show", f"{commit}:native/src-tauri/tauri.conf.json"))
        git("cat-file", "-e", f"{commit}:tools/build-fdroid.sh")
        template = git("show", f"{commit}:fdroid/{APP_ID}.yml.in")
        version = config["version"]
        code = config["bundle"]["android"]["versionCode"]
        if config["identifier"] != APP_ID or tag != f"v{version}":
            parser.error("The tag, package ID and Android version must match.")
        if type(code) is not int or code <= 1029:
            parser.error("Use a new Android release after 0.4.2 (versionCode 1029).")
        print(template.replace("@VERSION@", version).replace("@VERSION_CODE@", str(code)).replace("@COMMIT@", commit))
    except (subprocess.CalledProcessError, KeyError, ValueError) as error:
        parser.error(f"Could not prepare metadata: {error}")


if __name__ == "__main__":
    main()