"""Adds the two one-line hooks to static/script.js (safe to run repeatedly)."""
import pathlib
import shutil
import sys

p = pathlib.Path(__file__).parent / "jarvis_monitor" / "static" / "script.js"
if not p.exists():
    sys.exit("Copy your script.js and style.css into jarvis_monitor/static/ first.")
s = p.read_text()
EDITS = [
    ("const tgt = cur.state === 'idle' ?",
     "const tgt = window.__mon && window.__mon.tgt ? window.__mon.tgt : cur.state === 'idle' ?"),
    ("vcs.forEach((b, i) => {",
     "if (!(window.__mon && window.__mon.cores)) vcs.forEach((b, i) => {"),
]
changed = False
for old, new in EDITS:
    if new in s:
        continue
    if s.count(old) != 1:
        sys.exit(f"Could not find this line in script.js: {old}")
    s = s.replace(old, new)
    changed = True
if changed:
    shutil.copy(p, p.with_suffix(".js.bak"))
    p.write_text(s)
    print("script.js patched (backup: script.js.bak)")
else:
    print("script.js already patched")
