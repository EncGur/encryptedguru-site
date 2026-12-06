#!/usr/bin/env python3
"""Exercise the real build in isolated, repository-local fixtures."""
from pathlib import Path
import os
import shutil
import subprocess
import tempfile

ROOT = Path(__file__).resolve().parents[1]
(ROOT / 'tmp').mkdir(exist_ok=True)
with tempfile.TemporaryDirectory(prefix='build-boundary-', dir=ROOT / 'tmp') as temp:
    fixture = Path(temp) / 'site'
    shutil.copytree(ROOT, fixture, ignore=shutil.ignore_patterns('.git', 'dist', 'tmp', '.DS_Store', '*.zip', '__pycache__'))

    def build():
        return subprocess.run(['sh', 'scripts/build-site.sh'], cwd=fixture,
                              capture_output=True, text=True)

    result = build()
    assert result.returncode == 0, result.stdout + result.stderr
    print('ok: clean fixture builds')
    payloads = ['.well-known/.env', 'contact/debug.json', 'go/plasma-one/.DS_Store',
                'go/plasma-one/secret.key', 'aave/secret.pem', 'docs/.hidden/data.json',
                'labs/unlisted.json', 'monero/SECRET.KEY']
    for name in payloads:
        target = fixture / name
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text('synthetic fixture\n')
        result = build()
        assert result.returncode != 0 and 'public boundary:' in result.stderr, (name, result)
        assert not (fixture / 'dist' / name).exists(), name
        target.unlink()
        if name == 'docs/.hidden/data.json':
            target.parent.rmdir()
        print('ok: build rejected ' + name)

    for name in ['contact/index.html', 'contact']:
        target = fixture / name
        # Keep the backup outside the scanned fixture tree.
        stash = Path(temp) / 'stash'
        stash.mkdir(exist_ok=True)
        saved = stash / name.replace('/', '_')
        target.rename(saved)
        target.symlink_to(saved, target_is_directory=saved.is_dir())
        try:
            result = build()
            assert result.returncode != 0 and 'symbolic link' in result.stderr, result
        finally:
            target.unlink()
            saved.rename(target)
        print('ok: build rejected symlink ' + name)

    # Inject after copying to prove the build itself enforces its final assertion.
    wrapper = Path(temp) / 'bin'
    wrapper.mkdir()
    real_cp = shutil.which('cp')
    (wrapper / 'cp').write_text('#!/bin/sh\n"' + real_cp + '" "$@" || exit $?\n'
                               'printf synthetic > dist/debug.json\n')
    (wrapper / 'cp').chmod(0o755)
    result = subprocess.run(['sh', 'scripts/build-site.sh'], cwd=fixture,
                            env={**os.environ, 'PATH': str(wrapper) + os.pathsep + os.environ['PATH']},
                            capture_output=True, text=True)
    assert result.returncode != 0 and 'hidden or sensitive path: debug.json' in result.stderr, result
    print('ok: build rejected injected dist/debug.json')
    (fixture / 'dist/debug.json').unlink()
    for name in ['.env', 'nested/.DS_Store', 'secret.pem', 'secret.key', 'extra.json']:
        target = fixture / 'dist' / name
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text('synthetic\n')
        result = subprocess.run(['python3', '-B', 'scripts/verify-public-tree.py', 'dist'],
                                cwd=fixture, capture_output=True, text=True)
        assert result.returncode != 0, name
        target.unlink()
        if name.startswith('nested/'):
            target.parent.rmdir()
        print('ok: final tree assertion rejected ' + name)
print('build boundary tests passed')
