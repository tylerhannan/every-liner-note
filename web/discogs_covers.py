#!/usr/bin/env python3
"""Covers the Cover Art Archive doesn't have, from the Discogs API, written to web/data/discogs.js.

Run by the Pages workflow on every deploy and every five hours, since Discogs' terms say API content can't be more than six
hours old. Needs DISCOGS_KEY and DISCOGS_SECRET from a registered Discogs app. The file isn't committed.
"""
import datetime
import json
import os
import sys
import time
import urllib.error
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
UA = "records-shelf/1.0 +https://records.tylerhannan.com"


def main():
    key, secret = os.environ.get("DISCOGS_KEY"), os.environ.get("DISCOGS_SECRET")
    if not key or not secret:
        print("discogs covers: DISCOGS_KEY and DISCOGS_SECRET aren't set, so those sleeves stay typographic", file=sys.stderr)
    s = open(os.path.join(HERE, "data", "act1.js"), encoding="utf-8").read()
    act1 = json.loads(s[s.index("{"):s.rindex("}") + 1])
    todo = [r["release_id"] for r in act1["records"]["rows"] if str(r["release_id"]) not in act1["covers"]] if key and secret else []
    covers = {}
    for id in todo:
        req = urllib.request.Request(f"https://api.discogs.com/releases/{id}",
                                     headers={"User-Agent": UA, "Authorization": f"Discogs key={key}, secret={secret}"})
        try:
            images = json.load(urllib.request.urlopen(req, timeout=20)).get("images") or []
        except (urllib.error.URLError, TimeoutError) as e:
            print(f"discogs covers: {id} failed, {e}", file=sys.stderr)
            continue
        image = next((i for i in images if i.get("type") == "primary"), images[0] if images else None)
        if image:
            covers[str(id)] = image["uri"]
        time.sleep(1.1)
    fetched = datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds")
    with open(os.path.join(HERE, "data", "discogs.js"), "w", encoding="utf-8") as f:
        f.write("window.DISCOGS = " + json.dumps({"fetched": fetched, "covers": covers}) + ";\n")
    print(f"discogs covers: {len(covers)} of {len(todo)}", file=sys.stderr)


if __name__ == "__main__":
    main()
