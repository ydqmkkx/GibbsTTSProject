"""Monitor GibbsTTS's public leaderboard redirect. No model or API key required."""
import argparse
import base64
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import time
import urllib.error
import urllib.request
import uuid

REPO = "ydqmkkx/GibbsTTSProject"
FILE = Path("leaderboard/index.html")
ENTRY = "https://ydqmkkx.github.io/GibbsTTSProject/leaderboard/"
SPACE = "https://hf-audio-open-tts-leaderboard.hf.space"
PREFIX = "https://huggingface.co/spaces/hf-audio/open_tts_leaderboard?deep_link="
MODEL = "ydqmkkx/GibbsTTS"
LANGS = ["🇬🇧 English", "🇨🇳 Chinese"]
CLONE = "🎙️ Voice cloning"


def require(ok, message):
    if not ok:
        raise RuntimeError(message)


def valid(url):
    require(re.fullmatch(re.escape(PREFIX) + r"[\w-]{6,100}", url, re.ASCII),
            "Unexpected leaderboard URL")
    return url


def target(html):
    href = re.findall(r'id="target" href="([^"]+)"', html)
    js = re.findall(r'const target = "([^"]+)"', html)
    require(len(href) == 1 and href == js and html.count(href[0]) == 2,
            "Redirect markup changed or URLs differ")
    return valid(href[0])


def request(path, body=None):
    data = None if body is None else json.dumps(body).encode()
    req = urllib.request.Request(SPACE + path, data=data,
          headers={"Content-Type": "application/json", "Referer": SPACE + "/"})
    return urllib.request.urlopen(req, timeout=40)


def api(path, body=None):
    with request(path, body) as response:
        return json.load(response)


def inputs(config):
    dep = next(d for d in config["dependencies"] if d.get("api_name") == "_apply_deeplink")
    components = {x["id"]: x["props"] for x in config["components"]}
    fields = [components[i] for i in dep["inputs"]]
    return dep["id"], fields, {f.get("label"): f for f in fields}


def choices(field):
    return [item[1] for item in field["choices"]]


def desired():
    fn, fields, form = inputs(api("/config"))
    datasets = choices(form["Datasets"])
    require(datasets and set(LANGS) <= set(choices(form["Languages"]))
            and MODEL in choices(form["Highlight models"]) and CLONE in form,
            "The app no longer exposes all required controls")
    values = {"Languages": LANGS, "Datasets": datasets, CLONE: True,
              "Search models": "", "Highlight models": [MODEL]}
    return fn, [values.get(f.get("label"), f.get("value")) for f in fields], datasets


def probe(url):
    _, _, datasets = desired()  # Control request without a deep link
    try:
        c = api("/config?deep_link=" + valid(url)[len(PREFIX):])
    except urllib.error.HTTPError as exc:
        if exc.code == 404:
            return "expired", datasets
        raise
    if c.get("deep_link_state") == "invalid":
        return "expired", datasets
    require(c.get("deep_link_state") == "valid", "Unknown link status")
    _, _, f = inputs(c)
    ok = (set(choices(f["Datasets"])) == set(f["Datasets"]["value"]) == set(datasets)
          and set(f["Languages"]["value"]) == set(LANGS)
          and f[CLONE]["value"] is True
          and f["Highlight models"]["value"] == [MODEL]
          and not f["Search models"].get("value"))
    return ("healthy" if ok else "preset_changed"), datasets


def check(url):
    for attempt in range(3):
        try:
            return probe(url)
        except (OSError, json.JSONDecodeError):
            if attempt == 2:
                raise
            time.sleep(10 * (attempt + 1))


def generate():
    fn, values, _ = desired()
    session = uuid.uuid4().hex[:12]
    event = api("/gradio_api/queue/join", {"data": values, "fn_index": fn,
                "session_hash": session, "trigger_id": 0, "event_data": None})
    deadline = time.monotonic() + 120
    with request("/gradio_api/queue/data?session_hash=" + session) as stream:
        for line in stream:
            require(time.monotonic() < deadline, "Gradio queue timeout")
            if not line.startswith(b"data: "):
                continue
            msg = json.loads(line[6:])
            if msg.get("event_id") == event["event_id"] and msg["msg"] == "process_completed":
                require(msg.get("success"), "Preset generation failed")
                break
        else:
            raise RuntimeError("No queue result")
    key = api("/gradio_api/deep_link?session_hash=" + session)
    return valid(PREFIX + key)


def browser_test(start, expected, datasets):
    from playwright.sync_api import Error
    try:
        browser_once(start, expected, datasets)
    except (Error, RuntimeError) as exc:
        print("Retrying in a fresh browser after", type(exc).__name__)
        time.sleep(10)
        browser_once(start, expected, datasets)


