"""Join OA-23058 and OA-16096 coordinates to known OA-1170 stores offline."""
import argparse
import csv
import json
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[1]


def rows(path):
    with path.open(encoding="cp949", errors="replace", newline="") as source:
        return list(csv.DictReader(source))


def normalized(name):
    return re.sub(r"\(목[34]동시장\)|\s|골목형상점가|\(주\)|주식회사|롯데쇼핑|\(신림\d동\)|[()]", "", name)


def build(stores, markets, marts):
    from pyproj import Transformer
    convert = Transformer.from_crs(5174, 5179, always_xy=True)
    locations = {}
    for district, name, kind in stores:
        key = normalized(name)
        if kind == "market":
            matches = [(r["주소"], float(r["X좌표"]), float(r["Y좌표"])) for r in markets
                       if r["자치구"].strip() == district and normalized(r["시장명"]) == key
                       and r["X좌표"].strip() and r["Y좌표"].strip()]
        else:
            matches = [(r["도로명주소"] or r["지번주소"],
                        *convert.transform(float(r["좌표정보(X)"]), float(r["좌표정보(Y)"])))
                       for r in marts if r["영업상태코드"] == "01" and normalized(r["사업장명"]) == key
                       and district in (r["도로명주소"] + " " + r["지번주소"]).split()
                       and r["좌표정보(X)"].strip() and r["좌표정보(Y)"].strip()]
        if not matches:
            continue
        address, x, y = matches[0]
        if any(abs(mx - x) >= 80 or abs(my - y) >= 80 for _, mx, my in matches):
            continue
        if address.strip() and 930000 < x < 980000 and 1925000 < y < 1975000:
            locations[district + " " + name] = [round(x), round(y), address.strip()]
    return locations


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("markets", type=Path, help="OA-23058 CSV")
    parser.add_argument("marts", type=Path, help="OA-16096 CSV")
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    snapshot = json.loads((ROOT / "data/seoul_retail.json").read_text(encoding="utf-8"))
    result = build(snapshot["stores"], rows(args.markets), rows(args.marts))
    print(f'Matched {len(result)} of {len(snapshot["stores"])} shops')
    if not result:
        raise ValueError("No valid store locations")
    args.output.write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
