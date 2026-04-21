from __future__ import annotations

import http.cookiejar
import json
import re
import sys
import urllib.parse
import urllib.request
from html import unescape
from pathlib import Path


ROOT = Path(__file__).resolve().parent.parent
RAW_DIR = ROOT / "data" / "raw"
SEOUL_DOWNLOAD_URL = (
    "https://datafile.seoul.go.kr/bigfile/iot/inf/nio_download.do?&useCache=false"
)
SGIS_DOWNLOAD_URL = (
    "https://www.data.go.kr/cmm/cmm/fileDownload.do"
    "?atchFileId=FILE_000000003601705&fileDetailSn=1&insertDataPrcus=N"
)
SEOUL_POPULATION_PAGE = (
    "https://stat.eseoul.go.kr/statHtml/statHtml.do"
    "?orgId=201&tblId=DT_201004_A010003&conn_path=I2&mode=tab&obj_var_id=&up_itm_id="
)


def fetch_html(url: str) -> str:
    with urllib.request.urlopen(url, timeout=60) as response:
        return response.read().decode("utf-8", "ignore")


def resolve_seoul_file(dataset_url: str, filename_pattern: str):
    html = fetch_html(dataset_url)
    match = re.search(
        rf'title="({filename_pattern})" onclick="javascript:downloadFile\(\'([^\']+)\'\);"',
        html,
    )
    if not match:
        raise RuntimeError(f"파일 정보를 찾지 못했습니다: {filename_pattern}")

    file_name, seq = match.group(1), match.group(2)
    form_match = re.search(
        r'<form name="frmFile" id="frmFile"[\s\S]*?</form>',
        html,
    )
    if not form_match:
        raise RuntimeError(f"다운로드 폼을 찾지 못했습니다: {dataset_url}")

    form_html = form_match.group(0)
    inf_id_match = re.search(r'name="infId" value="([^"]+)"', form_html)
    inf_seq_match = re.search(r'name="infSeq" value="([^"]+)"', form_html)
    if not inf_id_match or not inf_seq_match:
        raise RuntimeError(f"다운로드 폼 정보를 찾지 못했습니다: {dataset_url}")

    return file_name, inf_id_match.group(1), inf_seq_match.group(1), seq


def download_seoul_dataset(dataset_url: str, filename_pattern: str, target_name: str) -> Path:
    file_name, inf_id, inf_seq, seq = resolve_seoul_file(dataset_url, filename_pattern)
    target_path = RAW_DIR / target_name

    data = urllib.parse.urlencode(
        {"infId": inf_id, "infSeq": inf_seq, "seq": seq}
    ).encode()
    request = urllib.request.Request(
        SEOUL_DOWNLOAD_URL,
        data=data,
        headers={"Referer": dataset_url, "User-Agent": "Mozilla/5.0"},
    )
    with urllib.request.urlopen(request, timeout=180) as response, target_path.open("wb") as output:
        while True:
            chunk = response.read(1024 * 1024)
            if not chunk:
                break
            output.write(chunk)

    print(f"[downloaded] {file_name} -> {target_path}")
    return target_path


def download_direct(url: str, target_name: str) -> Path:
    target_path = RAW_DIR / target_name
    with urllib.request.urlopen(url, timeout=180) as response, target_path.open("wb") as output:
        while True:
            chunk = response.read(1024 * 1024)
            if not chunk:
                break
            output.write(chunk)

    print(f"[downloaded] {target_path.name}")
    return target_path


def build_stat_opener():
    jar = http.cookiejar.CookieJar()
    return urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))


