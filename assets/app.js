(() => {
  // 사례 제보를 받는 Google Apps Script 웹 앱 주소 (scripts/apps-script.gs 참고)
  // 비어 있으면 GitHub 이슈 양식으로 대신 연결한다
  const SUBMIT_ENDPOINT = "https://script.google.com/macros/s/AKfycbxX87E9EWyTEdpv6V-K8oH5MqfjljS5fP9HmDvJAiGsq0aijcNDjbk-xUhej3NH5-_JYw/exec";
  const ISSUE_URL = "https://github.com/hyeji-simulacre/rax/issues/new?template=case.yml";

  // 방문자 수: 가입이 필요 없는 무료 카운터(Abacus)를 쓴다.
  // 같은 브라우저는 하루에 한 번만 센다(한국 시간 기준). 실패하면 숫자를 숨긴다.
  const VISIT_API = "https://abacus.jasoncameron.dev", VISIT_NS = "hyeji-simulacre-rax";
  async function loadVisits() {
    const box = document.getElementById("visits"); if (!box) return;
    const day = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
    let seen = false; try { seen = localStorage.getItem("rax-visit") === day; } catch (e) {}
    const call = (op, k) => fetch(`${VISIT_API}/${op}/${VISIT_NS}/${k}`).then(r => r.ok ? r.json() : (op === "get" ? { value: 0 } : Promise.reject()));
    try {
      // 전체를 먼저 세고, 성공했을 때만 오늘을 센다. 둘 중 하나만 늘어나 '오늘'이 '전체'보다 커지는 일을 막는다.
      let a, t;
      if (seen) [a, t] = await Promise.all([call("get", "total-visitors"), call("get", "day-" + day)]);
      else {
        a = await call("hit", "total-visitors");
        try { localStorage.setItem("rax-visit", day); } catch (e) {}
        t = await call("hit", "day-" + day).catch(() => call("get", "day-" + day));
      }
      if (typeof a.value !== "number") return;
      const f = n => Number(n || 0).toLocaleString("ko-KR");
      document.getElementById("visitToday").textContent = f(Math.min(t.value || 0, a.value));
      document.getElementById("visitTotal").textContent = f(a.value);
      box.hidden = false;
    } catch (e) {}
  }
  loadVisits();

  // 카테고리: 색상 두 개(그라데이션)와 라인 아이콘
  const CATS = [
    { key: "분류·평가", en: "Classification & Appraisal", c: ["#5c1716", "#7e201f"],
      icon: '<rect x="3" y="4" width="18" height="5" rx="1.5"/><rect x="3" y="11" width="18" height="5" rx="1.5"/><path d="M8 20h8M7 6.5h3M7 13.5h3"/>' },
    { key: "공개·비식별", en: "Access & Privacy", c: ["#7e201f", "#a02928"],
      icon: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/><path d="M4 20 20 4"/>' },
    { key: "정보공개", en: "Information Disclosure", c: ["#8f2423", "#b12f2d"],
      icon: '<path d="M4 4h16v16H4z"/><path d="M8 9h8M8 13h8M8 17h4"/>' },
    { key: "OCR·고문서", en: "OCR & Manuscripts", c: ["#a02928", "#c23634"],
      icon: '<path d="M4 4h11l5 5v11H4z"/><path d="M15 4v5h5M8 13h8M8 17h5"/>' },
    { key: "메타데이터·기술·패러데이터", en: "Metadata, Description & Paradata", c: ["#c23634", "#d54746"],
      icon: '<path d="M20 12 12 20l-8-8V4h8z"/><circle cx="8.5" cy="8.5" r="1.5"/>' },
    { key: "검색·챗봇", en: "Discovery & Chat", c: ["#d54746", "#df6b6a"],
      icon: '<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/><path d="M9 11h.01M12 11h.01M15 11h.01"/>' },
    { key: "음성·영상", en: "Audio & Video", c: ["#df6b6a", "#e88f8e"],
      icon: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>' },
    { key: "보존·관리 자동화", en: "Preservation & Automation", c: ["#e88f8e", "#efacab"],
      icon: '<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v6c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 11v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6"/>' },
    { key: "정책·가이드", en: "Policy & Guidance", c: ["#efacab", "#f5c9c8"],
      icon: '<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M4 19V5M9 8h6M9 12h6"/>' },
  ];
  const CAT = Object.fromEntries(CATS.map(c => [c.key, c]));
  // 이름을 바꾼 카테고리: 예전 공유 링크(#cat=, ?cat=)도 새 이름으로 연다
  const CAT_ALIAS = { "메타데이터·기술": "메타데이터·기술·패러데이터" };
  const catKey = k => CAT_ALIAS[k] || k;
  // 긴 카테고리 이름은 단어 중간이 아니라 가운뎃점(·) 뒤에서만 줄을 바꾼다 (CSS word-break: keep-all과 함께 씀)
  const catLabel = k => esc(k).replace(/·/g, "·<wbr>");
  const FACETS = [
    { field: "country", label: "국가", values: [] }, // 데이터를 읽은 뒤 사례가 많은 나라 순으로 채운다
    { field: "format", label: "형식", values: ["MCP·API", "GitHub·오픈소스", "사이트·서비스", "논문", "보고서", "기사·발표"] },
    { field: "orgType", label: "주체", values: ["공공기관", "기업", "학계·연구", "개인·커뮤니티"] },
    { field: "aiTypes", label: "AI 종류", values: [] }, // 아래 AI_TYPES
    { field: "model", label: "모델", values: [] },     // 데이터를 읽은 뒤 많이 쓰인 순으로 채운다
  ];
  // AI 종류와 모델: 사례의 aiTypes·models(원문에 명시된 이름)에서 온다
  const AI_TYPES = ["생성형 LLM", "OCR·손글씨 인식", "음성 인식", "이미지·영상 분석", "임베딩·의미 검색", "분류·기계학습", "기계번역", "AI 연결·기반 데이터"];
  FACETS[3].values = AI_TYPES;
  const OTHER_MODEL = "그 밖의 모델";
  // 모델 이름을 계열로 묶는다 (통계와 필터용). 원래 이름은 사례에 그대로 보인다
  const FAMILIES = [
    ["GPT·OpenAI", /^(chat)?gpt|openai|text-embedding-(3|ada)/i], ["Claude", /claude/i], ["Gemini", /gemini|embeddinggemma/i],
    ["Llama", /llama/i], ["Mistral", /mistral|pixtral/i], ["Qwen", /qwen/i], ["DeepSeek", /deepseek/i],
    ["Whisper", /whisper/i], ["Transkribus", /transkribus|pylaia|htr\+/i], ["Tesseract", /tesseract/i], ["Kraken", /kraken/i],
    ["NDLOCR", /^ndl/i], ["BERT 계열", /bert/i], ["CLIP", /clip/i],
  ];
  const familyOf = m => (FAMILIES.find(([, re]) => re.test(m)) || [OTHER_MODEL])[0];
  const is = (it, f, v) => Array.isArray(it[f]) ? it[f].includes(v) : it[f] === v;

  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? "").replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
  const hash = s => { let h = 0; for (const ch of String(s)) h = (h * 31 + ch.charCodeAt(0)) | 0; return Math.abs(h); };

  const state = { q: "", org: null, cat: null, country: null, format: null, orgType: null, sort: "added", guide: null };
  let guides = [];

  // ---------- 문장형 질문 검색 ----------
  // 질문 문장에서 조사·어미·군더더기를 떼고, 기록관리 용어의 동의어로 넓혀 관련도를 매긴다
  const STOP = new Set(["ai", "인공지능", "기록", "기록관리", "사례", "관련", "대한", "대해", "어디", "어디서", "무엇", "뭐", "뭘", "어떤", "어떻게",
    "알려", "알려줘", "알려주세요", "있나요", "있을까", "있는", "있어", "하는", "하고", "싶어", "궁금", "궁금해", "곳", "좀", "쓰는", "쓴", "쓰고", "써서",
    "활용", "적용", "도입", "방법", "가능", "할까", "수", "것", "등", "및", "the", "and", "for", "how", "what"]);
  const ENDINGS = ["해주세요", "하려면", "하려고", "되나요", "인가요", "있나요", "에서는", "으로는", "해줘", "하는", "하기", "했던", "되는", "할까",
    "에서", "으로", "에게", "까지", "부터", "처럼", "이나", "이랑", "랑", "할", "한", "해", "은", "는", "이", "가", "을", "를", "에", "의", "로", "도", "와", "과", "요"];
  const SYN = {
    "손글씨": ["필기체", "htr", "필사"], "필기체": ["손글씨", "htr"], "한문": ["한자", "고문헌", "고문서"], "한자": ["한문", "고문헌"],
    "고문서": ["고문헌", "htr", "한문", "ocr"], "글자": ["ocr", "문자인식"], "문자인식": ["ocr"], "스캔": ["ocr", "디지털화"],
    "챗봇": ["rag", "질의응답", "대화형", "에이전트"], "검색": ["rag", "시맨틱", "의미 검색", "통합검색"], "질문": ["챗봇", "rag"],
    "녹음": ["음성", "전사", "stt", "whisper", "구술"], "구술": ["구술사", "전사", "whisper"], "전사": ["stt", "whisper", "음성인식", "asr"],
    "음성": ["stt", "asr", "음성인식", "whisper"], "영상": ["시청각", "방송", "얼굴 인식"], "회의록": ["전사", "속기", "음성"],
    "비공개": ["공개재분류", "비밀해제", "공개 전환", "비식별"], "공개": ["공개 전환", "공개재분류", "정보공개"], "심사": ["검토", "재분류", "심의"], "개인정보": ["비식별", "pii", "가림", "민감정보"], "재분류": ["공개재분류"],
    "주민번호": ["개인정보", "비식별", "민감정보"], "주민등록번호": ["개인정보", "비식별", "민감정보"], "이름": ["개인정보", "실명"], "실명": ["개인정보", "비식별"],
    "가려": ["비식별", "마스킹", "가림", "개인정보"], "가리": ["비식별", "마스킹", "가림"], "가리기": ["비식별", "마스킹", "가림"], "마스킹": ["비식별", "가림"], "익명": ["비식별", "익명화"],
    "증명": ["패러데이터", "설명 책임", "투명성"], "근거": ["패러데이터", "설명 책임"], "과정": ["패러데이터", "처리 기록"], "투명성": ["패러데이터", "설명 책임"],
    "요청": ["정보공개", "청구"], "청구": ["정보공개", "청구"], "시민": ["정보공개", "국민"], "국민": ["정보공개"], "정보공개": ["청구", "공개"],
    "폐기": ["평가", "선별", "처분"], "평가": ["선별", "폐기"], "분류": ["자동분류", "분류기"], "보존기간": ["보존 레이블", "처분"],
    "메타데이터": ["기술", "색인", "목록", "태그"], "목록": ["카탈로그", "서지", "메타데이터"], "태그": ["태깅", "주석"],
    "보존": ["디지털 보존", "웹아카이빙"], "웹": ["웹아카이빙", "wayback"], "연결": ["mcp", "api"], "무료": ["오픈소스"],
    "정책": ["지침", "가이드", "거버넌스"], "윤리": ["책임", "투명성"], "생성형": ["llm", "gpt", "생성형ai"], "llm": ["대형언어모델", "gpt", "rag"],
  };
  const stripEnding = t => { for (const e of ENDINGS) if (t.endsWith(e) && t.length - e.length >= 2) return t.slice(0, -e.length); return t; };
  // 띄어쓰지 않은 합성어(예: '비공개기록물', '공개심사')는 아는 낱말로 쪼개 함께 찾는다
  const PARTS = ["비공개", "공개", "심사", "재분류", "개인정보", "비식별", "손글씨", "필기체", "고문서", "고문헌", "메타데이터",
    "음성", "영상", "녹음", "전사", "검색", "챗봇", "분류", "평가", "폐기", "보존", "디지털화", "구술"];
  const splitCompound = t => {
    if (!/^[가-힣]{4,}$/.test(t)) return [t];
    const hits = PARTS.filter(p => p !== t && t.includes(p) && !(p === "공개" && t.includes("비공개")));
    return hits.length ? [t, ...hits] : [t];
  };
  const tokenize = q => [...new Set(String(q).toLowerCase().split(/[^0-9a-z가-힣]+/).map(stripEnding).flatMap(splitCompound).map(stripEnding)
    .filter(t => t.length >= 2 && !STOP.has(t)))];
  function scoreOf(it, toks) {
    let score = 0, hit = 0;
    for (const t of toks) {
      let best = 0;
      for (const v of [t, ...(SYN[t] || [])]) {
        if (it._title.includes(v)) best = Math.max(best, 3);
        else if (it._tags.includes(v)) best = Math.max(best, 2);
        else if (it._hay.includes(v)) best = Math.max(best, 1);
      }
      score += best; if (best) hit++;
    }
    return hit ? score + hit * 2 : 0;
  }
  function guideFor(toks) {
    let best = null, top = 0;
    for (const g of guides) {
      const n = g.keywords.filter(k => toks.some(t => t.includes(k) || (t.length >= 2 && k.includes(t)))).length;
      if (n > top) { top = n; best = g; }
    }
    return best;
  }
  let cases = [];
  let orgs = [], ORG = {}; // 만든 사람·조직(기관·사람): data/orgs.json

  // ---------- 부드러운 스크롤 (Lenis) ----------
  // 움직임 줄이기를 켠 사용자에게는 쓰지 않는다. 내부 스크롤 영역과 창(dialog)은 data-lenis-prevent 로 제외한다.
  let lenis = null;
  if (window.Lenis && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
    lenis = new window.Lenis({ autoRaf: true, anchors: { offset: -80 }, lerp: 0.09, wheelMultiplier: 0.95 });
  }
  // 사례 아카이브 배경: 스크롤보다 천천히 움직이는 패럴랙스 (넓은 화면에서만, 움직임 줄이기 설정이면 끔)
  (() => {
    const hero = document.querySelector(".ar-hero"), bg = document.querySelector(".ar-bg");
    if (!hero || !bg || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let ticking = false;
    const move = () => {
      ticking = false;
      if (innerWidth <= 760) { bg.style.transform = ""; return; }
      const r = hero.getBoundingClientRect();
      if (r.bottom < 0 || r.top > innerHeight) return;
      bg.style.transform = `translate3d(0, ${(r.top * -0.22).toFixed(1)}px, 0)`;
    };
    addEventListener("scroll", () => { if (!ticking) { ticking = true; requestAnimationFrame(move); } }, { passive: true });
    addEventListener("resize", move); move();
  })();

  function goTo(target) {
    const el = typeof target === "string" ? $(target) : target;
    // 사례 아카이브는 사진이 화면 맨 위부터 꽉 차도록 머리말 높이만큼 빼지 않는다
    const off = !el ? 0 : el.id === "archive" ? 0 : -80;
    if (lenis) return lenis.scrollTo(el || 0, { offset: off, duration: 1.1 });
    if (el) el.scrollIntoView({ behavior: "smooth" }); else window.scrollTo({ top: 0, behavior: "smooth" });
  }

  // ---------- 표지: 원문 화면 썸네일, 없으면 흰 카탈로그 카드 ----------
  let thumbs = {};
  const CC = { "대한민국": "KR", "미국": "US", "영국": "UK", "호주": "AU", "캐나다": "CA", "네덜란드": "NL", "일본": "JP", "중국": "CN", "대만": "TW",
    "독일": "DE", "프랑스": "FR", "스웨덴": "SE", "핀란드": "FI", "덴마크": "DK", "에스토니아": "EE", "뉴질랜드": "NZ", "노르웨이": "NO", "오스트리아": "AT",
    "벨기에": "BE", "스위스": "CH", "싱가포르": "SG", "슬로베니아": "SI", "국제": "INT" };
  const ccOf = it => CC[it.country] || (it.region === "국내" ? "KR" : "INT");
  function imageFor(item) {
    if (thumbs[item.id]) return thumbs[item.id];
    if (item.image) return item.image;
    const m = /^https?:\/\/github\.com\/([^/]+)\/([^/#?]+)/.exec(item.url || "");
    return m ? `https://opengraph.githubassets.com/1/${m[1]}/${m[2]}` : null;
  }
  function catalog(it) {
    const c = CAT[it.category] || CATS[0];
    return `<div class="catalog" style="--cat:${c.c[0]}">
      <b class="org">${esc(shortOrg((ORG[(it.orgIds || [])[0]] || {}).name || it.org))}</b>
      <span class="rules"></span>
      <span class="yr">${it.year || "—"}</span><span class="cc">${ccOf(it)}</span></div>`;
  }
  function cover(item) {
    const img = imageFor(item);
    // 이미지가 실패하면 카탈로그 카드가 그대로 남는다
    return catalog(item) + (img ? `<img src="${esc(img)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">` : "");
  }

  const shortOrg = o => { const s = String(o || "").split(/[·,(/]/)[0].trim(); return s.length > 22 ? s.slice(0, 21) + "…" : s; };
  const titleOf = it => it.titleKo || it.title;
  const makersOf = it => (it.orgIds || []).map(id => ORG[id]).filter(Boolean);
  // by 뒤 이름: 만든 사람·조직의 대표 주소가 있으면 그 주소로 연결한다
  function byLink(it) {
    const o = makersOf(it)[0], name = esc(o ? shortOrg(o.name) : shortOrg(it.org)), url = o && o.links && o.links[0] && o.links[0].url;
    return url ? `<a class="org-link" href="${esc(url)}" target="_blank" rel="noopener"><b>${name}</b></a>` : `<b>${name}</b>`;
  }

  // ---------- render ----------
  function renderStats() {
    const orgs = new Set(cases.map(c => c.org)).size;
    const countries = new Set(cases.map(c => c.country)).size;
    const dom = cases.filter(c => c.region === "국내").length;
    $("#stats").innerHTML = [
      ["전체 사례", cases.length], ["국내", dom], ["해외", cases.length - dom], ["기관·주체", orgs], ["국가", countries],
    ].map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join("");
  }

  // ---------- AI 모델 통계: 종류 · 많이 쓰인 모델 · 모델 공개 비율. 막대를 누르면 그 조건으로 사례를 본다 ----------
  function renderAIStats() {
    const box = $("#aiStats"); if (!box) return;
    const n = cases.length;
    const bars = (rows, field) => {
      const max = Math.max(...rows.map(r => r[1]), 1);
      return `<ul class="ai-bars">${rows.map(([k, v]) => `<li><button type="button" data-aif="${field}" data-val="${esc(k)}" title="${esc(k)} ${v}건 · 눌러서 사례 보기">
        <span class="k">${esc(k)}</span><span class="track"><i style="width:${(v / max * 100).toFixed(1)}%"></i></span><span class="v">${v}</span></button></li>`).join("")}</ul>`;
    };
    const types = AI_TYPES.filter(t => t !== "AI 연결·기반 데이터").map(t => [t, cases.filter(c => (c.aiTypes || []).includes(t)).length]).sort((a, b) => b[1] - a[1]);
    const fams = FACETS[4].values.filter(f => f !== OTHER_MODEL).map(f => [f, cases.filter(c => c.model.includes(f)).length]).filter(r => r[1] > 1).slice(0, 10);
    const other = cases.filter(c => c.model.length && c.model.every(f => f === OTHER_MODEL || !fams.some(r => r[0] === f))).length;
    // 공개 비율: AI를 직접 쓴 사례 중 원문을 확인한 것(명시 + 밝히지 않음)만 분모로
    const D = c => c.modelDisclosure;
    const share = (label, pool) => {
      const named = pool.filter(c => D(c) === "명시").length, hidden = pool.filter(c => D(c) === "밝히지 않음").length, t = named + hidden;
      if (!t) return "";
      const p = Math.round(named / t * 100);
      return `<li><span class="k">${esc(label)}</span><span class="stack" title="${esc(label)}: 명시 ${named}건 · 밝히지 않음 ${hidden}건"><i class="a" style="width:${p}%"></i><i class="b" style="width:${100 - p}%"></i></span><span class="v"><b>${p}%</b> <small>${named}/${t}</small></span></li>`;
    };
    const groups = [["전체", cases], ["국내", cases.filter(c => c.region === "국내")], ["해외", cases.filter(c => c.region === "해외")],
      ...FACETS[2].values.map(o => [o, cases.filter(c => c.orgType === o)])];
    const cnt = k => cases.filter(c => D(c) === k).length;
    box.innerHTML = `
      <div class="ai-card"><h3>AI 종류</h3><p class="sub">OCR과 LLM을 함께 쓴 사례는 두 막대에 모두 들어갑니다.</p>${bars(types, "aiTypes")}</div>
      <div class="ai-card"><h3>많이 쓰인 모델</h3><p class="sub">원문에 이름이 나온 것만 셉니다. GPT-4o·ChatGPT는 ‘GPT·OpenAI’처럼 묶었습니다.</p>${bars(fams, "model")}
        <p class="foot">그 밖의 모델·도구를 쓴 사례 ${other}건 · 모델 이름은 사례를 열면 볼 수 있습니다</p></div>
      <div class="ai-card"><h3>모델을 밝혔나요?</h3><p class="sub">AI를 직접 쓴 사례 중 원문에 모델 이름이 나온 비율</p>
        <p class="legend"><span><i class="a"></i>명시</span><span><i class="b"></i>밝히지 않음</span></p>
        <ul class="ai-share">${groups.map(([l, p]) => share(l, p)).join("")}</ul>
        <p class="foot">원문을 열 수 없던 ${cnt("확인 못 함")}건, AI를 직접 쓰지 않는 데이터·API·정책 ${cnt("해당 없음")}건은 빼고 셉니다. 전체 ${n}건.</p></div>`;
    box.onclick = e => {
      const b = e.target.closest("[data-aif]"); if (!b) return;
      leaveGuide(); state.cat = null; for (const f of FACETS) state[f.field] = null;
      state.q = ""; $("#q").value = "";
      state[b.dataset.aif] = b.dataset.val;
      update(); goTo("#arBody");
    };
  }

  function renderCategories() {
    $("#catGrid").innerHTML = CATS.map(c => {
      const n = cases.filter(x => x.category === c.key).length;
      return `<button class="cat-tile" data-cat="${esc(c.key)}" style="--cat:${c.c[0]}">
        <span class="label"><b>${catLabel(c.key)}</b><small>${esc(c.en)}</small></span>
        <span class="n">${n}<small>건</small></span>
      </button>`;
    }).join("");
    $("#catGrid").onclick = e => {
      const t = e.target.closest("[data-cat]"); if (!t) return;
      openCat(t.dataset.cat);
    };
  }

  // ---------- 필터: 버튼 4개(눌러서 펼침) + 적용된 조건 칩 + 모바일 아래 판 ----------
  const GROUPS = [{ field: "cat", label: "카테고리", values: CATS.map(c => c.key) }, ...FACETS];
  let openFilter = null;
  const valOf = f => state[f] || null;
  function optionsOf(g) {
    const pool = filtered({ ignore: g.field });
    const key = g.field === "cat" ? "category" : g.field;
    return g.values.map(v => [v, pool.filter(x => is(x, key, v)).length]);
  }
  const chev = '<svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
  function renderChips() {
    $("#filterBar").innerHTML = GROUPS.map(g => {
      const v = valOf(g.field), open = openFilter === g.field;
      return `<div class="fb-item${open ? " open" : ""}">
        <button class="glass-btn fb-btn${v ? " on" : ""}" type="button" data-fb="${g.field}" aria-expanded="${open}">
          <span>${esc(g.label)}</span>${v ? `<b>${esc(v)}</b>` : ""}${chev}</button>
        <div class="fb-pop" role="listbox" aria-label="${esc(g.label)}"${open ? "" : " hidden"}>
          <button type="button" role="option" data-ff="${g.field}" data-val="" aria-selected="${!v}">전체</button>
          ${optionsOf(g).map(([o, n]) => `<button type="button" role="option" data-ff="${g.field}" data-val="${esc(o)}" aria-selected="${v === o}"${n || v === o ? "" : " disabled"}>${esc(o)}<span>${n}</span></button>`).join("")}
        </div>
      </div>`;
    }).join("");

    // 적용된 조건: 하나씩 지우거나 모두 지운다
    const chips = [];
    if (state.org && ORG[state.org]) chips.push(["org", ORG[state.org].name]);
    for (const g of GROUPS) if (valOf(g.field)) chips.push([g.field, valOf(g.field)]);
    if (state.q && !state.guide) chips.push(["q", `“${state.q}”`]);
    $("#applied").innerHTML = chips.map(([f, v]) => `<button class="ap-chip" type="button" data-clear="${f}" aria-label="${esc(v)} 조건 지우기">${esc(v)}<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg></button>`).join("")
      + (chips.length > 1 ? `<button class="ap-reset" type="button" data-clear="all">모두 지우기</button>` : "");
    const n = GROUPS.filter(g => valOf(g.field)).length + (state.org ? 1 : 0);
    $("#filterN").hidden = !n; $("#filterN").textContent = n;

    if ($("#filterSheet").open) renderSheet();
  }
  let sheetMode = "archive";
  function renderSheet() {
    if (sheetMode === "data") { renderDataSheet(); return; }
    $("#fsBody").innerHTML = GROUPS.map(g => `<div class="fs-group"><p>${esc(g.label)}</p><div class="fs-opts">
      ${optionsOf(g).filter(([o, n]) => n || valOf(g.field) === o).map(([o, n]) => `<button class="chip" type="button" data-ff="${g.field}" data-val="${esc(o)}" data-toggle="1" aria-pressed="${valOf(g.field) === o}">${esc(o)}<span class="c">${n}</span></button>`).join("")}
    </div></div>`).join("");
    $("#fsDone").textContent = `${filtered().length}건 보기`;
  }
  function clearFilter(f) {
    if (f === "all") { state.org = null; state.q = ""; for (const g of GROUPS) state[g.field] = null; }
    else if (f === "q") state.q = "";
    else state[f] = null;
    if (!state.q) $("#arQ").value = "";
    state.guide = null; update();
  }

  function filtered({ ignore } = {}) {
    const toks = tokenize(state.q);
    const pool = cases.filter(it => {
      if (state.org && !(it.orgIds || []).includes(state.org)) return false;
      if (ignore !== "cat" && state.cat && it.category !== state.cat) return false;
      for (const f of FACETS) if (ignore !== f.field && state[f.field] && !is(it, f.field, state[f.field])) return false;
      it._score = toks.length ? scoreOf(it, toks) : 0;
      return true;
    });
    if (!toks.length) return pool;
    // 가장 잘 맞는 사례의 1/3에도 못 미치는 약한 일치는 뺀다
    const top = Math.max(0, ...pool.map(it => it._score));
    const cut = Math.max(1, top / 3);
    return pool.filter(it => it._score >= cut);
  }

  function sorted(list, sort = state.sort) {
    const s = [...list];
    const byYear = (a, b) => (b.year || 0) - (a.year || 0) || titleOf(a).localeCompare(titleOf(b), "ko");
    if (sort === "title") s.sort((a, b) => titleOf(a).localeCompare(titleOf(b), "ko"));
    else if (sort === "old") s.sort((a, b) => -byYear(a, b));
    else if (sort === "added") s.sort((a, b) => b._i - a._i); // 올린 순: cases.json 맨 뒤(가장 최근에 올린 것)부터
    else if (sort === "relevance") s.sort((a, b) => (b._score || 0) - (a._score || 0) || byYear(a, b));
    else s.sort(byYear);
    return s;
  }

  // ---------- 질문 제시어 · 안내 패널 ----------
  const PROMPTS_MOBILE = 5; // 좁은 화면에서 처음 보이는 질문 수
  function renderPrompts() {
    $("#prompts").innerHTML = guides.map(g => {
      return `<button class="prompt" type="button" data-guide="${esc(g.id)}">${esc(g.q)}</button>`;
    }).join("") + (guides.length > PROMPTS_MOBILE ? `<button class="prompt more" type="button" id="promptsMore" aria-expanded="false">질문 ${guides.length - PROMPTS_MOBILE}개 더 보기</button>` : "");
    $("#promptsMore")?.addEventListener("click", e => { $("#prompts").classList.add("open"); e.currentTarget.setAttribute("aria-expanded", "true"); });
  }

  // 제시어로 걸린 필터는 새 질문을 쓰면 함께 풀어 준다 (직접 고른 필터는 그대로 둔다)
  function leaveGuide() {
    if (!state.guide) return;
    state.guide = null; state.cat = null;
    for (const f of FACETS) state[f.field] = null;
  }

  function applyGuide(id) {
    const g = guides.find(x => x.id === id); if (!g) return;
    state.guide = g.id; state.cat = g.filter.cat || null;
    for (const f of FACETS) state[f.field] = g.filter[f.field] || null;
    state.q = g.filter.q || ""; $("#q").value = state.q;
    update();
    goTo("#arBody");
  }

  // 먼저 볼 사례: 주간 작업이 고른 화제·흐름 사례를 쓰되, 3주 넘게 갱신이 없으면 해당 주제의 최신 사례로 대신한다
  const STALE_DAYS = 21;
  const isStale = g => !g.updated || (Date.now() - new Date(g.updated + "T00:00:00+09:00")) / 864e5 > STALE_DAYS;
  function picksFor(g) {
    if (!isStale(g)) {
      return g.picks.map(p => typeof p === "string" ? { id: p } : p)
        .map(p => { const it = cases.find(x => x.id === p.id); return it && { ...it, _why: p.why }; }).filter(Boolean);
    }
    return cases.filter(it => (!g.filter.cat || it.category === g.filter.cat) && (!g.filter.format || it.format === g.filter.format)
        && (!g.filter.q || it._hay.includes(g.filter.q.toLowerCase())))
      .sort((a, b) => (b.year || 0) - (a.year || 0)).slice(0, 3)
      .map(it => ({ ...it, _why: it.year ? `${it.year}년 사례` : "" }));
  }
  function picksLabel(g) {
    if (isStale(g)) return "· 최신순";
    const [, m, d] = g.updated.split("-").map(Number);
    return `· ${m}월 ${d}일 기준, 매주 화제와 흐름에 맞춰 바뀌어요`;
  }

  function renderAnswer(list) {
    const box = $("#answer");
    let g = state.guide && guides.find(x => x.id === state.guide), matched = false;
    if (!g && state.q.trim()) { g = guideFor(tokenize(state.q)); matched = !!g; }
    if (!g) { box.hidden = true; box.innerHTML = ""; return; }
    const c = CAT[g.filter.cat];
    const picks = picksFor(g);
    const others = guides.filter(x => x.id !== g.id).slice(0, 10).sort((a, b) => hash(a.id + g.id) - hash(b.id + g.id)).slice(0, 3);
    box.style.setProperty("--accent", c ? c.c[0] : "#0f1115");
    box.innerHTML = `
      <p class="kicker">${matched ? "이 질문과 가까운 안내" : "Quick answer"}</p>
      <h3>${esc(g.q)}</h3>
      ${state.guide ? `<button class="glass-btn icon close" type="button" data-close aria-label="안내 닫기"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg></button>` : ""}
      <p class="intro">${esc(g.intro)}</p>
      ${picks.length ? `<p class="picks-title">먼저 볼 사례 <span>${esc(picksLabel(g))}</span></p>
      <div class="picks">${picks.map((it, i) => `
        <button class="pick" type="button" data-id="${esc(it.id)}">
          <span class="rank cited">${i + 1}</span>
          <span><b>${esc(titleOf(it))}</b>${it._why ? `<em>${esc(it._why)}</em>` : ""}<small>${esc(it.country)} · ${esc(shortOrg(it.org))}</small></span>
        </button>`).join("")}</div>` : ""}
      <p class="more">${matched ? `<a href="#" data-guide="${esc(g.id)}">이 안내로 사례 모아 보기</a> · ` : ""}아래에서 관련 사례 ${list.length}건을 더 볼 수 있어요.</p>
      <div class="related">${others.map(o => `<button class="prompt" type="button" data-guide="${esc(o.id)}">${esc(o.q)}</button>`).join("")}</div>`;
    box.hidden = false;
  }

  function renderGrid() {
    const list = sorted(filtered());
    $("#resultInfo").textContent = `${list.length}건의 사례`; // 조건은 위의 칩으로 보여 준다
    $("#empty").hidden = list.length > 0;

    $("#grid").innerHTML = list.map(cardHTML).join("");
  }
  function cardHTML(it) {
    return `
      <article class="card" tabindex="0" data-id="${esc(it.id)}">
        <div class="thumb">${cover(it)}
          <div class="badges"><span class="pill">${esc(it.category)}</span><span class="pill">${esc(it.apiType || it.format)}</span></div>
        </div>
        <div class="body">
          <h3>${esc(titleOf(it))}</h3>
          <div class="by"><span>by ${byLink(it)}</span><span class="where">${esc(it.country)}${it.year ? ` · ${it.year}` : ""}</span></div>
          ${(it.models || []).length ? `<p class="mdl" title="원문에 나온 AI 모델·도구">${esc(it.models.slice(0, 3).join(" · "))}${it.models.length > 3 ? ` 외 ${it.models.length - 3}` : ""}</p>` : ""}
        </div>
      </article>`;
  }

  // 필터는 주소창에 남기지 않는다. 새로고침하면 항상 처음 화면으로 돌아간다.
  function update() {
    renderChips(); renderGrid();
  }

  // ---------- 질문과 답 (왼쪽 대화 · 오른쪽 관련 사례) ----------
  const conv = { turns: [], ids: [], lastQ: "" };

  // 질문에서 조건을 읽는다: 형식(MCP·API 등) · 주체(공공기관 등) · 나라 · '성공 사례'
  const INTENT = {
    format: [[/mcp|엠씨피|\bapi\b|에이피아이|오픈\s?api|openapi/i, "MCP·API"], [/github|깃허브|오픈소스|open.?source|설치해서|코드/i, "GitHub·오픈소스"],
      [/논문|학술/, "논문"], [/보고서|리포트/, "보고서"]],
    orgType: [[/공공|정부|국가기관|지자체|공기업/, "공공기관"], [/기업|회사|상용|솔루션/, "기업"], [/대학|학계|연구소|연구팀/, "학계·연구"], [/개인|커뮤니티|개발자/, "개인·커뮤니티"]],
  };
  const COUNTRY_ALIAS = { "한국": "대한민국", "국내": "대한민국", "우리나라": "대한민국", "미국": "미국", "영국": "영국", "일본": "일본", "중국": "중국" };
  function intentOf(q) {
    const pick = rules => (rules.find(([re]) => re.test(q)) || [])[1] || null;
    let country = null;
    for (const [k, v] of Object.entries(COUNTRY_ALIAS)) if (q.includes(k)) { country = v; break; }
    if (!country) country = FACETS[0].values.find(c => c !== "국제" && q.includes(c)) || null;
    return { format: pick(INTENT.format), orgType: pick(INTENT.orgType), country, abroad: /해외|외국|국외/.test(q) && !country,
      success: /성공|성과|잘\s?된|운영\s?중|실제|도입한|효과/.test(q) };
  }
  // 실제 성과가 드러나는 사례(운영 서비스·도구·성과 기사)를 '성공 사례' 질문에서 앞에 둔다
  const isOutcome = it => ["사이트·서비스", "MCP·API", "GitHub·오픈소스", "기사·발표"].includes(it.format);

  // 조건을 나타내는 말(형식·주체·나라)과, 모든 사례에 해당해 검색에 도움이 안 되는 말은 주제어에서 뺀다
  const COND_WORD = /^(mcp|엠씨피|api|오픈api|openapi|오픈소스|github|깃허브|공공|공공기관|정부|국가기관|기업|회사|상용|솔루션|논문|보고서|대학|개인|커뮤니티|개발자)/;
  const FILLER = /^(국내|한국|우리나라|해외|외국|국외|만$|것만|기관|성공|성과|사례|있어|있나|있을|알려|추천|잘|하는|해주는|해줘|뭐|무엇|어떻게|어떤|기록관리|아카이브|ax|ai|인공지능|무료|쓸|수$|도구|툴|좋은|방법)/;
  // sem: 의미 검색이 고른 사례 id 순위(없으면 키워드 검색만)
  function retrieve(q, prevQ, sem) {
    const want = intentOf(q);
    const topicOf = text => tokenize(text).filter(t => !COND_WORD.test(t) && !FILLER.test(t) && !(want.country && t.startsWith(want.country)));
    let toks = topicOf(q);
    const meets = it => (!want.format || it.format === want.format) && (!want.orgType || it.orgType === want.orgType)
      && (!want.country || it.country === want.country) && (!want.abroad || it.region === "해외");
    const hasCond = want.format || want.orgType || want.country || want.abroad;
    let loose = []; // 점수가 조금이라도 있는 사례 전체 (조건과 함께 볼 때 쓴다)
    const rank = tk => {
      if (!tk.length) return [];
      const scored = cases.map(it => ({ it, s: scoreOf(it, tk) })).filter(x => x.s > 0)
        .sort((a, b) => b.s - a.s || (b.it.year || 0) - (a.it.year || 0));
      const top = Math.max(0, ...scored.map(x => x.s));
      loose = scored.map(x => x.it);
      return scored.filter(x => x.s >= Math.max(1, top / 3)).map(x => x.it);
    };
    // 짧은 추가 질문(조건만 바꾸는 말 포함)은 앞 질문의 주제어를 이어서 쓴다
    if (!toks.length && prevQ && !hasCond) toks = topicOf(prevQ);
    let list = rank(toks);
    if (list.length < 3 && prevQ && toks.length) list = rank([...new Set([...toks, ...topicOf(prevQ)])]);
    if (!toks.length && prevQ && hasCond) list = rank(topicOf(prevQ));
    let condOnly = false;
    if (hasCond) {
      // 조건만 있는 질문에서는 성과가 드러나는 사례 → 국내 → 최신 순
      const pool = cases.filter(meets).sort((a, b) => (want.success ? isOutcome(b) - isOutcome(a) : 0)
        || (b.country === "대한민국") - (a.country === "대한민국") || (b.year || 0) - (a.year || 0));
      if (!toks.length && !(prevQ && topicOf(prevQ).length)) { list = pool; condOnly = true; } // 예: '공공기관 성공 사례'
      else {
        const strict = loose.filter(meets);
        // 주제와 조건을 함께 만족하는 게 적으면, 주제만 맞는 것과 조건만 맞는 것을 뒤에 붙여 AI가 '가장 가까운 것'을 안내하게 한다
        list = strict.length >= 3 ? strict
          : [...new Set([...strict, ...list.filter(it => !meets(it)).slice(0, 4), ...pool.slice(0, 3)])];
      }
    }
    if (sem && sem.length && !condOnly) list = fuse(list, sem, hasCond ? meets : null);
    if (want.success) list = [...list.filter(isOutcome), ...list.filter(it => !isOutcome(it))];
    // 기술이 빨리 바뀌므로 2025년 이후 사례를 앞에, 그 이전 사례는 참고용으로 뒤에 둔다 (각 묶음 안의 순서는 유지)
    const recent = it => !it.year || it.year >= 2025;
    return [...list.filter(recent), ...list.filter(it => !recent(it))];
  }

  // ── 의미 검색 ──
  // 배포 때 만든 사례 벡터(data/embeddings.json)와, Apps Script가 바꿔 준 질문 벡터를 비교해 뜻이 가까운 사례를 찾는다.
  // 파일이 없거나 시간이 오래 걸리면 null을 돌려주고, 그때는 키워드 검색 결과만 쓴다.
  let embLoad = null;
  function loadEmb() {
    if (!embLoad) embLoad = fetch("data/embeddings.json", { cache: "no-cache" }).then(r => r.ok ? r.json() : null).then(j => {
      if (!j || !j.items) return null;
      const ids = [], vecs = [];
      for (const [id, x] of Object.entries(j.items)) {
        const b = atob(x.v), a = new Int8Array(b.length);
        for (let i = 0; i < b.length; i++) a[i] = (b.charCodeAt(i) << 24) >> 24;
        ids.push(id); vecs.push(a);
      }
      return { model: j.model, req: j.req, dims: j.dims, ids, vecs };
    }).catch(() => null);
    return embLoad;
  }
  async function semanticRank(text) {
    if (!SUBMIT_ENDPOINT) return null;
    const emb = await loadEmb();
    if (!emb || !emb.ids.length) return null;
    const ctl = new AbortController(); const timer = setTimeout(() => ctl.abort(), 8000);
    try {
      const res = await fetch(SUBMIT_ENDPOINT, { method: "POST", signal: ctl.signal,
        body: JSON.stringify({ action: "embed", type: "query", model: emb.model, dims: emb.req, input: [text.slice(0, 500)] }) });
      const out = await res.json();
      const qv = out && out.ok && out.vectors && out.vectors[0];
      if (!qv || qv.length !== emb.dims) return null;
      let n = 0; for (const x of qv) n += x * x; n = Math.sqrt(n) || 1;
      const scored = emb.ids.map((id, k) => {
        const v = emb.vecs[k]; let s = 0;
        for (let i = 0; i < v.length; i++) s += v[i] * qv[i];
        return { id, s: s / (127 * n) };
      }).sort((a, b) => b.s - a.s);
      const top = scored.length ? scored[0].s : 0;
      return scored.filter(x => x.s >= top * 0.8).slice(0, 12).map(x => x.id);
    } catch { return null; } finally { clearTimeout(timer); }
  }
  // 키워드 순위와 의미 순위를 섞는다(Reciprocal Rank Fusion). 두 쪽에서 모두 위에 있는 사례가 가장 앞에 온다.
  let semHits = new Set(); // 키워드로는 못 찾고 뜻으로만 찾은 사례
  function fuse(list, sem, cond) {
    const byId = new Map(cases.map(c => [c.id, c]));
    let semList = sem.map(id => byId.get(id)).filter(Boolean);
    if (cond) semList = semList.filter(cond);
    const score = new Map();
    const head = list.slice(0, 30);
    head.forEach((it, i) => score.set(it, (score.get(it) || 0) + 1 / (60 + i)));
    semList.forEach((it, i) => score.set(it, (score.get(it) || 0) + 1 / (60 + i)));
    const fused = [...score.entries()].sort((a, b) => b[1] - a[1]).map(e => e[0]);
    const kw = new Set(list);
    semHits = new Set(semList.filter(it => !kw.has(it)).map(it => it.id));
    return [...fused, ...list.slice(30).filter(it => !score.has(it))];
  }

  function startAsk(q, guide) {
    conv.turns = []; conv.lastQ = "";
    $("#avThread").innerHTML = "";
    $("#askView").hidden = false;
    document.body.classList.add("asking");
    $("#q").value = guide ? "" : q;
    setPane("chat");
    goTo(0);
    loadEmb(); // 질문하는 동안 사례 벡터를 미리 받아 둔다
    ask(q, guide);
  }

  // 의미 검색 사용 여부: 관련 사례 목록 위와, 바로 다음 답변의 이름표 옆에 함께 보여 준다
  let semTag = "";
  function semNote(text) { semTag = text || ""; const el = $("#avSem"); if (!el) return; el.textContent = semTag; el.hidden = !semTag; }
  async function ask(q, guide) {
    semHits = new Set(); semNote("");
    const prevQ = conv.lastQ; conv.lastQ = q;
    addMsg("user", esc(q));
    let list = retrieve(q, prevQ);
    const g = guide || (!prevQ && guideFor(tokenize(q)));
    if (guide) {
      // 질문 안내를 누른 경우: 추천 사례 → 안내 주제(카테고리·형식·주제어)에 맞는 사례 순으로 보여 준다
      const picks = picksFor(guide), f = guide.filter || {};
      const inTopic = cases.filter(it => (!f.cat || it.category === f.cat) && (!f.format || it.format === f.format)
        && (!f.q || it._hay.includes(f.q.toLowerCase())))
        .sort((a, b) => (b.year || 0) - (a.year || 0));
      list = [...new Set([...picks.map(p => cases.find(c => c.id === p.id)).filter(Boolean), ...inTopic])];
      list = list.map(it => picks.find(p => p.id === it.id) || it);
    }
    let ids = list.slice(0, 8).map(it => it.id);
    renderResults(list, guide ? guide.q : q);
    $("#askView").style.setProperty("--accent", (g && CAT[g.filter.cat]) ? CAT[g.filter.cat].c[0] : "#5b7cff");
    renderSuggest(g);

    // 제시어를 고른 경우: 큐레이션된 안내를 바로 보여 준다 (AI 호출 없음)
    if (guide) {
      const n = picksFor(guide).length;
      const refs = Array.from({ length: n }, (_, i) => `[${i + 1}]`).join("");
      return addBot(`${guide.intro}\n\n먼저 볼 사례 ${refs}`, ids, "RAX 안내");
    }
    const wait = addMsg("bot", '<span class="typing"><i></i><i></i><i></i></span>');
    // 뜻이 가까운 사례를 더해 목록을 다시 매긴다 (짧은 추가 질문은 앞 질문과 이어서 본다)
    const sem = await semanticRank(prevQ && q.length < 20 ? `${prevQ} ${q}` : q);
    if (sem) {
      list = retrieve(q, prevQ, sem); ids = list.slice(0, 8).map(it => it.id);
      renderResults(list, q);
      const n = list.slice(0, 30).filter(it => semHits.has(it.id)).length;
      semNote(n ? `의미 검색 사용 · 뜻으로 더 찾은 사례 ${n}건` : "의미 검색 사용 · 키워드 결과와 뜻이 같았어요");
    } else semNote("키워드 검색만 썼어요");
    const out = await callChat(q, list.slice(0, 8));
    wait.remove();
    if (out.ok) return addBot(out.answer, ids, "AI 답변", true);
    // AI를 쓸 수 없으면: 가까운 안내 또는 관련 사례 요약으로 답한다
    const why = { daily_limit: "오늘 AI 답변 한도를 다 썼어요", timeout: "AI 답변이 너무 오래 걸려요", not_configured: "" }[out.error] ?? `AI 답변 오류: ${out.error}`;
    if (why) $("#avNote").textContent = `${why} — 검색 결과로 안내해요.`;
    if (g && !prevQ) return addBot(`${g.intro}`, ids, "가까운 안내");
    if (!list.length) return addBot("RAX에 실린 사례 중에서는 딱 맞는 것을 찾지 못했어요. 아래 질문으로 시작해 보거나, 다른 표현으로 물어보세요.", [], "", false, true);
    const top = list.slice(0, 3).map((it, i) => `${titleOf(it)} [${i + 1}]`).join(", ");
    addBot(`관련 사례 ${list.length}건을 찾았어요. 가장 가까운 사례는 ${top}예요. 오른쪽 목록에서 자세히 볼 수 있어요.`, ids, "검색 요약");

  }

  async function callChat(question, list) {
    if (!SUBMIT_ENDPOINT) return { ok: false, error: "not_configured" };
    const history = conv.turns.slice(0, -1).slice(-6);
    const ctl = new AbortController(); const timer = setTimeout(() => ctl.abort(), 75000);
    try {
      const res = await fetch(SUBMIT_ENDPOINT, {
        method: "POST", signal: ctl.signal,
        body: JSON.stringify({ action: "chat", question, history,
          cases: list.map(it => ({ title: titleOf(it), org: it.org, year: it.year, summary: it.summary,
            format: it.apiType ? `${it.format} (${it.apiType})` : it.format, category: it.category, country: it.country, orgType: it.orgType })) }),
      });
      return await res.json();
    } catch (err) {
      return { ok: false, error: err && err.name === "AbortError" ? "timeout" : String(err) };
    } finally { clearTimeout(timer); }
  }

  function addMsg(role, html) {
    const el = document.createElement("div");
    el.className = `msg ${role}`; el.innerHTML = html;
    $("#avThread").appendChild(el);
    el.scrollIntoView({ block: "nearest" });
    if (role === "user") conv.turns.push({ role: "user", content: el.textContent });
    return el;
  }

  // 2024년 이전 사례는 참고용으로 표시한다. AI가 안내를 빠뜨려도 화면에서 늘 같은 방식으로 보이게 코드가 붙인다.
  // 연도가 없는 사례는 오래됐는지 알 수 없으므로 표시하지 않는다.
  const isOld = it => !!(it && Number.isInteger(it.year) && it.year < 2025);

  // 답변 글은 이스케이프한 뒤 **굵게**, 줄바꿈, [n] 출처 번호만 살린다.
  // 오래된 사례는 답변에서 처음 나온 번호 옆에만 '○○년 사례 · 참고용'을 붙인다.
  function addBot(text, ids, label, isAI, isErr) {
    conv.turns.push({ role: "assistant", content: text });
    conv.ids = ids;
    const marked = new Set();
    const html = esc(text).replace(/^#+\s*/gm, "").replace(/\*\*(.+?)\*\*/g, "<b>$1</b>").replace(/\n/g, "<br>")
      .replace(/\[(\d{1,2})\]/g, (m, n) => {
        const id = ids[n - 1]; if (!id) return "";
        const it = cases.find(c => c.id === id);
        const old = isOld(it) && !marked.has(id) ? (marked.add(id), `<span class="old-ref">${it.year}년 사례 · 참고용</span>`) : "";
        return `<button class="src" type="button" data-src="${esc(id)}" title="${esc(titleOf(it))}">${n}</button>${old}`;
      });
    const tag = semTag ? `<span class="sem-tag">${esc(semTag)}</span>` : ""; semTag = "";
    const el = addMsg("bot", `${label ? `<span class="label">${esc(label)}</span>` : ""}${tag}${html}`);
    if (isErr) el.classList.add("err");
    return el;
  }

  function renderResults(list, q) {
    conv.listQ = q;
    $("#avCount").textContent = $("#avCount2").textContent = list.length;
    $("#avResults").innerHTML = list.slice(0, 30).map((it, i) => `
      <li><button type="button" data-src="${esc(it.id)}">
        <span class="rank${i < 8 ? " cited" : ""}">${i + 1}</span>
        <span><b>${esc(titleOf(it))}</b><small>${esc(it.country)} · ${esc(shortOrg(it.org))}${it.year ? ` · ${it.year}` : ""} · ${esc(it.category)}${isOld(it) ? ` · <span class="old-ref">참고용</span>` : ""}${semHits.has(it.id) ? ` · <span class="sem-ref">뜻으로 찾음</span>` : ""}</small></span>
      </button></li>`).join("") || `<li class="muted" style="padding:12px;font-family:var(--ko)">관련 사례가 없어요.</li>`;
  }

  function renderSuggest(g) {
    const others = guides.filter(x => !g || x.id !== g.id).sort((a, b) => hash(a.id + conv.lastQ) - hash(b.id + conv.lastQ)).slice(0, 3);
    $("#avSuggest").innerHTML = others.map(o => `<button class="prompt" type="button" data-guide="${esc(o.id)}">${esc(o.q)}</button>`).join("");
  }

  function setPane(name) {
    for (const el of document.querySelectorAll(".av-grid > [data-pane]")) el.classList.toggle("on", el.dataset.pane === name);
    for (const b of document.querySelectorAll(".av-tabs [data-pane]")) b.setAttribute("aria-pressed", b.dataset.pane === name);
  }

  function bindAsk() {
    $("#avForm").addEventListener("submit", e => {
      e.preventDefault(); const q = $("#avInput").value.trim(); if (!q) return;
      $("#avInput").value = ""; ask(q);
    });
    $("#avClose").addEventListener("click", () => {
      $("#askView").hidden = true; document.body.classList.remove("asking"); $("#q").value = "";
      goTo(0);
    });
    $("#avAll").addEventListener("click", () => {
      leaveGuide(); state.q = conv.lastQ; update();
      goTo("#arBody");
    });
    document.querySelector(".av-tabs").addEventListener("click", e => { const b = e.target.closest("[data-pane]"); if (b) setPane(b.dataset.pane); });
  }

  // ---------- detail ----------
  // ---------- 사례 상세 페이지 (전체 화면, 주소 #case=아이디) ----------
  function relatedOf(it) {
    const toks = tokenize([titleOf(it), ...(it.tags || [])].join(" "));
    const mine = new Set(it.orgIds || []);
    return cases.filter(c => c.id !== it.id).map(c => ({ c,
      s: (c.tags || []).filter(t => (it.tags || []).includes(t)).length * 3 + scoreOf(c, toks) + (c.format === it.format ? 1 : 0),
      org: (c.orgIds || []).some(id => mine.has(id)) }));
  }
  function relList(title, list, note) {
    return `<div class="rel-head"><h2>${esc(title)}</h2>${note ? `<p>${note}</p>` : ""}</div>
      <ul class="rel-grid">${list.map(c => `<li><button type="button" data-rel="${esc(c.id)}">
        <span class="rel-thumb">${cover(c)}</span>
        <span class="rel-text"><em>${esc(c.category)}</em><b>${esc(titleOf(c))}</b><small>${esc(shortOrg(makersOf(c)[0]?.name || c.org))}${c.year ? ` · ${c.year}` : ""}</small></span>
      </button></li>`).join("")}</ul>`;
  }
  // 상세: AI 종류 · 원문에 나온 모델 (없으면 공개 여부)
  function aiMetaHTML(it) {
    const types = (it.aiTypes || []).filter(t => t !== "AI 연결·기반 데이터");
    const ms = it.models || [];
    const note = ms.length ? "" : it.modelDisclosure === "밝히지 않음" ? "모델 이름 밝히지 않음" : it.modelDisclosure === "확인 못 함" ? "모델 확인 못 함" : "";
    if (!types.length && !ms.length && !note) return "";
    return `<span class="ai-meta">${types.map(t => `<span class="pill ai">${esc(t)}</span>`).join("")}${ms.map(m => `<span class="pill mdl">${esc(m)}</span>`).join("")}${note ? `<span class="pill nd">${note}</span>` : ""}</span>`;
  }
  function openDetail(id, { push = true } = {}) {
    const it = cases.find(c => c.id === id);
    if (!it) {
      // 데이터·API 메뉴로 옮긴 예전 사례 주소는 그 항목으로 보낸다
      loadSources().then(() => { const m = sources.find(x => (x.formerCaseIds || []).includes(id)); if (m) openData({ focus: m.id, push }).then(() => { if (!push) history.replaceState(history.state, "", `#data=${encodeURIComponent(m.id)}`); }); });
      return;
    }
    const img = imageFor(it), dc = $("#dCover");
    dc.hidden = !img;
    dc.innerHTML = img ? `<img src="${esc(img)}" alt="" referrerpolicy="no-referrer" onerror="this.parentNode.hidden=true">` : "";
    $("#dMeta").innerHTML = [it.category, it.format, it.apiType, it.orgType, it.country, it.year]
      .filter(Boolean).map(v => `<span class="pill">${esc(v)}</span>`).join("") + aiMetaHTML(it);
    $("#dTitle").textContent = titleOf(it);
    $("#dSub").textContent = [it.titleKo ? it.title : null, it.org].filter(Boolean).join(" — ");
    $("#dSummary").textContent = it.summary;
    $("#dTags").innerHTML = (it.tags || []).map(t => `<span>${esc(t)}</span>`).join("");
    $("#dLink").href = it.url;
    const srcs = SRC_OF_CASE[it.id] || [];
    $("#dData").hidden = !srcs.length;
    $("#dData").innerHTML = srcs.length ? `데이터·API 메뉴에서 보기 →` : "";
    $("#dData").dataset.srcId = srcs[0]?.id || "";

    // 만든 사람·조직: 이름, 종류·나라, 모아 둔 주소들, 이 사람·조직의 사례 보기
    const makers = makersOf(it);
    $("#dMakers").innerHTML = makers.length ? `<p class="side-label">만든 사람·조직</p>` + makers.map(o => {
      const n = cases.filter(c => (c.orgIds || []).includes(o.id)).length;
      return `<div class="maker">
        <b>${esc(o.name)}</b><small>${esc([o.nameKo, o.type, o.country].filter(Boolean).join(" · "))}</small>
        ${(o.links || []).length ? `<ul class="maker-links">${o.links.map(l => `<li><a href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.label)}<span>${esc(l.url.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, ""))}</span></a></li>`).join("")}</ul>` : ""}
        ${n > 1 ? `<button class="maker-cases" type="button" data-org="${esc(o.id)}">이 사람·조직의 사례 ${n}건 보기 →</button>` : ""}
      </div>`;
    }).join("") : `<p class="side-label">만든 사람·조직</p><div class="maker"><b>${esc(it.org)}</b></div>`;

    // 관련 사례: 같은 사람·조직 → 같은 카테고리 → 다른 카테고리
    const rel = relatedOf(it);
    const sameOrg = rel.filter(r => r.org).sort((a, b) => b.s - a.s).map(r => r.c).slice(0, 6);
    const used = new Set(sameOrg.map(c => c.id));
    const rest = rel.filter(r => !used.has(r.c.id) && r.s > 0).sort((a, b) => b.s - a.s || (b.c.year || 0) - (a.c.year || 0));
    const sameCat = rest.filter(r => r.c.category === it.category).map(r => r.c).slice(0, 6);
    const otherCat = rest.filter(r => r.c.category !== it.category).map(r => r.c).slice(0, 6);
    const put = (el, list, title, note) => { el.hidden = !list.length; el.innerHTML = list.length ? relList(title, list, note) : ""; };
    put($("#dSameOrg"), sameOrg, "같은 사람·조직의 다른 사례");
    put($("#dSameCat"), sameCat, `${it.category}의 다른 사례`);
    put($("#dOtherCat"), otherCat, "다른 카테고리의 관련 사례", "주제가 겹치는 다른 업무 영역의 사례예요.");

    showView("case");
    if (push) history.pushState({ view: 1 }, "", `#case=${encodeURIComponent(id)}`);
  }
  const closeDetail = leaveView;
  const caseFromHash = () => { const m = /^#case=(.+)$/.exec(location.hash); return m ? decodeURIComponent(m[1]) : null; };

  // ---------- 카테고리 페이지 (전체 화면, 주소 #cat=이름) ----------
  const cp = { cat: null, q: "", country: null, format: null, orgType: null, aiTypes: null, model: null, sort: "added" };
  function cpList({ ignore } = {}) {
    const toks = tokenize(cp.q);
    return cases.filter(it => {
      if (it.category !== cp.cat) return false;
      for (const f of FACETS) if (ignore !== f.field && cp[f.field] && !is(it, f.field, cp[f.field])) return false;
      if (toks.length) { it._score = scoreOf(it, toks); return it._score > 0; }
      return true;
    });
  }
  function renderCat() {
    const c = CAT[cp.cat]; if (!c) return;
    const total = cases.filter(it => it.category === cp.cat).length;
    $("#cpEn").textContent = c.en;
    $("#cpTitle").innerHTML = `${catLabel(cp.cat)}<span>${total}</span>`;
    $("#cpCats").innerHTML = CATS.map(x => `<button type="button" data-cpcat="${esc(x.key)}" aria-pressed="${x.key === cp.cat}">${esc(x.key)}</button>`).join("");
    // 상세 조건: 지역 · 형식 · 주체. 고를 수 있는 것만, 건수와 함께
    $("#cpFilters").innerHTML = FACETS.map(f => {
      const pool = cpList({ ignore: f.field });
      const opts = f.values.map(v => [v, pool.filter(x => is(x, f.field, v)).length]).filter(([v, n]) => n || cp[f.field] === v);
      if (!opts.length) return "";
      return `<div class="cp-row"><span class="cp-label">${esc(f.label)}</span><div class="cp-opts">
        <button class="chip" type="button" data-cpf="${f.field}" data-val="" aria-pressed="${!cp[f.field]}">전체</button>
        ${opts.map(([v, n]) => `<button class="chip" type="button" data-cpf="${f.field}" data-val="${esc(v)}" aria-pressed="${cp[f.field] === v}">${esc(v)}<span class="c">${n}</span></button>`).join("")}
      </div></div>`;
    }).join("");
    const list = sorted(cpList(), cp.q ? "relevance" : cp.sort);
    const parts = FACETS.map(f => cp[f.field]).filter(Boolean);
    if (cp.q) parts.push(`“${cp.q}”`);
    $("#cpCount").textContent = `${parts.length ? parts.join(" · ") + " — " : ""}${list.length}건`;
    $("#cpGrid").innerHTML = list.map(cardHTML).join("");
    $("#cpEmpty").hidden = list.length > 0;
  }
  function openCat(key, { push = true } = {}) {
    if (!CAT[key]) return;
    Object.assign(cp, { cat: key, q: "", country: null, format: null, orgType: null, aiTypes: null, model: null });
    $("#cpQ").value = "";
    renderCat();
    showView("cat");
    if (push) history.pushState({ view: 1 }, "", `#cat=${encodeURIComponent(key)}`);
  }
  const closeCat = leaveView;
  // ---------- 데이터·API (전체 화면, 주소 #data 또는 #data=아이디) ----------
  // AI 작업에 쓸 수 있는 외부 데이터 출처: 공개 API, MCP 서버, 대량 내려받기. data/sources.json
  let sources = [], SRC_OF_CASE = {}, srcLoad = null;
  const SRC_FACETS = [
    { field: "access", label: "방식", values: ["API", "MCP", "대량 내려받기"] },
    { field: "region", label: "지역", values: ["국내", "해외"] },
    { field: "domain", label: "분야", values: [] },
    { field: "auth", label: "인증", values: ["키 불필요", "키 필요(무료 신청)", "승인 필요", "미확인"] },
  ];
  const ds = { q: "", access: null, region: null, domain: null, auth: null, sort: "name", focus: null };
  const srcHas = (it, f, v) => Array.isArray(it[f]) ? it[f].includes(v) : it[f] === v;
  function loadSources() {
    if (!srcLoad) srcLoad = fetch("data/sources.json", { cache: "no-cache" }).then(r => r.ok ? r.json() : []).catch(() => []).then(list => {
      sources = list.map(x => ({ ...x, _hay: [x.name, x.org, x.country, x.summary, x.notes, ...(x.domain || []), ...(x.access || []), ...(x.dataFormat || [])].join(" ").toLowerCase() }));
      SRC_OF_CASE = {};
      for (const x of sources) for (const id of [...(x.formerCaseIds || []), ...(x.relatedCaseIds || [])]) (SRC_OF_CASE[id] ||= []).push(x);
      const dc = {}; for (const x of sources) for (const d of x.domain || []) dc[d] = (dc[d] || 0) + 1;
      SRC_FACETS[2].values = Object.keys(dc).sort((a, b) => dc[b] - dc[a] || a.localeCompare(b, "ko"));
      return sources;
    });
    return srcLoad;
  }
  function srcList({ ignore } = {}) {
    const toks = tokenize(ds.q);
    return sources.filter(it => {
      for (const f of SRC_FACETS) if (ignore !== f.field && ds[f.field] && !srcHas(it, f.field, ds[f.field])) return false;
      return !toks.length || toks.every(t => it._hay.includes(t));
    });
  }
  const host = u => String(u || "").replace(/^https?:\/\/(www\.)?/, "").replace(/\/.*$/, "");
  function srcCardHTML(it) {
    const rel = (it.relatedCaseIds || []).filter(id => cases.some(c => c.id === id));
    const meta = [it.auth && it.auth !== "미확인" ? it.auth : "인증 미확인", (it.dataFormat || []).join(" · ")].filter(Boolean);
    return `<article class="src-card${ds.focus === it.id ? " focus" : ""}" id="src-${esc(it.id)}">
      <div class="src-top">${(it.access || []).map(a => `<span class="pill acc">${esc(a)}</span>`).join("")}
        ${it.status && it.status !== "운영 중" ? `<span class="pill warn">${esc(it.status)}</span>` : ""}
        <span class="src-where">${esc(it.country)}</span></div>
      <h3>${esc(it.name)}</h3>
      <p class="src-org">${esc(it.org)}${(it.domain || []).length ? ` · ${esc(it.domain.join(", "))}` : ""}</p>
      <p class="src-sum">${esc(it.summary)}</p>
      <p class="src-meta">${meta.map(esc).join("<i></i>")}</p>
      ${it.terms ? `<p class="src-terms">이용 조건 · ${esc(it.terms)}</p>` : ""}
      ${it.notes ? `<p class="src-note">${esc(it.notes)}</p>` : ""}
      <div class="src-actions">
        ${it.docUrl ? `<a class="glass-btn solid" href="${esc(it.docUrl)}" target="_blank" rel="noopener">${(it.access || []).includes("MCP") && !(it.access || []).includes("API") ? "설치 안내" : (it.access || []).length === 1 && it.access[0] === "대량 내려받기" ? "내려받기 안내" : "API 안내"} ↗</a>` : ""}
        ${it.serviceUrl ? `<a class="glass-btn" href="${esc(it.serviceUrl)}" target="_blank" rel="noopener">서비스 보기 ↗</a>` : ""}
        ${rel.length ? `<button class="src-rel" type="button" data-open="${esc(rel[0])}">관련 사례${rel.length > 1 ? ` ${rel.length}건` : ""} →</button>` : ""}
      </div>
      <p class="src-check">${it.checkedAt ? `${esc(it.checkedAt.replace(/-/g, "."))} 확인` : "확인일 없음"}${it.serviceUrl || it.docUrl ? ` · ${esc(host(it.serviceUrl || it.docUrl))}` : ""}</p>
    </article>`;
  }
  function srcFilterRows(attr) {
    return SRC_FACETS.map(f => {
      const pool = srcList({ ignore: f.field });
      const opts = f.values.map(v => [v, pool.filter(x => srcHas(x, f.field, v)).length]).filter(([v, n]) => n || ds[f.field] === v);
      if (!opts.length) return "";
      return [f, opts];
    }).filter(Boolean).map(([f, opts]) => attr === "sheet"
      ? `<div class="fs-group"><p>${esc(f.label)}</p><div class="fs-opts">${opts.map(([v, n]) => `<button class="chip" type="button" data-dsf="${f.field}" data-val="${esc(v)}" aria-pressed="${ds[f.field] === v}">${esc(v)}<span class="c">${n}</span></button>`).join("")}</div></div>`
      : `<div class="cp-row"><span class="cp-label">${esc(f.label)}</span><div class="cp-opts">
        <button class="chip" type="button" data-dsf="${f.field}" data-val="" aria-pressed="${!ds[f.field]}">전체</button>
        ${opts.map(([v, n]) => `<button class="chip" type="button" data-dsf="${f.field}" data-val="${esc(v)}" aria-pressed="${ds[f.field] === v}">${esc(v)}<span class="c">${n}</span></button>`).join("")}
      </div></div>`).join("");
  }
  function renderData() {
    $("#dsTitle").innerHTML = `데이터·API<span>${sources.length}</span>`;
    $("#dsFilters").innerHTML = srcFilterRows("row");
    const by = {
      name: (a, b) => nameGroup(a.name) - nameGroup(b.name) || a.name.localeCompare(b.name, "ko", { sensitivity: "base" }),
      checked: (a, b) => (b.checkedAt || "").localeCompare(a.checkedAt || ""),
      country: (a, b) => (a.region === "국내" ? 0 : 1) - (b.region === "국내" ? 0 : 1) || a.country.localeCompare(b.country, "ko") || a.name.localeCompare(b.name, "ko"),
    };
    const list = srcList().sort(by[ds.sort] || by.name);
    const parts = SRC_FACETS.map(f => ds[f.field]).filter(Boolean);
    if (ds.q) parts.push(`'${ds.q}'`);
    const nf = parts.length - (ds.q ? 1 : 0);
    $("#dsFilterOpen").innerHTML = `필터${nf ? `<span class="n">${nf}</span>` : ""}`;
    $("#dsCount").textContent = `${parts.length ? parts.join(" · ") + ", " : ""}${list.length}곳`;
    $("#dsGrid").innerHTML = list.map(srcCardHTML).join("");
    $("#dsEmpty").hidden = list.length > 0;
    if ($("#filterSheet").open && sheetMode === "data") renderDataSheet();
  }
  function renderDataSheet() {
    $("#fsBody").innerHTML = srcFilterRows("sheet");
    $("#fsDone").textContent = `${srcList().length}곳 보기`;
  }
  async function openData({ focus = null, push = true } = {}) {
    await loadSources();
    ds.focus = focus;
    if (focus) Object.assign(ds, { q: "", access: null, region: null, domain: null, auth: null });
    $("#dsQ").value = ds.q;
    renderData();
    showView("data");
    if (push) history.pushState({ view: 1 }, "", focus ? `#data=${encodeURIComponent(focus)}` : "#data");
    if (focus) requestAnimationFrame(() => { const el = document.getElementById("src-" + focus); if (el) goTo(el); });
  }
  const dataFromHash = () => { const m = /^#data(?:=(.+))?$/.exec(location.hash); return m ? { focus: m[1] ? decodeURIComponent(m[1]) : null } : null; };

  // ---------- 서브페이지 전환: 처음 화면 섹션을 숨기고 사례/카테고리 페이지만 보여 준다 ----------
  let homeY = 0, inView = null;
  function showView(name) {
    if (!inView) homeY = scrollY;
    inView = name;
    document.body.classList.add("in-view");
    $("#caseView").hidden = name !== "case"; $("#catView").hidden = name !== "cat"; $("#dataView").hidden = name !== "data";
    if (lenis) lenis.scrollTo(0, { immediate: true }); else scrollTo(0, 0);
  }
  function showHome(restore = true) {
    if (!inView) return;
    inView = null;
    document.body.classList.remove("in-view");
    $("#caseView").hidden = $("#catView").hidden = $("#dataView").hidden = true;
    if (restore) requestAnimationFrame(() => { if (lenis) lenis.scrollTo(homeY, { immediate: true }); else scrollTo(0, homeY); });
  }
  function leaveView() {
    if (history.state && history.state.view) history.back(); // 브라우저 뒤로 가기와 같게
    else { showHome(); history.replaceState(null, "", location.pathname); }
  }
  function route() {
    const id = caseFromHash(), cat = catFromHash(), dt = dataFromHash();
    if (dt) openData({ focus: dt.focus, push: false });
    else if (id) openDetail(id, { push: false });
    else if (cat) { if (inView !== "cat" || cp.cat !== cat) openCat(cat, { push: false }); else showView("cat"); }
    else showHome();
  }
  const catFromHash = () => { const m = /^#cat=(.+)$/.exec(location.hash); return m ? catKey(decodeURIComponent(m[1])) : null; };

  // ---------- 만든 사람·조직 목록 ----------
  let makerTab = "전체", makerShown = 24, makerQ = "", makerCountry = "";
  // 이름순: 한글 → 영어 → 숫자·기타, 같은 묶음 안에서는 가나다·ABC 순
  const nameGroup = n => /^[가-힣]/.test(n) ? 0 : /^[A-Za-z]/.test(n) ? 1 : /^[0-9]/.test(n) ? 2 : 3;
  const byName = (a, b) => nameGroup(a.name) - nameGroup(b.name) || a.name.localeCompare(b.name, "ko", { sensitivity: "base" });
  function renderMakers() {
    if (!orgs.length) return;
    $("#makers").hidden = false;
    const counts = {}; for (const c of cases) for (const id of c.orgIds || []) counts[id] = (counts[id] || 0) + 1;
    const types = ["전체", "공공기관", "기업", "학계·연구", "개인·커뮤니티"];
    // 나라 목록: 처음 한 번 채운다 (사람·조직이 많은 나라 순, 국제는 끝)
    const sel = $("#mkCountry");
    if (sel.options.length === 1) {
      const nc = {}; for (const o of orgs) if (counts[o.id]) nc[o.country] = (nc[o.country] || 0) + 1;
      sel.insertAdjacentHTML("beforeend", Object.keys(nc).sort((a, b) => (a === "국제") - (b === "국제") || nc[b] - nc[a] || a.localeCompare(b, "ko"))
        .map(c => `<option value="${esc(c)}">${esc(c)} (${nc[c]})</option>`).join(""));
    }
    const q = makerQ.toLowerCase().replace(/\s+/g, "");
    const hit = o => !q || [o.name, o.nameKo, o.id, ...(o.links || []).map(l => l.url)].filter(Boolean).join(" ").toLowerCase().replace(/\s+/g, "").includes(q);
    const pool = orgs.filter(o => counts[o.id] && (makerTab === "전체" || o.type === makerTab) && (!makerCountry || o.country === makerCountry) && hit(o))
      .sort(byName);
    $("#makersInfo").textContent = `사례를 만든 기관·회사·연구실·개인 ${orgs.filter(o => counts[o.id]).length}곳(명)과 그 주소를 모았습니다.`;
    $("#makerTabs").innerHTML = types.map(t => `<button type="button" role="tab" aria-selected="${t === makerTab}" data-mtab="${esc(t)}">${esc(t)}</button>`).join("");
    $("#makerList").innerHTML = pool.slice(0, makerShown).map(o => `<li>
      <div class="mk-name"><button class="mk-title" type="button" data-org="${esc(o.id)}">${esc(o.name)}</button><small>${esc([o.nameKo, o.type, o.country].filter(Boolean).join(" · "))}</small></div>
      <div class="mk-links">${(o.links || []).map(l => `<a href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.label)} ↗</a>`).join("")}</div>
      <button class="mk-count" type="button" data-org="${esc(o.id)}">사례 ${counts[o.id]}건</button>
    </li>`).join("");
    if (!pool.length) $("#makerList").innerHTML = `<li class="mk-empty">찾는 사람·조직이 없어요. 이름을 다르게 적거나 국가를 바꿔 보세요.</li>`;
    $("#makerMore").hidden = pool.length <= makerShown;
  }
  function showOrg(id) {
    if (inView) { showHome(false); history.replaceState(null, "", location.pathname); }
    state.org = id; state.cat = null; state.guide = null; state.q = ""; $("#q").value = ""; $("#arQ").value = "";
    for (const f of FACETS) state[f.field] = null;
    update(); goTo("#arBody");
    // 일부 모바일 브라우저(사파리)에서 부드러운 스크롤이 움직이지 않으면 바로 이동한다
    setTimeout(() => { const t = $("#arBody").getBoundingClientRect().top; if (Math.abs(t) > 200) $("#arBody").scrollIntoView(); }, 1300);
  }

  // ---------- events ----------
  function bind() {
    $("#askForm").addEventListener("submit", e => {
      e.preventDefault(); const q = $("#q").value.trim(); if (q) startAsk(q);
    });
    document.addEventListener("click", e => {
      const g = e.target.closest("[data-guide]");
      if (g) { e.preventDefault(); const gd = guides.find(x => x.id === g.dataset.guide); if (gd) startAsk(gd.q, gd); return; }
      const src = e.target.closest("[data-src]"); if (src) { openDetail(src.dataset.src); return; }
      const op = e.target.closest("[data-open]"); if (op) { openDetail(op.dataset.open); return; }
      if (e.target.closest("#headAsk")) { e.preventDefault(); goTo(0); setTimeout(() => $("#q").focus(), 300); return; }
      const pk = e.target.closest(".pick"); if (pk) { openDetail(pk.dataset.id); return; }
      if (e.target.closest("#answer [data-close]")) {
        state.guide = null; state.cat = null; state.org = null; state.q = ""; $("#q").value = ""; $("#arQ").value = "";
        for (const f of FACETS) state[f.field] = null;
        update();
      }
    });
    $("#sort").addEventListener("change", e => { state.sort = e.target.value; renderGrid(); });
    document.addEventListener("click", e => {
      const fb = e.target.closest("[data-fb]");
      if (fb) { openFilter = openFilter === fb.dataset.fb ? null : fb.dataset.fb; renderChips(); return; }
      const ff = e.target.closest("[data-ff]");
      if (ff) {
        const f = ff.dataset.ff, v = ff.dataset.val || null;
        state[f] = ff.dataset.toggle && state[f] === v ? null : v;
        if (!ff.dataset.toggle) openFilter = null;
        state.guide = null; update(); return;
      }
      const cl = e.target.closest("[data-clear]"); if (cl) { clearFilter(cl.dataset.clear); return; }
      if (openFilter && !e.target.closest(".fb-item")) { openFilter = null; renderChips(); }
    });
    document.addEventListener("keydown", e => { if (e.key === "Escape" && openFilter) { openFilter = null; renderChips(); } });
    $("#arForm").addEventListener("submit", e => { e.preventDefault(); $("#arQ").blur(); goTo("#grid"); });
    $("#arQ").addEventListener("input", e => { state.q = e.target.value.trim(); state.guide = null; update(); });
    // 모바일 필터 판: 열려 있는 동안 뒤 화면 스크롤(Lenis)을 멈춰 터치가 판 안에서만 동작하게 한다
    const sheet = $("#filterSheet");
    $("#filterOpen").addEventListener("click", () => {
      sheetMode = "archive"; renderSheet(); sheet.showModal();
      document.documentElement.classList.add("sheet-open"); if (lenis) lenis.stop();
    });
    sheet.addEventListener("close", () => { document.documentElement.classList.remove("sheet-open"); if (lenis) lenis.start(); });
    $("#fsClose").addEventListener("click", () => sheet.close());
    $("#fsDone").addEventListener("click", () => { sheet.close(); goTo(sheetMode === "data" ? "#dsTools" : "#grid"); });
    $("#fsReset").addEventListener("click", () => {
      if (sheetMode === "data") { Object.assign(ds, { access: null, region: null, domain: null, auth: null }); renderData(); }
      else clearFilter("all");
    });
    // 데이터·API
    $("#dsFilterOpen").addEventListener("click", () => {
      sheetMode = "data"; renderDataSheet(); sheet.showModal();
      document.documentElement.classList.add("sheet-open"); if (lenis) lenis.stop();
    });
    document.addEventListener("click", e => {
      const b = e.target.closest("[data-dsf]"); if (!b) return;
      const f = b.dataset.dsf, v = b.dataset.val || null;
      ds[f] = b.closest("#fsBody") && ds[f] === v ? null : v; ds.focus = null;
      renderData();
    });
    $("#dsBack").addEventListener("click", leaveView);
    $("#dsForm").addEventListener("submit", e => { e.preventDefault(); $("#dsQ").blur(); });
    $("#dsQ").addEventListener("input", e => { ds.q = e.target.value.trim(); ds.focus = null; renderData(); });
    $("#dsSort").addEventListener("change", e => { ds.sort = e.target.value; renderData(); });
    $("#dData").addEventListener("click", () => { const id = $("#dData").dataset.srcId; if (id) openData({ focus: id }); });
    $("#filterSheet").addEventListener("click", e => { if (e.target === $("#filterSheet")) $("#filterSheet").close(); });
    $("#grid").addEventListener("click", e => { if (e.target.closest(".org-link")) return; const c = e.target.closest(".card"); if (c) openDetail(c.dataset.id); });
    $("#grid").addEventListener("keydown", e => { if (e.key === "Enter") { const c = e.target.closest(".card"); if (c) openDetail(c.dataset.id); } });
    $("#closeDetail").addEventListener("click", closeDetail);
    $("#caseView").addEventListener("click", e => {
      const r = e.target.closest("[data-rel]"); if (r) { openDetail(r.dataset.rel); return; }
      const o = e.target.closest("[data-org]"); if (o) showOrg(o.dataset.org);
    });
    window.addEventListener("popstate", () => {
      route();
    });
    // 모바일 메뉴의 링크를 누르면 메뉴를 먼저 닫는다.
    // 아래 이동 처리기가 이벤트 전파를 멈추므로, 그보다 먼저(캡처 단계) 등록해야 한다.
    document.addEventListener("click", e => {
      if (!e.target.closest("#siteNav a")) return;
      const h = $(".site-head"), mb = $("#menuBtn");
      h.classList.remove("menu-open"); mb.setAttribute("aria-expanded", "false"); mb.setAttribute("aria-label", "메뉴 열기");
    }, true);
    // '데이터·API' 링크는 전체 화면 목록을 연다
    document.addEventListener("click", e => {
      const a = e.target.closest('a[href="#data"]'); if (!a) return;
      e.preventDefault(); e.stopPropagation(); openData();
    }, true);
    // 서브페이지에서 머리말·꼬리말의 #링크를 누르면 처음 화면으로 돌아가 그 위치로 간다
    document.addEventListener("click", e => {
      const a = e.target.closest('a[href^="#"], a.logo'); if (!a || !inView) return;
      const href = a.getAttribute("href");
      if (/^#(submit|feedback|case=|cat=|data)/.test(href || "")) return;
      e.preventDefault(); e.stopPropagation();
      showHome(false); history.pushState(null, "", location.pathname);
      const t = href && href.startsWith("#") && href.length > 1 ? $(href) : null;
      requestAnimationFrame(() => t ? goTo(t) : goTo(0));
    }, true);
    // 페이지 안 이동 링크(#categories, #archive 등)는 주소창에 #을 남기지 않는다.
    // 남기면 다음에 사이트를 열 때 브라우저가 그 위치로 바로 내려가 버린다.
    document.addEventListener("click", e => {
      const a = e.target.closest('a[href^="#"]'); if (!a || inView || a.id === "headAsk") return;
      const href = a.getAttribute("href");
      if (!/^#(top|categories|ai|archive|makers|feature)$/.test(href)) return;
      e.preventDefault(); e.stopPropagation();
      goTo(href === "#top" ? 0 : href);
    }, true);
    // 카테고리 페이지
    $("#cpBack").addEventListener("click", closeCat);
    $("#catView").addEventListener("click", e => {
      if (e.target.closest(".org-link")) return;
      const k = e.target.closest("[data-cpcat]");
      if (k) { Object.assign(cp, { cat: k.dataset.cpcat, q: "", country: null, format: null, orgType: null }); $("#cpQ").value = "";
        history.replaceState({ cat: cp.cat }, "", `#cat=${encodeURIComponent(cp.cat)}`); renderCat(); return; }
      const f = e.target.closest("[data-cpf]"); if (f) { cp[f.dataset.cpf] = f.dataset.val || null; renderCat(); return; }
      const c = e.target.closest(".card"); if (c) openDetail(c.dataset.id);
    });
    $("#catView").addEventListener("keydown", e => { if (e.key === "Enter") { const c = e.target.closest(".card"); if (c) openDetail(c.dataset.id); } });
    $("#cpForm").addEventListener("submit", e => { e.preventDefault(); $("#cpQ").blur(); });
    $("#cpQ").addEventListener("input", e => { cp.q = e.target.value.trim(); renderCat(); });
    $("#cpSort").addEventListener("change", e => { cp.sort = e.target.value; renderCat(); });
    $("#makerTabs").addEventListener("click", e => { const t = e.target.closest("[data-mtab]"); if (t) { makerTab = t.dataset.mtab; makerShown = 24; renderMakers(); } });
    $("#makerList").addEventListener("click", e => { const b = e.target.closest("[data-org]"); if (b) showOrg(b.dataset.org); });
    $("#mkQ").addEventListener("input", e => { makerQ = e.target.value.trim(); makerShown = 24; renderMakers(); });
    $("#mkForm").addEventListener("submit", e => { e.preventDefault(); $("#mkQ").blur(); });
    $("#mkCountry").addEventListener("change", e => { makerCountry = e.target.value; makerShown = 24; renderMakers(); });
    $("#makerMore").addEventListener("click", () => { makerShown += 48; renderMakers(); });
    document.addEventListener("keydown", e => {
      // 입력 칸에서 타이핑할 때는 '/'를 그대로 두고, 그 밖에서만 검색창으로 이동한다
      const typing = e.target.closest("input, textarea, select, [contenteditable]");
      if (e.key === "/" && !typing && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); $("#q").focus(); }
    });
    bindSubmit(); bindAsk();
    // 의견 보내기: 제보와 같은 구글 시트로, 제목 앞에 [의견]을 붙여 구분한다
    const openFb = e => { e?.preventDefault(); $("#feedbackForm").hidden = false; $("#fbDone").hidden = true; $("#fbMsg").textContent = ""; $("#feedbackDialog").showModal(); $("#feedbackForm [name=message]").focus(); };
    $("#feedbackOpen").addEventListener("click", openFb);
    $("#menuFeedback").addEventListener("click", openFb);
    // 좁은 화면 메뉴: ☰를 누르면 메뉴가 펼쳐지고, 메뉴를 고르거나 바깥을 누르면 닫힌다
    const head = $(".site-head"), menuBtn = $("#menuBtn");
    const setMenu = open => { head.classList.toggle("menu-open", open); menuBtn.setAttribute("aria-expanded", String(open)); menuBtn.setAttribute("aria-label", open ? "메뉴 닫기" : "메뉴 열기"); };
    menuBtn.addEventListener("click", e => { e.stopPropagation(); setMenu(!head.classList.contains("menu-open")); });
    $("#siteNav").addEventListener("click", e => { if (e.target.closest("a")) setMenu(false); });
    document.addEventListener("click", e => { if (head.classList.contains("menu-open") && !e.target.closest(".site-head")) setMenu(false); });
    document.addEventListener("keydown", e => { if (e.key === "Escape") setMenu(false); });
    $("#footerFeedback").addEventListener("click", openFb);
    if (location.hash === "#feedback") setTimeout(openFb, 300);
    $("#fbClose").addEventListener("click", () => $("#feedbackDialog").close());
    $("#fbAgain").addEventListener("click", () => $("#feedbackDialog").close());
    $("#feedbackDialog").addEventListener("click", e => { if (e.target === $("#feedbackDialog")) $("#feedbackDialog").close(); });
    $("#feedbackForm").addEventListener("submit", async e => {
      e.preventDefault();
      const f = e.target, msg = $("#fbMsg"), btn = $("#fbBtn"), d = Object.fromEntries(new FormData(f));
      if (!d.message.trim()) { msg.textContent = "내용을 적어 주세요."; f.message.focus(); return; }
      if (!SUBMIT_ENDPOINT) { msg.textContent = "지금은 의견을 받을 수 없어요. GitHub 이슈로 알려주세요."; return; }
      btn.disabled = true; btn.textContent = "보내는 중…"; msg.textContent = "";
      const body = JSON.stringify({ title: `[의견] ${d.kind}`, url: location.href.split("#")[0], category: "의견", region: "",
        org: navigator.userAgent.includes("Mobile") ? "모바일" : "데스크톱", summary: d.message, contact: d.contact, website: d.website });
      try { await fetch(SUBMIT_ENDPOINT, { method: "POST", mode: "no-cors", body }); f.reset(); f.hidden = true; $("#fbDone").hidden = false; }
      catch { msg.textContent = "보내지 못했어요. 인터넷 연결을 확인하고 다시 시도해 주세요."; }
      finally { btn.disabled = false; btn.textContent = "보내기"; }
    });

    // 개발자 한 줄: Buy me a coffee를 누르면 송금 QR 팝업
    $("#coffeeOpen").addEventListener("click", () => $("#coffeeDialog").showModal());
    $("#coffeeClose").addEventListener("click", () => $("#coffeeDialog").close());
    $("#coffeeDialog").addEventListener("click", e => { if (e.target === $("#coffeeDialog")) $("#coffeeDialog").close(); });
    // Credit: 머리말 메뉴 오른쪽(구분선 뒤)과 꼬리말에서 여는 만든 사람 정보
    const cd = $("#creditDialog");
    const openCredit = e => { e?.preventDefault(); setMenu(false); cd.showModal(); };
    $("#creditOpen").addEventListener("click", openCredit);
    $("#footerCredit").addEventListener("click", openCredit);
    $("#creditClose").addEventListener("click", () => cd.close());
    cd.addEventListener("click", e => { if (e.target === cd) cd.close(); });
    $("#creditCoffee").addEventListener("click", () => { cd.close(); $("#coffeeDialog").showModal(); });
    if (location.hash === "#credit") setTimeout(openCredit, 300);
  }

  // ---------- submit ----------
  function openSubmit(e) {
    e?.preventDefault();
    if (!SUBMIT_ENDPOINT) { window.open(ISSUE_URL, "_blank", "noopener"); return; }
    $("#submitForm").hidden = false; $("#submitDone").hidden = true; $("#submitMsg").textContent = "";
    $("#submitDialog").showModal();
    $("#submitForm [name=title]").focus();
  }

  function bindSubmit() {
    $("#submitCat").insertAdjacentHTML("beforeend", CATS.map(c => `<option>${esc(c.key)}</option>`).join("")
      + `<option value="데이터·API">데이터·API 제보 (공개 API·MCP·내려받기)</option>`);
    $("#submitLink").addEventListener("click", openSubmit);
    $("#footerSubmit").addEventListener("click", openSubmit);
    if (location.hash === "#submit") setTimeout(openSubmit, 300);
    $("#closeSubmit").addEventListener("click", () => $("#submitDialog").close());
    $("#submitDialog").addEventListener("click", e => { if (e.target === $("#submitDialog")) $("#submitDialog").close(); });
    $("#submitAgain").addEventListener("click", () => { $("#submitForm").reset(); $("#submitForm").hidden = false; $("#submitDone").hidden = true; });

    $("#submitForm").addEventListener("submit", async e => {
      e.preventDefault();
      const f = e.target, msg = $("#submitMsg"), btn = $("#submitBtn");
      const data = Object.fromEntries(new FormData(f));
      f.title.setAttribute("aria-invalid", !data.title.trim());
      const urlOk = /^https?:\/\/\S+\.\S+/.test(data.url.trim());
      f.url.setAttribute("aria-invalid", !urlOk);
      if (!data.title.trim()) { msg.textContent = "사례 제목을 적어 주세요."; f.title.focus(); return; }
      if (!urlOk) { msg.textContent = "링크는 http:// 또는 https:// 로 시작하는 주소로 적어 주세요."; f.url.focus(); return; }
      if (cases.some(c => c.url.replace(/\/$/, "") === data.url.trim().replace(/\/$/, ""))) {
        msg.textContent = "이미 아카이브에 있는 사례예요. 검색창에서 찾아보세요."; return;
      }
      msg.textContent = ""; btn.disabled = true; btn.textContent = "보내는 중…";
      const body = JSON.stringify(data);
      try {
        // Apps Script는 다른 출처에서 응답을 읽기 어려워 no-cors로 한 번만 보낸다 (검증은 위에서 끝냄)
        await fetch(SUBMIT_ENDPOINT, { method: "POST", mode: "no-cors", body });
        done();
      } catch (err) {
        msg.textContent = "보내지 못했어요. 인터넷 연결을 확인하고 다시 시도해 주세요.";
      } finally {
        btn.disabled = false; btn.textContent = "제보하기";
      }
      function done() { f.reset(); f.hidden = true; $("#submitDone").hidden = false; }
    });
  }

  function readParams() {
    const p = new URLSearchParams(location.search);
    state.q = p.get("q") || ""; $("#q").value = state.q;
    state.cat = CAT[catKey(p.get("cat"))] ? catKey(p.get("cat")) : null;
    for (const f of FACETS) state[f.field] = f.values.includes(p.get(f.field)) ? p.get(f.field) : null;
  }

  async function init() {
    // 처음 열 때는 늘 맨 위에서 시작한다 (예전에 남은 #categories 같은 주소, 새로고침 시 스크롤 복원 무시)
    if ("scrollRestoration" in history) history.scrollRestoration = "manual";
    if (/^#(top|categories|ai|archive|makers|feature)$/.test(location.hash)) {
      history.replaceState(null, "", location.pathname + location.search);
      scrollTo(0, 0);
    }
    bind(); readParams();
    try {
      const [res, gres] = await Promise.all([
        fetch("data/cases.json", { cache: "no-cache" }),
        fetch("data/guides.json", { cache: "no-cache" }).catch(() => null),
        fetch("data/orgs.json", { cache: "no-cache" }).then(r => r.ok ? r.json() : []).then(o => { orgs = o; ORG = Object.fromEntries(o.map(x => [x.id, x])); }).catch(() => {}),
        fetch("data/thumbs.json", { cache: "no-cache" }).then(r => r.ok ? r.json() : {}).then(t => { thumbs = Object.fromEntries(Object.entries(t).filter(([, v]) => typeof v === "string")); }).catch(() => {}),
      ]);
      cases = (await res.json()).map((c, i) => ({
        _i: i,
        ...c,
        _title: [c.title, c.titleKo].join(" ").toLowerCase(),
        model: [...new Set((c.models || []).map(familyOf))],
        _tags: [...(c.tags || []), ...(c.models || []), ...(c.aiTypes || []), ...new Set((c.models || []).map(familyOf))].join(" ").toLowerCase(),
        _hay: [c.title, c.titleKo, c.org, c.country, c.category, c.format, c.orgType, c.apiType, c.summary, ...(c.tags || [])].join(" ").toLowerCase(),
      }));
      guides = gres && gres.ok ? await gres.json() : [];
    } catch (err) {
      $("#resultInfo").textContent = "사례 데이터를 불러오지 못했습니다.";
      return;
    }
    const byCount = {}; for (const c of cases) byCount[c.country] = (byCount[c.country] || 0) + 1;
    FACETS[0].values = Object.keys(byCount).sort((a, b) => (a === "국제") - (b === "국제") || byCount[b] - byCount[a] || a.localeCompare(b, "ko"));
    const byModel = {}; for (const c of cases) for (const m of c.model) byModel[m] = (byModel[m] || 0) + 1;
    FACETS[4].values = Object.keys(byModel).sort((a, b) => (a === OTHER_MODEL) - (b === OTHER_MODEL) || byModel[b] - byModel[a] || a.localeCompare(b));
    renderStats(); renderCategories(); renderAIStats(); renderPrompts(); renderMakers();
    const gp = new URLSearchParams(location.search).get("guide");
    update();
    // 공유 링크(?q=, ?region= 등)는 처음 한 번만 읽고 주소창은 깨끗하게 비운다
    if (location.search) history.replaceState(null, "", location.pathname + location.hash);
    const g0 = guides.find(x => x.id === gp);
    if (g0) startAsk(g0.q, g0);
    loadSources();
    const c0 = caseFromHash(), k0 = catFromHash(), d0 = dataFromHash();
    if (d0) { history.replaceState(null, "", location.pathname); openData({ focus: d0.focus }); }
    else if (c0) { history.replaceState(null, "", location.pathname); openDetail(c0); }
    else if (k0) { history.replaceState(null, "", location.pathname); openCat(k0); }
  }
  init();
})();
