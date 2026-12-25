/**
 * Vidyarthi ID Studio — new, isolated frontend.
 * Isolated ID Card Management module backed by the host Firebase Authentication and Firestore bridge.
 * Student records and school design settings are persisted remotely; no mock student rows are seeded.
 */
const ROOT_ID = "mjkIdCardWorkspaceMount";


function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[char]));
}
function initials(name) {
  return String(name || "विद्यार्थी").trim().split(/\s+/).slice(0, 2).map(part => part[0] || "").join("");
}
function formatDate(value) {
  if (!value) return "—";
  const date = new Date(value + "T00:00:00");
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-GB").format(date);
}

export function initIdCardModule(root = document.getElementById(ROOT_ID)) {
  if (!root || root.dataset.initialized === "true") return null;
  root.dataset.initialized = "true";
  root.classList.add("mjk-id-card");
  let records = [];
  let backendApi = null, backendSchool = null, backendSchoolId = "", backendActor = null, availableSchools = [], stopStudentListener = null, settingsSaveTimer = null, backendConnected = false, studentPreviewObserver = null;
  // Local, read-only diagnostics for the ID Card module. Never store student fields,
  // credentials, tokens, request bodies, or full query strings in this log.
  const ID_CARD_DIAGNOSTICS_KEY = "mjk-id-card-diagnostics-v1";
  const ID_CARD_DIAGNOSTICS_LIMIT = 180;
  let idCardDiagnostics = [];
  try {
    const saved = JSON.parse(localStorage.getItem(ID_CARD_DIAGNOSTICS_KEY) || "[]");
    if (Array.isArray(saved)) idCardDiagnostics = saved.slice(-ID_CARD_DIAGNOSTICS_LIMIT);
  } catch (_) { idCardDiagnostics = []; }
  function safeDiagnosticText(value, limit = 1200) {
    return String(value ?? "").replace(/(?:Bearer\s+)[A-Za-z0-9._~-]+/gi, "Bearer [छिपाया]")
      .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[ईमेल छिपाया]")
      .replace(/(?:\+?91[-\s]?)?[6-9]\d{9}/g, "[मोबाइल छिपाया]")
      .slice(0, limit);
  }
  function recordIdCardDiagnostic(stage, error = null, details = {}) {
    const entry = {
      id: Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 7),
      time: new Date().toISOString(),
      stage: safeDiagnosticText(stage, 180),
      level: error ? "error" : /failed|blocked|timeout|denied|error/i.test(String(stage)) ? "warning" : "info",
      errorName: error?.name ? safeDiagnosticText(error.name, 100) : "",
      errorCode: error?.code ? safeDiagnosticText(error.code, 160) : "",
      httpStatus: error?.status || error?.statusCode || error?.response?.status || "",
      message: error ? safeDiagnosticText(error.message || error, 1800) : "",
      stack: error?.stack ? safeDiagnosticText(error.stack, 5000) : "",
      details: details && typeof details === "object" ? Object.fromEntries(
        Object.entries(details).filter(([key]) => !/token|password|secret|email|phone|mobile|student|photo|address|payload|body/i.test(key))
          .slice(0, 20).map(([key, value]) => [safeDiagnosticText(key, 80), safeDiagnosticText(
            typeof value === "object" ? JSON.stringify(value) : value, 300
          )])
      ) : {}
    };
    idCardDiagnostics.push(entry);
    if (idCardDiagnostics.length > ID_CARD_DIAGNOSTICS_LIMIT) idCardDiagnostics = idCardDiagnostics.slice(-ID_CARD_DIAGNOSTICS_LIMIT);
    try { localStorage.setItem(ID_CARD_DIAGNOSTICS_KEY, JSON.stringify(idCardDiagnostics)); } catch (_) {}
    renderIdCardDiagnostics();
    return entry;
  }
  function renderIdCardDiagnostics() {
    const host = root.querySelector("[data-diagnostics-list]");
    const count = root.querySelector("[data-diagnostics-count]");
    const errors = idCardDiagnostics.filter(item => item.level === "error" || item.level === "warning").length;
    if (count) count.textContent = String(errors);
    const liveValues = {
      bridge: !!window.mjkIdCardBackend ? "Available" : "Not available",
      api: !!backendApi ? "Available" : "Not available",
      connected: backendConnected ? "Yes" : "No",
      school: backendSchool?.name || "कोई स्कूल चयनित नहीं",
      schools: String(availableSchools.length),
      students: String(records.length),
      errors: String(errors),
      events: String(idCardDiagnostics.length)
    };
    Object.entries(liveValues).forEach(([key,value]) => {
      const cell=root.querySelector("[data-diag-"+key+"]");
      if(cell)cell.textContent=value;
    });
    if (!host) return;
    if (!idCardDiagnostics.length) {
      host.innerHTML = '<div class="mjk-id-card__empty-state"><strong>अभी कोई समस्या रिकॉर्ड नहीं हुई</strong><p>Live जाँच चालू है। कोई त्रुटि या महत्वपूर्ण कार्रवाई होने पर उसका रिकॉर्ड यहाँ दिखेगा।</p></div>';
      return;
    }
    host.innerHTML = idCardDiagnostics.slice().reverse().map(item =>
      '<article style="border:1px solid '+(item.level==="error"?"#f2b8b8":item.level==="warning"?"#f3d7a0":"#dce3ee")+';border-radius:10px;padding:12px;margin:9px 0;background:#fff">'+
      '<div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap"><strong>'+escapeHtml(item.stage)+'</strong><small>'+escapeHtml(new Date(item.time).toLocaleString("hi-IN"))+'</small></div>'+
      (item.errorName?'<p style="margin:7px 0;color:#a12b2b"><b>'+escapeHtml(item.errorName)+(item.errorCode?" · "+escapeHtml(item.errorCode):"")+(item.httpStatus?" · HTTP "+escapeHtml(item.httpStatus):"")+'</b></p>':'')+
      (item.message?'<p style="margin:5px 0;white-space:pre-wrap;overflow-wrap:anywhere">'+escapeHtml(item.message)+'</p>':'')+
      (Object.keys(item.details||{}).length?'<pre style="white-space:pre-wrap;overflow-wrap:anywhere;font-size:11px;background:#f5f7fb;padding:8px;border-radius:7px">'+escapeHtml(JSON.stringify(item.details,null,2))+'</pre>':'')+
      (item.stack?'<details><summary>पूरा Error Stack / लाइन विवरण</summary><pre style="white-space:pre-wrap;overflow-wrap:anywhere;font-size:11px;background:#f5f7fb;padding:8px;border-radius:7px">'+escapeHtml(item.stack)+'</pre></details>':'')+
      '</article>'
    ).join("");
  }
  async function runIdCardConnectionTest() {
    const button=root.querySelector('[data-action="test-diagnostics-connection"]');
    const status=root.querySelector("[data-diagnostics-test-status]");
    if(button)button.disabled=true;
    if(status)status.textContent="कनेक्शन टेस्ट चल रहा है…";
    const bridge=window.mjkIdCardBackend;
    recordIdCardDiagnostic("Connection test started",null,{bridgeAvailable:!!bridge,apiObjectType:typeof bridge,
      availableMethods:bridge&&typeof bridge==="object"?Object.keys(bridge).filter(k=>typeof bridge[k]==="function").sort().join(", "):""});
    try {
      if(!bridge||typeof bridge.ready!=="function")throw new Error("Backend bridge मिला, लेकिन ready() method उपलब्ध नहीं है।");
      const context=await bridge.ready();
      const schools=Array.isArray(context?.schools)?context.schools:[];
      const actor=context?.actor||null;
      recordIdCardDiagnostic("Connection test succeeded: Auth profile and school registry read",null,{
        actorAvailable:!!actor,actorRole:actor?.role||"unknown",actorSchoolAssigned:!!actor?.schoolId,
        schoolListIsArray:Array.isArray(context?.schools),schoolCount:schools.length,
        selectedSchoolReturned:!!context?.school
      });
      if(status)status.textContent="सफल: लॉगिन प्रोफाइल और स्कूल सूची पढ़ी गई। स्कूल: "+schools.length;
      if(!backendApi)backendApi=new Proxy(bridge,{get(target,key){const value=target[key];return typeof value==="function"?value.bind(target):value;}});
      if(Array.isArray(context?.schools))availableSchools=schools;
      if(context?.school){
        try {
          connectSchool(context.school);
          recordIdCardDiagnostic("Selected school connected: UI initialized and student listener requested",null,{
            schoolSelected:true,schoolId:context.school.id||"",schoolName:context.school.name||""
          });
        } catch(uiError) {
          recordIdCardDiagnostic("School UI initialization failed after successful registry read",uiError,{
            schoolSelected:true,schoolId:context.school.id||"",schoolName:context.school.name||""
          });
          if(status)status.textContent="स्कूल सूची पढ़ी गई, लेकिन ID Card UI शुरू नहीं हुआ: "+safeDiagnosticText(uiError?.message||uiError,500);
        }
      }
      renderIdCardDiagnostics();
    } catch(error) {
      recordIdCardDiagnostic("Connection test failed: Auth/profile/Firestore read",error,{
        bridgeAvailable:!!bridge,readyMethodAvailable:typeof bridge?.ready==="function"
      });
      if(status)status.textContent="असफल: "+safeDiagnosticText(error?.message||error,500);
      renderIdCardDiagnostics();
    } finally { if(button)button.disabled=false; }
  }
  async function copyIdCardDiagnostics() {
    const report = {
      reportType: "Maurya Jan Seva Kendra · ID Card Diagnostics",
      createdAt: new Date().toISOString(),
      liveState: { backendBridgeAvailable: !!window.mjkIdCardBackend, backendApiAvailable: !!backendApi,
        backendConnected, selectedSchoolAvailable: !!backendSchoolId, availableSchoolCount: availableSchools.length,
        studentRecordCount: records.length, activeTab: root.querySelector("[data-id-tab].is-active")?.dataset.idTab || "" },
      entries: idCardDiagnostics
    };
    const value = JSON.stringify(report, null, 2);
    try {
      if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(value);
      else {
        const area = document.createElement("textarea"); area.value = value; area.style.position = "fixed"; area.style.opacity = "0";
        document.body.appendChild(area); area.select();
        if (!document.execCommand("copy")) throw new Error("Clipboard copy unavailable");
        area.remove();
      }
      showToast("पूरी Diagnostic Report कॉपी हो गई।");
    } catch (error) {
      showToast("कॉपी नहीं हो पाई। JSON रिपोर्ट डाउनलोड करें।");
      downloadTextFile("MJK-ID-Card-Diagnostics-"+new Date().toISOString().slice(0,10)+".json", value, "application/json");
    }
  }
  function idCardUserMessage(error, action = "general") {
    const code=String(error?.code||"").toLowerCase();
    const name=String(error?.name||"");
    if(name==="AbortError")return "आपने यह प्रक्रिया रोक दी है।";
    if(name==="NotAllowedError")return "कैमरा या फ़ाइल की अनुमति नहीं मिली। ब्राउज़र की अनुमति जाँचें।";
    if(name==="NotFoundError")return "ज़रूरी डिवाइस उपलब्ध नहीं है। दूसरा कैमरा या फ़ोटो विकल्प आज़माएँ।";
    if(/permission-denied|unauthenticated|auth\/|storage\/unauthorized/.test(code))return "यह काम करने की अनुमति अभी उपलब्ध नहीं है। सही खाते से प्रवेश करके दोबारा कोशिश करें।";
    if(/unavailable|deadline-exceeded|network-request-failed|network-error|offline/.test(code))return "इंटरनेट या सेवा में अस्थायी समस्या है। कनेक्शन जाँचकर फिर कोशिश करें।";
    if(/resource-exhausted|quota-exceeded|storage\/quota-exceeded/.test(code))return "अभी सेव करने की सीमा पूरी हो गई है। कुछ देर बाद फिर कोशिश करें।";
    if(/already-exists/.test(code))return "यह जानकारी पहले से मौजूद है। विवरण जाँचें।";
    if(/not-found/.test(code))return "माँगा गया रिकॉर्ड नहीं मिला। सूची Refresh करके फिर कोशिश करें।";
    if(/invalid-argument|data-loss|failed-precondition/.test(code))return "दी गई जानकारी पूरी या सही नहीं है। सभी जरूरी विवरण जाँचें।";
    if(action==="connect")return "स्कूल के रिकॉर्ड अभी लोड नहीं हो पाए। इंटरनेट जाँचें और पेज Refresh करें।";
    if(action==="save")return "जानकारी सेव नहीं हुई। इंटरनेट और जरूरी विवरण जाँचकर फिर कोशिश करें।";
    if(action==="photo")return "फोटो सेव नहीं हुई। JPG, PNG या WebP की छोटी फोटो चुनकर फिर कोशिश करें।";
    if(action==="pdf")return "PDF तैयार नहीं हो पाया। पेज Refresh करके दोबारा कोशिश करें।";
    if(action==="history")return "इतिहास अभी लोड नहीं हो पाया। थोड़ी देर बाद फिर कोशिश करें।";
    if(action==="recovery")return "पुराने रिकॉर्ड की जाँच पूरी नहीं हो पाई। कनेक्शन जाँचकर फिर कोशिश करें।";
    if(action==="settings")return "डिज़ाइन की सेटिंग सेव नहीं हुई। थोड़ी देर बाद फिर कोशिश करें।";
    if(action==="delete")return "रिकॉर्ड नहीं हटाया गया। अनुमति और कनेक्शन जाँचकर फिर कोशिश करें।";
    if(action==="restore")return "रिकॉर्ड वापस नहीं आया। सूची Refresh करके फिर कोशिश करें।";
    if(action==="school")return "स्कूल नहीं जुड़ पाया। जरूरी जानकारी जाँचकर फिर कोशिश करें।";
    if(action==="print")return "प्रिंट तैयार नहीं हुआ। पेज Refresh करके फिर कोशिश करें।";
    if(action==="share")return "शेयर नहीं हो पाया। PDF डाउनलोड करके भेजने का प्रयास करें।";
    return "अभी यह काम पूरा नहीं हो पाया। कृपया थोड़ी देर बाद फिर कोशिश करें।";
  }

  let settings = {
    labelLanguage: "hi", template: "classic", orientation: "portrait", qrMode: "both",
    schoolName: "आदर्श विद्या मंदिर सीनियर सेकेंडरी स्कूल",
    schoolAddress: "",
    schoolPhone: "", session: "2026-27",
    principalName: "", signLabel: "प्रधानाचार्य हस्ताक्षर", stampImage: "",
    schoolFont: 100, detailsFont: 100, wordTheme: "classic", frameTheme: "royal", stampImage: "",
    extraBold: false, multiColor: false, cropMarks: true,
    schoolText: "#ffffff", studentText: "#17243b", classText: "#203f86",
    labelText: "#53647d", detailText: "#17243b", fatherText: "#17243b",
    primaryColor: "#203f86", accentColor: "#b45309",
    designImage: "", logoImage: "", signImage: ""
  };
  const defaultSchoolSettings = { ...settings };
  let previewStudentId = "";
  let recoveryScan = null;
  let currentPage = 1, editingId = null, formPhoto = "", selectedPhotoTarget = null, toastTimer = null;
  let studioScopeIds = null, studioView = "cards";
  const pageSize = 10;

  root.innerHTML = `
    <div class="mjk-id-card__app">
      <header class="mjk-id-card__topbar">
        <button type="button" class="mjk-id-card__menu-toggle" data-action="toggle-menu" aria-label="ID Card menu खोलें">☰</button><button type="button" class="mjk-id-card__quiet" data-action="exit-to-dashboard">← Dashboard</button><button type="button" class="mjk-id-card__quiet" data-action="back-to-records" hidden>← ID Card प्रबंधन</button>
        <div class="mjk-id-card__breadcrumb"><span>आदर्श विद्या मंदिर सीनियर सेकेंडरी स्कूल</span><span>/</span><strong>ID Card स्टूडियो व A4 (10 कार्ड) प्रिंट</strong></div>
        <div class="mjk-id-card__top-actions"><select class="mjk-id-card__quiet" data-school-select aria-label="स्कूल चुनें"><option value="">स्कूल चुनें</option></select><button type="button" class="mjk-id-card__quiet" data-action="add-school">＋ स्कूल जोड़ें</button><button type="button" class="mjk-id-card__quiet" data-id-lang="hi">हिंदी</button><button type="button" class="mjk-id-card__quiet" data-id-lang="en">English</button><button type="button" class="mjk-id-card__top-plus" data-action="add-student" aria-label="नया विद्यार्थी जोड़ें">＋</button><button type="button" class="mjk-id-card__top-pdf" data-action="studio-print-all">⇩ सभी PDF (<span data-count-pdf>0</span>)</button></div>
      </header>
      <div class="mjk-id-card__layout">
        <div class="mjk-id-card__drawer-backdrop" data-action="close-menu" aria-hidden="true"></div>
        <aside class="mjk-id-card__sidebar" aria-label="ID Card menu">
          <div class="mjk-id-card__drawer-head"><div><strong>Vidyarthi ID Studio</strong><small>Student ID Card Management</small></div><button type="button" data-action="close-menu" aria-label="मेनू बंद करें">×</button></div>
          <div class="mjk-id-card__side-heading"><span>कार्य मेनू</span><span class="mjk-id-card__live-dot"></span></div>
          <nav class="mjk-id-card__nav">
            <button type="button" class="mjk-id-card__nav-btn is-active" data-id-tab="records"><span>♙</span><span>विद्यार्थी रिकॉर्ड</span><b data-count-records>0</b></button>
            <button type="button" class="mjk-id-card__nav-btn" data-id-tab="studio"><span>▣</span><span>ID Card व A4 (10 कार्ड) प्रिंट</span><b data-count-studio>0</b></button>
            <button type="button" class="mjk-id-card__nav-btn" data-id-tab="history"><span>◷</span><span>स्कूल कार्ड इतिहास</span><b data-count-history>0</b></button>
            <button type="button" class="mjk-id-card__nav-btn" data-id-tab="backup"><span>▤</span><span>Excel एक्सपोर्ट व बैकअप</span></button>
            <button type="button" class="mjk-id-card__nav-btn" data-id-tab="settings"><span>⚙</span><span>डिज़ाइन, Logo व Sign</span></button>
            <button type="button" class="mjk-id-card__nav-btn" data-id-tab="diagnostics"><span>⌁</span><span>Live समस्या जाँच</span><b data-diagnostics-count>0</b></button>
          </nav>
          
          <section class="mjk-id-card__side-settings">
            <label>भाषा चुनें (Language)</label><div class="mjk-id-card__choice"><button type="button" class="is-selected" data-id-lang="hi">हिंदी</button><button type="button" data-id-lang="en">English</button></div>
            <label>कार्ड ओरिएंटेशन (Orientation)</label><div class="mjk-id-card__choice"><button type="button" class="is-selected" data-id-orientation="portrait">Portrait</button><button type="button" data-id-orientation="landscape">Landscape</button></div>
            <dl class="mjk-id-card__stats"><div><dt>कुल विद्यार्थी:</dt><dd data-stat-total>0</dd></div><div><dt>कुल कक्षाएँ:</dt><dd data-stat-classes>0</dd></div><div><dt>फोटो उपलब्ध:</dt><dd data-stat-photos>0 / 0</dd></div></dl>
          </section>
        </aside>
        <main class="mjk-id-card__main">
          <section class="mjk-id-card__page is-active" data-id-page="records">
            <div class="mjk-id-card__page-heading"><div><h1>विद्यार्थी रिकॉर्ड व प्रबंधन</h1><p>कक्षा और रोल नंबर के अनुसार रिकॉर्ड खोजें, जोड़ें और प्रिंट करें।</p></div>
              <div class="mjk-id-card__record-actions"><button type="button" class="mjk-id-card__add-student" data-action="add-student">＋ नया विद्यार्थी</button><button type="button" class="mjk-id-card__action-btn mjk-id-card__action-blue" data-open-tab="settings">▧ ID Card डिज़ाइन अपलोड</button><button type="button" class="mjk-id-card__action-btn" data-open-tab="settings">⚙ Logo व Principal Sign</button><button type="button" class="mjk-id-card__action-btn mjk-id-card__action-green" data-open-tab="studio" data-open-view="a4">▦ A4 पेज (10 कार्ड) शीट</button><button type="button" class="mjk-id-card__action-btn" data-action="studio-print-all">⎙ सभी A4 प्रिंट</button></div>
            </div>
            <div class="mjk-id-card__notice" data-backend-status role="status"><span>i</span> सुरक्षित सेवा से जुड़ने की प्रतीक्षा है…</div>

            <section class="mjk-id-card__filter-card" aria-label="विद्यार्थी खोज और फ़िल्टर">
              <label class="mjk-id-card__search-wrap"><span>⌕</span><input type="search" data-search placeholder="नाम, रोल नंबर, पिता का नाम, मोबाइल या पता से विद्यार्थी खोजें..." autocomplete="off"></label>
              <div class="mjk-id-card__filter-row"><select data-class-filter aria-label="कक्षा फ़िल्टर"><option value="">सभी कक्षाएँ (6)</option></select><select data-sort aria-label="क्रम चुनें"><option value="class-roll">कक्षा व रोल नं. अनुसार</option><option value="roll-asc">रोल नंबर — छोटे से बड़े</option><option value="roll-desc">रोल नंबर — बड़े से छोटे</option><option value="name-asc">नाम — A से Z</option></select><select data-code-mode aria-label="QR और Barcode विकल्प"><option value="both">QR + Barcode दोनों</option><option value="qr">केवल QR Code</option><option value="barcode">केवल Barcode</option><option value="none">कोई नहीं</option></select></div>
            </section>
            <div class="mjk-id-card__table-card">
              <div class="mjk-id-card__table-scroll"><table class="mjk-id-card__records-table">
                <thead><tr><th class="mjk-id-card__check-col"><input type="checkbox" data-select-all aria-label="सभी विद्यार्थी चुनें"></th><th>फोटो</th><th>रोल नं.</th><th>विद्यार्थी का नाम</th><th>कक्षा</th><th>पिता का नाम</th><th>जन्मतिथि</th><th>मोबाइल नं.</th><th>विद्यार्थी का पता</th><th class="mjk-id-card__actions-col">कार्रवाई (Print / PDF / Edit)</th></tr></thead>
                <tbody data-records-body></tbody>
              </table></div>
              <div class="mjk-id-card__empty-state" data-empty-state hidden><span>⌕</span><strong>कोई विद्यार्थी नहीं मिला</strong><p>खोज या कक्षा फ़िल्टर बदलकर दोबारा देखें।</p></div>
              <footer class="mjk-id-card__table-footer"><span data-result-count>कुल 6 विद्यार्थी</span><div class="mjk-id-card__pagination"><button type="button" data-page-prev disabled>‹ पिछला</button><span data-page-label>1 / 1</span><button type="button" data-page-next disabled>अगला ›</button></div></footer>
            </div>
            <div class="mjk-id-card__selection-bar" data-selection-bar hidden><span data-selection-count>0 विद्यार्थी चुने गए</span><button type="button" data-action="selected-preview">चुने हुए कार्ड देखें</button><button type="button" data-action="clear-selection">चयन हटाएँ</button></div>
          </section>
          <section class="mjk-id-card__page" data-id-page="studio">
<div class="mjk-studio-head"><div><h1>ID Card स्टूडियो व A4 प्रिंट</h1><p>एक जगह सभी विद्यार्थियों के ID Card देखें, डिज़ाइन बदलें और A4 शीट पर 10 कार्ड प्रिंट करें।</p></div><div class="mjk-studio-head__actions"><button type="button" class="mjk-studio-btn" data-open-tab="settings">▧ ID Card डिज़ाइन अपलोड</button><button type="button" class="mjk-studio-btn" data-open-tab="settings">⚙ Logo व Principal Sign</button><button type="button" class="mjk-studio-btn mjk-studio-btn--green" data-studio-view="a4">▦ A4 पेज (10 कार्ड) शीट</button><button type="button" class="mjk-studio-btn" data-action="studio-print-all">⎙ सभी A4 प्रिंट</button></div></div>
<section class="mjk-studio-filter" aria-label="ID Card खोज और फ़िल्टर"><label class="mjk-studio-search"><span>⌕</span><input type="search" data-studio-search placeholder="नाम, रोल नंबर, पिता का नाम, मोबाइल या पता से विद्यार्थी खोजें..." autocomplete="off"></label><div class="mjk-studio-filter__row"><select data-studio-class-filter aria-label="कक्षा फ़िल्टर"><option value="">सभी कक्षाएँ</option></select><select data-studio-sort aria-label="क्रम चुनें"><option value="class-roll">कक्षा व रोल नं. अनुसार</option><option value="roll-asc">रोल नंबर — छोटे से बड़े</option><option value="roll-desc">रोल नंबर — बड़े से छोटे</option><option value="name-asc">नाम — A से Z</option></select><select data-studio-code-mode aria-label="QR और Barcode"><option value="both">QR + Barcode दोनों</option><option value="qr">केवल QR Code</option><option value="barcode">केवल Barcode</option><option value="none">कोई नहीं</option></select></div></section>
<section class="mjk-studio-toolbar" aria-label="ID Card डिज़ाइन टूल"><div class="mjk-studio-toolbar__row"><span class="mjk-studio-toolbar__label">कार्ड आकार:</span><button type="button" class="mjk-studio-btn mjk-studio-btn--selected" data-id-orientation="portrait">Portrait ID Card (54×85.6 mm)</button><button type="button" class="mjk-studio-btn" data-id-orientation="landscape">Landscape ID Card (85.6×54 mm)</button><span class="mjk-studio-toolbar__divider"></span><button type="button" class="mjk-studio-btn mjk-studio-btn--selected" data-studio-view="cards">कार्ड सूची</button><button type="button" class="mjk-studio-btn" data-studio-view="a4">A4 शीट (10 कार्ड/पेज)</button><button type="button" class="mjk-studio-btn" data-action="studio-print-all">सभी कार्ड A4 प्रिंट</button></div>
<div class="mjk-studio-toolbar__row"><button type="button" class="mjk-studio-btn mjk-studio-btn--primary" data-open-tab="settings">▧ ID Card डिज़ाइन अपलोड करें</button><button type="button" class="mjk-studio-btn" data-open-tab="settings">♙ स्कूल Logo व Sign सेटिंग</button></div>
<div class="mjk-studio-toolbar__row"><span class="mjk-studio-toolbar__label">फ़ॉन्ट आकार:</span><div class="mjk-studio-font"><button type="button" data-font-step="school:-5">T− स्कूल</button><button type="button" data-font-preset="school:100">100%</button><button type="button" data-font-step="school:5">A+ स्कूल</button><button type="button" data-font-step="details:-5">T− विवरण</button><button type="button" data-font-preset="details:100">100%</button><button type="button" data-font-step="details:5">A+ विवरण</button><button type="button" data-action="reset-fonts">रीसेट</button></div></div>
<div class="mjk-studio-toolbar__row"><span class="mjk-studio-toolbar__label">रंग थीम:</span><div class="mjk-studio-themes"><button type="button" data-settings-key="frameTheme" data-settings-value="royal" class="is-selected">🟦 रॉयल ब्लू</button><button type="button" data-settings-key="frameTheme" data-settings-value="maroon">🟥 मरून</button><button type="button" data-settings-key="frameTheme" data-settings-value="emerald">🟩 एमराल्ड</button><button type="button" data-settings-key="frameTheme" data-settings-value="slate">⬛ स्लेट</button><button type="button" data-settings-key="frameTheme" data-settings-value="teal">🟦 टील</button></div></div></section>
<p class="mjk-studio-count" data-studio-count>सभी विद्यार्थियों के ID Card</p><div data-studio-gallery class="mjk-studio-grid" aria-live="polite"></div>
<div class="mjk-studio-empty" data-studio-empty hidden><strong>कोई ID Card नहीं मिला</strong><p>खोज या कक्षा फ़िल्टर बदलें, अथवा नया विद्यार्थी जोड़ें।</p><button type="button" class="mjk-studio-btn mjk-studio-btn--primary" data-action="add-student">＋ नया विद्यार्थी</button></div></section>
          <section class="mjk-id-card__page" data-id-page="history"><div class="mjk-id-card__page-heading"><div><h1>स्कूल ID Card इतिहास</h1><p>चुने हुए स्कूल के विद्यार्थी रिकॉर्ड में हुए बदलावों का समय और विवरण।</p></div><button type="button" class="mjk-studio-btn" data-action="refresh-history">↻ इतिहास Refresh</button></div><div class="mjk-id-card__notice" data-history-status role="status">इतिहास लोड करने के लिए प्रतीक्षा करें…</div><div class="mjk-id-card__table-card" data-history-list><div class="mjk-id-card__empty-state">इतिहास लोड हो रहा है…</div></div></section>
          <section class="mjk-id-card__page" data-id-page="diagnostics">
            <div class="mjk-id-card__page-heading"><div><h1>Live समस्या जाँच व रिकॉर्ड</h1><p>ID Card सिस्टम की कनेक्शन स्थिति, लाइव घटनाएँ, त्रुटि का कारण और कोड की लाइन देखें।</p></div></div>
            <section class="mjk-settings-panel" style="margin-bottom:12px">
              <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
                <button type="button" class="mjk-studio-btn mjk-studio-btn--primary" data-action="copy-diagnostics">पूरा रिकॉर्ड Copy करें</button>
                <button type="button" class="mjk-studio-btn" data-action="download-diagnostics">JSON रिपोर्ट डाउनलोड</button>
                <button type="button" class="mjk-studio-btn" data-action="refresh-diagnostics">↻ अभी जाँचें</button>
                <button type="button" class="mjk-studio-btn mjk-studio-btn--primary" data-action="test-diagnostics-connection">डेटाबेस कनेक्शन टेस्ट</button>
                <button type="button" class="mjk-studio-btn" data-action="clear-diagnostics">रिकॉर्ड साफ करें</button>
                <span data-diagnostics-test-status role="status" style="font-size:12px"></span>
              </div>
              <p style="margin:10px 0 0;color:#64748b;font-size:12px">रिपोर्ट इसी ब्राउज़र में सुरक्षित रहती है। अधिकतम 180 हाल की घटनाएँ रखी जाएँगी। विद्यार्थी का नाम, फोटो, पता, मोबाइल, पासवर्ड और टोकन रिपोर्ट में शामिल नहीं किए जाएँगे।</p>
              <div class="mjk-id-card__table-scroll" style="margin-top:12px"><table class="mjk-id-card__records-table"><tbody>
                <tr><th>Backend Bridge</th><td data-diag-bridge>जाँच जारी…</td><th>Backend API</th><td data-diag-api>जाँच जारी…</td></tr>
                <tr><th>Backend Connected</th><td data-diag-connected>जाँच जारी…</td><th>चुना हुआ स्कूल</th><td data-diag-school>—</td></tr>
                <tr><th>उपलब्ध स्कूल</th><td data-diag-schools>0</td><th>विद्यार्थी रिकॉर्ड</th><td data-diag-students>0</td></tr>
                <tr><th>Live Errors</th><td data-diag-errors>0</td><th>कुल घटनाएँ</th><td data-diag-events>0</td></tr>
              </tbody></table></div>
            </section>
            <div class="mjk-id-card__notice" role="status">नीचे सबसे नया रिकॉर्ड पहले दिखेगा। किसी रिकॉर्ड को खोलकर पूरा Error Stack और लाइन विवरण देखें।</div>
            <div data-diagnostics-list aria-live="polite"></div>
          </section>
          <section class="mjk-id-card__page" data-id-page="backup"><div class="mjk-id-card__page-heading"><div><h1>Excel एक्सपोर्ट व बैकअप</h1><p>चुने हुए स्कूल के विद्यार्थी रिकॉर्ड डाउनलोड करें।</p></div></div><section class="mjk-settings-panel" data-recovery-panel style="margin:0 0 14px"><h2>🔎 पुराने विद्यार्थी डेटा की जाँच (पहले यह चलाएँ)</h2><p>यह Admin-only, केवल-पढ़ने वाली जाँच है। पुराने, बिना स्कूल ID वाले, दूसरे स्कूल ID से जुड़े और हटाए गए रिकॉर्ड की गिनती बताएगी। कोई डेटा बदलेगा, हटेगा या अपने-आप Restore नहीं होगा।</p><button type="button" class="mjk-studio-btn mjk-studio-btn--primary" data-action="scan-recovery">पुराना डेटा खोजें</button> <button type="button" class="mjk-studio-btn" data-action="export-recovery" disabled>जाँच रिपोर्ट डाउनलोड करें</button><div class="mjk-id-card__notice" data-recovery-status role="status" style="margin-top:10px">अभी जाँच नहीं हुई है।</div><div data-recovery-results></div></section><div class="mjk-settings-wrap"><section class="mjk-settings-panel"><h2>Excel के लिए CSV Export</h2><p>CSV फ़ाइल Excel और Google Sheets में खुल जाएगी। इसमें विद्यार्थी, कक्षा, रोल नंबर, पिता, जन्मतिथि, मोबाइल, पता और स्कूल का विवरण होगा।</p><button type="button" class="mjk-studio-btn mjk-studio-btn--primary" data-action="export-csv">↓ Excel CSV डाउनलोड</button></section><section class="mjk-settings-panel"><h2>पूरा JSON Backup</h2><p>चुने हुए स्कूल के सभी उपलब्ध विद्यार्थी रिकॉर्ड का अलग बैकअप डाउनलोड करें। यह मूल डेटा को बदलेगा नहीं।</p><button type="button" class="mjk-studio-btn" data-action="export-json">↓ JSON Backup डाउनलोड</button></section></div><div class="mjk-id-card__notice" data-backup-status role="status">डेटाबेस से जुड़े रिकॉर्ड ही एक्सपोर्ट होंगे।</div></section>
          <section class="mjk-id-card__page" data-id-page="settings">
            <div class="mjk-id-card__page-heading"><div><h1>ID Card डिज़ाइन, स्कूल Logo व Principal Sign</h1><p>अपना कस्टम ID Card डिज़ाइन अपलोड करें, स्कूल Logo, Principal Sign और भाषा कस्टमाइज़ करें।</p></div></div>
            <div class="mjk-settings-wrap">
              <section class="mjk-settings-panel">
                <div class="mjk-settings-panel-head"><div><h2>ID Card डिज़ाइन, स्कूल Logo व Principal Sign सेटिंग्स</h2><p>अपना स्कूल का ID Card डिज़ाइन (PNG/JPG) अपलोड करें और सेटिंग्स कस्टमाइज़ करें।</p></div><button type="button" class="mjk-settings-reset" data-action="reset-settings">↻ डिफॉल्ट रीसेट</button></div>
                <div class="mjk-settings-note">यहाँ किए गए डिज़ाइन और स्कूल की जानकारी सुरक्षित रहेगी और सभी कार्डों पर लागू होगी।</div>

                <section class="mjk-settings-language">
                  <div class="mjk-settings-section-title"><div><strong>◎ ID Card प्रिंट भाषा विकल्प</strong><p>चुनें कि ID Card के लेबल (Class, Roll No, Father Name आदि) किस भाषा में दिखें।</p></div><div class="mjk-settings-inline"><button type="button" data-settings-key="labelLanguage" data-settings-value="en">English सैंपल नाम भरें</button><button type="button" data-settings-key="labelLanguage" data-settings-value="hi">हिंदी सैंपल नाम भरें</button></div></div>
                  <div class="mjk-settings-segments"><button type="button" data-settings-key="labelLanguage" data-settings-value="auto" class="is-selected">वेबसाइट भाषा के अनुसार (Auto)</button><button type="button" data-settings-key="labelLanguage" data-settings-value="hi">हमेशा हिंदी (Hindi Card)</button><button type="button" data-settings-key="labelLanguage" data-settings-value="en">हमेशा English (English Card)</button></div>
                </section>

                <section class="mjk-settings-design">
                  <div class="mjk-settings-section-title"><div><h3>01. कस्टम ID Card डिज़ाइन अपलोड करें</h3><p>CorelDRAW, Photoshop या Canva में बना Portrait (54×85.6 mm) कार्ड टेम्पलेट अपलोड करें।</p></div><label class="mjk-settings-primary">▧ ID Card डिज़ाइन अपलोड करें<input type="file" accept="image/png,image/jpeg" data-settings-file="design" hidden></label></div>
                  <div class="mjk-settings-label">या प्री-बिल्ट कार्ड डिज़ाइन स्टाइल चुनें:</div>
                  <div class="mjk-settings-templates"><button type="button" data-settings-key="template" data-settings-value="classic" class="is-selected">क्लासिक क्लीन डिज़ाइन</button><button type="button" data-settings-key="template" data-settings-value="modern">मॉडर्न ब्लू + गोल्ड पट्टी</button><button type="button" data-settings-key="template" data-settings-value="royal">रॉयल बॉर्डर फ्रेम</button></div>
                  <div class="mjk-settings-asset-state" data-design-state>कोई कस्टम डिज़ाइन अपलोड नहीं है। चुना गया टेम्पलेट लाइव प्रीव्यू में दिखेगा।</div>
                </section>

                <div class="mjk-settings-assets">
                  <section class="mjk-settings-asset">
                    <h3>02. स्कूल का आधिकारिक Logo</h3>
                    <div class="mjk-settings-upload-row"><div class="mjk-settings-logo-preview" data-logo-preview>LOGO</div><div><p>PNG या JPG (1:1 चौकोर Logo)</p><label class="mjk-settings-primary mjk-settings-small">↑ Logo अपलोड करें<input type="file" accept="image/png,image/jpeg" data-settings-file="logo" hidden></label><button type="button" class="mjk-settings-text-btn" data-action="clear-logo">Logo हटाएँ</button></div></div>
                  </section>
                  <section class="mjk-settings-asset">
                    <h3>03. स्कूल की आधिकारिक मोहर (School Seal)</h3>
                    <div class="mjk-settings-upload-row"><div class="mjk-settings-sign-preview" data-stamp-preview>कोई मोहर अपलोड नहीं</div><div><p>स्कूल की गोल/आधिकारिक मोहर की PNG या JPG इमेज अपलोड करें।</p><label class="mjk-settings-primary mjk-settings-small">↑ मोहर अपलोड करें<input type="file" accept="image/png,image/jpeg" data-settings-file="stamp" hidden></label><button type="button" class="mjk-settings-text-btn" data-action="clear-stamp">मोहर हटाएँ</button></div></div>
                  </section>
                  <section class="mjk-settings-asset">
                    <h3>04. प्रधानाचार्य का हस्ताक्षर (Principal Sign)</h3>
                    <div class="mjk-settings-upload-row"><div class="mjk-settings-sign-preview" data-sign-preview>कोई साइन अपलोड नहीं</div><div><p>सफेद कागज पर साइन की फोटो या PNG अपलोड करें।</p><label class="mjk-settings-primary mjk-settings-small">↑ Sign अपलोड करें<input type="file" accept="image/png,image/jpeg" data-settings-file="sign" hidden></label><button type="button" class="mjk-settings-text-btn" data-action="clear-sign">Sign हटाएँ</button></div></div>
                  </section>
                </div>

                <div class="mjk-settings-two-col">
                  <div class="mjk-settings-field"><span>ID Card का आकार (Orientation)</span><div class="mjk-settings-segments"><button type="button" data-settings-key="orientation" data-settings-value="portrait" class="is-selected">Portrait (खड़ा कार्ड)</button><button type="button" data-settings-key="orientation" data-settings-value="landscape">Landscape (आड़ा कार्ड)</button></div></div>
                  <label class="mjk-settings-field">QR Code और Barcode विकल्प<select data-school-field="qrMode"><option value="both">QR Code और Barcode दोनों लगाएँ</option><option value="qr">केवल QR Code</option><option value="barcode">केवल Barcode</option><option value="none">कोई Code नहीं</option></select></label>
                </div>

                <div class="mjk-settings-form">
                  <label class="mjk-settings-field mjk-settings-wide">स्कूल / संस्थान का नाम<input type="text" maxlength="100" data-school-field="schoolName" value="आदर्श विद्या मंदिर सीनियर सेकेंडरी स्कूल"></label>
                  <label class="mjk-settings-field mjk-settings-wide">स्कूल का पता<input type="text" maxlength="160" data-school-field="schoolAddress" value="सिविल लाइन्स, मुख्य मार्ग, जयपुर - 302006"></label>
                  <label class="mjk-settings-field">स्कूल संपर्क नंबर<input type="text" maxlength="24" data-school-field="schoolPhone" value="+91 98290-11223"></label>
                  <label class="mjk-settings-field">शैक्षणिक सत्र<input type="text" maxlength="20" data-school-field="session" value="2026-27"></label>
                  <label class="mjk-settings-field">प्रधानाचार्य का नाम (वैकल्पिक)<input type="text" maxlength="80" data-school-field="principalName" value="डॉ. आर. के. शर्मा"></label>
                  <label class="mjk-settings-field">हस्ताक्षर पदनाम<input type="text" maxlength="50" data-school-field="signLabel" value="प्रधानाचार्य हस्ताक्षर"></label>
                </div>

                <section class="mjk-settings-typography">
                  <div class="mjk-settings-section-title"><div><h3>04. फ़ॉन्ट छोटा-बड़ा करें व शब्दों को रंगीन करें</h3><p>ID Card के अक्षरों का साइज़ घटाएँ-बढ़ाएँ और नाम, कक्षा व विवरण के शब्दों को रंगीन बनाएँ।</p></div><button type="button" class="mjk-settings-reset" data-action="reset-fonts">↻ फ़ॉन्ट व रंग रीसेट</button></div>
                  <div class="mjk-settings-two-col">
                    <div class="mjk-font-control"><div><strong>स्कूल नाम फ़ॉन्ट साइज़</strong><b data-font-value="school">100%</b></div><div class="mjk-font-steps"><button type="button" data-font-step="school:-10">− A−</button><button type="button" data-font-preset="school:80">XS</button><button type="button" data-font-preset="school:90">SM</button><button type="button" data-font-preset="school:100">MD</button><button type="button" data-font-preset="school:110">LG</button><button type="button" data-font-preset="school:120">XL</button><button type="button" data-font-step="school:10">A+ ＋</button></div></div>
                    <div class="mjk-font-control"><div><strong>विद्यार्थी नाम व विवरण फ़ॉन्ट</strong><b data-font-value="details">100%</b></div><div class="mjk-font-steps"><button type="button" data-font-step="details:-10">− A−</button><button type="button" data-font-preset="details:80">XS</button><button type="button" data-font-preset="details:90">SM</button><button type="button" data-font-preset="details:100">MD</button><button type="button" data-font-preset="details:110">LG</button><button type="button" data-font-preset="details:120">XL</button><button type="button" data-font-step="details:10">A+ ＋</button></div></div>
                  </div>
                  <div class="mjk-settings-label">◎ 1-Click रंगीन शब्द स्टाइल (Colorful Word Themes)</div>
                  <div class="mjk-settings-theme-presets">
                    <button type="button" data-settings-key="wordTheme" data-settings-value="classic" class="is-selected">क्लासिक साफ शब्द</button><button type="button" data-settings-key="wordTheme" data-settings-value="rainbow">🌈 रेनबो मल्टी-कलर शब्द</button><button type="button" data-settings-key="wordTheme" data-settings-value="royal">🟦 रॉयल ब्लू व गोल्डन</button><button type="button" data-settings-key="wordTheme" data-settings-value="maroon">🟥 मरून व नेवी शब्द</button><button type="button" data-settings-key="wordTheme" data-settings-value="emerald">🟩 एमराल्ड व केसरिया</button><button type="button" data-settings-key="wordTheme" data-settings-value="magenta">🟪 मैजेंटा व इंडिगो</button>
                  </div>
                  <div class="mjk-settings-checks"><label><input type="checkbox" data-settings-toggle="extraBold"> मोटे अक्षर (Extra Bold)</label><label><input type="checkbox" data-settings-toggle="multiColor"> हर पंक्ति अलग रंग (Multi-Color)</label></div>
                  <div class="mjk-settings-custom-colors"><strong>अलग-अलग शब्दों का मनपसंद रंग चुनें (Custom Word Colors):</strong>
                    <label><input type="color" data-color-field="schoolText" value="#ffffff"> स्कूल नाम का रंग</label><label><input type="color" data-color-field="studentText" value="#17243b"> विद्यार्थी नाम का रंग</label><label><input type="color" data-color-field="classText" value="#203f86"> कक्षा व रोल नं. रंग</label><label><input type="color" data-color-field="labelText" value="#53647d"> लेबल शब्द रंग</label><label><input type="color" data-color-field="detailText" value="#17243b"> विवरण/नाम रंग</label><label><input type="color" data-color-field="fatherText" value="#17243b"> विद्यार्थी पता रंग</label>
                  </div>
                </section>

                <section class="mjk-settings-frame">
                  <div class="mjk-settings-label">कार्ड बॉर्डर का रंग थीम चुनें</div>
                  <div class="mjk-settings-theme-presets">
                    <button type="button" data-settings-key="frameTheme" data-settings-value="royal" class="is-selected">🟦 रॉयल नीली</button><button type="button" data-settings-key="frameTheme" data-settings-value="maroon">🟥 गहरा मरून</button><button type="button" data-settings-key="frameTheme" data-settings-value="emerald">🟩 एमराल्ड ग्रीन</button><button type="button" data-settings-key="frameTheme" data-settings-value="slate">⬛ स्लेट चारकोल</button><button type="button" data-settings-key="frameTheme" data-settings-value="teal">🟩 ऑक्सफोर्ड टील</button>
                  </div>
                  <div class="mjk-settings-color-row"><label>मुख्य बॉर्डर रंग<input type="color" data-color-field="primaryColor" value="#203f86"></label><label>पट्टी रंग (Accent)<input type="color" data-color-field="accentColor" value="#b45309"></label><label class="mjk-settings-crop"><input type="checkbox" data-settings-toggle="cropMarks" checked> PDF पर कटिंग निशान (Crop Marks) दिखाएँ</label></div>
                </section>
              </section>

              <section class="mjk-live-preview-panel">
                <div class="mjk-settings-section-title"><div><h2>लाइव ID कार्ड प्रीव्यू</h2><p>सेटिंग्स बदलते ही नीचे कार्ड का नमूना अपडेट होगा।</p></div><label class="mjk-preview-student-select">विद्यार्थी चुनें<select data-preview-student></select></label></div>
                <div class="mjk-live-preview-stage">
                  <article class="mjk-live-card" data-live-card data-orientation="portrait" data-template="classic">
                    <header class="mjk-live-card__header"><div class="mjk-live-card__school-row"><div class="mjk-live-card__logo" data-live-logo>MJ</div><div class="mjk-live-card__school-copy"><strong data-live-school>आदर्श विद्या मंदिर सीनियर सेकेंडरी स्कूल</strong><small data-live-school-address>सिविल लाइन्स, मुख्य मार्ग, जयपुर - 302006</small></div></div><div class="mjk-live-card__band" data-live-band>विद्यार्थी पहचान पत्र · सत्र 2026-27</div></header>
                    <div class="mjk-live-card__body"><div class="mjk-live-card__photo" data-live-photo>र व</div><strong class="mjk-live-card__student" data-live-name>रोहन वर्मा</strong><span class="mjk-live-card__class" data-live-class>कक्षा : 9-B</span>
                      <div class="mjk-live-card__details"><div><span data-label-father>पिता का नाम:</span><b data-live-father>श्री सुरेश कुमार वर्मा</b></div><div><span data-label-dob>जन्मतिथि:</span><b data-live-dob>19/01/2013</b></div><div><span data-label-phone>मोबाइल:</span><b data-live-phone>9414078921</b></div><div><span data-label-address>पता:</span><b data-live-address>मानसरोवर कॉलोनी</b></div></div>
                      <div class="mjk-live-card__roll" data-live-roll><span>रोल नंबर</span><strong>201</strong></div>
                      <div class="mjk-live-card__codes"><img class="mjk-live-card__stamp" data-live-stamp alt="School seal" hidden><div class="mjk-live-card__qr" data-live-qr aria-label="QR sample"><i></i></div><div class="mjk-live-card__barcode" data-live-barcode><i></i><small>201 · 9-B</small></div><div class="mjk-live-card__sign"><img data-live-sign alt="Principal sign" hidden><span data-live-principal>डॉ. आर. के. शर्मा</span><small data-live-sign-label>प्रधानाचार्य हस्ताक्षर</small></div></div>
                    </div><footer class="mjk-live-card__footer"><span data-live-phone-footer>+91 98290-11223</span><span data-live-address-footer>जयपुर</span></footer>
                  </article>
                </div>
              </section>
            </div>
          </section>
        </main>
      </div>

      <div class="mjk-id-card__modal" data-student-modal hidden><div class="mjk-id-card__modal-backdrop" data-action="close-modal"></div>
        <section class="mjk-id-card__dialog" role="dialog" aria-modal="true" aria-labelledby="student-form-title">
          <header class="mjk-id-card__dialog-head"><div><h2 id="student-form-title">नया विद्यार्थी जोड़ें</h2><p>विद्यार्थी की जानकारी सुरक्षित रखी जाएगी।</p><div class="mjk-student-school-indicator" data-form-school-indicator role="status" aria-live="polite" hidden><span aria-hidden="true">●</span><span data-form-school-name></span><small>चुना हुआ स्कूल</small></div></div><button type="button" class="mjk-id-card__dialog-close" data-action="close-modal" aria-label="बंद करें">×</button></header>
          <form data-student-form>
            <div class="mjk-student-entry-layout">
              <div class="mjk-student-entry-main">
                <section class="mjk-student-form-section">
                  <header class="mjk-student-section-head"><span class="mjk-student-section-number">01</span><div><h3>विद्यार्थी की जानकारी</h3><p>बुनियादी विवरण भरें। विद्यार्थी का नाम और कक्षा जरूरी हैं।</p></div></header>
                  <div class="mjk-id-card__form-grid">
                    <label class="mjk-student-field mjk-student-field--wide"><span>विद्यार्थी का पूरा नाम <b>*</b></span><input name="name" required maxlength="90" autocomplete="name" placeholder="जैसे: राहुल कुमार"></label>
                    <label class="mjk-student-field"><span>कक्षा <b>*</b></span><input name="cls" list="mjk-student-classes" required maxlength="20" placeholder="जैसे: 9-B"><datalist id="mjk-student-classes" data-student-classes></datalist></label>
                    <label class="mjk-student-field"><span>रोल नंबर (वैकल्पिक)</span><input name="roll" maxlength="20" inputmode="numeric" placeholder="रोल नंबर (यदि उपलब्ध हो)"></label>
                    <label class="mjk-student-field">जन्मतिथि<input name="dob" type="date" autocomplete="bday"></label>
                  </div>
                </section>
                <section class="mjk-student-form-section">
                  <header class="mjk-student-section-head"><span class="mjk-student-section-number">02</span><div><h3>माता-पिता का विवरण</h3><p>अभिभावक का सही नाम लिखें।</p></div></header>
                  <div class="mjk-id-card__form-grid">
                    <label class="mjk-student-field">पिता का नाम<input name="father" maxlength="100" autocomplete="off" placeholder="पिता का पूरा नाम"></label>
                    <label class="mjk-student-field">माता का नाम<input name="mother" maxlength="100" autocomplete="off" placeholder="माता का पूरा नाम"></label>
                  </div>
                </section>
                <section class="mjk-student-form-section">
                  <header class="mjk-student-section-head"><span class="mjk-student-section-number">03</span><div><h3>संपर्क और पता</h3><p>जरूरत पड़ने पर संपर्क करने के लिए विवरण।</p></div></header>
                  <div class="mjk-id-card__form-grid">
                    <label class="mjk-student-field">मोबाइल नंबर<input name="phone" inputmode="tel" maxlength="15" autocomplete="tel" placeholder="10 अंकों का मोबाइल नंबर"></label>
                    <label class="mjk-student-field mjk-student-field--wide">विद्यार्थी का पूरा पता<textarea name="address" rows="3" maxlength="180" autocomplete="street-address" placeholder="गाँव / मोहल्ला, पोस्ट, जिला"></textarea></label>
                  </div>
                </section>
                <section class="mjk-student-form-section">
                  <header class="mjk-student-section-head"><span class="mjk-student-section-number">04</span><div><h3>विद्यार्थी की फोटो</h3><p>गैलरी से फोटो चुनें या कैमरा से तुरंत खींचें।</p></div></header>
                  <div class="mjk-id-card__photo-field mjk-student-photo-box">
                    <div class="mjk-id-card__photo-preview" data-form-photo-preview>फोटो</div>
                    <div class="mjk-student-photo-copy"><strong>फोटो अपलोड करें</strong><p>JPG / PNG / WebP · अधिकतम 5 MB</p>
                      <div class="mjk-student-photo-actions">
                        <label class="mjk-id-card__file-btn">फोटो चुनें<input type="file" accept="image/*" data-form-photo hidden></label>
                        <label class="mjk-id-card__file-btn">कैमरा खोलें<input type="file" accept="image/*" capture="environment" data-form-camera hidden></label>
                        <button type="button" class="mjk-id-card__text-btn" data-action="remove-form-photo">फोटो हटाएँ</button>
                      </div>
                    </div>
                  </div>
                </section>
              </div>
              <aside class="mjk-student-preview-column">
                <section class="mjk-student-orientation-panel">
                  <div><h3>ID Card का आकार चुनें</h3><p>खड़ा या आड़ा कार्ड चुनें।</p></div>
                  <div class="mjk-student-orientation-options" role="group" aria-label="ID Card Orientation">
                    <button type="button" data-form-orientation="portrait" aria-pressed="true"><span class="mjk-orientation-icon mjk-orientation-icon--portrait"></span><span><b>Portrait</b><small>खड़ा कार्ड</small></span></button>
                    <button type="button" data-form-orientation="landscape" aria-pressed="false"><span class="mjk-orientation-icon mjk-orientation-icon--landscape"></span><span><b>Landscape</b><small>आड़ा कार्ड</small></span></button>
                  </div>
                </section>
                <section class="mjk-student-live-preview">
                  <div class="mjk-student-preview-heading"><div><span class="mjk-student-live-dot"></span><div><h3>लाइव ID Card</h3><p>जानकारी भरते ही कार्ड अपडेट होगा।</p></div></div><span class="mjk-student-preview-tag">LIVE</span></div>
                  <div class="mjk-student-preview-stage"><div data-student-live-preview></div></div>
                  <p class="mjk-student-preview-note">अंतिम कार्ड चुने गए स्कूल के Logo, मोहर, Sign और डिजाइन के अनुसार बनेगा।</p>
                </section>
                <div class="mjk-student-entry-tip"><strong>तेजी से कई विद्यार्थी जोड़ें</strong><span>“सेव करें और अगला विद्यार्थी जोड़ें” से कक्षा याद रहेगी और अगला रोल नंबर सुझाया जाएगा।</span></div>
              </aside>
            </div>
            <p class="mjk-id-card__form-error" data-form-error role="alert"></p>
            <footer class="mjk-id-card__dialog-actions mjk-student-form-actions">
              <button type="button" class="mjk-id-card__cancel" data-action="close-modal">रद्द करें</button>
              <button type="submit" class="mjk-id-card__save mjk-student-save-next" data-save-next>सेव करें और अगला विद्यार्थी जोड़ें</button>
              <button type="submit" class="mjk-id-card__save mjk-student-save-main">विद्यार्थी सेव करें</button>
            </footer>
          </form>
        </section>
      </div>
      <input type="file" accept="image/*" capture="environment" data-camera-input hidden><input type="file" accept="image/*" data-upload-input hidden>
      <div class="mjk-id-card__toast" data-toast role="status" aria-live="polite"></div>
    </div>
  `;

  const $ = selector => root.querySelector(selector);
  const $$ = selector => [...root.querySelectorAll(selector)];
  const navButtons = $$("[data-id-tab]");
  const pages = $$("[data-id-page]");
  const breadcrumb = $(".mjk-id-card__breadcrumb strong");
  const classFilter = $("[data-class-filter]");
  const ID_UI_STATE_KEY = "mjk-id-card-ui-state-v1";
  let restoredUiState = {};
  try {
    const raw = sessionStorage.getItem(ID_UI_STATE_KEY);
    if (raw) restoredUiState = JSON.parse(raw) || {};
  } catch (_) { restoredUiState = {}; }
  if (typeof restoredUiState.search === "string") $("[data-search]").value = restoredUiState.search;
  if (["class-roll","roll-asc","roll-desc","name-asc"].includes(restoredUiState.sort)) $("[data-sort]").value = restoredUiState.sort;
  if (typeof restoredUiState.classFilter === "string") classFilter.value = restoredUiState.classFilter;
  if (Number.isInteger(restoredUiState.currentPage) && restoredUiState.currentPage > 0) currentPage = restoredUiState.currentPage;
  if (["cards","a4"].includes(restoredUiState.studioView)) studioView = restoredUiState.studioView;
  function saveIdCardUiState() {
    try {
      sessionStorage.setItem(ID_UI_STATE_KEY, JSON.stringify({
        activeTab: root.querySelector("[data-id-tab].is-active")?.dataset.idTab || "studio",
        search: $("[data-search]")?.value || "",
        classFilter: classFilter?.value || "",
        sort: $("[data-sort]")?.value || "class-roll",
        currentPage,
        studioView
      }));
    } catch (_) {}
  }
  window.addEventListener("pagehide", saveIdCardUiState);
  window.addEventListener("popstate", event => {
    if (!root.isConnected || !internalBackArmed) return;
    if (event.state && event.state.mjkIdCardInternal) return;
    internalBackArmed = false;
    openTab("records", { scroll: false, history: false });
  });
  const form = $("[data-student-form]");
  const labels = {
    records: "विद्यार्थी रिकॉर्ड व प्रबंधन",
    studio: "ID Card स्टूडियो व A4 प्रिंट",
    history: "अलग-अलग स्कूल का ID Card इतिहास",
    backup: "Excel एक्सपोर्ट व बैकअप",
    settings: "ID Card डिज़ाइन, स्कूल Logo व Principal Sign",
    diagnostics: "Live समस्या जाँच व रिकॉर्ड"
  };


  function firestoreRecord(data) {
    const legacyClass=String(data.className||data.class||data.cls||"").trim();
    const parts=legacyClass.match(/^(.+?)[\s-]+([A-Za-z0-9]+)$/);
    const cls=[parts?(data.className&&data.className!==parts[0]?data.className:parts[1]):(data.className||legacyClass),data.section||(parts?parts[2]:"")].filter(Boolean).join("-");
    return{id:data.id,studentId:data.studentId||data.id,name:data.studentName||data.name||data.student_name||"",cls,roll:data.rollNumber||data.roll||"",father:data.fatherName||data.father||data.father_name||"",dob:data.dob||data.dateOfBirth||"",phone:data.phone||data.mobile||"",address:data.studentAddress||data.address||"",photo:data.studentPhoto||data.photo||"",mother:data.motherName||data.mother||data.mother_name||""};
  }
  function applySchoolSettings(school) {
    const d=school?.idCardDesigner||{};
    // Start from clean defaults so one school's missing fields never inherit
    // another school's Logo, Sign, theme, colors, or card preferences.
    settings={...defaultSchoolSettings};
    settings={...settings,schoolName:d.name||school?.name||settings.schoolName,schoolAddress:d.address||school?.schoolAddress||"",schoolPhone:d.phone||school?.schoolPhone||"",logoImage:d.logo||"",signImage:d.signature||"",stampImage:d.stamp||"",orientation:["portrait","landscape"].includes(d.orientation)?d.orientation:"portrait",labelLanguage:["hi","en"].includes(d.language)?d.language:(window.mjkLang==="en"?"en":"hi"),qrMode:d.code||"both",frameTheme:({royal:"royal",maroon:"maroon",green:"emerald",minimal:"slate",custom:"teal",navy:"royal"}[d.theme]||"royal"),primaryColor:d.primary||"#203f86",accentColor:d.accent||"#b45309",studentText:d.text||"#17243b",session:d.academicYear||"2026-27",principalName:d.principalName||"",signLabel:d.principalTitle||"प्रधानाचार्य हस्ताक्षर",schoolFont:Number(d.schoolNameSize||100),detailsFont:Number(d.studentNameSize||100),extraBold:Boolean(d.extraBold||d.bold),multiColor:Boolean(d.multiColor),cropMarks:d.cropMarks!==false,designImage:(d.orientation||"portrait")==="portrait"?(school?.cardTemplatePortrait||""):(school?.cardTemplateLandscape||"")};
    if(d.wordColors&&typeof d.wordColors==="object")Object.assign(settings,d.wordColors);
  }
  function setBackendStatus(message,error=false){const el=$("[data-backend-status]");if(el){el.textContent=message;el.classList.toggle("is-error",error);}}
  function syncFormSchoolIndicator(){
    const indicator=$("[data-form-school-indicator]"),name=$("[data-form-school-name]");
    if(!indicator||!name)return;
    const selectedName=String(backendSchool?.name||"").trim();
    name.textContent=selectedName;
    indicator.hidden=!selectedName;
  }
  function connectSchool(school){
    if(!school){backendConnected=false;backendSchool=null;backendSchoolId="";records=[];renderRecords();renderLiveCard();renderStudioCards();setBackendStatus("काम शुरू करने के लिए सही स्कूल चुनें।");return;}
    if(stopStudentListener)stopStudentListener();
    const openStudentModal=$("[data-student-modal]");
    if(openStudentModal && !openStudentModal.hidden)closeStudentForm();
    clearTimeout(settingsSaveTimer);settingsSaveTimer=null;
    backendSchool=school;backendSchoolId=school.id;records=[];backendConnected=false;syncFormSchoolIndicator();
    try{localStorage.setItem("mjk-id-card-selected-school-v1",school.id);}catch(_){};
    const historyCount=$("[data-count-history]");if(historyCount)historyCount.textContent="…";
    applySchoolSettings(backendSchool);const crumb=$(".mjk-id-card__breadcrumb span:first-child");if(crumb)crumb.textContent=school.name||"स्कूल चुनें";syncIdCardPreferenceControls();renderRecords();renderLiveCard();renderStudioCards();
    const selector=$("[data-school-select]");if(selector)selector.value=school.id;
    setBackendStatus("“"+school.name+"” के रिकॉर्ड लोड हो रहे हैं…");
    stopStudentListener=backendApi.listenStudents(backendSchoolId,school.name,items=>{
      recordIdCardDiagnostic("Firestore live listener: snapshot received", null, { schoolId: backendSchoolId, recordCount: items.length });
      records=items.map(firestoreRecord);
      if(!records.some(x=>x.id===previewStudentId))previewStudentId=records[0]?.id||"";
      backendConnected=true;renderRecords();renderLiveCard();renderStudioCards();
      setBackendStatus("“"+school.name+"” · सुरक्षित कनेक्शन सक्रिय · "+records.length+" विद्यार्थी");
    },error=>{recordIdCardDiagnostic("Firestore live listener failed",error,{schoolId:backendSchoolId,schoolName:school.name||""});console.error("ID Card live listener failed",error);backendConnected=false;setBackendStatus("विद्यार्थियों की जानकारी अभी नहीं खुल पाई। इंटरनेट जाँचकर फिर कोशिश करें।",true);showToast("विद्यार्थी रिकॉर्ड लोड नहीं हुए।");});
  }
  function waitForIdCardBackendBridge(timeoutMs=15000){
    if(window.mjkIdCardBackend)return Promise.resolve(window.mjkIdCardBackend);
    return new Promise((resolve,reject)=>{
      let settled=false,pollTimer=0,timeoutTimer=0;
      const cleanup=()=>{
        if(pollTimer)window.clearInterval(pollTimer);
        if(timeoutTimer)window.clearTimeout(timeoutTimer);
        window.removeEventListener("mjk:id-card:backend-ready",check);
      };
      const check=()=>{
        const bridge=window.mjkIdCardBackend;
        if(!bridge||settled)return;
        settled=true;cleanup();resolve(bridge);
      };
      window.addEventListener("mjk:id-card:backend-ready",check);
      // The host Firebase module and this isolated module are both type=module.
      // Their dependency fetches can finish in either order, so also poll in case
      // the bridge-ready event fired before this listener was installed.
      pollTimer=window.setInterval(check,50);
      timeoutTimer=window.setTimeout(()=>{
        if(settled)return;
        settled=true;cleanup();
        reject(new Error("मुख्य Firebase सेवा शुरू नहीं हुई। इंटरनेट जाँचें और पेज Refresh करें।"));
      },timeoutMs);
      check();
    });
  }
  async function initializeBackend(){
    recordIdCardDiagnostic("Backend initialization started");
    setBackendStatus("सुरक्षित सेवा से कनेक्शन जोड़ा जा रहा है…");
    try{
      const rawBackendApi=window.mjkIdCardBackend||await waitForIdCardBackendBridge();
      if(!rawBackendApi)throw new Error("ID Card सेवा अभी उपलब्ध नहीं है।");
      backendApi=new Proxy(rawBackendApi,{get(target,key){
        const value=target[key];
        if(typeof value!=="function")return value;
        return function(...args){
          const method=String(key);
          recordIdCardDiagnostic("Backend API request started: "+method,null,{method,argumentCount:args.length,schoolSelected:!!backendSchoolId});
          try{
            const result=value.apply(target,args);
            if(result&&typeof result.then==="function")return result.then(data=>{
              recordIdCardDiagnostic("Backend API request succeeded: "+method,null,{method});
              return data;
            }).catch(error=>{
              recordIdCardDiagnostic("Backend API request failed: "+method,error,{method});
              throw error;
            });
            recordIdCardDiagnostic("Backend API call returned: "+method,null,{method});
            return result;
          }catch(error){
            recordIdCardDiagnostic("Backend API call failed: "+method,error,{method});
            throw error;
          }
        };
      }});
      recordIdCardDiagnostic("Backend API bridge detected",null,{methodCount:Object.keys(rawBackendApi).length});
      setBackendStatus("आपके सुरक्षित खाते और स्कूल रिकॉर्ड की जाँच हो रही है…");
      const context=await backendApi.ready();backendActor=context.actor||null;availableSchools=context.schools||[];
      const selector=$("[data-school-select]");
      const isAdmin=context.actor?.role==="admin";const addSchoolButton=root.querySelector('[data-action="add-school"]');if(addSchoolButton)addSchoolButton.hidden=!isAdmin;const recoveryPanel=$("[data-recovery-panel]");if(recoveryPanel)recoveryPanel.hidden=!isAdmin;
      if(selector){
        selector.innerHTML='<option value="">स्कूल चुनें</option>'+availableSchools.map(item=>'<option value="'+escapeHtml(item.id)+'">'+escapeHtml(item.name||item.id)+'</option>').join("");
        selector.hidden=availableSchools.length===0;
      }
      if(context.school)connectSchool(context.school);
      else{
        if(selector)selector.value="";
        const message=backendActor?.role!=="admin" && !backendActor?.schoolId
          ?"इस खाते के साथ कोई स्कूल निर्धारित नहीं है। सही स्कूल निर्धारित होने के बाद ID Card सुविधा उपलब्ध होगी।"
          :availableSchools.length>1
            ?availableSchools.length+" स्कूल उपलब्ध हैं। ऊपर की सूची से सही स्कूल चुनें।"
            :"स्कूल रजिस्ट्री में कोई स्कूल उपलब्ध नहीं मिला। कोई नया स्कूल अपने-आप नहीं बनाया गया।";
        setBackendStatus(message,true);
      }
    }catch(error){
      backendApi=window.mjkIdCardBackend||null;
      recordIdCardDiagnostic("ID Card backend initialization failed",error);
      console.error("ID Card backend initialization failed",error);
      setBackendStatus(idCardUserMessage(error,"connect"),true);
      showToast(idCardUserMessage(error,"connect"));
    }
  }
  async function persistSettings(){
    if (!backendConnected || !backendApi || !backendSchoolId) return;
    const targetSchoolId=backendSchoolId;
    const targetSettings={...settings,wordColors:{...(settings.wordColors||{})}};
    try{
      targetSettings.logoImage=await compressImage(targetSettings.logoImage,120000);
      targetSettings.signImage=await compressImage(targetSettings.signImage,150000);
      targetSettings.stampImage=await compressImage(targetSettings.stampImage,150000);
      targetSettings.designImage=await compressImage(targetSettings.designImage,180000);
      await backendApi.saveSchool(targetSchoolId,targetSettings);
      if(backendSchoolId===targetSchoolId)setBackendStatus("डिज़ाइन और स्कूल की जानकारी सुरक्षित रूप से सेव हो गई है।");
    }catch(error){console.error("ID Card settings save failed",error);showToast(idCardUserMessage(error,"settings"));}
  }
  function queueSettingsSave(){clearTimeout(settingsSaveTimer);settingsSaveTimer=setTimeout(persistSettings,650);}
  async function compressImage(dataUrl,maxChars=380000){
    if(!dataUrl||dataUrl.length<=maxChars)return dataUrl||"";
    const image=new Image();await new Promise((resolve,reject)=>{image.onload=resolve;image.onerror=reject;image.src=dataUrl;});
    const canvas=document.createElement("canvas"),scale=Math.min(1,900/Math.max(image.width,image.height));canvas.width=Math.max(1,Math.round(image.width*scale));canvas.height=Math.max(1,Math.round(image.height*scale));canvas.getContext("2d").drawImage(image,0,0,canvas.width,canvas.height);
    let quality=.78,result=canvas.toDataURL("image/jpeg",quality);while(result.length>maxChars&&quality>.35){quality-=.08;result=canvas.toDataURL("image/jpeg",quality);}if(result.length>maxChars)throw new Error("इमेज का आकार Firestore सीमा से बड़ा है। छोटी फोटो चुनें।");return result;
  }

  function showToast(message) {
    const toast = $("[data-toast]");
    toast.textContent = message;
    toast.classList.add("is-visible");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove("is-visible"), 3200);
  }
  let internalBackArmed = !!(window.history.state && window.history.state.mjkIdCardInternal);
  function openTab(id, options = {}) {
    if (!labels[id]) return;
    if (id !== "records" && options.history !== false && !internalBackArmed) {
      window.history.pushState({ ...(window.history.state || {}), mjkIdCardInternal: true }, "", window.location.href);
      internalBackArmed = true;
    } else if (id === "records" && internalBackArmed && options.history !== false) {
      const nextState = { ...(window.history.state || {}) }; delete nextState.mjkIdCardInternal;
      window.history.replaceState(nextState, "", window.location.href);
      internalBackArmed = false;
    }
    const backButton = $("[data-action='back-to-records']");
    if (backButton) backButton.hidden = id === "records";
    root.classList.remove("is-menu-open");
    navButtons.forEach(button => {
      const active = button.dataset.idTab === id;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-current", active ? "page" : "false");
    });
    pages.forEach(page => page.classList.toggle("is-active", page.dataset.idPage === id));
    if (breadcrumb) breadcrumb.textContent = labels[id];
    if (id === "history") loadHistory();
    if (id === "diagnostics") renderIdCardDiagnostics();
    saveIdCardUiState();
    if (options.scroll !== false) root.scrollIntoView({ behavior: "smooth", block: "start" });
  }
  function renderLiveCard() {
    const record = records.find(item => item.id === previewStudentId) || records[0] || null;
    const card = $("[data-live-card]");
    if (!card) return;
    card.dataset.orientation = settings.orientation;
    // Empty student collections are valid while the Firestore listener is loading.
    // Keep the live preview in its placeholder state instead of dereferencing null.
    const densityFields = [record?.father, record?.mother, record?.dob, record?.phone, record?.address].filter(value => String(value || "").trim());
    const densityLength = densityFields.reduce((sum, value) => sum + String(value).trim().length, 0);
    card.dataset.density = densityFields.length >= 5 || densityLength > 150 || String(record?.name || "").length > 28
      ? "dense" : densityFields.length >= 4 || densityLength > 95 || String(record?.name || "").length > 20
        ? "compact" : "comfortable";
    card.dataset.template = settings.template;
    card.dataset.frame = settings.frameTheme;
    card.style.setProperty("--live-primary", settings.primaryColor);
    card.style.setProperty("--live-accent", settings.accentColor);
    card.style.setProperty("--live-school-font", (settings.schoolFont / 100) + "em");
    card.style.setProperty("--live-detail-scale", String(settings.detailsFont / 100));
    card.style.setProperty("--live-school-text", settings.schoolText);
    card.style.setProperty("--live-student-text", settings.studentText);
    card.style.setProperty("--live-class-text", settings.classText);
    card.style.setProperty("--live-label-text", settings.labelText);
    card.style.setProperty("--live-detail-text", settings.detailText);
    card.style.setProperty("--live-father-text", settings.fatherText);
    card.classList.toggle("is-extra-bold", settings.extraBold);
    card.classList.toggle("is-multicolor", settings.multiColor);
    card.classList.toggle("has-crop-marks", settings.cropMarks);
    const school = $("[data-live-school]");
    if (school) school.textContent = settings.schoolName || "स्कूल का नाम";
    $("[data-live-school-address]").textContent = settings.schoolAddress || ""; const liveBand=$("[data-live-band]"); if(liveBand)liveBand.textContent="विद्यार्थी पहचान पत्र · सत्र " + (settings.session || "—");
    $("[data-live-principal]").textContent = settings.principalName || "";
    $("[data-live-sign-label]").textContent = settings.signLabel || "";
    $("[data-live-phone-footer]").textContent = settings.schoolPhone || "";
    $("[data-live-address-footer]").textContent = settings.schoolAddress || "";
    if (record) {
      $("[data-live-name]").textContent = record.name;
      $("[data-live-class]").textContent = "कक्षा : " + (record.cls || "—");
      const rollPanel=$("[data-live-roll]");
      if(rollPanel){rollPanel.querySelector("strong").textContent=record.roll||"—";rollPanel.hidden=!record.roll;}
      $("[data-live-father]").textContent = record.father || "—";
      $("[data-live-dob]").textContent = formatDate(record.dob);
      $("[data-live-phone]").textContent = record.phone || "—";
      $("[data-live-address]").textContent = record.address || "—";
      const photo = $("[data-live-photo]");
      photo.innerHTML = record.photo ? '<img src="' + escapeHtml(record.photo) + '" alt="' + escapeHtml(record.name) + '">'  : "";
      $("[data-live-barcode] small").textContent = record.roll + " · " + record.cls;
    } else {
      $("[data-live-name]").textContent = "विद्यार्थी का नाम";
      $("[data-live-class]").textContent = "कक्षा : —";
      const rollPanel=$("[data-live-roll]");
      if(rollPanel){rollPanel.querySelector("strong").textContent="—";rollPanel.hidden=false;}
      $("[data-live-father]").textContent = "—"; $("[data-live-dob]").textContent = "—";
      $("[data-live-phone]").textContent = "—"; $("[data-live-address]").textContent = "—";
    }
    const logo = $("[data-live-logo]");
    logo.innerHTML = settings.logoImage ? '<img src="' + escapeHtml(settings.logoImage) + '" alt="School logo">' : "LOGO";
    const sign = $("[data-live-sign]");
    sign.hidden = !settings.signImage;
    sign.src = settings.signImage || "";
    const stamp = $("[data-live-stamp]");
    if(stamp){stamp.hidden=!settings.stampImage;stamp.src=settings.stampImage||"";}
    $("[data-live-principal]").hidden = Boolean(settings.signImage);
    const design = $("[data-design-state]");
    if (design) design.textContent = settings.designImage ? "कस्टम ID Card डिज़ाइन अपलोड है। प्रीव्यू में कस्टम फ़ाइल की उपलब्धता दिखाई जा रही है।" : "कोई कस्टम डिज़ाइन अपलोड नहीं है। चुना गया टेम्पलेट लाइव प्रीव्यू में दिखेगा।";
    card.style.backgroundImage = settings.designImage ? 'linear-gradient(#ffffffd9,#ffffffd9),url("' + settings.designImage + '")' : "";
    const qr = $("[data-live-qr]"), barcode = $("[data-live-barcode]");
    qr.hidden = settings.qrMode === "barcode" || settings.qrMode === "none";
    barcode.hidden = settings.qrMode === "qr" || settings.qrMode === "none";
    qr.innerHTML = "<i></i>";
    qr.classList.remove("has-generated-code");
    if(record && !qr.hidden && typeof window.QRCode === "function"){
      const qrPayload=JSON.stringify({v:1,schoolId:backendSchoolId,studentId:record.studentId||record.id,roll:record.roll||"",class:record.cls||""});
      try{new window.QRCode(qr,{text:qrPayload,width:128,height:128,colorDark:"#111827",colorLight:"#ffffff",correctLevel:window.QRCode.CorrectLevel.M});qr.classList.add("has-generated-code");}
      catch(error){console.warn("Live preview QR generation failed",error);}
    }
    if (settings.qrMode === "none") $("[data-live-qr]").parentElement.classList.add("is-no-code");
    else $("[data-live-qr]").parentElement.classList.remove("is-no-code");
    const useEnglishLabels = settings.labelLanguage === "en" || (settings.labelLanguage === "auto" && window.mjkLang === "en");
    const labelMap = useEnglishLabels
      ? ["Father Name:", "Date of Birth:", "Mobile:", "Address:"]
      : ["पिता का नाम:", "जन्मतिथि:", "मोबाइल:", "पता:"];
    ["father","dob","phone","address"].forEach((key,index) => {
      const el = $("[data-label-" + key + "]");
      if (el) el.textContent = labelMap[index];
    });
    const logoPreview = $("[data-logo-preview]");
    if (logoPreview) logoPreview.innerHTML = settings.logoImage ? '<img src="' + escapeHtml(settings.logoImage) + '" alt="Logo preview">' : "LOGO";
    const signPreview = $("[data-sign-preview]");
    if (signPreview) signPreview.innerHTML = settings.signImage ? '<img src="' + escapeHtml(settings.signImage) + '" alt="Sign preview">' : "कोई साइन अपलोड नहीं";
    const stampPreview=$("[data-stamp-preview]");
    if(stampPreview)stampPreview.innerHTML=settings.stampImage?'<img src="'+escapeHtml(settings.stampImage)+'" alt="School seal preview">':"कोई मोहर अपलोड नहीं";
    $$("[data-settings-key]").forEach(button => {
      button.classList.toggle("is-selected", settings[button.dataset.settingsKey] === button.dataset.settingsValue);
    });
    $$("[data-font-value]").forEach(el => el.textContent = (el.dataset.fontValue === "school" ? settings.schoolFont : settings.detailsFont) + "%");
    $$("[data-settings-toggle]").forEach(input => input.checked = Boolean(settings[input.dataset.settingsToggle]));
    $$("[data-color-field]").forEach(input => input.value = settings[input.dataset.colorField]);
    $$("[data-school-field]").forEach(input => { if (document.activeElement !== input) input.value = settings[input.dataset.schoolField] ?? ""; });
    const studentSelect = $("[data-preview-student]");
    if (studentSelect) {
      const current = previewStudentId;
      studentSelect.innerHTML = records.map(item => '<option value="' + escapeHtml(item.id) + '">' + escapeHtml(item.name) + ' · ' + escapeHtml(item.roll) + '</option>').join("");
      studentSelect.value = records.some(item => item.id === current) ? current : (records[0]?.id || "");
      previewStudentId = studentSelect.value;
    }
    renderStudioCards();
  }

  function buildLiveCardMarkup(record) {
    const id = escapeHtml(record.id);
    const qrPayload=JSON.stringify({v:1,schoolId:backendSchoolId,studentId:record.studentId||record.id,roll:record.roll||"",class:record.cls||""});
    const englishLabels = settings.labelLanguage === "en" || (settings.labelLanguage === "auto" && window.mjkLang === "en");
    const labels = englishLabels
      ? {father:"Father Name:",mother:"Mother Name:",dob:"Date of Birth:",phone:"Mobile:",address:"Address:"}
      : {father:"पिता का नाम:",mother:"माता का नाम:",dob:"जन्मतिथि:",phone:"मोबाइल:",address:"पता:"};
    // Normalize the visual order independently of the order in which fields were typed.
    const detailFields = [
      ["father", record.father], ["mother", record.mother], ["dob", record.dob],
      ["phone", record.phone], ["address", record.address]
    ].filter(([key, value]) => String(value || "").trim());
    const detailLength = detailFields.reduce((sum, [, value]) => sum + String(value).trim().length, 0);
    const density = detailFields.length >= 5 || detailLength > 150 || String(record.name || "").length > 28
      ? "dense"
      : detailFields.length >= 4 || detailLength > 95 || String(record.name || "").length > 20
        ? "compact" : "comfortable";
    const styleValue = "--live-primary:" + settings.primaryColor + ";--live-accent:" + settings.accentColor +
      ";--live-school-font:" + (settings.schoolFont / 100) + "em;--live-detail-scale:" + (settings.detailsFont / 100) +
      ";--live-school-text:" + settings.schoolText + ";--live-student-text:" + settings.studentText +
      ";--live-class-text:" + settings.classText + ";--live-label-text:" + settings.labelText +
      ";--live-detail-text:" + settings.detailText + ";--live-father-text:" + settings.fatherText +
      (settings.designImage ? ';background-image:linear-gradient(#ffffffd9,#ffffffd9),url("' + settings.designImage + '")' : "");
    const cardClasses = ["mjk-live-card",settings.extraBold?"is-extra-bold":"",settings.multiColor?"is-multicolor":"",settings.cropMarks?"has-crop-marks":""].filter(Boolean).join(" ");
    const photoHtml = record.photo ? '<img src="' + escapeHtml(record.photo) + '" alt="' + escapeHtml(record.name) + '">' : "फोटो";
    const logoHtml = settings.logoImage ? '<img src="' + escapeHtml(settings.logoImage) + '" alt="School logo">' : "LOGO";
    const signHtml = settings.signImage ? '<img alt="Principal sign" src="' + escapeHtml(settings.signImage) + '">' : (settings.principalName ? '<span>' + escapeHtml(settings.principalName) + '</span>' : "");
    const stampHtml=settings.stampImage?'<img class="mjk-live-card__stamp" alt="School seal" src="'+escapeHtml(settings.stampImage)+'">':"";
    const qrHidden = settings.qrMode === "barcode" || settings.qrMode === "none" ? " hidden" : "";
    const barcodeHidden = settings.qrMode === "qr" || settings.qrMode === "none" ? " hidden" : "";
    return '<article class="' + cardClasses + '" data-studio-card="' + id + '" data-density="' + density + '" data-orientation="' + escapeHtml(settings.orientation) + '" data-template="' + escapeHtml(settings.template) + '" data-frame="' + escapeHtml(settings.frameTheme) + '" style="' + escapeHtml(styleValue) + '">' +
      '<header class="mjk-live-card__header"><div class="mjk-live-card__school-row"><div class="mjk-live-card__logo">' + logoHtml + '</div><div class="mjk-live-card__school-copy"><strong>' + escapeHtml(settings.schoolName) + '</strong><small>' + escapeHtml(settings.schoolAddress) + '</small></div></div><div class="mjk-live-card__band">विद्यार्थी पहचान पत्र · सत्र ' + escapeHtml(settings.session) + '</div></header>' +
      '<div class="mjk-live-card__body"><div class="mjk-live-card__photo"' + (record.photo ? "" : " hidden") + '>' + photoHtml + '</div>' + (record.name ? '<strong class="mjk-live-card__student">' + escapeHtml(record.name) + '</strong>' : "") + ((record.cls || record.roll) ? '<span class="mjk-live-card__class">' + (record.cls ? 'कक्षा : ' + escapeHtml(record.cls) : "") + (record.roll ? (record.cls ? ' · ' : '') + 'रोल नं. : ' + escapeHtml(record.roll) : "") + '</span>' : "") +
      '<div class="mjk-live-card__details">' +
      detailFields.map(([key, value]) => '<div data-detail-field="' + key + '"><span>' + labels[key] + '</span><b>' + escapeHtml(key === "dob" ? formatDate(value) : value) + '</b></div>').join("") +
      '</div>' +
      '<div class="mjk-live-card__roll"><span>रोल नंबर</span><strong>' + escapeHtml(record.roll || "—") + '</strong></div>' +
      '<div class="mjk-live-card__codes">' + stampHtml + '<div class="mjk-live-card__qr" data-id-qr data-code-value="' + escapeHtml(qrPayload) + '" aria-label="Student code"' + qrHidden + '><i></i></div><div class="mjk-live-card__barcode" data-code-value="' + escapeHtml(record.roll || record.id) + '"' + barcodeHidden + '><svg data-id-barcode role="img" aria-label="Barcode"></svg><i></i><small>' + escapeHtml(record.roll || record.id) + '</small></div>' + (signHtml ? '<div class="mjk-live-card__sign">' + signHtml + (settings.signLabel ? '<small>' + escapeHtml(settings.signLabel) + '</small>' : '') + '</div>' : "") + '</div></div>' +
      '<footer class="mjk-live-card__footer">' + (settings.schoolPhone ? '<span>' + escapeHtml(settings.schoolPhone) + '</span>' : "") + (settings.schoolAddress ? '<span>' + escapeHtml(settings.schoolAddress) + '</span>' : "") + '</footer></article>';
  }

  function applyStudioCardSettings(card, record) {
    if (!card || !record) return;
    const q = selector => card.querySelector(selector);
    card.dataset.orientation = settings.orientation;
    card.dataset.template = settings.template;
    card.dataset.frame = settings.frameTheme;
    card.style.setProperty("--live-primary", settings.primaryColor);
    card.style.setProperty("--live-accent", settings.accentColor);
    card.style.setProperty("--live-school-font", (settings.schoolFont / 100) + "em");
    card.style.setProperty("--live-detail-scale", String(settings.detailsFont / 100));
    card.style.setProperty("--live-school-text", settings.schoolText);
    card.style.setProperty("--live-student-text", settings.studentText);
    card.style.setProperty("--live-class-text", settings.classText);
    card.style.setProperty("--live-label-text", settings.labelText);
    card.style.setProperty("--live-detail-text", settings.detailText);
    card.style.setProperty("--live-father-text", settings.fatherText);
    card.classList.toggle("is-extra-bold", settings.extraBold);
    card.classList.toggle("is-multicolor", settings.multiColor);
    card.classList.toggle("has-crop-marks", settings.cropMarks);

    const school = q(".mjk-live-card__school-copy strong");
    if (school) school.textContent = settings.schoolName || "";
    const session = q(".mjk-live-card__school-copy small");
    if (session) session.textContent = settings.session ? "शैक्षणिक सत्र : " + settings.session : "";

    const photo = q(".mjk-live-card__photo");
    if (photo) {
      photo.hidden = !record.photo;
      photo.innerHTML = record.photo ? '<img src="' + escapeHtml(record.photo) + '" alt="' + escapeHtml(record.name) + '">' : "";
    }
    const student = q(".mjk-live-card__student");
    if (student) student.hidden = !String(record.name || "").trim();
    const classParts = [];
    if (String(record.cls || "").trim()) classParts.push("कक्षा : " + String(record.cls).trim());
    const classLine = q(".mjk-live-card__class");
    if (classLine) {
      classLine.textContent = classParts.join(" · ");
      classLine.hidden = classParts.length === 0;
    }
    const rollValue=q(".mjk-live-card__roll strong");
    if(rollValue)rollValue.textContent=record.roll||"—";

    // buildLiveCardMarkup creates only the rows whose fields contain values.
    // Do not rewrite nth-child rows here: doing so mismatched labels and values
    // whenever optional fields (especially mother name) were absent.
    const details = q(".mjk-live-card__details");
    if (details) {
      const rows = [...details.children];
      rows.forEach(row => {
        const value = row.querySelector("b");
        row.hidden = !String(value?.textContent || "").trim();
      });
      details.dataset.detailCount = String(rows.filter(row => !row.hidden).length);
      details.hidden = rows.every(row => row.hidden);
    }

    const logo = q(".mjk-live-card__logo");
    if (logo) logo.innerHTML = settings.logoImage ? '<img src="' + escapeHtml(settings.logoImage) + '" alt="School logo">' : "MJ";
    const sign = q(".mjk-live-card__sign img");
    if (sign) { sign.hidden = !settings.signImage; sign.src = settings.signImage || ""; }
    let stamp = q(".mjk-live-card__stamp");
    if (settings.stampImage) {
      if (!stamp) {
        stamp = document.createElement("img");
        stamp.className = "mjk-live-card__stamp";
        stamp.alt = "School seal";
        q(".mjk-live-card__codes")?.prepend(stamp);
      }
      stamp.src = settings.stampImage;
      stamp.hidden = false;
    } else if (stamp) stamp.remove();
    const signName = q(".mjk-live-card__sign span");
    if (signName) signName.hidden = Boolean(settings.signImage);
    const signLabel = q(".mjk-live-card__sign small");
    if (signLabel) signLabel.textContent = settings.signLabel || "";
    const footer = q(".mjk-live-card__footer");
    if (footer) {
      const parts = footer.querySelectorAll("span");
      if (parts[0]) parts[0].textContent = settings.schoolPhone || "";
      if (parts[1]) parts[1].textContent = settings.schoolAddress || "";
      footer.hidden = !settings.schoolPhone && !settings.schoolAddress;
    }
    card.style.backgroundImage = settings.designImage ? 'linear-gradient(#ffffffd9,#ffffffd9),url("' + settings.designImage + '")' : "";

    const qr = q(".mjk-live-card__qr"), barcode = q(".mjk-live-card__barcode");
    if (qr) qr.hidden = settings.qrMode === "barcode" || settings.qrMode === "none";
    if (barcode) barcode.hidden = settings.qrMode === "qr" || settings.qrMode === "none";
    const codes = q(".mjk-live-card__codes");
    if (codes) {
      codes.classList.toggle("is-no-code", settings.qrMode === "none");
      codes.hidden = settings.qrMode === "none" && !settings.stampImage && !settings.signImage && !settings.principalName;
    }
    if (qr) {
      qr.classList.remove("has-generated-code");
      qr.innerHTML = "<i></i>";
      if (!qr.hidden && typeof window.QRCode === "function") {
        new window.QRCode(qr, {text: qr.dataset.codeValue || ("MJK-ID|" + record.id), width:128, height:128, colorDark:"#111827", colorLight:"#ffffff", correctLevel:window.QRCode.CorrectLevel.M});
        qr.classList.add("has-generated-code");
      }
    }
    const barcodeSvg = q("[data-id-barcode]");
    if (barcode && barcodeSvg && !barcode.hidden && typeof window.JsBarcode === "function") {
      try {
        window.JsBarcode(barcodeSvg, String(barcode.dataset.codeValue || record.roll || record.id), {format:"CODE128",displayValue:false,margin:0,height:34,width:1.4});
        barcode.classList.add("has-generated-code");
      } catch (error) { console.warn("Barcode generation failed", error); }
    }
  }
  function filteredStudioRecords() {
    const query=($("[data-studio-search]")?.value||"").trim().toLocaleLowerCase("hi");
    const className=$("[data-studio-class-filter]")?.value||"";
    const sort=$("[data-studio-sort]")?.value||"class-roll";
    let list=records.filter(record=>{
      const haystack=[record.name,record.roll,record.father,record.phone,record.address,record.cls].join(" ").toLocaleLowerCase("hi");
      return (!query||haystack.includes(query))&&(!className||record.cls===className)&&(!Array.isArray(studioScopeIds)||studioScopeIds.includes(record.id));
    });
    const compareRoll=(a,b)=>String(a.roll).localeCompare(String(b.roll),"en",{numeric:true});
    if(sort==="roll-asc")list.sort(compareRoll);
    else if(sort==="roll-desc")list.sort((a,b)=>compareRoll(b,a));
    else if(sort==="name-asc")list.sort((a,b)=>a.name.localeCompare(b.name,"hi"));
    else list.sort((a,b)=>a.cls.localeCompare(b.cls,"en",{numeric:true})||compareRoll(a,b));
    return list;
  }
  function buildStudioCard(record) {
    return '<article class="mjk-studio-card" data-studio-wrapper="' + escapeHtml(record.id) + '">' + buildLiveCardMarkup(record) +
      '<div class="mjk-studio-card__name">' + escapeHtml(record.name) + ' · ' + escapeHtml(record.cls) + ' · ' + escapeHtml(record.roll) + '</div>' +
      '<div class="mjk-studio-card__actions"><button type="button" data-action="studio-preview" data-id="' + escapeHtml(record.id) + '">◉ लाइव प्रीव्यू</button><button type="button" data-action="studio-print" data-id="' + escapeHtml(record.id) + '">▣ प्रिंट कार्ड</button><button type="button" data-action="studio-pdf" data-id="' + escapeHtml(record.id) + '">⇩ Save PDF</button><button type="button" data-action="edit-student" data-id="' + escapeHtml(record.id) + '">✎ एडिट</button></div></article>';
  }
  function renderStudioCards() {
    const gallery=$("[data-studio-gallery]");
    if(!gallery)return;
    const classSelect=$("[data-studio-class-filter]");
    if(classSelect){
      const chosen=classSelect.value;
      const classes=[...new Set(records.map(record=>record.cls).filter(Boolean))].sort((a,b)=>a.localeCompare(b,"hi",{numeric:true}));
      classSelect.innerHTML='<option value="">सभी कक्षाएँ ('+records.length+')</option>'+classes.map(cls=>'<option value="'+escapeHtml(cls)+'">'+escapeHtml(cls)+'</option>').join("");
      if(classes.includes(chosen))classSelect.value=chosen;
    }
    const list=filteredStudioRecords(),count=$("[data-studio-count]"),empty=$("[data-studio-empty]");
    if(count)count.textContent=(Array.isArray(studioScopeIds)?"चुने हुए ":"कुल ")+list.length+" ID Card · कुल विद्यार्थी "+records.length;
    if(empty)empty.hidden=list.length>0;
    $$("[data-studio-view]").forEach(button=>{
      const active=button.dataset.studioView===studioView;
      button.classList.toggle("mjk-studio-btn--selected",active);
      button.setAttribute("aria-pressed",String(active));
    });
    if(studioView==="a4"){
      const sheetClass=settings.orientation==="portrait"?"mjk-studio-sheet--landscape":"mjk-studio-sheet--portrait";
      const pages=[];
      for(let i=0;i<list.length;i+=10){const page=list.slice(i,i+10);pages.push('<section class="mjk-studio-sheet '+sheetClass+'"><div class="mjk-studio-sheet__head"><span>'+escapeHtml(settings.schoolName)+'</span><span>A4 शीट · '+(pages.length+1)+' · '+page.length+' कार्ड</span></div><div class="mjk-studio-sheet__grid">'+page.map(buildStudioCard).join("")+'</div></section>');}
      gallery.className="mjk-studio-gallery";gallery.innerHTML=pages.join("");
    }else{gallery.className="mjk-studio-grid";gallery.innerHTML=list.map(buildStudioCard).join("");}
    $$("[data-studio-card]").forEach(card=>{const record=records.find(item=>item.id===card.dataset.studioCard);if(record)applyStudioCardSettings(card,record);});
  }
  function printStudioCards(ids=null) {
    const list=Array.isArray(ids)?records.filter(record=>ids.includes(record.id)):records.slice();
    if(!list.length)return showToast("प्रिंट करने के लिए कोई विद्यार्थी नहीं मिला।");
    const portrait=settings.orientation==="portrait";
    const single=list.length===1&&Array.isArray(ids);
    const sheetClass=portrait?"mjk-studio-sheet--landscape":"mjk-studio-sheet--portrait";
    const pages=[];
    if(single){
      pages.push('<main class="mjk-studio-print-single">'+buildLiveCardMarkup(list[0])+'</main>');
    }else{
      for(let i=0;i<list.length;i+=10){const page=list.slice(i,i+10);pages.push('<section class="mjk-studio-sheet '+sheetClass+'"><div class="mjk-studio-sheet__grid">'+page.map(buildLiveCardMarkup).join("")+'</div></section>');}
    }
    const styleUrl=new URL("./styles.css",import.meta.url).href+"?v=20261225-48",studioUrl=new URL("./studio.css",import.meta.url).href+"?v=20261225-48";
    const pageSize=single?(portrait?"54mm 85.6mm":"85.6mm 54mm"):(portrait?"A4 landscape":"A4 portrait");
    const pageMargin=single?"0":"5mm";
    const win=window.open("","_blank");
    if(!win)return showToast("प्रिंट विंडो नहीं खुली। ब्राउज़र में Pop-up अनुमति दें।");
    win.onload=async()=>{try{await win.document.fonts.ready;}catch(_){}win.focus();win.print();};
    win.document.open();
    win.document.write('<!doctype html><html lang="hi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link href="https://fonts.googleapis.com/css2?family=Noto+Sans+Devanagari:wght@400;500;600;700;800;900&family=Noto+Sans:wght@400;500;600;700;800;900&display=swap" rel="stylesheet"><title>ID Card PDF</title><link rel="stylesheet" href="'+styleUrl+'"><link rel="stylesheet" href="'+studioUrl+'"><style>@page{size:'+pageSize+';margin:'+pageMargin+'}html,body{margin:0;padding:0;background:#fff!important;color:#111}.mjk-id-card{border:0!important;border-radius:0!important;overflow:visible!important}.mjk-studio-sheet{width:100%;height:100%;max-width:none;margin:0;padding:0;border:0;box-shadow:none;break-after:page;page-break-after:always}.mjk-studio-sheet__grid{height:100%;align-content:center;gap:2mm}.mjk-studio-sheet--landscape .mjk-studio-sheet__grid{grid-template-columns:repeat(5,54mm);grid-template-rows:repeat(2,85.6mm)}.mjk-studio-sheet--portrait .mjk-studio-sheet__grid{grid-template-columns:repeat(2,85.6mm);grid-template-rows:repeat(5,54mm)}.mjk-studio-sheet .mjk-live-card{width:100%!important;min-width:0!important;height:100%!important;min-height:0!important;max-width:none!important;border-radius:2mm!important;box-shadow:none!important}.mjk-studio-print-single{display:block;width:100%;height:100%;padding:0}.mjk-studio-print-single .mjk-live-card{width:'+ (portrait?'54mm':'85.6mm') +'!important;height:'+ (portrait?'85.6mm':'54mm') +'!important;min-width:0!important;min-height:0!important;max-width:none!important;margin:0!important;border-radius:0!important;box-shadow:none!important}.mjk-studio-sheet .mjk-live-card__header{padding:2mm 2mm 0}.mjk-studio-sheet .mjk-live-card__school-row{min-height:9mm}.mjk-studio-sheet .mjk-live-card__logo{width:7mm;height:7mm;flex-basis:7mm}.mjk-studio-sheet .mjk-live-card__school-copy strong{font-size:6pt}.mjk-studio-sheet .mjk-live-card__school-copy small{font-size:4.5pt}.mjk-studio-sheet .mjk-live-card__band{margin:1.5mm -2mm 0;padding:1mm;font-size:5pt}.mjk-studio-sheet .mjk-live-card__body{padding:2mm}.mjk-studio-sheet .mjk-live-card__photo{width:18mm;height:21mm;margin-bottom:1mm}.mjk-studio-sheet .mjk-live-card__student{font-size:7pt}.mjk-studio-sheet .mjk-live-card__class{font-size:5pt}.mjk-studio-sheet .mjk-live-card__details{gap:1mm;margin-top:2mm;padding-top:1mm;font-size:5pt}.mjk-studio-sheet .mjk-live-card__details>div{grid-template-columns:19mm 1fr;gap:1mm}.mjk-studio-sheet .mjk-live-card__codes{gap:1mm;padding-top:1.5mm}.mjk-studio-sheet .mjk-live-card__qr{width:10mm;height:10mm}.mjk-studio-sheet .mjk-live-card__barcode:before{height:7mm}.mjk-studio-sheet .mjk-live-card__barcode small,.mjk-studio-sheet .mjk-live-card__sign small{font-size:4pt}.mjk-studio-sheet .mjk-live-card__sign{min-width:13mm;font-size:4pt}.mjk-studio-sheet .mjk-live-card__sign img{max-width:18mm;max-height:7mm}.mjk-studio-sheet .mjk-live-card__footer{padding:1.2mm;font-size:4pt}@media print{*{-webkit-print-color-adjust:exact;print-color-adjust:exact}}</style></head><body><main class="mjk-id-card">'+pages.join("")+'</main><script src="https://cdn.jsdelivr.net/npm/qrcodejs@1.0.0/qrcode.min.js"></script><script src="https://cdn.jsdelivr.net/npm/jsbarcode@3.11.6/dist/JsBarcode.all.min.js"></script><script>document.querySelectorAll("[data-id-qr]").forEach(function(el){if(window.QRCode&&!el.hidden){new QRCode(el,{text:el.dataset.codeValue||"",width:160,height:160,colorDark:"#111827",colorLight:"#ffffff"});el.classList.add("has-generated-code")}});document.querySelectorAll("[data-id-barcode]").forEach(function(el){if(window.JsBarcode&&!el.closest(".mjk-live-card__barcode").hidden){JsBarcode(el,el.closest(".mjk-live-card__barcode").dataset.codeValue||"",{format:"CODE128",displayValue:false,margin:0,height:34,width:1.4});el.closest(".mjk-live-card__barcode").classList.add("has-generated-code")}});</script></body></html>');
    win.document.close();
  }

  async function shareStudentCard(id) {
    const record=records.find(item=>item.id===id);if(!record)return;
    const shareText=[record.name,"कक्षा: "+record.cls,"रोल नंबर: "+record.roll,record.father?"पिता: "+record.father:"",record.phone?"मोबाइल: "+record.phone:"","विद्यालय: "+(backendSchool?.name||settings.schoolName)].filter(Boolean).join(" | ");
    if(navigator.share&&typeof File==="function"){
      try{
        const blob=await renderStudentCardPdf(record,true);
        const file=new File([blob],"ID-Card-"+String(record.roll||id)+".pdf",{type:"application/pdf"});
        if(navigator.canShare?.({files:[file]})){await navigator.share({title:"विद्यार्थी ID Card PDF",text:shareText,files:[file]});return;}
      }catch(error){if(error.name==="AbortError")return;console.warn("Student PDF share failed",error);}
    }
    if(navigator.share){try{await navigator.share({title:"विद्यार्थी ID Card विवरण",text:shareText});}catch(error){if(error.name!=="AbortError")showToast("शेयर नहीं हो सका।");}}
    else if(navigator.clipboard?.writeText){navigator.clipboard.writeText(shareText).then(()=>showToast("विद्यार्थी विवरण कॉपी हो गया।")).catch(()=>showToast("शेयर सुविधा उपलब्ध नहीं है।"));}
    else showToast("शेयर सुविधा उपलब्ध नहीं है।");
  }

  function downloadTextFile(filename, content, mimeType) {
    const blob = new Blob([content], {type:mimeType});
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url; link.download = filename; document.body.appendChild(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }
  function csvCell(value) { return '"' + String(value ?? "").replace(/"/g, '""') + '"'; }
  function exportStudentCsv() {
    if (!backendApi) return showToast("सेवा अभी शुरू नहीं हुई। पेज Refresh करके फिर कोशिश करें।");
    if (!backendSchoolId) return showToast("पहले ऊपर से स्कूल चुनें; फिर CSV Export करें।");
    if (!backendConnected) return showToast("चुने हुए स्कूल के विद्यार्थी अभी लोड नहीं हुए। कनेक्शन जाँचकर फिर प्रयास करें।");
    if (!records.length) return showToast("एक्सपोर्ट के लिए कोई विद्यार्थी रिकॉर्ड नहीं मिला।");
    const headers = ["विद्यार्थी का नाम","Student ID","कक्षा","Section","Roll Number","पिता का नाम","माता का नाम","जन्मतिथि","मोबाइल","पता","स्कूल","शैक्षणिक सत्र"];
    const rows = records.map(r => [r.name,r.studentId,r.cls.split(/[- ]/)[0]||"",r.cls.match(/[- ]([^- ]+)$/)?.[1]||"",r.roll,r.father,r.mother,r.dob,r.phone,r.address,settings.schoolName,settings.session]);
    const csv = "\uFEFF" + [headers,...rows].map(row=>row.map(csvCell).join(",")).join("\r\n");
    downloadTextFile("ID-Card-Students-"+new Date().toISOString().slice(0,10)+".csv",csv,"text/csv;charset=utf-8");
    const status=$("[data-backup-status]"); if(status)status.textContent=records.length+" विद्यार्थी CSV में एक्सपोर्ट हुए।";
  }
  function exportStudentJson() {
    if (!backendApi) return showToast("सेवा अभी शुरू नहीं हुई। पेज Refresh करके फिर कोशिश करें।");
    if (!backendSchoolId) return showToast("पहले ऊपर से स्कूल चुनें; फिर JSON Backup बनाएँ।");
    if (!backendConnected) return showToast("चुने हुए स्कूल के विद्यार्थी अभी लोड नहीं हुए। कनेक्शन जाँचकर फिर प्रयास करें।");
    if (!records.length) return showToast("बैकअप के लिए कोई विद्यार्थी रिकॉर्ड नहीं मिला।");
    const backup={format:"MJK-ID-CARD-BACKUP",version:1,exportedAt:new Date().toISOString(),school:backendSchool,settings,students:records};
    downloadTextFile("ID-Card-Backup-"+new Date().toISOString().slice(0,10)+".json",JSON.stringify(backup,null,2),"application/json");
    const status=$("[data-backup-status]"); if(status)status.textContent=records.length+" विद्यार्थी JSON बैकअप में सुरक्षित किए गए।";
  }
  async function scanRecovery() {
    const status=$("[data-recovery-status]"),host=$("[data-recovery-results]"),exportBtn=$("[data-action='export-recovery']");
    if(!backendApi){status.textContent="यह सुविधा अभी शुरू नहीं हुई। पेज Refresh करके फिर कोशिश करें; कोई रिकॉर्ड नहीं बदला गया।";return;}
    status.textContent="पुराने रिकॉर्ड की केवल-पढ़ने वाली जाँच चल रही है…";host.textContent="कृपया प्रतीक्षा करें…";exportBtn.disabled=true;
    try{
      recoveryScan=await backendApi.scanRecovery(backendSchoolId||"",backendSchool?.name||"");
      const c=recoveryScan.counts;
      status.textContent="जाँच पूरी: "+c.total+" कुल रिकॉर्ड मिले। कोई रिकॉर्ड बदला नहीं गया।";
      host.innerHTML='<div class="mjk-id-card__table-scroll"><table class="mjk-id-card__records-table"><thead><tr><th>श्रेणी</th><th>रिकॉर्ड</th><th>मतलब</th></tr></thead><tbody>'+
       '<tr><td>'+(backendSchoolId?'चुने हुए स्कूल के सक्रिय रिकॉर्ड':'सभी स्कूलों के सक्रिय रिकॉर्ड')+'</td><td>'+c.currentActive+'</td><td>नए सिस्टम में जुड़े हुए</td></tr>'+
       '<tr><td>बिना School ID वाले रिकॉर्ड</td><td>'+c.unassignedMatch+'</td><td>पुराने रिकॉर्ड होने की संभावना; स्कूल से मिलान जरूरी</td></tr>'+
       '<tr><td>अज्ञात School ID वाले रिकॉर्ड</td><td>'+c.unknownSchool+'</td><td>स्कूल रजिस्ट्री से मिलान जरूरी</td></tr><tr><td>'+(backendSchoolId?'दूसरे ज्ञात स्कूल के रिकॉर्ड':'ज्ञात स्कूल ID वाले रिकॉर्ड')+'</td><td>'+c.otherRegisteredSchool+'</td><td>'+(backendSchoolId?'दूसरे स्कूल से जुड़े हैं; उन्हें नहीं मिलाएँगे':'स्कूल रजिस्ट्री में दर्ज हैं')+'</td></tr>'+
       '<tr><td>हटाए गए रिकॉर्ड</td><td>'+c.deleted+'</td><td>Restore के लिए अलग पुष्टि जरूरी</td></tr>'+
       '<tr><td>स्कूल नाम नहीं मिला / अस्पष्ट</td><td>'+c.unmatched+'</td><td>मैन्युअल पहचान जरूरी</td></tr>'+
       '</tbody></table></div><p class="mjk-id-card__notice">पूरा मूल डेटा JSON में डाउनलोड कर जाँच सकते हैं। कोई डेटा अपने-आप नए स्कूल में नहीं जोड़ा जाएगा।</p>';
      exportBtn.disabled=false;
    }catch(error){recoveryScan=null;status.textContent=idCardUserMessage(error,"recovery");host.textContent="कोई रिकॉर्ड बदला नहीं गया।";}
  }
  function exportRecoveryScan(){
    if(!recoveryScan)return showToast("पहले पुराने डेटा की जाँच चलाएँ।");
    downloadTextFile("MJK-ID-Card-Recovery-Audit-"+new Date().toISOString().slice(0,10)+".json",JSON.stringify(recoveryScan,null,2),"application/json");
    showToast("Recovery जाँच रिपोर्ट डाउनलोड हो गई।");
  }
  async function loadHistory() {
    const host=$("[data-history-list]"),status=$("[data-history-status]"),count=$("[data-count-history]");
    if(!host||!status)return;
    if(count)count.textContent="…";
    // History reads need an authenticated bridge and selected school, not the
    // student-listener's first snapshot. Opening History during that snapshot
    // must not be misreported as a database outage.
    if(!backendApi||!backendSchoolId){if(count)count.textContent="0";status.textContent="पहले ऊपर से स्कूल चुनें; फिर इतिहास देखें।";host.textContent="स्कूल चुनने के बाद इतिहास उपलब्ध होगा।";return;}
    status.textContent="स्कूल का इतिहास लोड हो रहा है…";host.textContent="कृपया प्रतीक्षा करें…";
    try {
      const events=await backendApi.listHistory(backendSchoolId);
      if(count)count.textContent=String(events.length);
      if(!events.length){host.innerHTML='<div class="mjk-id-card__empty-state"><strong>अभी कोई इतिहास उपलब्ध नहीं है</strong><p>नए रिकॉर्ड बनाने या बदलने पर इतिहास यहाँ दिखेगा।</p></div>';status.textContent="0 इतिहास रिकॉर्ड";return;}
      host.innerHTML='<div class="mjk-id-card__table-scroll"><table class="mjk-id-card__records-table"><thead><tr><th>दिनांक / समय</th><th>विद्यार्थी</th><th>कक्षा / रोल</th><th>कार्रवाई</th><th>किसने किया</th><th>विवरण</th><th>कार्रवाई</th></tr></thead><tbody>'+events.map(e=>'<tr><td>'+escapeHtml(e.atLabel||"समय उपलब्ध नहीं")+'</td><td>'+escapeHtml(e.studentName||"—")+'</td><td>'+escapeHtml([e.className,e.rollNumber].filter(Boolean).join(" · ")||"—")+'</td><td>'+escapeHtml(({created:"नया रिकॉर्ड",updated:"अपडेट",deleted:"हटाया",restored:"Restore"}[e.action]||e.action||"—"))+'</td><td>'+escapeHtml(e.byName||"—")+'</td><td>'+escapeHtml(e.details||"—")+'</td><td>'+(e.deleted&&e.action==="deleted"?'<button type="button" class="mjk-studio-btn" data-action="restore-student" data-id="'+escapeHtml(e.cardId)+'">↶ Restore</button>':"—")+'</td></tr>').join("")+'</tbody></table></div>';
      status.textContent=events.length+" इतिहास रिकॉर्ड मिले।";
    } catch(error) { if(count)count.textContent="!";console.error("ID Card history load failed",error);status.textContent=idCardUserMessage(error,"history");host.textContent="कृपया दोबारा Refresh करें।"; }
  }
  function resetSettings(resetFonts = false) {
    const defaults = {
      labelLanguage: "hi", template: "classic", orientation: "portrait", qrMode: "both",
      // Reset the visual design, never replace the identity/assets of the selected school.
      schoolName: settings.schoolName || backendSchool?.name || "आदर्श विद्या मंदिर सीनियर सेकेंडरी स्कूल",
      schoolAddress: settings.schoolAddress || backendSchool?.schoolAddress || "",
      schoolPhone: settings.schoolPhone || backendSchool?.schoolPhone || "",
      session: settings.session || backendSchool?.idCardDesigner?.academicYear || "2026-27",
      principalName: settings.principalName || "", signLabel: settings.signLabel || "प्रधानाचार्य हस्ताक्षर",
      schoolFont: 100, detailsFont: 100, wordTheme: "classic", frameTheme: "royal",
      extraBold: false, multiColor: false, cropMarks: true,
      schoolText: "#ffffff", studentText: "#17243b", classText: "#203f86",
      labelText: "#53647d", detailText: "#17243b", fatherText: "#17243b",
      primaryColor: "#203f86", accentColor: "#b45309",
      designImage: settings.designImage || "", logoImage: settings.logoImage || "",
      signImage: settings.signImage || "", stampImage: settings.stampImage || ""
    };
    if (resetFonts) {
      settings.schoolFont = defaults.schoolFont; settings.detailsFont = defaults.detailsFont;
      settings.wordTheme = defaults.wordTheme; settings.extraBold = defaults.extraBold;
      settings.multiColor = defaults.multiColor; settings.schoolText = defaults.schoolText;
      settings.studentText = defaults.studentText; settings.classText = defaults.classText;
      settings.labelText = defaults.labelText; settings.detailText = defaults.detailText; settings.fatherText = defaults.fatherText;
    } else settings = defaults;
    renderLiveCard();
    renderStudioCards();
    queueSettingsSave();
  }
  function applyWordTheme(theme) {
    const palettes = {
      classic: {schoolText:"#ffffff",studentText:"#17243b",classText:"#203f86",labelText:"#53647d",detailText:"#17243b",fatherText:"#17243b"},
      rainbow: {schoolText:"#ffffff",studentText:"#b4235b",classText:"#2563eb",labelText:"#0f766e",detailText:"#7c3aed",fatherText:"#c2410c"},
      royal: {schoolText:"#ffffff",studentText:"#203f86",classText:"#b7791f",labelText:"#526176",detailText:"#17243b",fatherText:"#334155"},
      maroon: {schoolText:"#ffffff",studentText:"#7f1d1d",classText:"#203f86",labelText:"#64748b",detailText:"#17243b",fatherText:"#7f1d1d"},
      emerald: {schoolText:"#ffffff",studentText:"#047857",classText:"#b45309",labelText:"#64748b",detailText:"#17243b",fatherText:"#047857"},
      magenta: {schoolText:"#ffffff",studentText:"#a21caf",classText:"#3730a3",labelText:"#64748b",detailText:"#17243b",fatherText:"#a21caf"}
    };
    Object.assign(settings, palettes[theme] || palettes.classic, {wordTheme: theme});
  }
  function loadSettingsAsset(kind, file) {
    if (!file) return;
    if (!["image/png","image/jpeg"].includes(file.type)) return showToast("कृपया PNG या JPG इमेज चुनें।");
    if (file.size > 5 * 1024 * 1024) return showToast("इमेज 5 MB से छोटी होनी चाहिए।");
    readPhoto(file, async dataUrl => {
      const key=kind==="design"?"designImage":kind==="logo"?"logoImage":kind==="stamp"?"stampImage":"signImage";
      try{settings[key]=await compressImage(dataUrl,kind==="logo"?120000:180000);renderLiveCard();renderStudioCards();queueSettingsSave();showToast(kind==="design"?"कस्टम ID Card डिज़ाइन सुरक्षित किया जा रहा है।":kind==="logo"?"स्कूल का Logo सुरक्षित किया जा रहा है।":kind==="stamp"?"स्कूल की मोहर सुरक्षित की जा रही है।":"प्रधानाचार्य के हस्ताक्षर सुरक्षित किए जा रहे हैं।");}
      catch(error){showToast(idCardUserMessage(error,"photo"));}
    });
  }
  function updateStats() {
    const classes = new Set(records.map(record => record.cls).filter(Boolean));
    const photos = records.filter(record => record.photo).length;
    $("[data-count-records]").textContent = String(records.length);
    $("[data-count-studio]").textContent = String(records.length);
    $("[data-count-pdf]").textContent = String(records.length);
    $("[data-stat-total]").textContent = String(records.length);
    $("[data-stat-classes]").textContent = String(classes.size);
    $("[data-stat-photos]").textContent = photos + " / " + records.length;
  }
  function updateClassFilter() {
    const selected = classFilter.value;
    const classes = [...new Set(records.map(record => record.cls).filter(Boolean))]
      .sort((a, b) => a.localeCompare(b, "hi", { numeric: true }));
    classFilter.innerHTML = '<option value="">सभी कक्षाएँ (' + records.length + ')</option>' +
      classes.map(cls => '<option value="' + escapeHtml(cls) + '">' + escapeHtml(cls) + '</option>').join("");
    if (classes.includes(selected)) classFilter.value = selected;
  }
  function filteredRecords() {
    const query = $("[data-search]").value.trim().toLocaleLowerCase("hi");
    const selectedClass = classFilter.value;
    const sort = $("[data-sort]").value;
    let list = records.filter(record => {
      const haystack = [record.name, record.roll, record.father, record.phone, record.address, record.cls]
        .join(" ").toLocaleLowerCase("hi");
      return (!query || haystack.includes(query)) && (!selectedClass || record.cls === selectedClass);
    });
    const compareRoll = (a, b) => String(a.roll).localeCompare(String(b.roll), "en", { numeric: true });
    if (sort === "roll-asc") list.sort(compareRoll);
    else if (sort === "roll-desc") list.sort((a, b) => compareRoll(b, a));
    else if (sort === "name-asc") list.sort((a, b) => a.name.localeCompare(b.name, "hi"));
    else list.sort((a, b) => a.cls.localeCompare(b.cls, "en", { numeric: true }) || compareRoll(a, b));
    return list;
  }
  function selectedIds() {
    return $$("[data-select-record]:checked").map(input => input.dataset.selectRecord);
  }
  function updateSelectionBar() {
    const count = selectedIds().length;
    $("[data-selection-bar]").hidden = count === 0;
    $("[data-selection-count]").textContent = count + " विद्यार्थी चुने गए";
  }
  function renderRecords() {
    const classList=$("[data-student-classes]");
    if(classList){const classes=[...new Set(records.map(item=>String(item.cls||"").trim()).filter(Boolean))].sort((a,b)=>a.localeCompare(b,"hi",{numeric:true}));classList.innerHTML=classes.map(value=>'<option value="'+escapeHtml(value)+'"></option>').join("");}
    updateClassFilter();
    const list = filteredRecords();
    const totalPages = Math.max(1, Math.ceil(list.length / pageSize));
    currentPage = Math.min(currentPage, totalPages);
    const visible = list.slice((currentPage - 1) * pageSize, currentPage * pageSize);
    $("[data-records-body]").innerHTML = visible.map(record => {
      const photo = record.photo
        ? '<img src="' + escapeHtml(record.photo) + '" alt="' + escapeHtml(record.name) + ' की फोटो">'
        : '<span>' + escapeHtml(initials(record.name)) + '</span>';
      return '<tr data-record-row="' + escapeHtml(record.id) + '">' +
        '<td class="mjk-id-card__check-col"><input type="checkbox" data-select-record="' + escapeHtml(record.id) + '" aria-label="' + escapeHtml(record.name) + ' चुनें"></td>' +
        '<td><div class="mjk-id-card__student-photo">' + photo + '<div class="mjk-id-card__photo-tools"><button type="button" data-action="camera-photo" data-id="' + escapeHtml(record.id) + '" title="कैमरा से फोटो लें" aria-label="कैमरा से फोटो लें">◎</button><button type="button" data-action="upload-photo" data-id="' + escapeHtml(record.id) + '" title="फोटो अपलोड करें" aria-label="फोटो अपलोड करें">↑</button></div></div></td>' +
        '<td class="mjk-id-card__roll">' + escapeHtml(record.roll) + '</td><td class="mjk-id-card__student-name">' + escapeHtml(record.name) + '</td><td>' + escapeHtml(record.cls) + '</td><td>' + escapeHtml(record.father || "—") + '</td><td class="mjk-id-card__date">' + formatDate(record.dob) + '</td><td class="mjk-id-card__phone">' + escapeHtml(record.phone || "—") + '</td><td>' + escapeHtml(record.address || "—") + '</td>' +
        '<td><div class="mjk-id-card__row-actions"><button type="button" data-action="print-student" data-id="' + escapeHtml(record.id) + '" title="ID Card प्रिंट">⎙</button><button type="button" data-action="download-student" data-id="' + escapeHtml(record.id) + '" title="PDF डाउनलोड">↓</button><button type="button" data-action="share-student" data-id="' + escapeHtml(record.id) + '" title="विद्यार्थी विवरण शेयर करें">↗</button><button type="button" data-action="upload-photo" data-id="' + escapeHtml(record.id) + '" title="फोटो बदलें">▧</button><button type="button" data-action="edit-student" data-id="' + escapeHtml(record.id) + '" title="एडिट करें">✎</button><button type="button" class="is-danger" data-action="delete-student" data-id="' + escapeHtml(record.id) + '" title="डिलीट करें">⌫</button></div></td></tr>';
    }).join("");
    $("[data-empty-state]").hidden = list.length !== 0;
    $("[data-result-count]").textContent = "कुल " + records.length + " विद्यार्थियों में से " + list.length + " · " + currentPage + " / " + totalPages;
    $("[data-page-label]").textContent = currentPage + " / " + totalPages;
    $("[data-page-prev]").disabled = currentPage <= 1;
    $("[data-page-next]").disabled = currentPage >= totalPages;
    $("[data-select-all]").checked = visible.length > 0 && visible.every(record =>
      $("[data-select-record='" + CSS.escape(record.id) + "']")?.checked
    );
    updateStats();
    updateSelectionBar();
    renderStudioCards();
  }
  function currentFormRecord() {
    const data=new FormData(form);
    const name=String(data.get("name")||"").trim(),cls=String(data.get("cls")||"").trim(),roll=String(data.get("roll")||"").trim();
    return {id:editingId||"new-student-preview",studentId:editingId||"new-student-preview",name,cls,roll,father:String(data.get("father")||"").trim(),mother:String(data.get("mother")||"").trim(),dob:String(data.get("dob")||""),phone:String(data.get("phone")||"").trim(),address:String(data.get("address")||"").trim(),photo:formPhoto};
  }
  let studentPreviewTimer=0;
  function fitStudentPreviewCard(){
    const stage=$(".mjk-student-preview-stage"),host=$("[data-student-live-preview]");
    const frame=host?.querySelector(".mjk-student-preview-fit"),card=frame?.querySelector(".mjk-live-card");
    if(!stage||!frame||!card)return;
    card.style.transform="none";
    card.style.transformOrigin="top left";
    const naturalWidth=card.offsetWidth||330,naturalHeight=card.offsetHeight||510;
    const available=Math.max(180,stage.clientWidth-20),scale=Math.min(1,available/naturalWidth);
    card.style.transform="scale("+scale+")";
    frame.style.width=Math.round(naturalWidth*scale)+"px";
    frame.style.height=Math.round(naturalHeight*scale)+"px";
  }
  function renderStudentCardPreview(){
    const preview=$("[data-student-live-preview]");
    if(!preview||$("[data-student-modal]").hidden)return;
    const record=currentFormRecord();
    preview.innerHTML='<div class="mjk-student-preview-fit">'+buildLiveCardMarkup(record)+'</div>';
    const card=preview.querySelector("[data-studio-card]");
    if(card)applyStudioCardSettings(card,record);
    fitStudentPreviewCard();
  }
  function renderFormPhoto(){
    $("[data-form-photo-preview]").innerHTML=formPhoto?'<img src="'+escapeHtml(formPhoto)+'" alt="विद्यार्थी फोटो">':"फोटो";
    clearTimeout(studentPreviewTimer);
    studentPreviewTimer=setTimeout(renderStudentCardPreview,110);
    syncStudentOrientationControls();
  }
  function openStudentForm(record = null) {
    editingId = record ? record.id : null;
    syncFormSchoolIndicator();
    formPhoto = record?.photo || "";
    $("[data-student-modal]").hidden = false;
    $("#student-form-title").textContent = record ? "विद्यार्थी जानकारी एडिट करें" : "नया विद्यार्थी जोड़ें";
    const saveNextControl=form.querySelector("[data-save-next]");if(saveNextControl)saveNextControl.hidden=Boolean(record);
    form.elements.namedItem("name").value = record?.name || "";
    form.elements.namedItem("cls").value = record?.cls || "";
    form.elements.namedItem("roll").value = record?.roll || "";
    form.elements.namedItem("father").value = record?.father || "";
    form.elements.namedItem("mother").value = record?.mother || "";
    form.elements.namedItem("dob").value = record?.dob || "";
    form.elements.namedItem("phone").value = record?.phone || "";
    form.elements.namedItem("address").value = record?.address || "";
    $("[data-form-error]").textContent = "";
    renderFormPhoto();
    syncStudentOrientationControls();
    form.elements.namedItem("name").focus();
  }
  function closeStudentForm() {
    $("[data-student-modal]").hidden = true;
    form.reset();
    formPhoto = "";
    editingId = null;
    renderFormPhoto();
  }
  function readPhoto(file, callback) {
    if (!file) return;
    if (!file.type.startsWith("image/")) return showToast("कृपया JPG, PNG या WebP फोटो चुनें।");
    if (file.size > 5 * 1024 * 1024) return showToast("फोटो 5 MB से छोटी होनी चाहिए।");
    const reader = new FileReader();
    reader.onload = () => callback(String(reader.result || ""));
    reader.onerror = () => showToast("फोटो पढ़ी नहीं जा सकी। दोबारा कोशिश करें।");
    reader.readAsDataURL(file);
  }
  function suggestNextRoll(className){
    const nums=records.filter(item=>String(item.cls||"").trim().toLocaleLowerCase("hi")===String(className||"").trim().toLocaleLowerCase("hi"))
      .map(item=>String(item.roll||"").trim()).filter(value=>/^\d+$/.test(value));
    if(!nums.length)return "";
    const width=Math.max(...nums.map(value=>value.length));
    const next=Math.max(...nums.map(Number))+1;
    return String(next).padStart(width,"0");
  }
  async function handleFormSubmit(event) {
    event.preventDefault();
    const data=new FormData(form),name=String(data.get("name")||"").trim(),cls=String(data.get("cls")||"").trim(),roll=String(data.get("roll")||"").trim();
    if(!name||!cls){$("[data-form-error]").textContent="विद्यार्थी का नाम और कक्षा भरना जरूरी है।";return;}
    if(!backendConnected||!backendApi||!backendSchool)return showToast("अभी रिकॉर्ड सेव नहीं हुआ। इंटरनेट जाँचकर फिर कोशिश करें।");
    const targetSchoolId=backendSchoolId,targetSchool=backendSchool,targetSettings={...settings,wordColors:{...(settings.wordColors||{})}};
    const wasEditing=Boolean(editingId),saveNext=event.submitter?.hasAttribute("data-save-next")&&!wasEditing,submitButtons=[...form.querySelectorAll('button[type="submit"]')];
    const record={id:editingId||"",studentId:editingId||("STU-"+Date.now()),name,cls,roll,father:String(data.get("father")||"").trim(),mother:String(data.get("mother")||"").trim(),dob:String(data.get("dob")||""),phone:String(data.get("phone")||"").trim(),address:String(data.get("address")||"").trim(),photo:formPhoto};
    submitButtons.forEach(item=>item.disabled=true);
    try{
      record.photo=await compressImage(formPhoto,380000);
      if(backendSchoolId!==targetSchoolId)throw new Error("स्कूल बदल गया है। कृपया विद्यार्थी की जानकारी फिर से जाँचकर सेव करें।");
      if(wasEditing){await backendApi.updateStudent(targetSchoolId,editingId,record,targetSchool,targetSettings);records=records.map(item=>item.id===editingId?record:item);}
      else{record.id=await backendApi.createStudent(targetSchoolId,record,targetSchool,targetSettings);records.push(record);studioScopeIds=null;$("[data-search]").value="";classFilter.value="";$("[data-studio-search]").value="";$("[data-studio-class-filter]").value="";}
      previewStudentId=record.id;
      if(saveNext){
        const keepClass=record.cls,nextRoll=suggestNextRoll(keepClass);
        form.reset();formPhoto="";editingId=null;
        form.elements.namedItem("cls").value=keepClass;
        form.elements.namedItem("roll").value=nextRoll;
        renderFormPhoto();form.elements.namedItem("name").focus();
      }
      else closeStudentForm();
      currentPage=Math.max(1,Math.ceil(filteredRecords().length/pageSize));renderRecords();renderStudioCards();renderLiveCard();
      showToast(saveNext?"विद्यार्थी सेव हुआ। अब अगले विद्यार्थी की जानकारी भरें।":wasEditing?"विद्यार्थी की जानकारी अपडेट हो गई।":"विद्यार्थी की जानकारी सेव हो गई। अब उसका ID Card प्रिंट या शेयर कर सकते हैं।");
    }catch(error){console.error("ID Card student save failed",error);const message=idCardUserMessage(error,"save");$("[data-form-error]").textContent=message;showToast(message);}
    finally{submitButtons.forEach(item=>item.disabled=false);}
  }
  function openPhotoPicker(id, mode) {
    selectedPhotoTarget = id;
    const input = mode === "camera" ? $("[data-camera-input]") : $("[data-upload-input]");
    input.value = "";
    input.click();
  }
  function handlePhotoChange(event) {
    const file=event.target.files?.[0];if(!file)return;
    readPhoto(file,async dataUrl=>{
      const record=records.find(item=>item.id===selectedPhotoTarget);if(!record)return;
      try{const photo=await compressImage(dataUrl,380000),updated={...record,photo};
        if(!backendConnected)return showToast("अभी फोटो सेव नहीं हुई। इंटरनेट जाँचकर फिर कोशिश करें।");
        await backendApi.updateStudent(backendSchoolId,record.id,updated,backendSchool,settings);
        records=records.map(item=>item.id===record.id?updated:item);renderRecords();renderStudioCards();renderLiveCard();showToast("विद्यार्थी की फोटो सुरक्षित हो गई।");
      }catch(error){console.error("Student photo save failed",error);showToast(idCardUserMessage(error,"photo"));}
    });
  }
  async function renderStudentCardPdf(record, shareMode=false) {
    if(typeof window.html2canvas!=="function")throw new Error("PDF बनाने की सुविधा लोड नहीं हुई।");
    const portrait=settings.orientation==="portrait",width=portrait?54:85.6,height=portrait?85.6:54;
    const holder=document.createElement("div");
    holder.className="mjk-id-card";
    holder.style.cssText="position:fixed;left:-12000px;top:0;width:560px;min-height:900px;padding:0;background:#fff;z-index:-1";
    holder.innerHTML=buildLiveCardMarkup(record);document.body.appendChild(holder);
    try{
      const card=holder.querySelector("[data-studio-card]");
      if(!card)throw new Error("ID Card डिजाइन नहीं मिला।");
      applyStudioCardSettings(card,record);
      card.style.width=portrait?"330px":"540px";
      card.style.height=portrait?"523.56px":"340.65px";
      card.style.minHeight="0";
      card.style.boxSizing="border-box";
      if(document.fonts?.ready)await document.fonts.ready;
      const imgs=[...card.querySelectorAll("img")];
      await Promise.all(imgs.map(img=>img.complete?Promise.resolve():new Promise(resolve=>{img.onload=resolve;img.onerror=resolve;})));
      const canvas=await window.html2canvas(card,{scale:3,backgroundColor:"#ffffff",useCORS:true,allowTaint:false,logging:false});
      const jpeg=canvas.toDataURL("image/jpeg",0.96);
      const JsPDF=window.jspdf?.jsPDF||window.jsPDF;
      if(!JsPDF)throw new Error("PDF लाइब्रेरी लोड नहीं हुई। पेज Refresh करके फिर प्रयास करें।");
      const pdf=new JsPDF({orientation:portrait?"portrait":"landscape",unit:"mm",format:[width,height],compress:true});
      pdf.addImage(jpeg,"JPEG",0,0,width,height,undefined,"FAST");
      if(shareMode)return pdf.output("blob");
      pdf.save("ID-Card-"+String(record.roll||record.id).replace(/[^a-z0-9_-]/gi,"-")+".pdf");
      return true;
    }finally{holder.remove();}
  }
  async function downloadStudentPdf(id) {
    const record=records.find(item=>item.id===id);if(!record)return;
    try{await renderStudentCardPdf(record);showToast("विद्यार्थी का ID Card PDF डाउनलोड हो गया।");}
    catch(error){console.error("Student ID PDF failed",error);showToast(idCardUserMessage(error,"pdf"));}
  }
  function printOrDownloadStudent(id, mode) {
    const record=records.find(item=>item.id===id);if(!record)return;
    if(mode==="download")return downloadStudentPdf(id);
    studioScopeIds=[id];renderStudioCards();openTab("studio");printStudioCards([id]);
  }

  function handleClick(event) {
    const button = event.target.closest("button");
    if (!button || !root.contains(button)) return;
    // Route preference taps through one capture-phase handler for mobile reliability.
    if (button.dataset.idLang) {
      event.preventDefault();
      applyIdCardPreference("labelLanguage", button.dataset.idLang);
      return;
    }
    if (button.dataset.idOrientation) {
      event.preventDefault();
      applyIdCardPreference("orientation", button.dataset.idOrientation);
      return;
    }
    if (button.dataset.formOrientation) {
      event.preventDefault();
      applyIdCardPreference("orientation", button.dataset.formOrientation);
      return;
    }
    // A4/card-list controls are view switches, not print actions. Handle them
    // in the same delegated capture handler as the other mobile controls.
    if (button.dataset.studioView) {
      event.preventDefault();
      const nextView = button.dataset.studioView;
      if (!["cards", "a4"].includes(nextView)) return;
      studioView = nextView;
      studioScopeIds = null;
      try {
        renderStudioCards();
        recordIdCardDiagnostic("A4/card view switch completed", null, { view: nextView, recordCount: records.length, renderedCards: $("[data-studio-card]").length });
        saveIdCardUiState();
      } catch (error) {
        recordIdCardDiagnostic("A4/card view render failed", error, { requestedView: nextView, recordCount: records.length });
        showToast("यह पेज अभी नहीं खुल पाया। कृपया Refresh करके फिर कोशिश करें।");
      }
      return;
    }
    if (button.dataset.idTab) {
      if (button.dataset.idTab === "studio") { studioScopeIds = null; renderStudioCards(); }
      return openTab(button.dataset.idTab);
    }
    if (button.dataset.openTab) {
      if (button.dataset.openTab === "studio") {
        studioScopeIds = null;
        if (button.dataset.openView === "a4") studioView = "a4";
        try { renderStudioCards(); }
        catch (error) { recordIdCardDiagnostic("Open ID Card studio failed",error,{requestedView:studioView}); showToast("ID Card स्टूडियो अभी नहीं खुला। पेज Refresh करके फिर कोशिश करें।"); }
      }
      return openTab(button.dataset.openTab);
    }
    const action = button.dataset.action, id = button.dataset.id;
    if (button.dataset.settingsKey) {
      const key = button.dataset.settingsKey, value = button.dataset.settingsValue;
      settings[key] = value;
      if (key === "wordTheme") applyWordTheme(value);
      if (key === "frameTheme") {
        const frameColors = {royal:"#203f86",maroon:"#8b1f2d",emerald:"#08765b",slate:"#334155",teal:"#006b68"};
        settings.primaryColor = frameColors[value] || frameColors.royal;
      }
      renderLiveCard(); renderStudioCards(); queueSettingsSave(); return;
    }
    if (button.dataset.fontStep || button.dataset.fontPreset) {
      const [field, amount] = (button.dataset.fontStep || button.dataset.fontPreset).split(":");
      const key = field === "school" ? "schoolFont" : "detailsFont";
      settings[key] = button.dataset.fontPreset ? Number(amount) : Math.max(70, Math.min(140, settings[key] + Number(amount))); queueSettingsSave();
      renderLiveCard(); renderStudioCards(); queueSettingsSave(); return;
    }
    if (action === "back-to-records") { openTab("records"); return; }
    if (action === "exit-to-dashboard") { window.dispatchEvent(new CustomEvent("mjk:id-card:exit")); return; }
    if (action === "toggle-menu") { root.classList.toggle("is-menu-open"); return; }
    if (action === "close-menu") { root.classList.remove("is-menu-open"); return; }
    if (action === "add-student") openStudentForm();
    else if (action === "edit-student") {
      const record = records.find(item => item.id === id);
      if (record) openStudentForm(record);
    } else if (action === "delete-student") {
      const record = records.find(item => item.id === id);
      if(record&&window.confirm(record.name+" का ID Card रिकॉर्ड हटाएँ?")){
        if(!backendConnected)return showToast("अभी रिकॉर्ड नहीं हटाया गया। इंटरनेट जाँचकर फिर कोशिश करें।");
        button.disabled=true;
        backendApi.softDeleteStudent(id,backendSchoolId).then(()=>{if(Array.isArray(studioScopeIds))studioScopeIds=studioScopeIds.filter(itemId=>itemId!==id);showToast("विद्यार्थी रिकॉर्ड हटाया गया। इतिहास सुरक्षित रखा गया।");}).catch(error=>{console.error("Student delete failed",error);showToast(idCardUserMessage(error,"delete"));}).finally(()=>{button.disabled=false;});
      }
    } else if (action === "camera-photo") openPhotoPicker(id, "camera");
    else if (action === "upload-photo") openPhotoPicker(id, "upload");
    else if (action === "close-modal") closeStudentForm();
    else if (action === "remove-form-photo") {
      formPhoto = ""; renderFormPhoto(); $("[data-form-photo]").value = "";
    } else if (action === "print-student") printOrDownloadStudent(id, "print");
    else if (action === "download-student") printOrDownloadStudent(id, "download");
    else if (action === "share-student") shareStudentCard(id);
    else if (action === "selected-preview") {
      const ids = selectedIds(); if (!ids.length) return showToast("पहले विद्यार्थी चुनें।");
      studioScopeIds = ids; renderStudioCards(); openTab("studio");
    } else if (action === "studio-preview") { previewStudentId=id; renderLiveCard(); openTab("settings"); }
    else if (action === "studio-print") { studioScopeIds=[id]; renderStudioCards(); openTab("studio"); printStudioCards([id]); }
    else if (action === "studio-pdf") downloadStudentPdf(id);
    else if (action === "studio-print-all") {
      studioScopeIds=null;
      try {
        renderStudioCards();
        recordIdCardDiagnostic("A4 print requested", null, { backendConnected, recordCount: records.length, popupAvailable: true });
        if (!records.length) recordIdCardDiagnostic("A4 print blocked: no student records", new Error("चुने हुए स्कूल में कोई विद्यार्थी रिकॉर्ड उपलब्ध नहीं है।"), { backendConnected, schoolId: backendSchoolId });
        printStudioCards();
      } catch (error) {
        recordIdCardDiagnostic("A4 print action failed", error, { backendConnected, recordCount: records.length, schoolId: backendSchoolId });
        showToast(idCardUserMessage(error,"print"));
      }
    }
    else if (action === "clear-selection") {
      $$("[data-select-record]").forEach(input => { input.checked = false; });
      $("[data-select-all]").checked = false; updateSelectionBar();
    } else if (action === "go-home") { if (typeof window.mjkNavigateToPage === "function") window.mjkNavigateToPage("dashboard"); else { const dashboardButton = document.querySelector('#appShell [data-page="dashboard"]'); if (dashboardButton) dashboardButton.click(); else window.location.assign("./"); } }
    else if (action === "reset-settings") resetSettings(false);
    else if (action === "reset-fonts") resetSettings(true);
    else if (action === "clear-logo") { settings.logoImage = ""; renderLiveCard(); renderStudioCards(); queueSettingsSave(); }
    else if (action === "clear-sign") { settings.signImage = ""; renderLiveCard(); renderStudioCards(); queueSettingsSave(); }
    else if (action === "clear-stamp") { settings.stampImage = ""; renderLiveCard(); renderStudioCards(); queueSettingsSave(); }
    else if (action === "add-school") { const name=window.prompt("नए स्कूल का पूरा नाम लिखें");if(!name||!name.trim())return;const address=window.prompt("स्कूल का पता (वैकल्पिक)","")||"";const phone=window.prompt("स्कूल संपर्क नंबर (वैकल्पिक)","")||"";if(!window.confirm("नया स्कूल जोड़ें? इसके विद्यार्थी और कार्ड अलग रिकॉर्ड में रहेंगे।"))return;button.disabled=true;backendApi.createSchool(name.trim(),address.trim(),phone.trim()).then(school=>{availableSchools.push(school);const sel=$("[data-school-select]");sel.innerHTML='<option value="">स्कूल चुनें</option>'+availableSchools.map(item=>'<option value="'+escapeHtml(item.id)+'">'+escapeHtml(item.name||item.id)+'</option>').join("");sel.hidden=false;connectSchool(school);showToast("नया स्कूल जोड़ दिया गया। अब इसकी Logo, मोहर, Sign और जानकारी अलग सेव होगी।");}).catch(error=>{console.error("School create failed",error);showToast(idCardUserMessage(error,"school"));}).finally(()=>{button.disabled=false;}); }
    else if (action === "refresh-history") loadHistory();
    else if (action === "restore-student") {
      if(!backendConnected)return showToast("अभी रिकॉर्ड वापस नहीं आया। इंटरनेट जाँचकर फिर कोशिश करें।");
      if(window.confirm("इस विद्यार्थी का हटाया गया ID Card वापस सक्रिय करें?")){
        button.disabled=true;
        backendApi.restoreStudent(id,backendSchoolId).then(()=>{showToast("ID Card रिकॉर्ड वापस सक्रिय हो गया।");loadHistory();}).catch(error=>{console.error("ID Card restore failed",error);showToast(idCardUserMessage(error,"restore"));}).finally(()=>{button.disabled=false;});
      }
    }
    else if (action === "scan-recovery") scanRecovery();
    else if (action === "export-recovery") exportRecoveryScan();
    else if (action === "export-csv") exportStudentCsv();
    else if (action === "export-json") exportStudentJson();
    else if (action === "copy-diagnostics") copyIdCardDiagnostics();
    else if (action === "download-diagnostics") {
      const report={reportType:"Maurya Jan Seva Kendra · ID Card Diagnostics",createdAt:new Date().toISOString(),
        liveState:{backendBridgeAvailable:!!window.mjkIdCardBackend,backendApiAvailable:!!backendApi,backendConnected,
          selectedSchoolAvailable:!!backendSchoolId,availableSchoolCount:availableSchools.length,studentRecordCount:records.length},
        entries:idCardDiagnostics};
      downloadTextFile("MJK-ID-Card-Diagnostics-"+new Date().toISOString().slice(0,10)+".json",JSON.stringify(report,null,2),"application/json");
    }
    else if (action === "test-diagnostics-connection") {
      void runIdCardConnectionTest();
    }
    else if (action === "refresh-diagnostics") {
      recordIdCardDiagnostic("Manual live diagnostics refresh",null,{backendBridgeAvailable:!!window.mjkIdCardBackend,
        backendApiAvailable:!!backendApi,backendConnected,schoolSelected:!!backendSchoolId,
        availableSchoolCount:availableSchools.length,studentRecordCount:records.length});
      renderIdCardDiagnostics();
      ["bridge","api","connected","school","schools","students","errors","events"].forEach(key=>{
        const el=$("[data-diag-"+key+"]");if(!el)return;
        const vals={bridge:!!window.mjkIdCardBackend?"Available":"Not available",api:!!backendApi?"Available":"Not available",
          connected:backendConnected?"Yes":"No",school:backendSchool?.name||"कोई स्कूल चयनित नहीं",
          schools:availableSchools.length,students:records.length,
          errors:idCardDiagnostics.filter(x=>x.level==="error"||x.level==="warning").length,events:idCardDiagnostics.length};
        el.textContent=String(vals[key]);
      });
    }
    else if (action === "clear-diagnostics") {
      if(window.confirm("सभी Diagnostic रिकॉर्ड साफ करें? इससे विद्यार्थी या स्कूल डेटा पर कोई असर नहीं होगा.")){
        idCardDiagnostics=[];try{localStorage.removeItem(ID_CARD_DIAGNOSTICS_KEY)}catch(_){}
        recordIdCardDiagnostic("Diagnostic history cleared by user");
        renderIdCardDiagnostics();showToast("Diagnostic रिकॉर्ड साफ कर दिए गए।");
      }
    }
  }

  const schoolSelector=$("[data-school-select]");
  if(schoolSelector)schoolSelector.addEventListener("change",()=>{
    const school=availableSchools.find(item=>item.id===schoolSelector.value);
    if(school){try{localStorage.setItem("mjk-id-card-selected-school-v1",school.id);}catch(_){}connectSchool(school);}
  });

  const idCardLiveClickListener = event => {
    const target=event.target.closest("button,[data-id-tab]");
    if(!target||!root.contains(target))return;
    const action=target.dataset.action||target.dataset.idTab||target.dataset.openTab||target.dataset.studioView||target.dataset.idLang||"control";
    if(["copy-diagnostics","refresh-diagnostics","clear-diagnostics"].includes(action))return;
    recordIdCardDiagnostic("UI action clicked: "+action,null,{action,activeTab:root.querySelector("[data-id-tab].is-active")?.dataset.idTab||"records"});
  };
  root.addEventListener("click", idCardLiveClickListener, true);
  root.addEventListener("click", handleClick, true);
  $(".mjk-id-card__drawer-backdrop").addEventListener("click", () => root.classList.remove("is-menu-open"));
  $("[data-student-modal] .mjk-id-card__modal-backdrop").addEventListener("click", closeStudentForm);
  form.addEventListener("submit", handleFormSubmit);
  form.addEventListener("input", event => { if(event.target.matches("input,textarea,select")) renderFormPhoto(); });
  form.addEventListener("change", event => { if(event.target.matches("input,textarea,select")) renderFormPhoto(); });
  const studentPreviewStage=$(".mjk-student-preview-stage");
  if(studentPreviewStage&&typeof ResizeObserver==="function"){
    studentPreviewObserver=new ResizeObserver(()=>fitStudentPreviewCard());
    studentPreviewObserver.observe(studentPreviewStage);
  }else window.addEventListener("resize",fitStudentPreviewCard,{passive:true});
  if(document.fonts?.ready)document.fonts.ready.then(()=>fitStudentPreviewCard()).catch(()=>{});
  $("[data-search]").addEventListener("input", () => { currentPage = 1; renderRecords(); saveIdCardUiState(); });
  classFilter.addEventListener("change", () => { currentPage = 1; renderRecords(); saveIdCardUiState(); });
  $("[data-sort]").addEventListener("change", () => { renderRecords(); saveIdCardUiState(); });
  $("[data-studio-search]").addEventListener("input", renderStudioCards);
  $("[data-studio-class-filter]").addEventListener("change", renderStudioCards);
  $("[data-studio-sort]").addEventListener("change", renderStudioCards);
  $("[data-studio-code-mode]").addEventListener("change", event => { settings.qrMode = event.target.value; renderLiveCard(); renderStudioCards(); queueSettingsSave(); });
  $("[data-code-mode]").addEventListener("change", event => { settings.qrMode = event.target.value; const control=$("[data-studio-code-mode]"); if(control)control.value=settings.qrMode; renderLiveCard(); renderStudioCards(); queueSettingsSave(); });
  $$("[data-studio-view]").forEach(button => button.addEventListener("click", event => {
    event.preventDefault();
    const nextView=button.dataset.studioView;
    if(!["cards","a4"].includes(nextView))return;
    studioView=nextView;
    renderStudioCards();
  }));
  $("[data-page-prev]").addEventListener("click", () => { currentPage = Math.max(1, currentPage - 1); renderRecords(); saveIdCardUiState(); });
  $("[data-page-next]").addEventListener("click", () => { currentPage += 1; renderRecords(); saveIdCardUiState(); });
  $("[data-select-all]").addEventListener("change", event => {
    $$("[data-select-record]").forEach(input => { input.checked = event.target.checked; });
    updateSelectionBar();
  });
  const delegatedInputHandler = event => {
    if (!root.contains(event.target)) return;
    const field = event.target.dataset.schoolField;
    if (field) { settings[field] = event.target.value; renderLiveCard(); renderStudioCards(); queueSettingsSave(); }
  };
  window.addEventListener("input", delegatedInputHandler, true);
  const delegatedChangeHandler = event => {
    if (!root.contains(event.target)) return;
    if (event.target.matches("[data-settings-file]")) loadSettingsAsset(event.target.dataset.settingsFile, event.target.files?.[0]);
    const field = event.target.dataset.schoolField;
    if (field) { settings[field] = event.target.value; renderLiveCard(); queueSettingsSave(); }
    const colorField = event.target.dataset.colorField;
    if (colorField) { settings[colorField] = event.target.value; renderLiveCard(); renderStudioCards(); queueSettingsSave(); }
    const toggle = event.target.dataset.settingsToggle;
    if (toggle) { settings[toggle] = event.target.checked; renderLiveCard(); renderStudioCards(); queueSettingsSave(); }
    if (event.target.matches("[data-preview-student]")) { previewStudentId = event.target.value; renderLiveCard(); }
    if (event.target.matches("[data-select-record]")) updateSelectionBar();
    if (event.target.matches("[data-camera-input], [data-upload-input]")) handlePhotoChange(event);
    if (event.target.matches("[data-form-photo], [data-form-camera]")) {
      readPhoto(event.target.files?.[0], dataUrl => { formPhoto = dataUrl; renderFormPhoto(); });
    }
  };
  window.addEventListener("change", delegatedChangeHandler, true);
  function syncIdCardPreferenceControls() {
    $$("[data-id-orientation]").forEach(item => {
      const active = item.dataset.idOrientation === settings.orientation;
      item.classList.toggle("is-selected", active);
      item.classList.toggle("mjk-studio-btn--selected", active && item.classList.contains("mjk-studio-btn"));
      item.classList.toggle("mjk-id-card__preference-active", active);
      item.setAttribute("aria-pressed", String(active));
    });
    syncStudentOrientationControls();
    $$("[data-id-lang]").forEach(item => {
      const active = item.dataset.idLang === settings.labelLanguage;
      item.classList.toggle("is-selected", active);
      item.classList.toggle("mjk-id-card__preference-active", active);
      item.setAttribute("aria-pressed", String(active));
    });
    $$('[data-settings-key="orientation"]').forEach(item => item.classList.toggle("is-selected", item.dataset.settingsValue === settings.orientation));
    $$('[data-settings-key="labelLanguage"]').forEach(item => item.classList.toggle("is-selected", item.dataset.settingsValue === settings.labelLanguage));
  }
  function applyIdCardPreference(key, value) {
    if (key === "orientation" && !["portrait", "landscape"].includes(value)) return;
    if (key === "labelLanguage" && !["hi", "en"].includes(value)) return;
    settings[key] = value;
    root.dataset.idCardOrientation = settings.orientation;
    root.dataset.idCardLanguage = settings.labelLanguage;
    syncIdCardPreferenceControls();
    // Keep the student form preview immediate, but do not rebuild hundreds of
    // gallery cards when the Studio tab is hidden.
    renderLiveCard();
    renderFormPhoto();
    if ($('[data-id-page="studio"]')?.classList.contains("is-active")) renderStudioCards();
    queueSettingsSave();
  }
  function syncStudentOrientationControls(){
    $$("[data-form-orientation]").forEach(button=>{
      const active=button.dataset.formOrientation===settings.orientation;
      button.classList.toggle("is-selected",active);
      button.setAttribute("aria-pressed",String(active));
    });
  }
  syncIdCardPreferenceControls();
  syncStudentOrientationControls();

  async function upsertExternalStudent(input) {
    if(!input||typeof input!=="object"||!backendConnected)return false;
    const externalId=String(input.id||("external-"+Date.now())).trim().slice(0,40),name=String(input.name||"").trim().slice(0,90),cls=String(input.cls||input.className||"").trim().slice(0,20),roll=String(input.roll||input.rollNumber||"").trim().slice(0,20);
    if(!name||!cls||!roll)return false;
    let photo=typeof input.photo==="string"?input.photo:"";
    if(photo.startsWith("data:")&&!/^data:image\/(png|jpeg|webp);base64,/i.test(photo))return false;
    try{
      photo=await compressImage(photo,380000);
      const found=records.find(x=>x.id===externalId||x.studentId===externalId),next={id:found?.id||"",studentId:externalId,name,cls,roll,father:String(input.father||input.fatherName||"").trim().slice(0,100),dob:String(input.dob||input.dateOfBirth||"").trim().slice(0,20),phone:String(input.phone||input.mobile||"").trim().slice(0,15),address:String(input.address||"").trim().slice(0,180),photo};
      if(found){await backendApi.updateStudent(backendSchoolId,found.id,next,backendSchool,settings);next.id=found.id;records=records.map(x=>x.id===found.id?next:x);}
      else{next.id=await backendApi.createStudent(backendSchoolId,next,backendSchool,settings);records.push(next);}
      studioScopeIds=null;$("[data-search]").value="";classFilter.value="";$("[data-studio-search]").value="";$("[data-studio-class-filter]").value="";
      renderRecords();renderLiveCard();renderStudioCards();return next.id;
    }catch(error){console.error("External student sync failed",error);showToast(idCardUserMessage(error,"save"));return false;}
  }
  const externalStudentHandler = event => {
    upsertExternalStudent(event.detail).then(savedId=>{if(savedId)showToast("विद्यार्थी की जानकारी सेव होकर ID Card Studio में जुड़ गई।");});
  };
  window.addEventListener("mjk:id-card:upsert", externalStudentHandler);
  window.mjkIdCardStudio = {
    upsertStudent: upsertExternalStudent,
    refresh() { renderRecords(); renderLiveCard(); renderStudioCards(); },
    openStudio() { studioScopeIds = null; renderStudioCards(); openTab("studio"); }
  };

  const idCardErrorListener = event => {
    if (event.filename && event.filename.includes("/id-card/")) recordIdCardDiagnostic("Uncaught ID Card JavaScript error", event.error || new Error(event.message), { filename: event.filename.split("?")[0], line: event.lineno, column: event.colno });
  };
  window.addEventListener("error", idCardErrorListener);
  window.addEventListener("unhandledrejection", event => {
    const reason = event.reason;
    const stack = String(reason?.stack || "");
    if (!stack.includes("/id-card/") && !stack.includes("mjkIdCardBackend")) return;
    recordIdCardDiagnostic("Unhandled ID Card promise rejection", reason instanceof Error ? reason : new Error(String(reason || "Unknown rejection")));
  });
  renderRecords();
  renderLiveCard();
  recordIdCardDiagnostic("ID Card module initialized",null,{moduleInitialized:true,backendBridgeAvailable:!!window.mjkIdCardBackend});
  renderIdCardDiagnostics();
  renderStudioCards();
  openTab(labels[restoredUiState.activeTab] ? restoredUiState.activeTab : "records", { scroll: false });
  if (root.querySelector("[data-id-tab].is-active")?.dataset.idTab !== "records" && !internalBackArmed) {
    window.history.pushState({ ...(window.history.state || {}), mjkIdCardInternal: true }, "", window.location.href);
    internalBackArmed = true;
  }
  // Start the authenticated Firestore bridge after the module controls are mounted.
  // idCardWaitForActor() safely waits for Firebase Auth restoration when needed.
  void initializeBackend();
  return {
    root, openTab,
    destroy() {
      clearTimeout(toastTimer); clearTimeout(settingsSaveTimer); clearTimeout(studentPreviewTimer); if(stopStudentListener)stopStudentListener(); if(studentPreviewObserver)studentPreviewObserver.disconnect(); window.removeEventListener("resize",fitStudentPreviewCard);
      root.removeEventListener("click", handleClick, true);
      root.removeEventListener("click", idCardLiveClickListener, true);
      window.removeEventListener("error", idCardErrorListener);
      window.removeEventListener("input", delegatedInputHandler, true);
      window.removeEventListener("change", delegatedChangeHandler, true);
      window.removeEventListener("mjk:id-card:upsert", externalStudentHandler);
      if (window.mjkIdCardStudio) delete window.mjkIdCardStudio;
      root.replaceChildren();
      delete root.dataset.initialized;
    }
  };
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", () => initIdCardModule(), { once: true });
} else {
  initIdCardModule();
}
