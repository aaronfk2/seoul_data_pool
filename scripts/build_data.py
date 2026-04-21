from __future__ import annotations

import csv
import io
import json
import shutil
import zipfile
from collections import defaultdict
from datetime import datetime
from pathlib import Path

import shapefile


ROOT = Path(__file__).resolve().parent.parent
RAW_DIR = ROOT / "data" / "raw"
OUT_DIR = ROOT / "public" / "data"
PROCESSED_DIR = ROOT / "data" / "processed"
BOUNDARY_DIR = PROCESSED_DIR / "sgis_boundary"

DAY_HOURS = {11, 12, 13, 14}
NIGHT_HOURS = {20, 21, 22, 23}
PURPOSE_LABELS = {
    1: "출근",
    2: "등교",
    3: "쇼핑",
    4: "관광",
    5: "병원",
    6: "귀가",
    7: "기타",
}

SEOUL_DISTRICTS = [
    {"district_code": "11110", "sgis_code": "11010", "name": "종로구"},
    {"district_code": "11140", "sgis_code": "11020", "name": "중구"},
    {"district_code": "11170", "sgis_code": "11030", "name": "용산구"},
    {"district_code": "11200", "sgis_code": "11040", "name": "성동구"},
    {"district_code": "11215", "sgis_code": "11050", "name": "광진구"},
    {"district_code": "11230", "sgis_code": "11060", "name": "동대문구"},
    {"district_code": "11260", "sgis_code": "11070", "name": "중랑구"},
    {"district_code": "11290", "sgis_code": "11080", "name": "성북구"},
    {"district_code": "11305", "sgis_code": "11090", "name": "강북구"},
    {"district_code": "11320", "sgis_code": "11100", "name": "도봉구"},
    {"district_code": "11350", "sgis_code": "11110", "name": "노원구"},
    {"district_code": "11380", "sgis_code": "11120", "name": "은평구"},
    {"district_code": "11410", "sgis_code": "11130", "name": "서대문구"},
    {"district_code": "11440", "sgis_code": "11140", "name": "마포구"},
    {"district_code": "11470", "sgis_code": "11150", "name": "양천구"},
    {"district_code": "11500", "sgis_code": "11160", "name": "강서구"},
    {"district_code": "11530", "sgis_code": "11170", "name": "구로구"},
    {"district_code": "11545", "sgis_code": "11180", "name": "금천구"},
    {"district_code": "11560", "sgis_code": "11190", "name": "영등포구"},
    {"district_code": "11590", "sgis_code": "11200", "name": "동작구"},
    {"district_code": "11620", "sgis_code": "11210", "name": "관악구"},
    {"district_code": "11650", "sgis_code": "11220", "name": "서초구"},
    {"district_code": "11680", "sgis_code": "11230", "name": "강남구"},
    {"district_code": "11710", "sgis_code": "11240", "name": "송파구"},
    {"district_code": "11740", "sgis_code": "11250", "name": "강동구"},
]

DISTRICT_BY_CODE = {item["district_code"]: item for item in SEOUL_DISTRICTS}
DISTRICT_BY_SGIS = {item["sgis_code"]: item for item in SEOUL_DISTRICTS}


def ensure_inputs() -> None:
    required = [
        RAW_DIR / "local_people_2024.zip",
        RAW_DIR / "living_flow_latest.zip",
        RAW_DIR / "seoul_resident_population_202412.csv",
        RAW_DIR / "sgis_boundary.zip",
    ]
    missing = [path for path in required if not path.exists()]
    if missing:
        joined = ", ".join(str(path) for path in missing)
        raise SystemExit(
            f"원천 파일이 없습니다: {joined}\n먼저 `npm run data:fetch`를 실행해 주세요."
        )


def read_zip_csv_rows(
    zip_path: Path, member_name: str | None = None, encoding: str = "utf-8-sig"
):
    with zipfile.ZipFile(zip_path) as archive:
        if member_name is None:
            member_name = archive.namelist()[0]
        with archive.open(member_name) as raw:
            text = io.TextIOWrapper(raw, encoding=encoding, newline="")
            reader = csv.DictReader(text)
            for row in reader:
                yield row


def decode_member_name(name: str) -> str:
    try:
        return name.encode("cp437").decode("cp949")
    except Exception:
        return name