def browser_once(start, expected, datasets):
    from playwright.sync_api import sync_playwright
    chrome = shutil.which("google-chrome") or shutil.which("chromium")
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=chrome)
        page = browser.new_page(viewport={"width": 1440, "height": 1000})
        page.set_default_timeout(75000)
        page.goto(start, wait_until="domcontentloaded")
        page.wait_for_url(expected, wait_until="domcontentloaded")
        frame = page.frame_locator('iframe[src*="hf-audio-open-tts-leaderboard.hf.space"]')
        frame.locator('a[href="https://huggingface.co/' + MODEL + '"]').first.wait_for()
        frame.locator('a[href*="huggingface.co/"]:visible').filter(
            has_text=re.compile("^[^ /]+/[^ /]+")).nth(3).wait_for()
        frame.locator('text[data-unformatted="' + MODEL + '"]').first.wait_for()
        boxes = frame.locator('input[type="checkbox"]:visible')
        labels = """els => els.map(e => [e.closest('label')?.innerText.split(' (')[0], e.checked])"""
        for _ in range(3):
            states = boxes.evaluate_all(labels)
            if any(name == datasets[0] for name, _ in states):
                break
            frame.get_by_text("Dataset and model selection", exact=True).first.click()
            page.wait_for_timeout(1800)
        states = boxes.evaluate_all(labels)
        expected_labels = set(datasets + LANGS + [CLONE])
        require({name for name, on in states if on} == expected_labels
                and all(on for name, on in states if name in expected_labels),
                "Unexpected browser selections")
        require(page.url == expected, "Unexpected final URL")
        print("Browser verified", expected, datasets, LANGS, MODEL)
        browser.close()


def gh(path, method="GET", body=None):
    args = ["gh", "api", "--method", method, "repos/" + REPO + "/" + path]
    if body is not None:
        args += ["--input", "-"]
    return json.loads(subprocess.check_output(
        args, input=json.dumps(body).encode() if body is not None else None))


def publish(original, new_url):
    endpoint = "contents/" + str(FILE)
    current = gh(endpoint)
    require(base64.b64decode(current["content"]) == original, "Concurrent edit, aborting")
    old = target(original.decode())
    if new_url != old:
        updated = original.replace(old.encode(), valid(new_url).encode())
        require(target(updated.decode()) == new_url, "Invalid replacement")
        reply = gh(endpoint, "PUT", {
            "message": "Refresh verified GibbsTTS leaderboard preset",
            "sha": current["sha"], "branch": "main",
            "content": base64.b64encode(updated).decode(),
        })
        print("Committed", reply["commit"]["sha"])
    # GITHUB_TOKEN commits do not automatically trigger branch-based Pages.
    gh("pages/builds", "POST")
    print("Requested GitHub Pages build")


def published():
    with urllib.request.urlopen(ENTRY, timeout=25) as response:
        return target(response.read().decode())


def verify_live(url, datasets):
    for _ in range(24):
        time.sleep(15)
        try:
            if published() == url:
                browser_test(ENTRY, url, datasets)
                print("Deployment verified")
                return
        except OSError as exc:
            print("Pages unavailable", exc)
    raise RuntimeError("Pages deployment not confirmed")


def main():
    parser = argparse.ArgumentParser()
    group = parser.add_mutually_exclusive_group()
    group.add_argument("--publish", action="store_true", help="Only inside the main branch workflow")
    group.add_argument("--test-renewal", action="store_true", help="Create and check a link without writing")
    args = parser.parse_args()
    token = os.environ.pop("GH_TOKEN", None)
    if args.publish or FILE.is_file():
        original = FILE.read_bytes()
    else:
        # Portable read-only mode outside a repository checkout.
        with urllib.request.urlopen(
            f"https://api.github.com/repos/{REPO}/contents/{FILE}", timeout=30
        ) as response:
            original = base64.b64decode(json.load(response)["content"])
    old = target(original.decode())
    if args.test_renewal:
        candidate = generate()
        result, datasets = check(candidate)
        require(result == "healthy", "Test link failed verification")
        browser_test(candidate, candidate, datasets)
        return

    status, datasets = check(old)
    live = published()
    print("Current link", old, status, "Pages matches", live == old)
    if status == "healthy" and live == old:
        browser_test(ENTRY, old, datasets)
        return

    time.sleep(30)
    require(check(old) == (status, datasets) and published() == live,
            "Inconsistent checks, no action")
    require(args.publish, "Read-only check detected an expired link, changed preset or stale deployment")
    # A previous commit may still be waiting for its Pages build.
    require(token and os.getenv("GITHUB_ACTIONS") == "true"
            and os.getenv("GITHUB_REPOSITORY") == REPO
            and os.getenv("GITHUB_REF") == "refs/heads/main", "Unexpected publishing context")
    candidate = old if status == "healthy" else generate()
    result, selected = check(candidate)
    require(result == "healthy" and selected == datasets, "Candidate verification failed")
    browser_test(candidate, candidate, datasets)
    os.environ["GH_TOKEN"] = token
    try:
        publish(original, candidate)
    finally:
        os.environ.pop("GH_TOKEN", None)
    verify_live(candidate, datasets)


if __name__ == "__main__":
    main()
