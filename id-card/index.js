/**
 * Vidyarthi ID Studio — new, isolated frontend.
 * Student Records phase: in-memory preview only; no backend writes.
 * No legacy ID Card code, Firebase, Firestore, API calls, or persistent writes.
 */
const ROOT_ID = "mjkIdCardWorkspaceMount";

const PREVIEW_RECORDS = [
  { id: "201", roll: "201", name: "रोहन वर्मा", cls: "9-B", father: "श्री सुरेश कुमार वर्मा", dob: "2013-01-19", phone: "9414078921", address: "मानसरोवर कॉलोनी", photo: "" },
  { id: "202", roll: "202", name: "काव्या पटेल", cls: "9-B", father: "श्री महेंद्र पटेल", dob: "2013-11-04", phone: "9928134509", address: "मालवीय नगर, सेक्टर 7", photo: "" },
  { id: "101", roll: "101", name: "आरव मौर्य", cls: "10-A", father: "श्री राजकुमार मौर्य", dob: "2012-05-14", phone: "9876543210", address: "शास्त्री नगर, सेक्टर 4", photo: "" },
  { id: "102", roll: "102", name: "अन्या शर्मा", cls: "10-A", father: "श्री दिनेश चंद्र शर्मा", dob: "2012-08-22", phone: "9829045612", address: "वैशाली नगर, ब्लॉक सी", photo: "" },
  { id: "301", roll: "301", name: "विवेक सिंह राठौड़", cls: "12-A", father: "श्री गजेन्द्र सिंह राठौड़", dob: "2010-03-28", phone: "9785264108", address: "राजापार्क, गली नं. 3", photo: "" },
  { id: "302", roll: "302", name: "प्रिया गुप्ता", cls: "12-A", father: "श्री आलोक गुप्ता", dob: "2010-07-11", phone: "9660412890", address: "बापू नगर, मेन रोड", photo: "" }
];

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
  let records = PREVIEW_RECORDS.map(record => ({ ...record }));
  const ID_UI_STATE_KEY = "mjk-id-card-ui-state-v1";
  let restoredUiState = {};
  try { restoredUiState = JSON.parse(sessionStorage.getItem(ID_UI_STATE_KEY) || "{}") || {}; } catch (_) {}
  let currentPage = Number.isInteger(restoredUiState.currentPage) && restoredUiState.currentPage > 0 ? restoredUiState.currentPage : 1;
  let editingId = null, formPhoto = "", selectedPhotoTarget = null, toastTimer = null;
  let currentOrientation = restoredUiState.orientation === "landscape" ? "landscape" : "portrait";
  let restorePending = true;
  let uiRestoreComplete = false;
  const pageSize = 10;

  let currentLanguage = restoredUiState.language === "en" ? "en" : "hi";
  const englishText = {
    "कार्य मेनू":"WORK MENU","विद्यार्थी रिकॉर्ड":"Student Records","ID Card व A4 (10 कार्ड) प्रिंट":"ID Card & A4 (10 Cards) Print",
    "स्कूल कार्ड इतिहास":"School Card History","Excel एक्सपोर्ट व बैकअप":"Excel Export & Backup","डिज़ाइन, Logo व Sign":"Design, Logo & Signature",
    "सुरक्षित":"SECURE","इस मॉड्यूल में मुख्य वेबसाइट का Admin / Staff प्रवेश ही उपयोग होगा।":"This module uses the Admin / Staff access from the main website.",
    "मुख्य वेबसाइट लॉगिन":"Main Website Login","भाषा चुनें (Language)":"LANGUAGE","कार्ड ओरिएंटेशन (Orientation)":"CARD ORIENTATION",
    "कुल विद्यार्थी:":"Total students:","कुल कक्षाएँ:":"Total classes:","फोटो उपलब्ध:":"Photos available:",
    "विद्यार्थी रिकॉर्ड व प्रबंधन":"Student Records & Management","ID Card स्टूडियो व A4 प्रिंट":"ID Card Studio & A4 Print",
    "अलग-अलग स्कूल का ID Card इतिहास":"School ID Card History","Excel एक्सपोर्ट व बैकअप":"Excel Export & Backup",
    "ID Card डिज़ाइन, स्कूल Logo व Principal Sign":"ID Card Design, School Logo & Principal Signature",
    "कक्षा और रोल नंबर के अनुसार रिकॉर्ड खोजें, जोड़ें और प्रिंट करें।":"Search, add and print records by class and roll number.",
    "नया विद्यार्थी":"Add Student","ID Card डिज़ाइन अपलोड":"Upload ID Card Design","Logo व Principal Sign":"Logo & Principal Signature",
    "A4 पेज (10 कार्ड) शीट":"A4 Sheet (10 Cards)","सभी A4 प्रिंट":"Print All A4",
    "Preview Mode: यहाँ किए बदलाव केवल इस पेज की मेमोरी में रहेंगे; डेटाबेस में सेव नहीं होंगे.":"Preview Mode: Changes remain in this page memory only and are not saved to the database.",
    "Preview Mode: यहाँ किए बदलाव केवल इस पेज की मेमोरी में रहेंगे; डेटाबेस में सेव नहीं होंगे।":"Preview Mode: Changes remain in this page memory only and are not saved to the database.",
    "नाम, रोल नंबर, पिता का नाम, मोबाइल या पता से विद्यार्थी खोजें...":"Search by student name, roll number, father's name, mobile or address...",
    "सभी कक्षाएँ (6)":"All Classes (6)","कक्षा व रोल नं. अनुसार":"By Class & Roll No.","रोल नंबर — छोटे से बड़े":"Roll Number — Low to High",
    "रोल नंबर — बड़े से छोटे":"Roll Number — High to Low","नाम — A से Z":"Name — A to Z",
    "QR + Barcode दोनों":"Both QR + Barcode","केवल QR Code":"QR Code Only","केवल Barcode":"Barcode Only","कोई नहीं":"None",
    "फोटो":"Photo","रोल नं.":"Roll No.","विद्यार्थी का नाम":"Student Name","कक्षा":"Class","पिता का नाम":"Father's Name",
    "जन्मतिथि":"Date of Birth","मोबाइल नं.":"Mobile No.","विद्यार्थी का पता":"Student Address","कार्रवाई (Print / PDF / Edit)":"Actions (Print / PDF / Edit)",
    "कोई विद्यार्थी नहीं मिला":"No students found","खोज या कक्षा फ़िल्टर बदलकर दोबारा देखें।":"Try changing the search or class filter.",
    "पिछला":"Previous","अगला":"Next","चुने हुए कार्ड देखें":"View Selected Cards","चयन हटाएँ":"Clear Selection",
    "कुल 6 विद्यार्थी":"Total 6 students","कुल ":"Total ","विद्यार्थी चुने गए":"students selected",
    "ID Card स्टूडियो व A4 प्रिंट":"ID Card Studio & A4 Print","Portrait":"Portrait","Landscape":"Landscape",
    "Preview Mode:":"Preview Mode:","अगले चरण में कार्ड डिज़ाइन, लाइव प्रीव्यू और A4 प्रिंटिंग बनेगी।":"Card design, live preview and A4 printing will be added in the next phase.",
    "यह स्क्रीन अलग चरण में बनेगी।":"This screen will be available in a later phase.",
    "रिकॉर्ड एक्सपोर्ट और बैकअप प्रबंधन।":"Export records and manage backups.",
    "स्कूल की पहचान, कार्ड टेम्पलेट और प्रिंट सेटिंग।":"School identity, card templates and print settings.",
    "नया विद्यार्थी जोड़ें":"Add New Student","विद्यार्थी की जानकारी भरें। अभी यह केवल Preview Mode में रहेगी।":"Enter student details. This will remain in Preview Mode for now.",
    "विद्यार्थी जानकारी एडिट करें":"Edit Student Details","विद्यार्थी का नाम *":"Student Name *","कक्षा *":"Class *","रोल नंबर *":"Roll Number *",
    "पूरा नाम":"Full name","जैसे 9-B":"e.g. 9-B","पिता का पूरा नाम":"Father's full name","मोबाइल नंबर":"Mobile number",
    "विद्यार्थी की फोटो":"Student Photo","JPG / PNG, अधिकतम 5 MB।":"JPG / PNG, maximum 5 MB.","फोटो चुनें":"Choose Photo","फोटो हटाएँ":"Remove Photo",
    "रद्द करें":"Cancel","विद्यार्थी सेव करें":"Save Student","विद्यार्थी का नाम, कक्षा और रोल नंबर भरना जरूरी है।":"Student name, class and roll number are required.",
    "कृपया JPG या PNG फोटो चुनें।":"Please choose a JPG or PNG photo.","फोटो 5 MB से छोटी होनी चाहिए।":"Photo must be smaller than 5 MB.",
    "फोटो पढ़ी नहीं जा सकी। दोबारा कोशिश करें।":"Could not read the photo. Please try again.",
    "विद्यार्थी की जानकारी अपडेट हुई (Preview)।":"Student details updated (Preview).","विद्यार्थी जोड़ा गया (Preview)।":"Student added (Preview).",
    "विद्यार्थी की फोटो जोड़ी गई (Preview)।":"Student photo added (Preview).","Preview रिकॉर्ड हटाया गया। डेटाबेस से कुछ नहीं हटाया गया।":"Preview record removed. Nothing was deleted from the database.",
    "मुख्य वेबसाइट का Admin / Staff लॉगिन उपयोग होगा।":"The main website Admin / Staff login will be used.",
    "विद्यार्थी चुना गया; प्रिंट स्टूडियो अगला चरण है।":"Student selected; the print studio is coming in the next phase.",
    "PDF डाउनलोड सुविधा अगले स्टूडियो चरण में बनेगी।":"PDF download will be added in the next studio phase.",
    "कैमरा से फोटो लें":"Take photo with camera","फोटो अपलोड करें":"Upload photo","फोटो बदलें":"Change photo","एडिट करें":"Edit","डिलीट करें":"Delete",
    "ID Card प्रिंट":"Print ID Card","PDF डाउनलोड":"Download PDF","बंद करें":"Close","मेनू बंद करें":"Close menu","ID Card menu खोलें":"Open ID Card menu",
    "Preview Mode":"Preview Mode","कुल विद्यार्थी":"Total Students"
  };
  const originalTextNodes = new WeakMap();
  const attributeTranslations = {
    "नाम, रोल नंबर, पिता का नाम, मोबाइल या पता से विद्यार्थी खोजें...":"Search by student name, roll number, father's name, mobile or address...",
    "कक्षा फ़िल्टर":"Class filter","क्रम चुनें":"Sort records","QR और Barcode विकल्प":"QR and Barcode options",
    "सभी विद्यार्थी चुनें":"Select all students","नया विद्यार्थी जोड़ें":"Add new student","बंद करें":"Close",
    "मेनू बंद करें":"Close menu","ID Card menu खोलें":"Open ID Card menu"
  };
  function applyLanguage(language = currentLanguage) {
    currentLanguage = language === "en" ? "en" : "hi";
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      if (!originalTextNodes.has(node)) originalTextNodes.set(node, node.nodeValue);
      const original = originalTextNodes.get(node);
      const trimmed = original.trim();
      if (!trimmed) continue;
      const translated = currentLanguage === "en" ? (englishText[trimmed] || trimmed) : trimmed;
      const leading = original.match(/^\s*/)?.[0] || "";
      const trailing = original.match(/\\s*$/)?.[0] || "";
      node.nodeValue = leading + translated + trailing;
    }
    root.querySelectorAll("[placeholder], [aria-label], [title]").forEach(element => {
      ["placeholder", "aria-label", "title"].forEach(attribute => {
        if (!element.hasAttribute(attribute)) return;
        const original = element.dataset["original" + attribute.replace(/(^|-)([a-z])/g, (_,a,b) => b.toUpperCase())] ?? element.getAttribute(attribute);
        const key = "original" + attribute;
        if (!element.dataset[key]) element.dataset[key] = original;
        const source = element.dataset[key];
        element.setAttribute(attribute, currentLanguage === "en" ? (attributeTranslations[source] || source) : source);
      });
    });
    $( "[data-id-lang]" ).forEach(button => button.classList.toggle("is-selected", button.dataset.idLang === currentLanguage));
    root.setAttribute("lang", currentLanguage);
  }

  root.innerHTML = `
    <div class="mjk-id-card__app">
      <header class="mjk-id-card__topbar">
        <button type="button" class="mjk-id-card__menu-toggle" data-action="toggle-menu" aria-label="ID Card menu खोलें">☰</button>
        <div class="mjk-id-card__brand"><span class="mjk-id-card__brand-mark">ID</span><div><strong>Vidyarthi ID Studio</strong><small>Student ID Card Management</small></div></div>
        <div class="mjk-id-card__top-actions"><span class="mjk-id-card__school-label">आदर्श विद्या मंदिर सीनियर सेकेंडरी स्कूल</span><button type="button" class="mjk-id-card__quiet" data-id-lang="hi">हिंदी</button><button type="button" class="mjk-id-card__quiet" data-id-lang="en">English</button><button type="button" class="mjk-id-card__top-plus" data-action="add-student" aria-label="नया विद्यार्थी जोड़ें">＋</button><button type="button" class="mjk-id-card__top-pdf" data-open-tab="studio">⇩ सभी PDF (<span data-count-pdf>6</span>)</button><button type="button" class="mjk-id-card__login" data-action="module-login">↪ Login</button></div>
      </header>
      <div class="mjk-id-card__layout">
        <div class="mjk-id-card__drawer-backdrop" data-action="close-menu" aria-hidden="true"></div>
        <aside class="mjk-id-card__sidebar" aria-label="ID Card menu">
          <div class="mjk-id-card__drawer-head"><div><strong>Vidyarthi ID Studio</strong><small>Student ID Card Management</small></div><button type="button" data-action="close-menu" aria-label="मेनू बंद करें">×</button></div>
          <div class="mjk-id-card__side-heading"><span>कार्य मेनू</span><span class="mjk-id-card__live-dot"></span></div>
          <nav class="mjk-id-card__nav">
            <button type="button" class="mjk-id-card__nav-btn is-active" data-id-tab="records"><span>♙</span><span>विद्यार्थी रिकॉर्ड</span><b data-count-records>6</b></button>
            <button type="button" class="mjk-id-card__nav-btn" data-id-tab="studio"><span>▣</span><span>ID Card व A4 (10 कार्ड) प्रिंट</span></button>
            <button type="button" class="mjk-id-card__nav-btn" data-id-tab="history"><span>◷</span><span>स्कूल कार्ड इतिहास</span><b>0</b></button>
            <button type="button" class="mjk-id-card__nav-btn" data-id-tab="backup"><span>▤</span><span>Excel एक्सपोर्ट व बैकअप</span></button>
            <button type="button" class="mjk-id-card__nav-btn" data-id-tab="settings"><span>⚙</span><span>डिज़ाइन, Logo व Sign</span></button>
          </nav>
          <section class="mjk-id-card__admin-card"><div class="mjk-id-card__admin-title"><span>♢ Admin / School</span><span class="mjk-id-card__lock">🔒 सुरक्षित</span></div><p>इस मॉड्यूल में मुख्य वेबसाइट का Admin / Staff प्रवेश ही उपयोग होगा।</p><button type="button" class="mjk-id-card__admin-login" data-action="module-login">मुख्य वेबसाइट लॉगिन</button></section>
          <section class="mjk-id-card__side-settings">
            <label>भाषा चुनें (Language)</label><div class="mjk-id-card__choice"><button type="button" class="is-selected" data-id-lang="hi">हिंदी</button><button type="button" data-id-lang="en">English</button></div>
            <label>कार्ड ओरिएंटेशन (Orientation)</label><div class="mjk-id-card__choice"><button type="button" class="is-selected" data-id-orientation="portrait">Portrait</button><button type="button" data-id-orientation="landscape">Landscape</button></div>
            <dl class="mjk-id-card__stats"><div><dt>कुल विद्यार्थी:</dt><dd data-stat-total>6</dd></div><div><dt>कुल कक्षाएँ:</dt><dd data-stat-classes>3</dd></div><div><dt>फोटो उपलब्ध:</dt><dd data-stat-photos>0 / 6</dd></div></dl>
          </section>
        </aside>
        <main class="mjk-id-card__main">
          <div class="mjk-id-card__breadcrumb">आदर्श विद्या मंदिर सीनियर सेकेंडरी स्कूल <span>/</span> <strong>विद्यार्थी रिकॉर्ड व प्रबंधन</strong></div>
          <section class="mjk-id-card__page is-active" data-id-page="records">
            <div class="mjk-id-card__page-heading"><div><h1>विद्यार्थी रिकॉर्ड व प्रबंधन</h1><p>कक्षा और रोल नंबर के अनुसार रिकॉर्ड खोजें, जोड़ें और प्रिंट करें।</p></div>
              <div class="mjk-id-card__record-actions"><button type="button" class="mjk-id-card__add-student" data-action="add-student">＋ नया विद्यार्थी</button><button type="button" class="mjk-id-card__action-btn mjk-id-card__action-blue" data-open-tab="settings">▧ ID Card डिज़ाइन अपलोड</button><button type="button" class="mjk-id-card__action-btn" data-open-tab="settings">⚙ Logo व Principal Sign</button><button type="button" class="mjk-id-card__action-btn mjk-id-card__action-green" data-open-tab="studio">▦ A4 पेज (10 कार्ड) शीट</button><button type="button" class="mjk-id-card__action-btn" data-open-tab="studio">⎙ सभी A4 प्रिंट</button></div>
            </div>
            <div class="mjk-id-card__notice" role="status"><span>i</span> Preview Mode: यहाँ किए बदलाव केवल इस पेज की मेमोरी में रहेंगे; डेटाबेस में सेव नहीं होंगे।</div>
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
          <section class="mjk-id-card__page" data-id-page="studio"><div class="mjk-id-card__page-heading"><div><h1>ID Card स्टूडियो व A4 प्रिंट</h1><p>Portrait / Landscape कार्ड और 10 कार्ड वाली A4 शीट।</p></div></div><div class="mjk-id-card__placeholder"><h2>ID Card Studio</h2><p data-studio-message>अगले चरण में कार्ड डिज़ाइन, लाइव प्रीव्यू और A4 प्रिंटिंग बनेगी।</p></div></section>
          <section class="mjk-id-card__page" data-id-page="history"><div class="mjk-id-card__page-heading"><div><h1>अलग-अलग स्कूल का ID Card इतिहास</h1><p>स्कूल के अनुसार पुराने प्रिंट और बदलाव का इतिहास।</p></div></div><div class="mjk-id-card__placeholder"><h2>History Log</h2><p>यह स्क्रीन अलग चरण में बनेगी।</p></div></section>
          <section class="mjk-id-card__page" data-id-page="backup"><div class="mjk-id-card__page-heading"><div><h1>Excel एक्सपोर्ट व बैकअप</h1><p>रिकॉर्ड एक्सपोर्ट और बैकअप प्रबंधन।</p></div></div><div class="mjk-id-card__placeholder"><h2>Excel व Backup</h2><p>यह स्क्रीन अलग चरण में बनेगी।</p></div></section>
          <section class="mjk-id-card__page" data-id-page="settings"><div class="mjk-id-card__page-heading"><div><h1>ID Card डिज़ाइन, स्कूल Logo व Principal Sign</h1><p>स्कूल की पहचान, कार्ड टेम्पलेट और प्रिंट सेटिंग।</p></div></div><div class="mjk-id-card__placeholder"><h2>Design & School Settings</h2><p>यह स्क्रीन अलग चरण में बनेगी।</p></div></section>
        </main>
      </div>

      <div class="mjk-id-card__modal" data-student-modal hidden><div class="mjk-id-card__modal-backdrop" data-action="close-modal"></div>
        <section class="mjk-id-card__dialog" role="dialog" aria-modal="true" aria-labelledby="student-form-title">
          <header class="mjk-id-card__dialog-head"><div><h2 id="student-form-title">नया विद्यार्थी जोड़ें</h2><p>विद्यार्थी की जानकारी भरें। अभी यह केवल Preview Mode में रहेगी।</p></div><button type="button" class="mjk-id-card__dialog-close" data-action="close-modal" aria-label="बंद करें">×</button></header>
          <form data-student-form><div class="mjk-id-card__form-grid">
            <label>विद्यार्थी का नाम *<input name="name" required maxlength="90" placeholder="पूरा नाम"></label><label>कक्षा *<input name="cls" required maxlength="20" placeholder="जैसे 9-B"></label><label>रोल नंबर *<input name="roll" required maxlength="20" placeholder="रोल नंबर"></label><label>पिता का नाम<input name="father" maxlength="100" placeholder="पिता का पूरा नाम"></label><label>जन्मतिथि<input name="dob" type="date"></label><label>मोबाइल नंबर<input name="phone" inputmode="numeric" maxlength="15" placeholder="मोबाइल नंबर"></label><label class="mjk-id-card__form-wide">विद्यार्थी का पता<textarea name="address" rows="2" maxlength="180" placeholder="पूरा पता"></textarea></label>
          </div>
          <div class="mjk-id-card__photo-field"><div class="mjk-id-card__photo-preview" data-form-photo-preview>फोटो</div><div><strong>विद्यार्थी की फोटो</strong><p>JPG / PNG, अधिकतम 5 MB।</p><label class="mjk-id-card__file-btn">फोटो चुनें<input type="file" accept="image/*" data-form-photo hidden></label><button type="button" class="mjk-id-card__text-btn" data-action="remove-form-photo">फोटो हटाएँ</button></div></div>
          <p class="mjk-id-card__form-error" data-form-error role="alert"></p><footer class="mjk-id-card__dialog-actions"><button type="button" class="mjk-id-card__cancel" data-action="close-modal">रद्द करें</button><button type="submit" class="mjk-id-card__save">विद्यार्थी सेव करें</button></footer></form>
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
  const form = $("[data-student-form]");
  const labels = {
    records: "विद्यार्थी रिकॉर्ड व प्रबंधन",
    studio: "ID Card स्टूडियो व A4 प्रिंट",
    history: "अलग-अलग स्कूल का ID Card इतिहास",
    backup: "Excel एक्सपोर्ट व बैकअप",
    settings: "ID Card डिज़ाइन, स्कूल Logo व Principal Sign"
  };

  function persistUiState() {
    if (!uiRestoreComplete) return;
    try {
      const activePage = pages.find(page => page.classList.contains("is-active"));
      sessionStorage.setItem(ID_UI_STATE_KEY, JSON.stringify({
        activeTab: activePage?.dataset.idPage || "records",
        language: currentLanguage,
        orientation: currentOrientation,
        search: $("[data-search]")?.value || "",
        classFilter: classFilter?.value || "",
        sort: $("[data-sort]")?.value || "class-roll",
        codeMode: $("[data-code-mode]")?.value || "both",
        currentPage
      }));
    } catch (_) {}
  }

  function showToast(message) {
    const toast = $("[data-toast]");
    toast.textContent = message;
    toast.classList.add("is-visible");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove("is-visible"), 3200);
  }
  function openTab(id, options = {}) {
    if (!labels[id]) return;
    root.classList.remove("is-menu-open");
    navButtons.forEach(button => {
      const active = button.dataset.idTab === id;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-current", active ? "page" : "false");
    });
    pages.forEach(page => page.classList.toggle("is-active", page.dataset.idPage === id));
    if (breadcrumb) breadcrumb.textContent = labels[id];
    persistUiState();
    if (options.scroll !== false) root.scrollIntoView({ behavior: "smooth", block: "start" });
  }
  function updateStats() {
    const classes = new Set(records.map(record => record.cls).filter(Boolean));
    const photos = records.filter(record => record.photo).length;
    $("[data-count-records]").textContent = String(records.length);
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
    updateClassFilter();
    if (restorePending) {
      if ([...classFilter.options].some(option => option.value === restoredUiState.classFilter)) {
        classFilter.value = restoredUiState.classFilter;
      }
      restorePending = false;
    }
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
        '<td><div class="mjk-id-card__row-actions"><button type="button" data-action="print-student" data-id="' + escapeHtml(record.id) + '" title="ID Card प्रिंट">⎙</button><button type="button" data-action="download-student" data-id="' + escapeHtml(record.id) + '" title="PDF डाउनलोड">↓</button><button type="button" data-action="upload-photo" data-id="' + escapeHtml(record.id) + '" title="फोटो बदलें">▧</button><button type="button" data-action="edit-student" data-id="' + escapeHtml(record.id) + '" title="एडिट करें">✎</button><button type="button" class="is-danger" data-action="delete-student" data-id="' + escapeHtml(record.id) + '" title="डिलीट करें">⌫</button></div></td></tr>';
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
    applyLanguage(currentLanguage);
    persistUiState();
  }
  function renderFormPhoto() {
    $("[data-form-photo-preview]").innerHTML = formPhoto
      ? '<img src="' + escapeHtml(formPhoto) + '" alt="विद्यार्थी फोटो">'
      : "फोटो";
  }
  function openStudentForm(record = null) {
    editingId = record ? record.id : null;
    formPhoto = record?.photo || "";
    $("[data-student-modal]").hidden = false;
    $("#student-form-title").textContent = record ? "विद्यार्थी जानकारी एडिट करें" : "नया विद्यार्थी जोड़ें";
    form.elements.namedItem("name").value = record?.name || "";
    form.elements.namedItem("cls").value = record?.cls || "";
    form.elements.namedItem("roll").value = record?.roll || "";
    form.elements.namedItem("father").value = record?.father || "";
    form.elements.namedItem("dob").value = record?.dob || "";
    form.elements.namedItem("phone").value = record?.phone || "";
    form.elements.namedItem("address").value = record?.address || "";
    $("[data-form-error]").textContent = "";
    renderFormPhoto();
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
    if (!file.type.startsWith("image/")) return showToast("कृपया JPG या PNG फोटो चुनें।");
    if (file.size > 5 * 1024 * 1024) return showToast("फोटो 5 MB से छोटी होनी चाहिए।");
    const reader = new FileReader();
    reader.onload = () => callback(String(reader.result || ""));
    reader.onerror = () => showToast("फोटो पढ़ी नहीं जा सकी। दोबारा कोशिश करें।");
    reader.readAsDataURL(file);
  }
  function handleFormSubmit(event) {
    event.preventDefault();
    const data = new FormData(form);
    const name = String(data.get("name") || "").trim();
    const cls = String(data.get("cls") || "").trim();
    const roll = String(data.get("roll") || "").trim();
    if (!name || !cls || !roll) {
      $("[data-form-error]").textContent = "विद्यार्थी का नाम, कक्षा और रोल नंबर भरना जरूरी है।";
      return;
    }
    const wasEditing = Boolean(editingId);
    const record = {
      id: editingId || "new-" + Date.now(), name, cls, roll,
      father: String(data.get("father") || "").trim(),
      dob: String(data.get("dob") || ""),
      phone: String(data.get("phone") || "").trim(),
      address: String(data.get("address") || "").trim(),
      photo: formPhoto
    };
    if (wasEditing) records = records.map(item => item.id === editingId ? record : item);
    else records.push(record);
    closeStudentForm();
    currentPage = Math.max(1, Math.ceil(filteredRecords().length / pageSize));
    renderRecords();
    showToast(wasEditing ? "विद्यार्थी की जानकारी अपडेट हुई (Preview)।" : "विद्यार्थी जोड़ा गया (Preview)।");
  }
  function openPhotoPicker(id, mode) {
    selectedPhotoTarget = id;
    const input = mode === "camera" ? $("[data-camera-input]") : $("[data-upload-input]");
    input.value = "";
    input.click();
  }
  function handlePhotoChange(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    readPhoto(file, dataUrl => {
      records = records.map(record => record.id === selectedPhotoTarget ? { ...record, photo: dataUrl } : record);
      renderRecords();
      showToast("विद्यार्थी की फोटो जोड़ी गई (Preview)।");
    });
  }
  function printOrDownloadStudent(id, mode) {
    const record = records.find(item => item.id === id);
    if (!record) return;
    $("[data-studio-message]").textContent = record.name + " (रोल नं. " + record.roll + ") चुने गए हैं। कार्ड प्रीव्यू और PDF प्रिंट अगले स्टूडियो चरण में जोड़े जाएँगे।";
    openTab("studio");
    showToast(mode === "print" ? "विद्यार्थी चुना गया; प्रिंट स्टूडियो अगला चरण है।" : "PDF डाउनलोड सुविधा अगले स्टूडियो चरण में बनेगी।");
  }

  function handleClick(event) {
    const button = event.target.closest("button");
    if (!button || !root.contains(button)) return;
    if (button.dataset.idTab) return openTab(button.dataset.idTab);
    if (button.dataset.openTab) return openTab(button.dataset.openTab);
    const action = button.dataset.action, id = button.dataset.id;
    if (action === "toggle-menu") { root.classList.toggle("is-menu-open"); return; }
    if (action === "close-menu") { root.classList.remove("is-menu-open"); return; }
    if (action === "add-student") openStudentForm();
    else if (action === "edit-student") {
      const record = records.find(item => item.id === id);
      if (record) openStudentForm(record);
    } else if (action === "delete-student") {
      const record = records.find(item => item.id === id);
      if (record && window.confirm(record.name + " का Preview रिकॉर्ड हटाएँ?")) {
        records = records.filter(item => item.id !== id);
        renderRecords();
        showToast("Preview रिकॉर्ड हटाया गया। डेटाबेस से कुछ नहीं हटाया गया।");
      }
    } else if (action === "camera-photo") openPhotoPicker(id, "camera");
    else if (action === "upload-photo") openPhotoPicker(id, "upload");
    else if (action === "close-modal") closeStudentForm();
    else if (action === "remove-form-photo") {
      formPhoto = ""; renderFormPhoto(); $("[data-form-photo]").value = "";
    } else if (action === "print-student") printOrDownloadStudent(id, "print");
    else if (action === "download-student") printOrDownloadStudent(id, "download");
    else if (action === "selected-preview") {
      const count = selectedIds().length;
      $("[data-studio-message]").textContent = count + " विद्यार्थी चुने गए हैं। कार्ड लेआउट अगले स्टूडियो चरण में बनेगा।";
      openTab("studio");
    } else if (action === "clear-selection") {
      $$("[data-select-record]").forEach(input => { input.checked = false; });
      $("[data-select-all]").checked = false; updateSelectionBar();
    } else if (action === "module-login") showToast("मुख्य वेबसाइट का Admin / Staff लॉगिन उपयोग होगा।");
  }

  root.addEventListener("click", handleClick);
  $(".mjk-id-card__drawer-backdrop").addEventListener("click", () => root.classList.remove("is-menu-open"));
  $("[data-student-modal] .mjk-id-card__modal-backdrop").addEventListener("click", closeStudentForm);
  form.addEventListener("submit", handleFormSubmit);
  $("[data-search]").addEventListener("input", () => { currentPage = 1; renderRecords(); persistUiState(); });
  classFilter.addEventListener("change", () => { currentPage = 1; renderRecords(); persistUiState(); });
  $("[data-sort]").addEventListener("change", () => { currentPage = 1; renderRecords(); persistUiState(); });
  $("[data-code-mode]").addEventListener("change", persistUiState);
  $("[data-page-prev]").addEventListener("click", () => { currentPage = Math.max(1, currentPage - 1); renderRecords(); persistUiState(); });
  $("[data-page-next]").addEventListener("click", () => { currentPage += 1; renderRecords(); persistUiState(); });
  $("[data-select-all]").addEventListener("change", event => {
    $$("[data-select-record]").forEach(input => { input.checked = event.target.checked; });
    updateSelectionBar();
  });
  root.addEventListener("change", event => {
    if (event.target.matches("[data-select-record]")) updateSelectionBar();
    if (event.target.matches("[data-camera-input], [data-upload-input]")) handlePhotoChange(event);
    if (event.target.matches("[data-form-photo]")) {
      readPhoto(event.target.files?.[0], dataUrl => { formPhoto = dataUrl; renderFormPhoto(); });
    }
  });
  $("[data-id-orientation]").forEach(button => button.addEventListener("click", () => {
    currentOrientation = button.dataset.idOrientation;
    $("[data-id-orientation]").forEach(item => item.classList.toggle("is-selected", item.dataset.idOrientation === currentOrientation));
    root.dataset.orientation = currentOrientation;
    persistUiState();
  }));
  $("[data-id-lang]").forEach(button => button.addEventListener("click", () => {
    applyLanguage(button.dataset.idLang);
    persistUiState();
  }));

  if (restoredUiState.search) $("[data-search]").value = String(restoredUiState.search).slice(0, 120);
  if (["class-roll", "roll-asc", "roll-desc", "name-asc"].includes(restoredUiState.sort)) $("[data-sort]").value = restoredUiState.sort;
  if (["both", "qr", "barcode", "none"].includes(restoredUiState.codeMode)) $("[data-code-mode]").value = restoredUiState.codeMode;
  $("[data-id-orientation]").forEach(button => button.classList.toggle("is-selected", button.dataset.idOrientation === currentOrientation));
  root.dataset.orientation = currentOrientation;
  renderRecords();
  uiRestoreComplete = true;
  openTab(labels[restoredUiState.activeTab] ? restoredUiState.activeTab : "records", { scroll: false });
  applyLanguage(currentLanguage);
  window.addEventListener("pagehide", persistUiState);
  return {
    root, openTab,
    destroy() {
      clearTimeout(toastTimer);
      root.removeEventListener("click", handleClick);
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