def read_local_people() -> dict[str, dict[int, float]]:
    hourly_sums = {code: {hour: 0.0 for hour in range(24)} for code in DISTRICT_BY_CODE}
    hourly_counts = {code: {hour: 0 for hour in range(24)} for code in DISTRICT_BY_CODE}

    for row in read_zip_csv_rows(RAW_DIR / "local_people_2024.zip"):
        district_code = row["adstrd_code_se"]
        if district_code not in DISTRICT_BY_CODE:
            continue

        date_value = datetime.strptime(row["stdr_de_id"], "%Y%m%d")
        if date_value.weekday() >= 5:
            continue

        hour = int(row["tmzon_pd_se"])
        hourly_sums[district_code][hour] += float(row["tot_lvpop_co"])
        hourly_counts[district_code][hour] += 1

    hourly_averages: dict[str, dict[int, float]] = {}
    for district_code in DISTRICT_BY_CODE:
        hourly_averages[district_code] = {}
        for hour in range(24):
            count = hourly_counts[district_code][hour]
            avg = hourly_sums[district_code][hour] / count if count else 0.0
            hourly_averages[district_code][hour] = round(avg, 2)

    return hourly_averages


def read_population_baseline() -> dict[str, int]:
    population_by_district: dict[str, int] = {}
    with (RAW_DIR / "seoul_resident_population_202412.csv").open(
        "r", encoding="utf-8-sig", newline=""
    ) as handle:
        reader = csv.reader(handle)
        for index, row in enumerate(reader):
            if index < 3 or len(row) < 4:
                continue
            district_name = row[1].strip()
            district = next(
                (item for item in SEOUL_DISTRICTS if item["name"] == district_name),
                None,
            )
            if district is None:
                continue

            male_population = int(row[2].replace(",", ""))
            female_population = int(row[3].replace(",", ""))
            population_by_district[district["district_code"]] = (
                male_population + female_population
            )

    return population_by_district


def extract_boundary_geojson() -> None:
    if BOUNDARY_DIR.exists():
        shutil.rmtree(BOUNDARY_DIR)
    BOUNDARY_DIR.mkdir(parents=True, exist_ok=True)

    with zipfile.ZipFile(RAW_DIR / "sgis_boundary.zip") as archive:
        for name in archive.namelist():
            fixed_name = decode_member_name(name)
            if fixed_name.startswith("2. 경계/2. 2025년 2분기 기준 시군구 경계/bnd_sigungu_00_2025_2Q."):
                (BOUNDARY_DIR / Path(fixed_name).name).write_bytes(archive.read(name))

    reader = shapefile.Reader(
        str(BOUNDARY_DIR / "bnd_sigungu_00_2025_2Q.shp"), encoding="utf-8"
    )

    features = []
    for shape_record in reader.iterShapeRecords():
        sgis_code = shape_record.record[1]
        if sgis_code not in DISTRICT_BY_SGIS:
            continue
        district = DISTRICT_BY_SGIS[sgis_code]
        features.append(
            {
                "type": "Feature",
                "properties": {
                    "district_code": district["district_code"],
                    "sgis_code": sgis_code,
                    "name": district["name"],
                },
                "geometry": shape_record.shape.__geo_interface__,
            }
        )

    geojson = {"type": "FeatureCollection", "features": features}
    (PROCESSED_DIR / "seoul-districts.geo.json").write_text(
        json.dumps(geojson, ensure_ascii=False),
        encoding="utf-8",
    )


def write_json(path: Path, payload) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")


def main() -> None:
    ensure_inputs()
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    PROCESSED_DIR.mkdir(parents=True, exist_ok=True)

    hourly_averages = read_local_people()
    population_by_district: dict[str, int] = {}
    population_by_district = read_population_baseline()

    summaries, hourly_profiles = build_summary_and_hourly(
        hourly_averages, population_by_district
    )
    flow_explainers, flow_snapshot_date = build_flow_explainers()
    extract_boundary_geojson()

    metadata = {
        "generated_at": datetime.now().isoformat(timespec="seconds"),
        "year_basis": "2024",
        "flow_snapshot_date": flow_snapshot_date,
        "notes": [
            "생활인구는 평일 기준 평균값으로 집계한 추정치입니다.",
            "이동목적 설명 카드는 최신 공개 일일 생활이동 스냅샷을 사용합니다.",
            "거주인구 기준선은 서울시 주민등록인구(월별 구별) 2024년 12월 합계를 사용했습니다.",
        ],
        "sources": [
            {
                "name": "자치구 단위 서울 생활인구(내국인)",
                "url": "https://data.seoul.go.kr/dataList/OA-15439/A/1/datasetView.do",
                "license": "공공누리 1유형",
            },
            {
                "name": "수도권 생활이동 (출발-도착지 기준)",
                "url": "https://data.seoul.go.kr/dataList/OA-22300/F/1/datasetView.do",
                "license": "공공누리 1유형",
            },
            {
                "name": "서울시 주민등록인구(월별 구별) 통계",
                "url": "https://data.seoul.go.kr/dataList/11067/S/2/datasetView.do",
                "license": "공공누리 1유형",
            },
            {
                "name": "국가데이터처_SGIS 행정구역 통계 및 경계",
                "url": "https://www.data.go.kr/data/15129688/fileData.do",
                "license": "이용허락범위 제한 없음",
            },
        ],
    }

    write_json(OUT_DIR / "district-summary.json", summaries)
    write_json(OUT_DIR / "hourly-profile.json", hourly_profiles)
    write_json(OUT_DIR / "flow-explainers.json", flow_explainers)
    write_json(OUT_DIR / "metadata.json", metadata)

    print("[done] district-summary.json")
    print("[done] hourly-profile.json")
    print("[done] flow-explainers.json")
    print("[done] metadata.json")
    print("[done] data/processed/seoul-districts.geo.json")


