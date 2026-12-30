"""Regression check against an isolated built server (Python Playwright + Chromium)."""
import os
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright, expect

base = os.environ.get("CODE_HUNGER_TEST_URL", "http://127.0.0.1:18123").rstrip("/")
assert urlparse(base).hostname == "127.0.0.1", "Only local test servers are allowed"
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get("CHROMIUM_EXECUTABLE"))
    for width, height in [(1280, 800), (390, 844)]:
        context = browser.new_context(viewport={"width": width, "height": height})
        context.route("**/*", lambda route: route.continue_() if route.request.url.startswith(base + "/") else route.abort())
        page = context.new_page()
        page.set_default_timeout(12000)
        attempted_judge = []
        page.on("request", lambda req: attempted_judge.append(req.url) if req.method == "POST" and urlparse(req.url).path in ("/api/execute", "/api/submissions") else None)
        problems = context.request.get(base + "/api/problems").json()
        first, second = [entry["slug"] for entry in problems[:2]]
        page.goto(f"{base}/problems/{first}")
        editor = page.locator(".cm-content")
        expect(editor).to_be_visible()
        starter = editor.inner_text()
        def edit(value):
            editor.click()
            page.keyboard.press("Control+a")
            page.keyboard.insert_text(value)
            if not value:
                page.keyboard.press("Backspace")
        def saved(slug, lang, value):
            page.wait_for_function("([slug,lang,value]) => JSON.parse(localStorage.getItem('code-'+slug) || '{}')[lang] === value", arg=[slug, lang, value])
        edit("// first draft")
        saved(first, "javascript", "// first draft")
        page.get_by_role("button", name="Mark practiced").click()
        expect(page.get_by_role("button", name="Practiced locally")).to_have_attribute("aria-pressed", "true")
        page.get_by_role("button", name="Next problem").click()
        expect(page).to_have_url(f"{base}/problems/{second}")
        expect(editor).not_to_have_text("// first draft")
        expect(page.get_by_role("button", name="Mark practiced")).to_be_visible()
        edit("// second draft")
        saved(second, "javascript", "// second draft")
        page.get_by_role("button", name="Previous problem").click()
        expect(page).to_have_url(f"{base}/problems/{first}")
        expect(editor).to_have_text("// first draft")
        expect(page.get_by_role("button", name="Practiced locally")).to_be_visible()
        edit("")
        saved(first, "javascript", "")
        page.reload()
        expect(editor).to_have_text("")
        page.get_by_role("button", name="JavaScript").click()
        page.get_by_role("button", name="Python").click()
        edit("# python draft")
        saved(first, "python", "# python draft")
        page.get_by_role("button", name="Python").click()
        page.get_by_role("button", name="JavaScript", exact=False).click()
        expect(editor).to_have_text("")
        page.once("dialog", lambda dialog: dialog.accept())
        page.get_by_role("button", name="Reset draft").click()
        page.wait_for_function("(starter) => document.querySelector('.cm-content').innerText === starter", arg=starter)
        expect(page.get_by_role("button", name="Run", exact=True)).to_be_disabled()
        expect(page.get_by_role("button", name="Submit", exact=True)).to_be_disabled()
        assert not attempted_judge, attempted_judge
        context.close()
        print(f"{width}x{height}: draft isolation, empty persistence, language, reset, manual progress, judge pause passed")
    browser.close()
