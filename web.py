import os
from pathlib import Path

from flask import Flask, Response, abort, redirect, request, send_from_directory, url_for

from daily_flyer.orchestrator import build_daily_page
from daily_flyer.renderer import build_html
from daily_flyer.theme_validation import ThemeNotFoundError, ThemeValidationError

app = Flask(__name__)
REPO_ROOT = Path(__file__).resolve().parent

from daily_flyer.sports import create_sports_blueprint
app.register_blueprint(create_sports_blueprint(REPO_ROOT / "daily_flyer" / "themes" / "pocket_sports_assets"))
from daily_flyer.sports_rooms import create_hockey_rooms_blueprint, create_soccer_rooms_blueprint
app.register_blueprint(create_hockey_rooms_blueprint(REPO_ROOT))
app.register_blueprint(create_soccer_rooms_blueprint(REPO_ROOT))

DEFAULT_THEME = os.environ.get("DEFAULT_THEME", "irish_today")
THEME_ROUTE_ALIASES = {
    "irish_today": "irish_today_improved_layout",
    "irish_today_improved": "irish_today_improved_layout",
    "irish_today_visual_lab": "irish_today_visual_lab_debug_safe",
}


def _normalize_theme_name(raw: str | None) -> str:
    """Return a Python module-safe Daily Flyer theme name.

    Render env vars and URLs are easy places to type theme names with hyphens
    (`topic-signal-daily`), while Daily Flyer theme modules use underscores
    (`topic_signal_daily`). Accept both spellings at the web boundary.
    """
    theme_name = (raw or DEFAULT_THEME).strip().replace("-", "_")
    if not theme_name:
        theme_name = DEFAULT_THEME.strip().replace("-", "_")

    if not theme_name.replace("_", "").isalnum():
        abort(400, description="Invalid theme name.")

    return THEME_ROUTE_ALIASES.get(theme_name, theme_name)


# Backward-compatible name for existing tests/imports.
_clean_theme_name = _normalize_theme_name


def _parse_seed(raw: str | None) -> int | None:
    value = (raw or "").strip()
    if not value:
        return None
    try:
        return int(value)
    except ValueError:
        abort(400, description="Invalid seed value.")


@app.route("/")
def home():
    theme_name = _normalize_theme_name(request.args.get("theme"))
    if theme_name == "pocket_sports" or (
        theme_name in {"pocket_hockey", "pocket_soccer", "pocket_gridiron"}
        and not request.args.get("theme")
    ):
        return redirect(url_for("pocket_sports.hub"))
    if theme_name in {"pocket_hockey", "pocket_soccer", "pocket_sports"}:
        sport = "soccer" if theme_name == "pocket_soccer" else "hockey"
        return redirect(f"/sports/?sport={sport}")
    if theme_name == "pocket_gridiron":
        return redirect(url_for("pocket_gridiron"))
    date_str = (request.args.get("date") or "").strip() or None
    seed = _parse_seed(request.args.get("seed"))

    try:
        context = build_daily_page(
            theme_name=theme_name,
            date_str=date_str,
            seed=seed,
        )
    except ThemeNotFoundError as exc:
        abort(400, description=str(exc))
    except ThemeValidationError as exc:
        abort(400, description=str(exc))
    except ValueError as exc:
        abort(400, description=str(exc) or "Invalid request.")

    html = build_html(context)
    return Response(html, mimetype="text/html")


@app.route("/daily_flyer/<path:filename>")
def daily_flyer_static(filename: str):
    return send_from_directory(REPO_ROOT / "daily_flyer", filename)

@app.route("/gridiron/", defaults={"filename": "index.html"})
@app.route("/gridiron/<path:filename>")
def pocket_gridiron(filename: str):
    from daily_flyer.themes.pocket_gridiron import ASSET_DIR, fetch_roster
    if filename == "api/roster":
        try:
            text, fetched_at = fetch_roster()
        except (OSError, ValueError, RuntimeError):
            return {"error": "Roster source unavailable; keep the working snapshot."}, 503
        return Response(text, mimetype="text/csv", headers={
            "X-Roster-Fetched-At": fetched_at,
            "Cache-Control": "public, max-age=3600",
        })
    return send_from_directory(ASSET_DIR, filename)
