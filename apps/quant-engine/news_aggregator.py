"""
Dynamic BYOK News Aggregator.
Reads active keys from Supabase api_keys_vault and normalizes across providers.
"""
from __future__ import annotations
import httpx
import feedparser
from typing import List, Dict, Any, Optional
from datetime import datetime, timezone
from tenacity import retry, stop_after_attempt, wait_exponential
from config import get_settings
from supabase import create_client, Client

settings = get_settings()
supabase: Client = create_client(settings.SUPABASE_URL, settings.SUPABASE_SERVICE_ROLE_KEY)

PROVIDER_ADAPTERS = {
    "newsdata": {
        "base": "https://newsdata.io/api/1/news",
        "params": lambda key, q: {"apikey": key, "q": q, "language": "en", "country": "in"}
    },
    "gnews": {
        "base": "https://gnews.io/api/v4/search",
        "params": lambda key, q: {"token": key, "q": q, "lang": "en", "country": "in", "max": 20}
    },
    "finnhub": {
        "base": "https://finnhub.io/api/v1/company-news",
        "params": lambda key, q: {"token": key, "symbol": q, "from": "2024-01-01", "to": datetime.now().strftime("%Y-%m-%d")}
    },
    "alphavantage": {
        "base": "https://www.alphavantage.co/query",
        "params": lambda key, q: {"function": "NEWS_SENTIMENT", "tickers": q, "apikey": key}
    },
    "nse_bse_rss": {
        "type": "rss",
        "urls": [
            "https://www.nseindia.com/rss/news.xml",
            "https://www.bseindia.com/rss/corp_ann.xml"
        ]
    }
}

@retry(stop=stop_after_attempt(3), wait=wait_exponential(multiplier=1, min=2, max=10))
async def fetch_provider(provider: str, api_key: str, query: str) -> List[Dict[str, Any]]:
    adapter = PROVIDER_ADAPTERS.get(provider.lower())
    if not adapter:
        return []

    if adapter.get("type") == "rss":
        items = []
        for url in adapter["urls"]:
            feed = feedparser.parse(url)
            for entry in feed.entries[:15]:
                items.append({
                    "title": entry.get("title", ""),
                    "summary": entry.get("summary", entry.get("description", "")),
                    "url": entry.get("link", ""),
                    "published_at": entry.get("published", datetime.now(timezone.utc).isoformat()),
                    "source": provider
                })
        return items

    async with httpx.AsyncClient(timeout=20.0) as client:
        params = adapter["params"](api_key, query)
        resp = await client.get(adapter["base"], params=params)
        resp.raise_for_status()
        data = resp.json()

        # Normalize
        items = []
        if provider.lower() == "newsdata":
            for a in data.get("results", []):
                items.append({
                    "title": a.get("title"),
                    "summary": a.get("description"),
                    "url": a.get("link"),
                    "published_at": a.get("pubDate"),
                    "source": "NewsData.io"
                })
        elif provider.lower() == "gnews":
            for a in data.get("articles", []):
                items.append({
                    "title": a.get("title"),
                    "summary": a.get("description"),
                    "url": a.get("url"),
                    "published_at": a.get("publishedAt"),
                    "source": "GNews"
                })
        # Add more normalizers as needed
        return items

async def get_active_keys(owner_id: str) -> List[Dict[str, Any]]:
    res = supabase.table("api_keys_vault").select("*").eq("owner_id", owner_id).eq("is_active", True).execute()
    return res.data or []

async def aggregate_and_store(owner_id: str, symbols: List[str]) -> int:
    keys = await get_active_keys(owner_id)
    inserted = 0
    for key_row in keys:
        provider = key_row["provider_name"].lower()
        # In production decrypt api_key_encrypted with pgsodium
        api_key = key_row.get("api_key_plain") or "PLACEHOLDER"  # replace with decrypt

        for symbol in symbols:
            try:
                items = await fetch_provider(provider, api_key, symbol)
                for item in items:
                    if not item.get("title") or not item.get("url"):
                        continue
                    row = {
                        "owner_id": owner_id,
                        "symbol": symbol,
                        "title": item["title"][:500],
                        "summary": (item.get("summary") or "")[:2000],
                        "source": item.get("source", provider),
                        "url": item["url"],
                        "published_at": item.get("published_at"),
                        "raw_payload": item
                    }
                    try:
                        supabase.table("news_feed_items").upsert(row, on_conflict="owner_id,url").execute()
                        inserted += 1
                    except Exception:
                        pass
            except Exception as e:
                print(f"Provider {provider} failed for {symbol}: {e}")
    return inserted
