#!/usr/bin/env python3
"""Automated mobile-viewport (390x844) Playwright E2E journey for Workout Shuffler P0.

Serves the exported Expo web bundle (`dist/`) over a local ephemeral SPA HTTP server,
walks every P0 flow end-to-end, asserts zero console/page errors, and captures visual
review screenshots aligned with DES-001 mocks.
"""

from __future__ import annotations

import functools
import http.server
import json
import os
import socketserver
import sys
import threading
from pathlib import Path
from typing import List

from playwright.sync_api import Page, sync_playwright


REPO_ROOT = Path(__file__).resolve().parents[2]
DIST_DIR = Path(os.environ.get("E2E_DIST_DIR", str(REPO_ROOT / "dist"))).resolve()
SCREENSHOT_DIR = Path(
    os.environ.get("E2E_SCREENSHOT_DIR", str(REPO_ROOT / "e2e" / "web" / "screenshots"))
).resolve()


class SpaRequestHandler(http.server.SimpleHTTPRequestHandler):
    """Serves static files from DIST_DIR with SPA fallback to index.html."""

    def do_GET(self) -> None:  # noqa: N802
        rel_path = self.path.split("?", 1)[0].split("#", 1)[0].lstrip("/")
        target = (DIST_DIR / rel_path).resolve()
        if rel_path and target.is_file() and str(target).startswith(str(DIST_DIR)):
            super().do_GET()
            return
        self.path = "/index.html"
        super().do_GET()

    def log_message(self, format: str, *args: object) -> None:  # noqa: A002
        pass


class ThreadedTCPServer(socketserver.ThreadingMixIn, socketserver.TCPServer):
    allow_reuse_address = True
    daemon_threads = True


def start_spa_server() -> tuple[ThreadedTCPServer, str]:
    handler = functools.partial(SpaRequestHandler, directory=str(DIST_DIR))
    server = ThreadedTCPServer(("127.0.0.1", 0), handler)
    port = server.server_address[1]
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    return server, f"http://127.0.0.1:{port}"


def save_shot(page: Page, name: str) -> None:
    path = SCREENSHOT_DIR / name
    page.screenshot(path=str(path), full_page=False)
    print(f"  [shot] {path.name}")


def assert_true(cond: bool, message: str) -> None:
    if not cond:
        raise AssertionError(message)


def tid(page: Page, name: str):
    """Return the last visible element matching data-testid (handles hidden RN stack screens)."""
    return page.locator(f'[data-testid="{name}"]:visible').last


def tid_prefix(page: Page, prefix: str):
    """Return all visible elements whose data-testid starts with prefix."""
    return page.locator(f'[data-testid^="{prefix}"]:visible')


