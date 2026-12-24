import asyncio
import os
import re
from datetime import datetime, timezone
from typing import Dict, List, Set, Tuple

import httpx
from playwright.async_api import async_playwright

SUPABASE_URL = os.environ["SUPABASE_URL"].strip().rstrip("/")
SUPABASE_KEY = os.environ["SUPABASE_SERVICE_ROLE_KEY"].strip()

SB_HEADERS = {
    "apikey": SUPABASE_KEY,
    "Authorization": f"Bearer {SUPABASE_KEY}",
    "Content-Type": "application/json",
    "Prefer": "resolution=merge-duplicates,return=minimal",
}

BAD_WORDS = (
    "FUND", "MIDCAP", "MID CAP", "SMALLCAP", "SMALL CAP",
    "LARGECAP", "LARGE CAP", "FLEXICAP", "MULTI CAP",
    "INDEX", "ETF", "DIRECT", "REGULAR", "PLAN", "SCHEME",
    "GROWTH", "IDCW", "TOTAL", "CASH", "TREPS", "NET CURRENT",
)


async def fetch_tracked_funds(client: httpx.AsyncClient) -> List[Dict]:
    r = await client.get(
        f"{SUPABASE_URL}/rest/v1/mf_funds",
        headers=SB_HEADERS,
        params={"select": "*", "is_active": "eq.true", "order": "fund_name.asc"},
    )
    r.raise_for_status()
    return r.json()


async def resolve_nse_symbol(client: httpx.AsyncClient, company_name: str) -> str:
    clean_q = re.sub(r"\b(LIMITED|LTD\.?|INDIA|PVT\.?|THE)\b", "", company_name, flags=re.I).strip()
    try:
        yr = await client.get(
            "https://query2.finance.yahoo.com/v1/finance/search",
            params={"q": clean_q, "quotesCount": 3, "newsCount": 0},
            headers={"User-Agent": "Mozilla/5.0"},
        )
        if yr.status_code == 200:
            for q in yr.json().get("quotes", []):
                s = str(q.get("symbol") or "")
                if s.endswith(".NS"):
                    return s.replace(".NS", "").upper()
    except Exception:
        pass
    return re.sub(r"[^A-Z0-9&-]", "", clean_q.upper())[:15]


async def scrape_fund_holdings(page, url: str) -> List[Tuple[str, float]]:
    await page.goto(url, wait_until="networkidle", timeout=45000)
    await page.wait_for_timeout(2000)

    # Agar "View All" / "Show More" / "Load More" button ho to click karo
    for label in (
        "View all Equity Holdings",
        "View All Equity Holdings",
        "View All Holdings",
        "View All",
        "Show All",
        "Load More",
        "See All",
        "All Holdings",
    ):
        try:
            btn = page.get_by_text(label, exact=False).first
            if await btn.count() > 0:
                await btn.scroll_into_view_if_needed()
                if await btn.is_visible(timeout=2000):
                    await btn.click()
                    await page.wait_for_timeout(2500)
                    break
        except Exception:
            pass

    rows_raw = await page.eval_on_selector_all(
        "table tr",
        """trs => trs.map(tr =>
            Array.from(tr.querySelectorAll('td')).map(td => td.innerText.trim())
        )""",
    )

    found: List[Tuple[str, float]] = []
    seen_names: Set[str] = set()
    for tds in rows_raw:
        if len(tds) < 2:
            continue
        raw_name = re.sub(r"\s+", " ", tds[0]).strip()
        name_up = raw_name.upper()
        if not raw_name or len(raw_name) < 3 or any(bw in name_up for bw in BAD_WORDS):
            continue
        if name_up in seen_names:
            continue

        pct_str = next((c for c in tds[1:] if "%" in c), "")
        if not pct_str:
            continue
        try:
            wt = float(pct_str.replace("%", "").replace(",", "").strip())
            if 0.05 <= wt <= 20.0:
                seen_names.add(name_up)
                found.append((raw_name, round(wt, 2)))
        except ValueError:
            continue

    return found


async def main():
    snap_month = datetime.now(timezone.utc).strftime("%Y-%m")
    now_iso = datetime.now(timezone.utc).isoformat()

    async with httpx.AsyncClient(timeout=15.0) as client:
        funds = await fetch_tracked_funds(client)
        print(f"Loaded {len(funds)} active funds from Supabase.")

        async with async_playwright() as p:
            browser = await p.chromium.launch(headless=True)
            context = await browser.new_context(
                user_agent=(
                    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
                    "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36"
                )
            )
            page = await context.new_page()

            for f in funds:
                fname = f.get("fund_name", "")
                url = f.get("source_url") or ""
                if not url:
                    print(f"[SKIP] {fname}: no source_url")
                    continue

                try:
                    raw_rows = await scrape_fund_holdings(page, url)
                    if len(raw_rows) < 3:
                        print(f"[WARN] {fname}: only {len(raw_rows)} rows found")
                        continue

                    seen_syms: Set[str] = set()
                    saved = 0
                    for raw_name, wt_val in raw_rows:
                        sym = await resolve_nse_symbol(client, raw_name)
                        sym_clean = re.sub(r"[^A-Z0-9&-]", "", sym.upper())
                        if not sym_clean or len(sym_clean) > 15 or sym_clean in seen_syms:
                            continue
                        seen_syms.add(sym_clean)

                        payload = {
                            "fund_name": fname,
                            "category": f.get("category", "MIDCAP"),
                            "style": f.get("style", "GROWTH"),
                            "symbol": sym_clean,
                            "weight_pct": wt_val,
                            "month_change_pct": 0.0,
                            "snapshot_month": snap_month,
                            "updated_at": now_iso,
                        }
                        ur = await client.post(
                            f"{SUPABASE_URL}/rest/v1/mf_holdings_snapshot",
                            headers=SB_HEADERS,
                            params={"on_conflict": "fund_name,symbol,snapshot_month"},
                            json=payload,
                        )
                        if ur.status_code in (200, 201, 204):
                            saved += 1

                    print(f"[OK] {fname}: saved {saved} unique stocks")
                except Exception as ex:
                    print(f"[ERR] {fname}: {ex}")

            await browser.close()


if __name__ == "__main__":
    asyncio.run(main())
