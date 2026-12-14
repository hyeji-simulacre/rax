"""data/cases.json·orgs.json·guides.json의 형식을 점검한다. 문제가 있으면 종료 코드 1."""
import json
import re
import sys
from pathlib import Path

ENUMS = {
    "region": {"국내", "해외"},
    "orgType": {"공공기관", "기업", "학계·연구", "개인·커뮤니티"},
    "format": {"사이트·서비스", "GitHub·오픈소스", "MCP·API", "논문", "보고서", "기사·발표"},
    "apiType": {"MCP", "REST API", "GraphQL", "IIIF", "SPARQL", "SDK"},
    "category": {"분류·평가", "공개·비식별", "정보공개", "OCR·고문서", "메타데이터·기술·패러데이터",
                 "검색·챗봇", "음성·영상", "보존·관리 자동화", "정책·가이드"},
}
AI_TYPES = {"생성형 LLM", "OCR·손글씨 인식", "음성 인식", "이미지·영상 분석", "임베딩·의미 검색", "분류·기계학습",
            "기계번역", "AI 연결·기반 데이터", "기타"}
DISCLOSURE = {"명시", "밝히지 않음", "확인 못 함", "해당 없음"}
REQUIRED = ["id", "title", "org", "region", "country", "orgType", "format", "category", "summary", "url"]

ORG_TYPES = ENUMS["orgType"]
ORG_ID_RE = re.compile(r"^[a-z0-9]+(-[a-z0-9]+)*$")

errors, warnings = [], []

# --- data/orgs.json (기관·개인 디렉터리) ---
org_ids = set()
try:
    orgs = json.loads(Path("data/orgs.json").read_text(encoding="utf-8"))
except (OSError, ValueError) as e:
    orgs = []
    errors.append(f"orgs.json 읽기 실패: {e}")
if not isinstance(orgs, list):
    errors.append("orgs.json은 배열이어야 함")
    orgs = []
for o in orgs:
    oid = o.get("id")
    where = f"org {oid or '?'}"
    if not isinstance(oid, str) or not ORG_ID_RE.match(oid):
        errors.append(f"{where}: id는 kebab-case(영소문자·숫자·-)여야 함")
    if oid in org_ids:
        errors.append(f"{where}: 중복 id")
    org_ids.add(oid)
    if not o.get("name"):
        errors.append(f"{where}: 'name' 누락")
    if "nameKo" in o and (not isinstance(o["nameKo"], str) or not o["nameKo"].strip()):
        errors.append(f"{where}: 'nameKo'는 비어 있지 않은 문자열이어야 함")
    if o.get("type") not in ORG_TYPES:
        errors.append(f"{where}: type='{o.get('type')}' 허용되지 않은 값")
    if not o.get("country"):
        errors.append(f"{where}: 'country' 누락")
    links = o.get("links", [])
    if not isinstance(links, list):
        errors.append(f"{where}: links는 배열이어야 함")
        links = []
    for ln in links:
        if not isinstance(ln, dict) or not ln.get("label"):
            errors.append(f"{where}: 링크 label 누락")
        if not str((ln or {}).get("url", "")).startswith("https://"):
            errors.append(f"{where}: 링크 url은 https://로 시작해야 함 ({(ln or {}).get('url')})")

cases = json.loads(Path("data/cases.json").read_text(encoding="utf-8"))
ids, urls, used_orgs = set(), set(), set()
for i, c in enumerate(cases):
    where = f"#{i} {c.get('id', '?')}"
    for k in REQUIRED:
        if not c.get(k):
            errors.append(f"{where}: '{k}' 누락")
    for k, allowed in ENUMS.items():
        if c.get(k) and c[k] not in allowed:
            errors.append(f"{where}: {k}='{c[k]}' 허용되지 않은 값")
    if not str(c.get("url", "")).startswith(("http://", "https://")):
        errors.append(f"{where}: url 형식 오류")
    if c.get("year") is not None and not isinstance(c["year"], int):
        errors.append(f"{where}: year는 정수여야 함")
    if c.get("id") in ids:
        errors.append(f"{where}: 중복 id")
    if c.get("url") in urls:
        errors.append(f"{where}: 중복 url")
    ids.add(c.get("id"))
    urls.add(c.get("url"))
    # AI 종류·모델 (원문에 명시된 모델만)
    if "aiTypes" in c:
        if not isinstance(c["aiTypes"], list) or any(t not in AI_TYPES for t in c["aiTypes"]):
            errors.append(f"{where}: aiTypes 허용되지 않은 값 {c.get('aiTypes')}")
    if "models" in c and (not isinstance(c["models"], list) or not all(isinstance(m, str) and m.strip() for m in c["models"])):
        errors.append(f"{where}: models는 문자열 배열이어야 함")
    if "modelDisclosure" in c:
        d = c["modelDisclosure"]
        if d not in DISCLOSURE:
            errors.append(f"{where}: modelDisclosure='{d}' 허용되지 않은 값")
        elif (d == "명시") != bool(c.get("models")):
            errors.append(f"{where}: models가 있으면 '명시', 없으면 다른 값이어야 함")
    else:
        warnings.append(f"{where}: aiTypes·models·modelDisclosure 없음")
    oids = c.get("orgIds")
    if not isinstance(oids, list) or not oids:
        errors.append(f"{where}: 'orgIds' 누락(1개 이상 필요)")
    else:
        if len(set(oids)) != len(oids):
            errors.append(f"{where}: orgIds 중복")
        for oid in oids:
            if oid not in org_ids:
                errors.append(f"{where}: orgs.json에 없는 orgId '{oid}'")
            used_orgs.add(oid)

guides_path = Path("data/guides.json")
if guides_path.exists():
    for g in json.loads(guides_path.read_text(encoding="utf-8")):
        for k in ["id", "q", "intro", "filter", "picks", "keywords"]:
            if k not in g:
                errors.append(f"guide {g.get('id', '?')}: '{k}' 누락")
        for pk in g.get("picks", []):
            pid = pk.get("id") if isinstance(pk, dict) else pk
            if pid not in ids:
                errors.append(f"guide {g.get('id')}: 없는 사례 id {pid}")

for oid in sorted(org_ids - used_orgs):
    warnings.append(f"경고: org {oid}를 쓰는 사례가 없음")

if warnings:
    print("\n".join(warnings))
if errors:
    print("\n".join(errors))
    sys.exit(1)
print(f"OK: {len(cases)}건, 기관·개인 {len(org_ids)}곳")