def run_journey() -> None:
    if not (DIST_DIR / "index.html").is_file():
        raise FileNotFoundError(
            f"Expo web export not found at {DIST_DIR}/index.html. "
            "Run `pnpm exec expo export --platform web --output-dir dist` first."
        )

    SCREENSHOT_DIR.mkdir(parents=True, exist_ok=True)
    server, base_url = start_spa_server()
    console_errors: List[str] = []
    console_warnings: List[str] = []
    page_errors: List[str] = []

    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)
            context = browser.new_context(
                viewport={"width": 390, "height": 844},
                device_scale_factor=2,
                is_mobile=True,
                has_touch=True,
                reduced_motion="no-preference",
            )
            page = context.new_page()
            page.on(
                "console",
                lambda msg: (
                    console_errors.append(msg.text)
                    if msg.type == "error"
                    else console_warnings.append(msg.text)
                    if msg.type == "warning"
                    else None
                ),
            )
            page.on("pageerror", lambda err: page_errors.append(str(err)))

            print(f"[1/9] Opening {base_url} -> Onboarding")
            page.goto(base_url, wait_until="networkidle", timeout=30000)
            tid(page, "onboarding-screen").wait_for(state="visible", timeout=15000)
            page.wait_for_timeout(400)
            save_shot(page, "00-onboarding.png")

            tid(page, "onboarding-unit-lb").click()
            tid(page, "onboarding-continue-button").click()
            tid(page, "onboarding-medical-disclaimer").wait_for(state="visible")
            tid(page, "onboarding-get-started-button").click()

            print("[2/9] Dashboard (S0 empty state)")
            tid(page, "dashboard-screen").wait_for(state="visible", timeout=10000)
            tid(page, "dashboard-weekly-streak-card").wait_for(state="visible")
            dyn_s0 = tid(page, "dashboard-metric-dynamicism-value").inner_text().strip()
            assert_true(dyn_s0 == "—", f"Expected S0 Avg Dynamicism '—', got '{dyn_s0}'")
            page.wait_for_timeout(300)
            save_shot(page, "01-dashboard-s0.png")

            print("[3/9] Routines tab -> + New -> Starter Templates")
            tid(page, "tab-routines").click()
            tid(page, "routines-screen").wait_for(state="visible", timeout=10000)
            assert_true(
                tid(page, "routines-new-button").is_visible(),
                "Expected + New button on Routines screen",
            )
            tid(page, "routines-new-button").click()
            tid(page, "new-routine-screen").wait_for(state="visible", timeout=10000)
            tid(page, "starter-templates-list").wait_for(state="visible", timeout=10000)
            all_count = int(tid(page, "starter-templates-count").inner_text().strip())
            assert_true(all_count == 20, f"Expected 20 starter templates, got {all_count}")
            page.wait_for_timeout(300)
            save_shot(page, "02b-starter-templates.png")

            tid(page, "filter-experience-beginner").click()
            tid(page, "filter-specialization-strength").click()
            page.wait_for_timeout(200)
            filtered_count = int(tid(page, "starter-templates-count").inner_text().strip())
            assert_true(
                0 < filtered_count < all_count,
                f"Expected filtered template count in (0, {all_count}), got {filtered_count}",
            )
            tid_prefix(page, "use-template-button-").first.click()

            print("[4/9] Routine Editor (SVGs, lock toggle, muscle volume summary)")
            tid(page, "routine-slot-card-0").wait_for(state="visible", timeout=10000)
            page.wait_for_timeout(600)
            media_svgs = tid(page, "routine-slot-media-0").locator("svg").count()
            assert_true(media_svgs >= 1, f"Expected SVG inside routine-slot-media-0, got {media_svgs}")
            tid(page, "routine-editor-muscle-summary").wait_for(state="visible")
            slot0_orig_name = tid(page, "routine-slot-name-0").inner_text().strip()
            # Lock slot 0 so Shuffle must preserve it.
            tid(page, "routine-slot-lock-0").click()
            page.wait_for_timeout(200)
            tid(page, "routine-editor-save-button").click()
            page.wait_for_timeout(400)
            save_shot(page, "03-routine-editor.png")

            # Navigate back to Routines tab to capture populated 02-routines.png.
            tid(page, "routine-editor-back-button").click()
            tid(page, "routines-list").wait_for(state="visible", timeout=10000)
            page.wait_for_timeout(300)
            save_shot(page, "02-routines.png")

            print("[5/9] Shuffle Diff Preview (emerald lock preservation, Shuffle Again, Accept)")
            tid_prefix(page, "routine-shuffle-button-").first.click()
            tid(page, "shuffle-diff-screen").wait_for(state="visible", timeout=10000)
            tid(page, "shuffle-diff-row-0").wait_for(state="visible", timeout=15000)
            page.wait_for_timeout(500)

            diff_slot0_first = tid(page, "shuffle-diff-name-0").inner_text().strip()
            assert_true(
                diff_slot0_first == slot0_orig_name,
                f"Expected locked slot 0 '{slot0_orig_name}' preserved, got '{diff_slot0_first}'",
            )
            save_shot(page, "04-shuffle-diff.png")

            swapped_count = tid_prefix(page, "shuffle-diff-old-name-").count()
            tid(page, "shuffle-again-button").click()
            page.wait_for_timeout(500)
            diff_slot0_second = tid(page, "shuffle-diff-name-0").inner_text().strip()
            assert_true(
                diff_slot0_second == slot0_orig_name,
                f"Expected locked slot 0 preserved across Shuffle Again, got '{diff_slot0_second}'",
            )
            swapped_count_2 = tid_prefix(page, "shuffle-diff-old-name-").count()
            print(f"  [shuffle] swapped rows: initial={swapped_count}, again={swapped_count_2}")
            assert_true(
                swapped_count > 0 or swapped_count_2 > 0,
                "Expected at least one swapped exercise with struck-off old name",
            )

            print("[6/9] Active Workout #1 (shuffled acceptance, set check, rest timer, +Add Set)")
            tid(page, "shuffle-accept-button").click()
            tid(page, "active-workout-dock").wait_for(state="visible", timeout=10000)
            tid_prefix(page, "exercise-card-").first.wait_for(state="visible", timeout=10000)
            page.wait_for_timeout(500)

            first_weight = tid_prefix(page, "set-weight-input-").nth(0)
            first_reps = tid_prefix(page, "set-reps-input-").nth(0)
            second_weight = tid_prefix(page, "set-weight-input-").nth(1)
            second_reps = tid_prefix(page, "set-reps-input-").nth(1)
            first_weight.fill("135")
            first_reps.fill("5")
            second_weight.fill("135")
            second_reps.fill("5")
            tid_prefix(page, "set-check-").nth(0).click()
            page.wait_for_timeout(1200)
            rest_text = tid(page, "rest-timer-display").inner_text().strip()
            print(f"  [rest timer] {rest_text}")
            tid_prefix(page, "set-check-").nth(1).click()
            tid_prefix(page, "add-set-").first.click()
            page.wait_for_timeout(300)
            save_shot(page, "05-active-workout.png")

            # Test + Add Exercise modal opens and closes cleanly.
            tid(page, "active-workout-add-exercise-button").click()
            tid(page, "add-exercise-modal").wait_for(state="visible", timeout=8000)
            tid(page, "add-exercise-modal-close").click()
            page.wait_for_timeout(200)

            tid(page, "active-workout-finish-button").click()
            tid(page, "workout-summary-screen").wait_for(state="visible", timeout=10000)
            page.wait_for_timeout(400)
            summary1_dyn = tid(page, "summary-metric-dynamicism-value").inner_text().strip()
            summary1_vol = tid(page, "summary-metric-volume-value").inner_text().strip()
            print(f"  [summary #1] volume={summary1_vol}, dynamicism={summary1_dyn}")
            assert_true(summary1_vol != "0", "Expected non-zero session #1 volume")
            save_shot(page, "06-summary-session1.png")

            tid(page, "summary-done-button").click()
            tid(page, "dashboard-screen").wait_for(state="visible", timeout=10000)
            page.wait_for_timeout(400)
            sessions_after_1 = tid(page, "dashboard-metric-sessions-value").inner_text().strip()
            assert_true(sessions_after_1 == "1", f"Expected 1 session on Dashboard, got '{sessions_after_1}'")
            save_shot(page, "01-dashboard-populated.png")

            print("[7/9] Active Workout #2 (heavier set -> Track A ★ PR & Track B Spotlight)")
            tid_prefix(page, "dashboard-routine-start-").first.click()
            tid(page, "active-workout-dock").wait_for(state="visible", timeout=10000)
            tid_prefix(page, "set-weight-input-").nth(0).wait_for(state="visible", timeout=10000)
            tid_prefix(page, "set-weight-input-").nth(0).fill("155")
            tid_prefix(page, "set-reps-input-").nth(0).fill("6")
            tid_prefix(page, "set-check-").nth(0).click()
            page.wait_for_timeout(450)
            pr_badge_count = tid_prefix(page, "set-pr-badge-").count()
            assert_true(pr_badge_count >= 1, f"Expected Track A PR badge on heavier set, got {pr_badge_count}")
            save_shot(page, "05b-active-pr.png")

            tid(page, "active-workout-finish-button").click()
            tid(page, "workout-summary-screen").wait_for(state="visible", timeout=10000)
            tid(page, "summary-pr-spotlight").wait_for(state="visible", timeout=10000)
            page.wait_for_timeout(500)
            save_shot(page, "06-summary-history.png")

            print("[8/9] History tab -> edit session -> recompute save")
            tid(page, "summary-done-button").click()
            tid(page, "dashboard-screen").wait_for(state="visible", timeout=10000)
            tid(page, "tab-history").click()
            tid(page, "history-screen").wait_for(state="visible", timeout=10000)
            tid_prefix(page, "history-session-row-").first.click()
            tid(page, "history-detail-screen").wait_for(state="visible", timeout=10000)
            tid(page, "history-set-weight-0-0").fill("160")
            tid(page, "history-detail-save-button").click()
            tid(page, "history-detail-saved-banner").wait_for(state="visible", timeout=10000)
            tid(page, "history-detail-back-button").click()
            tid(page, "history-screen").wait_for(state="visible", timeout=10000)

            print("[9/9] Settings -> CC BY-SA 4.0 check, Export/Import dry-run, Light theme spot-check")
            tid(page, "tab-settings").click()
            tid(page, "settings-screen").wait_for(state="visible", timeout=10000)
            credits_text = tid(page, "settings-credits-attribution").inner_text()
            assert_true("CC BY-SA 4.0" in credits_text, "Expected CC BY-SA 4.0 attribution in Settings")
            assert_true("repdb" not in credits_text.lower(), "Found forbidden RepDB credit in Settings")

            tid(page, "settings-export-button").click()
            tid(page, "backup-export-modal").wait_for(state="visible", timeout=8000)
            exported_json = tid(page, "backup-export-json-input").input_value()
            parsed = json.loads(exported_json)
            assert_true(len(parsed.get("sessions", [])) == 2, f"Expected 2 exported sessions, got {len(parsed.get('sessions', []))}")
            tid(page, "backup-export-close-button").click()

            tid(page, "settings-import-button").click()
            tid(page, "backup-import-modal").wait_for(state="visible", timeout=8000)
            tid(page, "backup-import-json-input").fill(exported_json)
            tid(page, "backup-import-validate-button").click()
            tid(page, "backup-import-preview").wait_for(state="visible", timeout=8000)
            preview_sessions = tid(page, "backup-preview-sessions-count").inner_text().strip()
            assert_true("2" in preview_sessions, f"Expected preview sessions count containing '2', got '{preview_sessions}'")
            tid(page, "backup-import-merge-button").click()
            tid(page, "settings-backup-status").wait_for(state="visible", timeout=8000)

            tid(page, "settings-theme-light").click()
            page.wait_for_timeout(300)
            tid(page, "tab-dashboard").click()
            tid(page, "dashboard-screen").wait_for(state="visible", timeout=10000)
            page.wait_for_timeout(300)
            save_shot(page, "01-dashboard-light.png")

            browser.close()
    finally:
        server.shutdown()
        server.server_close()

    print(f"\nWarnings ({len(console_warnings)}):")
    for w in console_warnings[:10]:
        print(f"  WARN: {w}")

    if console_errors or page_errors:
        print(f"\nConsole errors ({len(console_errors)}):")
        for err in console_errors:
            print(f"  ERROR: {err}")
        print(f"Page errors ({len(page_errors)}):")
        for err in page_errors:
            print(f"  PAGEERROR: {err}")
        sys.exit(1)

    print("\nPASS: Full P0 Playwright journey succeeded with 0 console errors and 0 page errors.")


if __name__ == "__main__":
    run_journey()
