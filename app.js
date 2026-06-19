const { useState, useRef, useEffect } = React;

const FORM_TYPES = {
  card: {
    label: "법인카드 사용내역",
    icon: "ti-credit-card",
    fields: [
      { key: "사용일", label: "사용일", auto: true, placeholder: "예: 2026년 6월 19일" },
      { key: "사용처", label: "사용처", auto: true, placeholder: "예: 미래디자인(상주)" },
      { key: "사용금액", label: "사용금액", auto: true, placeholder: "예: 33,000원" },
      { key: "사용부서", label: "사용부서", auto: false, placeholder: "예: 원핵생물연구팀" },
      { key: "사용자", label: "사용자", auto: false, placeholder: "예: 이수영" },
      { key: "사용목적", label: "사용 목적", auto: false, placeholder: "예: 워크숍 현수막 제작" },
    ],
  },
  travel: {
    label: "여비(숙박) 사용내역",
    icon: "ti-bed",
    fields: [
      { key: "사용자", label: "사용자 (복수 가능)", auto: false, placeholder: "예: 김의진, 전주형, 김준성" },
      { key: "사용부서", label: "사용부서", auto: false, placeholder: "예: 원핵생물연구팀" },
      { key: "사용금액", label: "사용금액", auto: true, placeholder: "예: 210,000원" },
      { key: "출장지", label: "출장지", auto: false, placeholder: "예: 전남 광양시" },
      { key: "출장기간", label: "출장기간", auto: true, placeholder: "예: 2026년 6월 19일 ~ 6월 20일 (1박 2일)" },
      { key: "출장목적", label: "출장목적", auto: false, placeholder: "예: 시료 채취" },
    ],
  },
  promo: {
    label: "업무추진비 사용내역",
    icon: "ti-users",
    fields: [
      { key: "사용일", label: "사용일", auto: true, placeholder: "예: 2026년 6월 19일" },
      { key: "사용처", label: "사용처", auto: true, placeholder: "예: 오송해물칼국수" },
      { key: "사용금액", label: "사용금액", auto: true, placeholder: "예: 110,000원" },
      { key: "사용목적", label: "사용목적", auto: false, placeholder: "예: 착수보고회 간담회" },
      { key: "사용자", label: "사용자 (인원)", auto: false, placeholder: "예: 김의진 실장 등 11명" },
      { key: "사용구분", label: "사용구분 (내부/외부)", auto: false, placeholder: "예: 내부 10명, 외부 1명" },
      { key: "업무토의", label: "업무 토의 내용 및 결과", auto: false, placeholder: "예: 연구 방향 검토" },
      { key: "비고", label: "비고", auto: false, placeholder: "예: 없음" },
    ],
  },
  test: {
    label: "시험연구비 사용내역",
    icon: "ti-flask",
    fields: [
      { key: "사용일", label: "사용일", auto: true, placeholder: "예: 2026년 6월 19일" },
      { key: "사용처", label: "사용처", auto: true, placeholder: "예: 전북대학교 공동실험실습관" },
      { key: "사용금액", label: "사용금액", auto: true, placeholder: "예: 126,000원" },
      { key: "사용목적", label: "사용목적", auto: false, placeholder: "예: 전자화상자료(TEM) 촬영" },
      { key: "사용부서", label: "사용부서", auto: false, placeholder: "예: 원핵생물연구팀" },
    ],
  },
};

const STORAGE_KEY = "nnibr_receipt_app_api_key";

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.split(",")[1]);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

async function callClaude(apiKey, imageBase64, mediaType, formType) {
  const formDef = FORM_TYPES[formType];
  const autoFields = formDef.fields.filter(f => f.auto).map(f => f.key);
  const prompt = `이 영수증 이미지를 보고 다음 항목을 추출해서 JSON으로만 응답해. 다른 말은 절대 하지마.
항목: ${autoFields.join(", ")}
- 사용일/출장기간: "2026년 6월 19일" 같은 한국어 날짜 형식
- 사용금액: "33,000원" 형식 (쉼표와 원 포함)
- 사용처: 영수증의 상호명/가맹점명
- 영수증에서 확인 불가능한 항목은 빈 문자열로
JSON 키는 정확히 위 항목 이름과 같아야 해. 예: {"사용일": "2026년 6월 19일", "사용처": "스타벅스"}`;

  const response = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
      "anthropic-dangerous-direct-browser-access": "true",
    },
    body: JSON.stringify({
      model: "claude-sonnet-4-6",
      max_tokens: 1000,
      messages: [{
        role: "user",
        content: [
          { type: "image", source: { type: "base64", media_type: mediaType, data: imageBase64 } },
          { type: "text", text: prompt }
        ]
      }]
    })
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`API_ERROR_${response.status}: ${errText}`);
  }

  const data = await response.json();
  const textBlock = data.content.find(b => b.type === "text");
  let text = textBlock ? textBlock.text : "{}";
  text = text.replace(/```json|```/g, "").trim();
  try {
    return JSON.parse(text);
  } catch (e) {
    return {};
  }
}

