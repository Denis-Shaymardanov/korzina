#!/usr/bin/env python3
"""Fetch public product prices from openly accessible catalog pages.

This collector intentionally does not log in, bypass access controls, or
pretend online catalog prices are shelf prices at a particular store.
"""
from __future__ import annotations

import json
import re
import time
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from html.parser import HTMLParser
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "data" / "prices.json"
USER_AGENT = "KorzinaAramilPriceMonitor/1.0 (+https://github.com/Denis-Shaymardanov/korzina)"
CHIZHIK = "https://chizhik.club"
MAX_SITEMAP_URLS = 3000
MAX_PRODUCT_PAGES = 800
SITEMAP_ERRORS = []


def fetch(url: str, timeout: int = 20) -> bytes:
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT, "Accept": "text/html,application/xml,application/json;q=0.9,*/*;q=0.8"})
    with urllib.request.urlopen(req, timeout=timeout) as response:
        if response.status != 200:
            raise RuntimeError(f"HTTP {response.status}: {url}")
        return response.read()


def discover_sitemaps() -> list[str]:
    found = []
    try:
        robots = fetch(CHIZHIK + "/robots.txt").decode("utf-8", "replace")
        found.extend(re.findall(r"(?im)^sitemap:\s*(https?://\S+)", robots))
    except Exception as exc:
        SITEMAP_ERRORS.append(f"robots.txt: {exc}")
        print(f"robots.txt unavailable: {exc}")
    if not found:
        found = [CHIZHIK + "/sitemap.xml"]
    return list(dict.fromkeys(found))


def sitemap_urls() -> list[str]:
    queue = discover_sitemaps()
    seen_maps, urls = set(), []
    while queue and len(seen_maps) < 20 and len(urls) < MAX_SITEMAP_URLS:
        sitemap = queue.pop(0)
        if sitemap in seen_maps:
            continue
        seen_maps.add(sitemap)
        try:
            root = ET.fromstring(fetch(sitemap))
            for node in root.iter():
                if node.tag.endswith("}sitemap"):
                    loc = next((c.text for c in node if c.tag.endswith("}loc")), None)
                    if loc and loc not in seen_maps:
                        queue.append(loc)
                elif node.tag.endswith("}url"):
                    loc = next((c.text for c in node if c.tag.endswith("}loc")), None)
                    if loc and urllib.parse.urlparse(loc).netloc.endswith("chizhik.club"):
                        urls.append(loc)
        except Exception as exc:
            SITEMAP_ERRORS.append(f"{sitemap}: {exc}")
            print(f"Sitemap failed {sitemap}: {exc}")
    return list(dict.fromkeys(urls))[:MAX_SITEMAP_URLS]


class JsonLdParser(HTMLParser):
    def __init__(self):
        super().__init__()
        self.in_jsonld = False
        self.parts = []
        self.documents = []

    def handle_starttag(self, tag, attrs):
        if tag.lower() == "script" and dict(attrs).get("type", "").lower() == "application/ld+json":
            self.in_jsonld = True
            self.parts = []

    def handle_data(self, data):
        if self.in_jsonld:
            self.parts.append(data)

    def handle_endtag(self, tag):
        if tag.lower() == "script" and self.in_jsonld:
            raw = "".join(self.parts).strip()
            self.in_jsonld = False
            if raw:
                try:
                    self.documents.append(json.loads(raw))
                except json.JSONDecodeError:
                    pass


def walk_json(value):
    if isinstance(value, dict):
        yield value
        for child in value.values():
            yield from walk_json(child)
    elif isinstance(value, list):
        for child in value:
            yield from walk_json(child)


def product_from_page(url: str, html: bytes, captured: str):
    parser = JsonLdParser()
    parser.feed(html.decode("utf-8", "replace"))
    for document in parser.documents:
        for obj in walk_json(document):
            types = obj.get("@type", [])
            if isinstance(types, str):
                types = [types]
            if "Product" not in types:
                continue
            name = obj.get("name")
            offers = obj.get("offers", {})
            if isinstance(offers, list):
                offer_list = offers
            elif isinstance(offers, dict) and "@type" in offers and offers.get("@type") == "AggregateOffer":
                offer_list = [offers]
            elif isinstance(offers, dict):
                offer_list = [offers]
            else:
                offer_list = []
            for offer in offer_list:
                raw_price = offer.get("price") or offer.get("lowPrice")
                try:
                    price = float(str(raw_price).replace(",", "."))
                except (TypeError, ValueError):
                    continue
                if not name or price <= 0:
                    continue
                availability = str(offer.get("availability", "")).lower()
                stock = "out_of_stock" if "outofstock" in availability else "in_stock" if availability else "unknown"
                return {
                    "product_name": str(name).strip(),
                    "store_id": "chizhik",
                    "price": round(price, 2),
                    "currency": str(offer.get("priceCurrency", "RUB")),
                    "price_type": "online_catalog",
                    "source_url": url,
                    "captured_at": captured,
                    "store_address": "Щорса, 55а, Арамиль",
                    "store_verified": False,
                    "availability": stock,
                    "notes": "Публичная каталожная цена Чижика; не подтверждена для магазина на Щорса, 55а."
                }
    return None


def main():
    data = json.loads(OUT.read_text(encoding="utf-8"))
    captured = datetime.now(timezone.utc).isoformat(timespec="seconds")
    urls = sitemap_urls()
    print(f"Discovered {len(urls)} public Chizhik URLs")
    records, failures = {}, 0
    product_urls = [u for u in urls if "/product/" in urllib.parse.urlparse(u).path][:MAX_PRODUCT_PAGES]
    for index, url in enumerate(product_urls, 1):
        try:
            record = product_from_page(url, fetch(url), captured)
            if record:
                key = (record["product_name"].casefold(), record["store_id"])
                records[key] = record
        except (urllib.error.URLError, TimeoutError, RuntimeError, ValueError) as exc:
            failures += 1
            print(f"Skip {url}: {exc}")
        if index % 50 == 0:
            print(f"Checked {index}/{len(product_urls)} product pages; parsed {len(records)}")
        time.sleep(0.15)

    # Keep only newly collected public catalog records. Never retain stale values
    # as current prices if the source cannot be reached on a later run.
    if records:
        data["prices"] = list(records.values())
        data["updated_at"] = captured
    data["status"] = "catalog-data-available-unverified" if records else ("stale-catalog-data" if data.get("prices") else "source-unavailable-or-no-public-product-jsonld")
    message = ("Собраны только публичные каталожные цены Чижика. Они не подтверждают цену в конкретном магазине Арамиля и не используются как цена на полке." if records else ("Источник не отдал публичный каталог: " + "; ".join(SITEMAP_ERRORS) if SITEMAP_ERRORS else "В публичном sitemap не найдено товарных страниц с Product/Offer JSON-LD."))
    data["collection"] = {
        "last_attempt_at": captured,
        "source": CHIZHIK + "/catalog/",
        "source_type": "public_product_jsonld",
        "records_collected": len(records),
        "product_pages_checked": len(product_urls),
        "failures": failures,
        "store_price_verified": False,
        "message": message
    }
    OUT.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Saved {len(records)} public catalog records; failures={failures}")


if __name__ == "__main__":
    main()
