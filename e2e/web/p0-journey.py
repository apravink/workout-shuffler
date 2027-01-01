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
            tid(page, "onboarding-bodyweight-card").wait_for(state="visible", timeout=8000)
            page.wait_for_timeout(250)
            save_shot(page, "00b-onboarding-bodyweight.png")
            tid(page, "onboarding-bodyweight-skip").click()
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

            print("[4/9] Routine Editor (proportional dot-free SVGs, drag reorder, lock, muscle summary)")
            tid(page, "routine-slot-card-0").wait_for(state="visible", timeout=10000)
            page.wait_for_timeout(600)
            media_loc = tid(page, "routine-slot-media-0")
            media_svgs = media_loc.locator("svg").count()
            assert_true(media_svgs >= 1, f"Expected SVG inside routine-slot-media-0, got {media_svgs}")
            media_box = media_loc.bounding_box()
            assert_true(media_box is not None, "Expected bounding box for routine-slot-media-0")
            assert_true(
                media_box["width"] >= 76 and abs(media_box["width"] - media_box["height"]) <= 2,
                f"Expected square SVG >= 76px, got {media_box}",
            )
            dots_count = page.locator('[data-testid="routine-slot-media-0-dots"]').count()
            assert_true(dots_count == 0, f"Expected 0 carousel dots on SVG, got {dots_count}")
            tid(page, "routine-editor-muscle-summary").wait_for(state="visible")
            slot0_orig_name = tid(page, "routine-slot-name-0").inner_text().strip()
            slot1_orig_name = tid(page, "routine-slot-name-1").inner_text().strip()

            # Drag slot 0 downward past slot 1 using the tactile top-left handle.
            handle0_box = tid(page, "routine-slot-drag-handle-0").bounding_box()
            assert_true(handle0_box is not None, "Expected drag handle bounding box for slot 0")
            hx = handle0_box["x"] + handle0_box["width"] / 2
            hy = handle0_box["y"] + handle0_box["height"] / 2
            page.mouse.move(hx, hy)
            page.mouse.down()
            page.mouse.move(hx, hy + 340, steps=16)
            page.wait_for_timeout(120)
            page.mouse.up()
            page.wait_for_timeout(350)
            after_drag_0 = tid(page, "routine-slot-name-0").inner_text().strip()
            assert_true(
                after_drag_0 == slot1_orig_name,
                f"Expected drag reorder to put '{slot1_orig_name}' at slot 0, got '{after_drag_0}'",
            )

            # Drag the displaced exercise back up from slot 1 to slot 0 to restore baseline order.
            handle1_box = tid(page, "routine-slot-drag-handle-1").bounding_box()
            assert_true(handle1_box is not None, "Expected drag handle bounding box for slot 1")
            hx1 = handle1_box["x"] + handle1_box["width"] / 2
            hy1 = handle1_box["y"] + handle1_box["height"] / 2
            page.mouse.move(hx1, hy1)
            page.mouse.down()
            page.mouse.move(hx1, hy1 - 340, steps=16)
            page.wait_for_timeout(120)
            page.mouse.up()
            page.wait_for_timeout(350)
            restored_0 = tid(page, "routine-slot-name-0").inner_text().strip()
            assert_true(
                restored_0 == slot0_orig_name,
                f"Expected drag restore to put '{slot0_orig_name}' back at slot 0, got '{restored_0}'",
            )

            # Verify streamlined Exercise Detail View empty state (User Fix #1).
            tid(page, "routine-slot-detail-0").click()
            tid(page, "exercise-detail-name").wait_for(state="visible", timeout=10000)
            detail_name = tid(page, "exercise-detail-name").inner_text().strip()
            assert_true(
                detail_name == slot0_orig_name,
                f"Expected detail name '{slot0_orig_name}', got '{detail_name}'",
            )
            detail_media_card = tid(page, "exercise-detail-media-card")
            assert_true(
                detail_media_card.locator("svg").count() >= 1,
                "Expected SVG inside exercise-detail-media-card",
            )
            assert_true(
                page.locator('[data-testid="exercise-detail-frame-counter"]').count() == 0,
                "Expected frame counter removed from Exercise Detail",
            )
            assert_true(
                page.locator('[data-testid="exercise-detail-play-toggle"]').count() == 0,
                "Expected play/pause toggle removed from Exercise Detail",
            )
            assert_true(
                page.locator('[data-testid="exercise-detail-thumb-0"]').count() == 0,
                "Expected thumbnail strip removed from Exercise Detail",
            )
            empty_history_text = tid(page, "exercise-detail-empty-history").inner_text().strip()
            assert_true(
                "No workouts logged yet" in empty_history_text,
                f"Expected 'No workouts logged yet', got '{empty_history_text}'",
            )
            save_shot(page, "07-exercise-detail-empty.png")
            tid(page, "exercise-detail-back").click()
            tid(page, "routine-slot-card-0").wait_for(state="visible", timeout=10000)

            # Verify superset link/unlink connector in Routine Editor (FR-RTN-003).
            tid(page, "routine-superset-toggle-0").click()
            tid(page, "routine-slot-superset-badge-0").wait_for(state="visible", timeout=8000)
            tid(page, "routine-slot-superset-badge-1").wait_for(state="visible", timeout=8000)
            page.wait_for_timeout(200)
            save_shot(page, "03b-routine-editor-superset.png")
            tid(page, "routine-superset-toggle-0").click()
            page.wait_for_timeout(200)
            assert_true(
                tid_prefix(page, "routine-slot-superset-badge-").count() == 0,
                "Expected superset badges cleared after unlink",
            )

            # Lock slot 0 so Shuffle must preserve it.
            tid(page, "routine-slot-lock-0").click()
            page.wait_for_timeout(200)
            tid(page, "routine-editor-save-button").click()
            page.wait_for_timeout(400)
            save_shot(page, "03-routine-editor.png")

            # Navigate back to Routines tab to capture populated 02-routines.png and test 3-dot tooltip dropdown.
            tid(page, "routine-editor-back-button").click()
            tid(page, "routines-list").wait_for(state="visible", timeout=10000)
            page.wait_for_timeout(300)
            assert_true(
                tid_prefix(page, "routine-edit-button-").count() == 0,
                "Expected standalone Edit button to be removed from routine cards",
            )
            save_shot(page, "02-routines.png")

            menu_btn_box = tid_prefix(page, "routine-menu-button-").first.bounding_box()
            tid_prefix(page, "routine-menu-button-").first.click()
            tid(page, "routines-options-dropdown").wait_for(state="visible", timeout=8000)
            page.wait_for_timeout(200)
            dropdown_box = tid(page, "routines-options-dropdown").bounding_box()
            assert_true(
                dropdown_box is not None and dropdown_box["width"] < 240,
                f"Expected compact tooltip dropdown width < 240px, got {dropdown_box}",
            )
            if menu_btn_box is not None and dropdown_box is not None:
                assert_true(
                    abs((dropdown_box["x"] + dropdown_box["width"]) - (menu_btn_box["x"] + menu_btn_box["width"])) < 32,
                    f"Expected dropdown right-aligned near menu button: menu={menu_btn_box}, dropdown={dropdown_box}",
                )
            assert_true(
                tid(page, "routines-menu-edit-button").is_visible()
                and tid(page, "routines-menu-rename-button").is_visible()
                and tid(page, "routines-menu-delete-button").is_visible(),
                "Expected Edit, Rename, and Delete rows inside routines-options-dropdown",
            )
            save_shot(page, "02c-routines-menu.png")

            # Verify Edit inside dropdown navigates to Routine Editor cleanly.
            tid(page, "routines-menu-edit-button").click()
            tid(page, "routine-slot-card-0").wait_for(state="visible", timeout=10000)
            tid(page, "routine-editor-back-button").click()
            tid(page, "routines-list").wait_for(state="visible", timeout=10000)

            tid_prefix(page, "routine-menu-button-").first.click()
            tid(page, "routines-options-dropdown").wait_for(state="visible", timeout=8000)
            tid(page, "routines-menu-rename-button").click()
            tid(page, "routines-rename-modal").wait_for(state="visible", timeout=8000)
            tid(page, "routines-rename-input").fill("Novice 5x5 — Renamed")
            tid(page, "routines-rename-save").click()
            tid(page, "routines-rename-modal").wait_for(state="hidden", timeout=8000)
            page.wait_for_timeout(250)
            renamed_text = tid_prefix(page, "routine-name-").first.inner_text().strip()
            assert_true(
                renamed_text == "Novice 5x5 — Renamed",
                f"Expected renamed routine 'Novice 5x5 — Renamed', got '{renamed_text}'",
            )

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
            # Spot-check switching to Adventurous (FR-RTN-003 superset_swap path) and back to Balanced.
            tid(page, "shuffle-intensity-adventurous").click()
            page.wait_for_timeout(450)
            tid(page, "shuffle-intensity-balanced").click()
            page.wait_for_timeout(450)

            print("[6/9] Accept Shuffle -> lands on Routines, Start launches shuffled workout")
            tid(page, "shuffle-accept-button").click()
            tid(page, "routines-screen").wait_for(state="visible", timeout=10000)
            tid(page, "routines-list").wait_for(state="visible", timeout=10000)
            page.wait_for_timeout(300)
            assert_true(
                tid_prefix(page, "active-workout-dock").count() == 0,
                "Expected Accept to land on Routines without launching Active Workout",
            )
            tid_prefix(page, "routine-start-button-").first.click()
            tid(page, "active-workout-dock").wait_for(state="visible", timeout=10000)
            tid(page, "active-workout-shuffled-badge").wait_for(state="visible", timeout=10000)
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

            # Test Global Sticky Active Workout Bar when minimized to another screen (User Fix #2).
            tid(page, "active-workout-minimize-button").click()
            tid(page, "global-active-workout-bar").wait_for(state="visible", timeout=10000)
            tid(page, "global-workout-status-dot").wait_for(state="visible", timeout=8000)
            tid(page, "global-workout-elapsed").wait_for(state="visible", timeout=8000)
            tid(page, "global-workout-rest-timer").wait_for(state="visible", timeout=8000)
            tid(page, "global-workout-pause-button").click()
            page.wait_for_timeout(200)
            assert_true(
                "RESUME" in tid(page, "global-workout-pause-button").inner_text().upper(),
                "Expected global bar button to switch to RESUME when paused",
            )
            save_shot(page, "05c-global-workout-bar.png")
            tid(page, "global-workout-pause-button").click()
            page.wait_for_timeout(200)
            assert_true(
                "PAUSE" in tid(page, "global-workout-pause-button").inner_text().upper(),
                "Expected global bar button to switch back to PAUSE when resumed",
            )
            tid(page, "global-workout-elapsed").click()
            tid(page, "active-workout-dock").wait_for(state="visible", timeout=10000)

            # Test + Add Exercise modal opens, inline Exercise Detail works, and closes cleanly.
            tid(page, "active-workout-add-exercise-button").click()
            tid(page, "add-exercise-modal").wait_for(state="visible", timeout=8000)
            tid_prefix(page, "add-exercise-info-").first.click()
            tid(page, "exercise-detail-name").wait_for(state="visible", timeout=8000)
            tid(page, "exercise-detail-back").click()
            tid(page, "add-exercise-modal").wait_for(state="visible", timeout=8000)
            tid(page, "add-exercise-modal-close").click()
            page.wait_for_timeout(200)

            # Test mid-workout Exercise Detail navigation preserves active workout state.
            tid_prefix(page, "active-exercise-detail-").first.click()
            tid(page, "exercise-detail-name").wait_for(state="visible", timeout=10000)
            tid(page, "exercise-detail-back").click()
            tid(page, "active-workout-dock").wait_for(state="visible", timeout=10000)
            tid(page, "rest-timer-display").wait_for(state="visible", timeout=10000)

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

            print("[8/9] History tab -> Trends chart -> edit session -> Exercise Detail 1RM & PB")
            tid(page, "summary-done-button").click()
            tid(page, "dashboard-screen").wait_for(state="visible", timeout=10000)
            tid(page, "tab-history").click()
            tid(page, "history-screen").wait_for(state="visible", timeout=10000)
            tid(page, "history-trends-card").wait_for(state="visible", timeout=10000)
            page.wait_for_timeout(300)
            save_shot(page, "08-history-trends.png")
            tid_prefix(page, "history-session-row-").first.click()
            tid(page, "history-detail-screen").wait_for(state="visible", timeout=10000)
            tid(page, "history-set-weight-0-0").fill("160")
            tid(page, "history-detail-save-button").click()
            tid(page, "history-detail-saved-banner").wait_for(state="visible", timeout=10000)

            # Verify streamlined Exercise Detail View 1RM graph & Personal Best card (User Fix #1).
            tid(page, "history-exercise-detail-0").click()
            tid(page, "exercise-detail-name").wait_for(state="visible", timeout=10000)
            tid(page, "exercise-detail-1rm-chart").wait_for(state="visible", timeout=10000)
            tid(page, "exercise-detail-pr-card").wait_for(state="visible", timeout=10000)
            pr_1rm_text = tid(page, "exercise-detail-pr-1rm").inner_text().strip()
            pr_days_text = tid(page, "exercise-detail-pr-days").inner_text().strip()
            assert_true(
                "192" in pr_1rm_text,
                f"Expected Epley 1RM '192' from 160 lb x 6, got '{pr_1rm_text}'",
            )
            assert_true(
                "0 days" in pr_days_text,
                f"Expected '0 days' for today's PR, got '{pr_days_text}'",
            )
            assert_true(
                tid_prefix(page, "exercise-history-session-").count() == 0,
                "Expected old multi-card Personal History list removed",
            )
            page.wait_for_timeout(250)
            save_shot(page, "07b-exercise-detail-history.png")
            tid(page, "exercise-detail-back").click()
            tid(page, "history-detail-screen").wait_for(state="visible", timeout=10000)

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

            # Verify 3-dot Delete removes the routine while keeping historical sessions intact.
            tid(page, "tab-routines").click()
            tid(page, "routines-list").wait_for(state="visible", timeout=10000)
            tid_prefix(page, "routine-menu-button-").first.click()
            tid(page, "routines-options-dropdown").wait_for(state="visible", timeout=8000)
            tid(page, "routines-menu-delete-button").click()
            tid(page, "routines-delete-modal").wait_for(state="visible", timeout=8000)
            tid(page, "routines-delete-confirm").click()
            tid(page, "routines-empty-card").wait_for(state="visible", timeout=10000)

            tid(page, "tab-history").click()
            tid(page, "history-screen").wait_for(state="visible", timeout=10000)
            remaining_sessions = tid_prefix(page, "history-session-row-").count()
            assert_true(
                remaining_sessions == 2,
                f"Expected 2 history sessions preserved after routine delete, got {remaining_sessions}",
            )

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