function ApiKeyGate({ onSaved }) {
  const [key, setKey] = useState("");
  const [showHelp, setShowHelp] = useState(false);
  const [error, setError] = useState(null);

  const save = () => {
    const trimmed = key.trim();
    if (!trimmed.startsWith("sk-ant-")) {
      setError("올바른 API 키 형식이 아니에요. sk-ant- 로 시작해야 해요.");
      return;
    }
    localStorage.setItem(STORAGE_KEY, trimmed);
    onSaved(trimmed);
  };

  return (
    <div style={{ maxWidth: "480px", margin: "4rem auto 0" }}>
      <div style={{
        background: "var(--color-background-primary)",
        border: "0.5px solid var(--color-border-tertiary)",
        borderRadius: "var(--border-radius-lg)",
        padding: "1.5rem"
      }}>
        <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "0.75rem" }}>
          <i className="ti ti-lock" style={{ fontSize: "20px", color: "var(--color-text-secondary)" }}></i>
          <h2 style={{ fontSize: "18px", fontWeight: 500, margin: 0 }}>Anthropic API 키 입력</h2>
        </div>
        <p style={{ fontSize: "14px", color: "var(--color-text-secondary)", lineHeight: 1.7, marginBottom: "1rem" }}>
          영수증 분석을 위해 본인의 API 키가 필요해요. 키는 이 브라우저에만 저장되고, 서버나 다른 사람에게 전송되지 않아요.
        </p>
        <input
          type="password"
          value={key}
          onChange={(e) => setKey(e.target.value)}
          placeholder="sk-ant-..."
          style={{ width: "100%", marginBottom: "0.75rem" }}
          onKeyDown={(e) => e.key === "Enter" && save()}
        />
        {error && <p style={{ fontSize: "13px", color: "var(--color-text-danger)", marginBottom: "0.75rem" }}>{error}</p>}
        <button onClick={save} style={{ width: "100%", fontWeight: 500 }}>저장하고 시작하기</button>
        <button onClick={() => setShowHelp(!showHelp)} style={{ width: "100%", marginTop: "0.5rem", border: "none", background: "none" }}>
          {showHelp ? "닫기" : "API 키는 어디서 발급받나요?"}
        </button>
        {showHelp && (
          <div style={{ marginTop: "0.75rem", fontSize: "13px", color: "var(--color-text-secondary)", lineHeight: 1.8 }}>
            <ol style={{ paddingLeft: "1.2rem", margin: 0 }}>
              <li><a href="https://console.anthropic.com" target="_blank">console.anthropic.com</a> 접속 후 로그인</li>
              <li>좌측 메뉴 "API Keys" 클릭</li>
              <li>"Create Key" 클릭 → 이름 입력 → 생성</li>
              <li>생성된 키(sk-ant-...) 복사해서 위에 입력</li>
              <li>"Billing"에서 결제 정보 등록 (최소 $5)</li>
            </ol>
          </div>
        )}
      </div>
    </div>
  );
}

