import json
import re
import subprocess
import tempfile
import time
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent
DATA = ROOT / "data.json"
CHROME = r"C:\Program Files\Google\Chrome\Application\chrome.exe"
STATION = {
    "name": "대성리역1번출구",
    "lon": 127.37904611,
    "lat": 37.68392192,
    "x": 583588,
    "y": 1162463,
    "source": "Kakao Map search",
}


def norm(value):
    return re.sub(r"[\s\-.]", "", re.sub(r"\(.*?\)", "", value or "")).lower()


def kakao_json(query):
    url = "https://search.map.kakao.com/mapsearch/map.daum?q={}&callback=jQuery".format(
        urllib.parse.quote(query)
    )
    req = urllib.request.Request(
        url,
        headers={
            "User-Agent": "Mozilla/5.0",
            "Referer": "https://map.kakao.com/",
        },
    )
    text = urllib.request.urlopen(req, timeout=20).read().decode("utf-8")
    text = re.sub(r"^/\*\*/jQuery\(", "", text)
    text = re.sub(r"\);$", "", text)
    return json.loads(text)


def get_place(item):
    queries = [item["name"], item.get("address", ""), f"{item['name']} {item.get('address', '')}"]
    places = []
    for query in [q for q in queries if q.strip()]:
        try:
            data = kakao_json(query)
            places.extend(data.get("place") or [])
            if data.get("address"):
                address = data["address"][0]
                if address.get("lon") and address.get("lat"):
                    return {
                        "name": item["name"],
                        "lon": float(address["lon"]),
                        "lat": float(address["lat"]),
                        "address": item.get("address", ""),
                        "new_address": item.get("address", ""),
                        "last_cate_name": "주소",
                    }
        except Exception:
            pass
        time.sleep(0.15)

    places = [
        p for p in places
        if re.search("가평|남양주", (p.get("address") or "") + " " + (p.get("new_address") or ""))
    ]
    if not places:
        return None

    item_name = norm(item["name"])

    def score(place):
        place_name = norm(place.get("name", ""))
        value = 0
        if place.get("last_cate_name") == "펜션" or place.get("cate_name_depth3") == "펜션":
            value += 100
        if item_name in place_name or place_name in item_name:
            value += 80
        value -= int(place.get("distance") or 999999) / 100000
        return value

    return sorted(places, key=score, reverse=True)[0]


def route_distance(name, lat, lon):
    from_name = urllib.parse.quote("대성리역1번출구")
    to_name = urllib.parse.quote(name)
    url = f"https://map.kakao.com/link/to/{to_name},{lat},{lon}/from/{from_name},37.68392192,127.37904611"
    with tempfile.NamedTemporaryFile(delete=False, suffix=".html") as out:
        out_path = out.name
    with tempfile.NamedTemporaryFile(delete=False, suffix=".txt") as err:
        err_path = err.name
    try:
        args = [
            CHROME,
            "--headless=new",
            "--disable-gpu",
            "--lang=ko-KR",
            "--virtual-time-budget=10000",
            "--dump-dom",
            url,
        ]
        with open(out_path, "w", encoding="utf-8") as stdout, open(err_path, "w", encoding="utf-8") as stderr:
            subprocess.run(args, stdout=stdout, stderr=stderr, timeout=35)
        text = Path(out_path).read_text(encoding="utf-8", errors="ignore")
        match = re.search(
            r'CarRouteSummaryView.*?class="distance"><span class="num">([^<]+)</span><span class="text">([^<]+)</span>',
            text,
            re.S,
        )
        if not match:
            return None
        number = float(match.group(1).replace(",", ""))
        unit = match.group(2)
        km = number / 1000 if unit == "m" else number
        return {"km": round(km, 2), "raw": f"{match.group(1)}{unit}", "url": url}
    finally:
        try:
            Path(out_path).unlink(missing_ok=True)
            Path(err_path).unlink(missing_ok=True)
        except PermissionError:
            pass


def band_for(km):
    if km <= 1:
        return "1km 이내"
    if km <= 1.5:
        return "1.5km 이내"
    if km <= 2:
        return "2km 이내"
    return "2km 이상"


items = json.loads(DATA.read_text(encoding="utf-8"))
updated = []
failed = []

for item in items:
    print(f"-- {item['name']}", flush=True)
    place = get_place(item)
    if not place:
        failed.append({"name": item["name"], "reason": "place"})
        print("   place failed", flush=True)
        continue
    route = route_distance(item["name"], place["lat"], place["lon"])
    if not route:
        failed.append({"name": item["name"], "reason": "route", "place": place.get("name")})
        print(f"   route failed ({place.get('name')})", flush=True)
        continue
    km = route["km"]
    item["stationDistanceKm"] = km
    item["stationDistanceBand"] = band_for(km)
    item["stationDistanceLabel"] = f"대성리역 1번출구 자동차 약 {km:.1f}km"
    item["stationDistanceMethod"] = "카카오맵 자동차 길찾기"
    item["station"] = STATION
    item["mapPlace"] = {
        "name": place.get("name"),
        "lat": float(place["lat"]),
        "lon": float(place["lon"]),
        "address": place.get("address"),
        "roadAddress": place.get("new_address"),
        "source": "Kakao Map search",
    }
    item["mapRouteUrl"] = route["url"]
    updated.append({"name": item["name"], "km": km, "band": item["stationDistanceBand"], "matched": place.get("name")})
    print(f"   {km} km ({place.get('name')})", flush=True)
    time.sleep(0.25)

DATA.write_text(json.dumps(items, ensure_ascii=False, indent=2), encoding="utf-8")

print("=== UPDATED ===")
for row in sorted(updated, key=lambda x: x["km"]):
    print(f"{row['name']}\t{row['km']}\t{row['band']}\t{row['matched']}")
print("=== FAILED ===")
for row in failed:
    print(row)