def classify_center(day_lift: float, night_lift: float) -> str:
    gap = day_lift - night_lift
    if gap >= 0.12:
        return "업무형"
    if gap <= -0.12:
        return "주거형"
    return "혼합형"


def build_summary_and_hourly(
    hourly_averages: dict[str, dict[int, float]],
    population_by_district: dict[str, int],
):
    summaries: list[dict] = []
    hourly_profiles: list[dict] = []

    for district in SEOUL_DISTRICTS:
        district_code = district["district_code"]
        resident_population = population_by_district[district_code]
        hourly_points = []
        for hour in range(24):
            avg_population = hourly_averages[district_code][hour]
            hourly_points.append(
                {
                    "hour": hour,
                    "avg_population": avg_population,
                    "lift": round(avg_population / resident_population, 3),
                }
            )

        weekday_day_avg = round(
            sum(point["avg_population"] for point in hourly_points if point["hour"] in DAY_HOURS)
            / len(DAY_HOURS),
            2,
        )
        weekday_night_avg = round(
            sum(point["avg_population"] for point in hourly_points if point["hour"] in NIGHT_HOURS)
            / len(NIGHT_HOURS),
            2,
        )
        day_lift = round(weekday_day_avg / resident_population, 3)
        night_lift = round(weekday_night_avg / resident_population, 3)
        swing = round(weekday_day_avg - weekday_night_avg, 2)
        peak = max(hourly_points, key=lambda point: point["avg_population"])

        summaries.append(
            {
                "district_code": district_code,
                "sgis_code": district["sgis_code"],
                "name": district["name"],
                "resident_population": resident_population,
                "weekday_day_avg": weekday_day_avg,
                "weekday_night_avg": weekday_night_avg,
                "day_lift": day_lift,
                "night_lift": night_lift,
                "swing": swing,
                "center_type": classify_center(day_lift, night_lift),
                "peak_hour": peak["hour"],
                "peak_population": peak["avg_population"],
            }
        )
        hourly_profiles.append(
            {
                "district_code": district_code,
                "name": district["name"],
                "resident_population": resident_population,
                "hourly": hourly_points,
            }
        )

    return summaries, hourly_profiles


def build_flow_explainers() -> tuple[list[dict], str]:
    flow_counts = {
        code: {"day": defaultdict(float), "night": defaultdict(float)}
        for code in DISTRICT_BY_CODE
    }
    snapshot_date = ""

    for row in read_zip_csv_rows(RAW_DIR / "living_flow_latest.zip"):
        if row["in_forn_div_nm"] != "내국인":
            continue

        snapshot_date = snapshot_date or row["etl_ymd"]
        district_code = row["d_admdong_cd"][:5]
        if district_code not in DISTRICT_BY_CODE:
            continue

        hour = int(row["st_time_cd"])
        if hour in DAY_HOURS:
            period = "day"
        elif hour in NIGHT_HOURS:
            period = "night"
        else:
            continue

        purpose_code = int(float(row["move_purpose"]))
        flow_counts[district_code][period][purpose_code] += float(row["cnt"])

    explainers = []
    for district in SEOUL_DISTRICTS:
        district_code = district["district_code"]
        day_total = sum(flow_counts[district_code]["day"].values())
        night_total = sum(flow_counts[district_code]["night"].values())

        def build_purpose_list(period: str, total: float) -> list[dict]:
            items = []
            for purpose_code, count in flow_counts[district_code][period].items():
                items.append(
                    {
                        "purpose_code": purpose_code,
                        "label": PURPOSE_LABELS.get(purpose_code, "기타"),
                        "count": round(count, 2),
                        "share": round(count / total, 3) if total else 0,
                    }
                )
            return sorted(items, key=lambda item: item["count"], reverse=True)

        explainers.append(
            {
                "district_code": district_code,
                "name": district["name"],
                "snapshot_date": snapshot_date,
                "day_total": round(day_total, 2),
                "night_total": round(night_total, 2),
                "day_purposes": build_purpose_list("day", day_total),
                "night_purposes": build_purpose_list("night", night_total),
            }
        )

    return explainers, snapshot_date


if __name__ == "__main__":
    main()