function App() {
  const [apiKey, setApiKey] = useState(null);
  const [step, setStep] = useState(1);
  const [formType, setFormType] = useState(null);
  const [imagePreview, setImagePreview] = useState(null);
  const [loading, setLoading] = useState(false);
  const [values, setValues] = useState({});
  const [autoFilledKeys, setAutoFilledKeys] = useState([]);
  const [error, setError] = useState(null);
  const fileInputRef = useRef(null);

  useEffect(() => {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) setApiKey(saved);
  }, []);

  if (!apiKey) {
    return <ApiKeyGate onSaved={setApiKey} />;
  }

  const selectType = (key) => {
    setFormType(key);
    setStep(2);
  };

  const handleFile = async (f) => {
    if (!f) return;
    setImagePreview(URL.createObjectURL(f));
    setLoading(true);
    setError(null);
    try {
      const base64 = await fileToBase64(f);
      const mediaType = f.type || "image/jpeg";
      const extracted = await callClaude(apiKey, base64, mediaType, formType);
      const initialValues = {};
      const filled = [];
      FORM_TYPES[formType].fields.forEach(field => {
        const v = extracted[field.key] || "";
        initialValues[field.key] = v;
        if (field.auto && v) filled.push(field.key);
      });
      setValues(initialValues);
      setAutoFilledKeys(filled);
      setStep(3);
    } catch (e) {
      if (String(e.message).includes("401")) {
        setError("API 키가 올바르지 않아요. 다시 확인해주세요.");
        localStorage.removeItem(STORAGE_KEY);
        setTimeout(() => setApiKey(null), 1500);
      } else {
        setError("영수증 분석 중 문제가 발생했어요. 다시 시도해주세요.");
      }
    } finally {
      setLoading(false);
    }
  };

  const updateValue = (key, val) => {
    setValues(prev => ({ ...prev, [key]: val }));
  };

  const generateDocx = async () => {
    const { Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell,
            AlignmentType, WidthType, ShadingType, BorderStyle, VerticalAlign } = window.docx;

    const formDef = FORM_TYPES[formType];
    const border = { style: BorderStyle.SINGLE, size: 4, color: "999999" };
    const borders = { top: border, bottom: border, left: border, right: border };
    const labelWidth = 2800;
    const valueWidth = 6560;

    const rows = formDef.fields.map((field, idx) => {
      return new TableRow({
        children: [
          new TableCell({
            borders,
            width: { size: labelWidth, type: WidthType.DXA },
            shading: { fill: "F1EFE8", type: ShadingType.CLEAR },
            verticalAlign: VerticalAlign.CENTER,
            margins: { top: 100, bottom: 100, left: 120, right: 120 },
            children: [new Paragraph({
              alignment: AlignmentType.CENTER,
              children: [new TextRun({ text: `${idx + 1}. ${field.label}`, bold: true, font: "맑은 고딕", size: 22 })]
            })]
          }),
          new TableCell({
            borders,
            width: { size: valueWidth, type: WidthType.DXA },
            verticalAlign: VerticalAlign.CENTER,
            margins: { top: 100, bottom: 100, left: 150, right: 150 },
            children: [new Paragraph({
              children: [new TextRun({ text: values[field.key] || "", font: "맑은 고딕", size: 22 })]
            })]
          })
        ]
      });
    });

    const doc = new Document({
      styles: { default: { document: { run: { font: "맑은 고딕", size: 22 } } } },
      sections: [{
        properties: {
          page: {
            size: { width: 11906, height: 16838 },
            margin: { top: 1417, right: 1417, bottom: 1417, left: 1417 }
          }
        },
        children: [
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { after: 400 },
            children: [new TextRun({ text: formDef.label, bold: true, size: 32, font: "맑은 고딕" })]
          }),
          new Table({
            width: { size: labelWidth + valueWidth, type: WidthType.DXA },
            columnWidths: [labelWidth, valueWidth],
            rows
          }),
          new Paragraph({ spacing: { before: 400 }, children: [new TextRun({ text: "" })] }),
          new Paragraph({
            children: [new TextRun({ text: `${formDef.fields.length + 1}. 첨 부 : 영수증 1매`, font: "맑은 고딕", size: 22 })]
          })
        ]
      }]
    });

    const blob = await Packer.toBlob(doc);
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const dateStr = new Date().toISOString().slice(0,10);
    a.href = url;
    a.download = `${formDef.label}_${dateStr}.docx`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const reset = () => {
    setStep(1);
    setFormType(null);
    setImagePreview(null);
    setValues({});
    setAutoFilledKeys([]);
    setError(null);
  };

  const changeApiKey = () => {
    localStorage.removeItem(STORAGE_KEY);
    setApiKey(null);
  };

  return (
    <div style={{ maxWidth: "640px", margin: "0 auto" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1.5rem" }}>
        <h1 style={{ fontSize: "20px", fontWeight: 500, margin: 0 }}>법인카드 영수증 정리</h1>
        <button onClick={changeApiKey} style={{ fontSize: "12px", height: "28px", padding: "0 10px" }}>
          API 키 변경
        </button>
      </div>

      <div style={{ display: "flex", gap: "8px", marginBottom: "1.5rem" }}>
        {[1,2,3].map(s => (
          <div key={s} style={{
            flex: 1, height: "3px", borderRadius: "2px",
            background: s <= step ? "var(--color-text-primary)" : "var(--color-border-tertiary)"
          }} />
        ))}
      </div>

      {step === 1 && (
        <div>
          <p style={{ fontSize: "14px", color: "var(--color-text-secondary)", marginBottom: "1rem" }}>
            어떤 사용내역인지 선택하세요
          </p>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0,1fr))", gap: "12px" }}>
            {Object.entries(FORM_TYPES).map(([key, def]) => (
              <button
                key={key}
                onClick={() => selectType(key)}
                style={{
                  display: "flex", flexDirection: "column", alignItems: "flex-start", gap: "10px",
                  padding: "1.25rem 1rem", textAlign: "left", height: "auto",
                  background: "var(--color-background-primary)",
                  border: "0.5px solid var(--color-border-tertiary)",
                  borderRadius: "var(--border-radius-lg)"
                }}
              >
                <i className={`ti ${def.icon}`} style={{ fontSize: "22px", color: "var(--color-text-secondary)" }}></i>
                <span style={{ fontSize: "14px", fontWeight: 500 }}>{def.label}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {step === 2 && (
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "1rem" }}>
            <i className={`ti ${FORM_TYPES[formType].icon}`} style={{ fontSize: "18px", color: "var(--color-text-secondary)" }}></i>
            <span style={{ fontSize: "14px", fontWeight: 500 }}>{FORM_TYPES[formType].label}</span>
          </div>
          <div
            onClick={() => fileInputRef.current.click()}
            style={{
              border: "0.5px dashed var(--color-border-secondary)",
              borderRadius: "var(--border-radius-lg)",
              padding: "2.5rem 1rem",
              textAlign: "center",
              cursor: "pointer",
              background: "var(--color-background-secondary)"
            }}
          >
            {!loading && (
              <React.Fragment>
                <i className="ti ti-upload" style={{ fontSize: "28px", color: "var(--color-text-secondary)" }}></i>
                <p style={{ fontSize: "14px", marginTop: "0.75rem", color: "var(--color-text-secondary)" }}>
                  영수증 사진을 선택하세요
                </p>
              </React.Fragment>
            )}
            {loading && (
              <React.Fragment>
                {imagePreview && (
                  <img src={imagePreview} style={{ maxWidth: "120px", maxHeight: "120px", borderRadius: "var(--border-radius-md)", marginBottom: "0.75rem" }} />
                )}
                <p style={{ fontSize: "14px", color: "var(--color-text-secondary)" }}>영수증을 읽고 있어요...</p>
              </React.Fragment>
            )}
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            style={{ display: "none" }}
            onChange={(e) => handleFile(e.target.files[0])}
          />
          {error && <p style={{ fontSize: "13px", color: "var(--color-text-danger)", marginTop: "0.75rem" }}>{error}</p>}
          <button onClick={reset} style={{ marginTop: "1rem", fontSize: "13px" }}>
            <i className="ti ti-arrow-left" style={{ fontSize: "14px", marginRight: "4px", verticalAlign: "-2px" }}></i>
            종류 다시 선택
          </button>
        </div>
      )}

      {step === 3 && (
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "1rem" }}>
            <i className={`ti ${FORM_TYPES[formType].icon}`} style={{ fontSize: "18px", color: "var(--color-text-secondary)" }}></i>
            <span style={{ fontSize: "14px", fontWeight: 500 }}>{FORM_TYPES[formType].label}</span>
          </div>

          <div style={{
            background: "var(--color-background-primary)",
            border: "0.5px solid var(--color-border-tertiary)",
            borderRadius: "var(--border-radius-lg)",
            padding: "1.25rem"
          }}>
            {FORM_TYPES[formType].fields.map(field => (
              <div key={field.key} style={{ marginBottom: "1rem" }}>
                <label style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "13px", color: "var(--color-text-secondary)", marginBottom: "4px" }}>
                  {field.label}
                  {autoFilledKeys.includes(field.key) && (
                    <span style={{
                      fontSize: "11px", padding: "1px 8px", borderRadius: "var(--border-radius-md)",
                      background: "var(--color-background-success)", color: "var(--color-text-success)"
                    }}>자동 입력</span>
                  )}
                  {field.auto && !autoFilledKeys.includes(field.key) && (
                    <span style={{
                      fontSize: "11px", padding: "1px 8px", borderRadius: "var(--border-radius-md)",
                      background: "var(--color-background-secondary)", color: "var(--color-text-tertiary)"
                    }}>확인 필요</span>
                  )}
                </label>
                <input
                  type="text"
                  value={values[field.key] || ""}
                  placeholder={field.placeholder}
                  onChange={(e) => updateValue(field.key, e.target.value)}
                  style={{ width: "100%" }}
                />
              </div>
            ))}
          </div>

          <div style={{ display: "flex", gap: "8px", marginTop: "1.25rem" }}>
            <button onClick={reset} style={{ flex: "0 0 auto" }}>
              <i className="ti ti-refresh" style={{ fontSize: "14px", marginRight: "4px", verticalAlign: "-2px" }}></i>
              새로 시작
            </button>
            <button onClick={generateDocx} style={{ flex: 1, fontWeight: 500 }}>
              <i className="ti ti-download" style={{ fontSize: "14px", marginRight: "4px", verticalAlign: "-2px" }}></i>
              워드 파일로 다운로드
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

ReactDOM.createRoot(document.getElementById("root")).render(<App />);
