"""Refresh public Seoul party room listings. No credentials or booking data."""
import csv
import io
import json
import math
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.parse import urlparse
import requests

STATIONS = "https://raw.githubusercontent.com/daehyub71/seoul-subway-insight/main/data/station_coords_canonical.csv"
DISTRICTS = dict(zip(
    "11110 11140 11170 11200 11215 11230 11260 11290 11305 11320 11350 11380 11410 11440 11470 11500 11530 11545 11560 11590 11620 11650 11680 11710 11740".split(),
    "종로구 중구 용산구 성동구 광진구 동대문구 중랑구 성북구 강북구 도봉구 노원구 은평구 서대문구 마포구 양천구 강서구 구로구 금천구 영등포구 동작구 관악구 서초구 강남구 송파구 강동구".split()
))


def search():
    listings = {}
    page = 1
    while True:
        res = requests.get("https://api.spacecloud.kr/search/spaces", timeout=20,
                           params=dict(q="서울 파티룸", order="BEST_DESC", page=page, limit=60))
        res.raise_for_status()
        data = res.json()
        for row in data["result"]:
            if row["cityName"] == "서울":
                listings[str(row["spaceId"])] = row
        if page * 60 >= data["tcnt"]:
            if len(listings) != data["tcnt"]:
                raise ValueError("Search changed during pagination. Retry later.")
            return listings
        page += 1
        time.sleep(.5)


def save(rows, coords):
    stations = [(s["station"].removesuffix("역")+"역", float(s["lat"]), float(s["lng"]))
                for s in csv.DictReader(io.StringIO(coords)) if s["last"] >= "20260601"]
    output = []
    points = {}
    for key, row in rows.items():
        lat, lng = float(row["latitude"]), float(row["longitude"])
        points[key] = [round(lat, 6), round(lng, 6)]
        scale = math.cos(math.radians(lat))
        meters, station = min((math.hypot(y-lat, (x-lng)*scale)*111195, name)
                              for name, y, x in stations)
        thumb = urlparse(row["spaceThumbImageUrl"])
        if thumb.hostname != "formeqly4682.edge.naverncp.com":
            raise ValueError("Check image domain")
        output.append(dict(id=key, name=row["spaceName"].strip(),
                           district=DISTRICTS[row["cortarNo"][:5]], area=row["sectorName"],
                           station=station, meters=round(meters), max=row["maxUser"],
                           tags=" · ".join(row["tags"]), image=thumb.path,
                           hourly=row["minPriceTimeType"], package=row["minPricePackageType"]))
    if len({s["district"] for s in output}) != 25:
        raise ValueError("District coverage incomplete")
    geo = Path("geo.json")
    previous = json.loads(geo.read_text(encoding="utf8"))["points"]
    for venue in json.loads(Path("naver.json").read_text(encoding="utf8")):
        key = venue.get("source", "n" + venue["place"])
        if key in previous:
            points[key] = previous[key]
    geo.write_text(json.dumps(dict(points=points, stations={k:[y,x] for k,y,x in stations}),
                              ensure_ascii=False, separators=(",", ":")), encoding="utf8")
    today = datetime.now(timezone(timedelta(hours=9))).date().isoformat()
    Path("seoul.json").write_text(json.dumps(dict(date=today, listings=output),
                                  ensure_ascii=False, separators=(",", ":")), encoding="utf8")


if __name__ == "__main__":
    stations = requests.get(STATIONS, timeout=20)
    stations.raise_for_status()
    save(search(), stations.content.decode("utf-8-sig"))