def parse_stat_inputs(html: str) -> dict[str, str]:
    params: dict[str, str] = {}
    for match in re.finditer(r"<input([^>]+)>", html):
        attrs = match.group(1)
        name_match = re.search(r'name="([^"]+)"', attrs)
        if not name_match:
            continue

        name = name_match.group(1)
        value_match = re.search(r'value="([^"]*)"', attrs)
        value = unescape(value_match.group(1) if value_match else "")
        type_match = re.search(r'type="([^"]+)"', attrs)
        input_type = type_match.group(1).lower() if type_match else "text"
        checked = "checked" in attrs.lower()

        if input_type in {"radio", "checkbox"}:
            if checked:
                params[name] = value
        elif name not in params:
            params[name] = value

    return params


def download_seoul_population_snapshot(target_name: str) -> Path:
    opener = build_stat_opener()
    html = opener.open(SEOUL_POPULATION_PAGE, timeout=60).read().decode("utf-8", "ignore")
    params = parse_stat_inputs(html)
    params.update(
        {
            "classAllArr": json.dumps(
                [{"objVarId": "A", "ovlSn": "1"}, {"objVarId": "B", "ovlSn": "1"}],
                ensure_ascii=False,
            ),
            "rowAxis": "B",
            "colAxis": "TIME,A",
            "fieldList": json.dumps(
                [
                    {"targetId": "PRD", "targetValue": "", "prdValue": "M,202412,@"},
                    {"targetId": "ITM_ID", "targetValue": "T001", "prdValue": ""},
                    {"targetId": "OV_L1_ID", "targetValue": "002001", "prdValue": ""},
                    {"targetId": "OV_L1_ID", "targetValue": "002002", "prdValue": ""},
                ]
                + [
                    {
                        "targetId": "OV_L2_ID",
                        "targetValue": f"001{index:03d}",
                        "prdValue": "",
                    }
                    for index in range(1, 26)
                ],
                ensure_ascii=False,
            ),
            "viewKind": "2",
            "viewSubKind": "2_3",
            "view": "csv",
            "mode": "tab",
            "periodStr": "M",
            "connPath": "I2",
            "dataOpt": "ko",
            "prdSort": "desc",
            "isFirst": "Y",
            "usePivot": "N",
            "doAnal": "N",
            "reqCellCnt": "0",
            "smblYn": "Y",
        }
    )

    request = urllib.request.Request(
        "https://stat.eseoul.go.kr/statHtml/downGrid.do",
        data=urllib.parse.urlencode(params).encode(),
        headers={"Referer": SEOUL_POPULATION_PAGE, "User-Agent": "Mozilla/5.0"},
    )
    response = json.loads(opener.open(request, timeout=120).read().decode("utf-8", "ignore"))
    file_name = response["file"]

    params["file"] = file_name
    download_request = urllib.request.Request(
        "https://stat.eseoul.go.kr/statHtml/downNormal.do",
        data=urllib.parse.urlencode(params).encode(),
        headers={"Referer": SEOUL_POPULATION_PAGE, "User-Agent": "Mozilla/5.0"},
    )

    target_path = RAW_DIR / target_name
    with opener.open(download_request, timeout=120) as response_stream, target_path.open(
        "wb"
    ) as output:
        output.write(response_stream.read())

    print(f"[downloaded] 서울시 주민등록인구(월별 구별) 2024.12 -> {target_path}")
    return target_path


def main() -> int:
    RAW_DIR.mkdir(parents=True, exist_ok=True)

    download_seoul_dataset(
        "https://data.seoul.go.kr/dataList/OA-15439/A/1/datasetView.do",
        r"LOCAL_PEOPLE_GU_2024\.zip",
        "local_people_2024.zip",
    )
    download_seoul_dataset(
        "https://data.seoul.go.kr/dataList/OA-22300/F/1/datasetView.do",
        r"seoul_purpose_admdong3_[0-9]{8}\.zip",
        "living_flow_latest.zip",
    )
    download_seoul_population_snapshot("seoul_resident_population_202412.csv")
    download_direct(SGIS_DOWNLOAD_URL, "sgis_boundary.zip")

    print("[done] data/raw 아래에 공식 원천 파일을 저장했습니다.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
