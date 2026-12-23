import { initializeApp, getApps } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import { getAuth, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { getFirestore, doc, getDoc, setDoc, updateDoc, collection, query, where, getDocs, addDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
const ID_CARD_FIREBASE_CONFIG = {apiKey:"AIzaSyARVksls_K3TwXGIBcltzcUYbwgh3_dhYc",authDomain:"maurya-jan-seva-kendra.firebaseapp.com",projectId:"maurya-jan-seva-kendra",storageBucket:"maurya-jan-seva-kendra.firebasestorage.app",messagingSenderId:"340620457116",appId:"1:340620457116:web:d7c2a099603500d12d2959"};
const idCardApp = getApps().find(app => app.name === "[DEFAULT]") || initializeApp(ID_CARD_FIREBASE_CONFIG);
const idCardAuth = getAuth(idCardApp), idCardDb = getFirestore(idCardApp);

/**
 * Vidyarthi ID Studio — new, isolated frontend.
 * Student Records and school design are connected to the existing authenticated Firestore workspace.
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
  let records = [];
  let activeUser = null, activeProfile = null, activeSchoolId = null, backendReady = false;
  let settings = {
    labelLanguage: "auto", template: "classic", orientation: "portrait", qrMode: "both",
    schoolName: "आदर्श विद्या मंदिर सीनियर सेकेंडरी स्कूल",
    schoolAddress: "सिविल लाइन्स, मुख्य मार्ग, जयपुर - 302006",
    schoolPhone: "+91 98290-11223", session: "2026-27",
    principalName: "डॉ. आर. के. शर्मा", signLabel: "प्रधानाचार्य हस्ताक्षर",
    schoolFont: 100, detailsFont: 100, wordTheme: "classic", frameTheme: "royal",
    extraBold: false, multiColor: false, cropMarks: true,
    schoolText: "#ffffff", studentText: "#17243b", classText: "#203f86",
    labelText: "#53647d", detailText: "#17243b", fatherText: "#17243b",
    primaryColor: "#203f86", accentColor: "#b45309",
    designImage: "", logoImage: "", signImage: ""
  };
  let previewStudentId = "";
  let currentPage = 1, editingId = null, formPhoto = "", selectedPhotoTarget = null, toastTimer = null;
  const pageSize = 10;

  root.innerHTML = `
    <div class="mjk-id-card__app">
      <header class="mjk-id-card__topbar">
        <button type="button" class="mjk-id-card__back-home" data-action="go-home" aria-label="मुख्य पेज पर वापस जाएँ">← वापस</button>
        <button type="button" class="mjk-id-card__menu-toggle" data-action="toggle-menu" aria-label="ID Card menu खोलें">☰</button>
        <div class="mjk-id-card__brand"><span class="mjk-id-card__brand-mark">ID</span><div><strong>Vidyarthi ID Studio</strong><small>Student ID Card Management</small></div></div>
        <div class="mjk-id-card__top-actions"><button type="button" class="mjk-id-card__quiet" data-id-lang="hi">हिंदी</button><button type="button" class="mjk-id-card__quiet" data-id-lang="en">English</button><button type="button" class="mjk-id-card__top-plus" data-action="add-student" aria-label="नया विद्यार्थी जोड़ें">＋</button><button type="button" class="mjk-id-card__top-pdf" data-open-tab="studio">⇩ सभी PDF (<span data-count-pdf>6</span>)</button></div>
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
          
          <section class="mjk-id-card__side-settings">
            <label>भाषा चुनें (Language)</label><div class="mjk-id-card__choice"><button type="button" class="is-selected" data-id-lang="hi">हिंदी</button><button type="button" data-id-lang="en">English</button></div>
            <label>कार्ड ओरिएंटेशन (Orientation)</label><div class="mjk-id-card__choice"><button type="button" class="is-selected" data-id-orientation="portrait">Portrait</button><button type="button" data-id-orientation="landscape">Landscape</button></div>
            <dl class="mjk-id-card__stats"><div><dt>कुल विद्यार्थी:</dt><dd data-stat-total>6</dd></div><div><dt>कुल कक्षाएँ:</dt><dd data-stat-classes>3</dd></div><div><dt>फोटो उपलब्ध:</dt><dd data-stat-photos>0 / 6</dd></div></dl>
          </section>
        </aside>
        <main class="mjk-id-card__main">
          <div class="mjk-id-card__breadcrumb"><strong data-breadcrumb-title>विद्यार्थी रिकॉर्ड व प्रबंधन</strong></div>
          <section class="mjk-id-card__page is-active" data-id-page="records">
            <div class="mjk-id-card__page-heading"><div><h1>विद्यार्थी रिकॉर्ड व प्रबंधन</h1><p>कक्षा और रोल नंबर के अनुसार रिकॉर्ड खोजें, जोड़ें और प्रिंट करें।</p></div>
              <div class="mjk-id-card__record-actions"><button type="button" class="mjk-id-card__add-student" data-action="add-student">＋ नया विद्यार्थी</button><button type="button" class="mjk-id-card__action-btn mjk-id-card__action-blue" data-open-tab="settings">▧ ID Card डिज़ाइन अपलोड</button><button type="button" class="mjk-id-card__action-btn" data-open-tab="settings">⚙ Logo व Principal Sign</button><button type="button" class="mjk-id-card__action-btn mjk-id-card__action-green" data-open-tab="studio">▦ A4 पेज (10 कार्ड) शीट</button><button type="button" class="mjk-id-card__action-btn" data-open-tab="studio">⎙ सभी A4 प्रिंट</button></div>
            </div>
            <div class="mjk-id-card__notice" role="status" data-backend-status><span>i</span> विद्यार्थी रिकॉर्ड लोड हो रहे हैं...</div>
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
          <section class="mjk-id-card__page" data-id-page="settings">
            <div class="mjk-id-card__page-heading"><div><h1>ID Card डिज़ाइन, स्कूल Logo व Principal Sign</h1><p>अपना कस्टम ID Card डिज़ाइन अपलोड करें, स्कूल Logo, Principal Sign और भाषा कस्टमाइज़ करें।</p></div></div>
            <div class="mjk-settings-wrap">
              <section class="mjk-settings-panel">
                <div class="mjk-settings-panel-head"><div><h2>ID Card डिज़ाइन, स्कूल Logo व Principal Sign सेटिंग्स</h2><p>अपना स्कूल का ID Card डिज़ाइन (PNG/JPG) अपलोड करें और सेटिंग्स कस्टमाइज़ करें।</p></div><button type="button" class="mjk-settings-reset" data-action="reset-settings">↻ डिफॉल्ट रीसेट</button></div>
                <div class="mjk-settings-note">सेटिंग्स बदलने के बाद नीचे दिए गए सेव बटन से इन्हें आपके स्कूल के रिकॉर्ड में सुरक्षित करें।</div>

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
                    <h3>03. प्रधानाचार्य का हस्ताक्षर (Principal Sign)</h3>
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
                <div class="mjk-settings-save-row"><button type="button" class="mjk-settings-primary" data-action="save-school-settings">सेटिंग्स सेव करें</button></div>
              </section>

              <section class="mjk-live-preview-panel">
                <div class="mjk-settings-section-title"><div><h2>लाइव ID कार्ड प्रीव्यू</h2><p>सेटिंग्स बदलते ही नीचे कार्ड का नमूना अपडेट होगा।</p></div><label class="mjk-preview-student-select">विद्यार्थी चुनें<select data-preview-student></select></label></div>
                <div class="mjk-live-preview-stage">
                  <article class="mjk-live-card" data-live-card data-orientation="portrait" data-template="classic">
                    <header class="mjk-live-card__header"><div class="mjk-live-card__school-row"><div class="mjk-live-card__logo" data-live-logo>MJ</div><div class="mjk-live-card__school-copy"><strong data-live-school>आदर्श विद्या मंदिर सीनियर सेकेंडरी स्कूल</strong><small data-live-session>शैक्षणिक सत्र : 2026-27</small></div></div><div class="mjk-live-card__band" data-live-band>विद्यार्थी पहचान पत्र</div></header>
                    <div class="mjk-live-card__body"><div class="mjk-live-card__photo" data-live-photo>र व</div><strong class="mjk-live-card__student" data-live-name>रोहन वर्मा</strong><span class="mjk-live-card__class" data-live-class>कक्षा : 9-B · रोल नं. : 201</span>
                      <div class="mjk-live-card__details"><div><span data-label-father>पिता का नाम:</span><b data-live-father>श्री सुरेश कुमार वर्मा</b></div><div><span data-label-dob>जन्मतिथि:</span><b data-live-dob>19/01/2013</b></div><div><span data-label-phone>मोबाइल:</span><b data-live-phone>9414078921</b></div><div><span data-label-address>पता:</span><b data-live-address>मानसरोवर कॉलोनी</b></div></div>
                      <div class="mjk-live-card__codes"><div class="mjk-live-card__qr" data-live-qr aria-label="QR sample"><i></i></div><div class="mjk-live-card__barcode" data-live-barcode><i></i><small>201 · 9-B</small></div><div class="mjk-live-card__sign"><img data-live-sign alt="Principal sign" hidden><span data-live-principal>डॉ. आर. के. शर्मा</span><small data-live-sign-label>प्रधानाचार्य हस्ताक्षर</small></div></div>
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
          <header class="mjk-id-card__dialog-head"><div><h2 id="student-form-title">नया विद्यार्थी जोड़ें</h2><p>विद्यार्थी की जानकारी आपके स्कूल के रिकॉर्ड में सेव होगी।</p></div><button type="button" class="mjk-id-card__dialog-close" data-action="close-modal" aria-label="बंद करें">×</button></header>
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

  function showToast(message) {
    const toast = $("[data-toast]");
    toast.textContent = message;
    toast.classList.add("is-visible");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove("is-visible"), 3200);
  }
  function openTab(id) {
    if (!labels[id]) return;
    root.classList.remove("is-menu-open");
    navButtons.forEach(button => {
      const active = button.dataset.idTab === id;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-current", active ? "page" : "false");
    });
    pages.forEach(page => page.classList.toggle("is-active", page.dataset.idPage === id));
    if (breadcrumb) breadcrumb.textContent = labels[id];
    root.scrollIntoView({ behavior: "smooth", block: "start" });
  }
  function renderLiveCard() {
    const record = records.find(item => item.id === previewStudentId) || records[0] || null;
    const card = $("[data-live-card]");
    if (!card) return;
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
    const school = $("[data-live-school]");
    if (school) school.textContent = settings.schoolName || "स्कूल का नाम";
    $("[data-live-session]").textContent = "शैक्षणिक सत्र : " + (settings.session || "—");
    $("[data-live-principal]").textContent = settings.principalName || "";
    $("[data-live-sign-label]").textContent = settings.signLabel || "";
    $("[data-live-phone-footer]").textContent = settings.schoolPhone || "";
    $("[data-live-address-footer]").textContent = settings.schoolAddress || "";
    if (record) {
      $("[data-live-name]").textContent = record.name;
      $("[data-live-class]").textContent = "कक्षा : " + record.cls + " · रोल नं. : " + record.roll;
      $("[data-live-father]").textContent = record.father || "—";
      $("[data-live-dob]").textContent = formatDate(record.dob);
      $("[data-live-phone]").textContent = record.phone || "—";
      $("[data-live-address]").textContent = record.address || "—";
      const photo = $("[data-live-photo]");
      photo.innerHTML = record.photo ? '<img src="' + escapeHtml(record.photo) + '" alt="' + escapeHtml(record.name) + '">' : escapeHtml(initials(record.name));
      $("[data-live-barcode] small").textContent = record.roll + " · " + record.cls;
    } else {
      $("[data-live-name]").textContent = "विद्यार्थी का नाम";
      $("[data-live-class]").textContent = "कक्षा : — · रोल नं. : —";
      $("[data-live-father]").textContent = "—"; $("[data-live-dob]").textContent = "—";
      $("[data-live-phone]").textContent = "—"; $("[data-live-address]").textContent = "—";
    }
    const logo = $("[data-live-logo]");
    logo.innerHTML = settings.logoImage ? '<img src="' + escapeHtml(settings.logoImage) + '" alt="School logo">' : "MJ";
    const sign = $("[data-live-sign]");
    sign.hidden = !settings.signImage;
    sign.src = settings.signImage || "";
    $("[data-live-principal]").hidden = Boolean(settings.signImage);
    const design = $("[data-design-state]");
    if (design) design.textContent = settings.designImage ? "कस्टम ID Card डिज़ाइन अपलोड है। प्रीव्यू में कस्टम फ़ाइल की उपलब्धता दिखाई जा रही है।" : "कोई कस्टम डिज़ाइन अपलोड नहीं है। चुना गया टेम्पलेट लाइव प्रीव्यू में दिखेगा।";
    card.style.backgroundImage = settings.designImage ? 'linear-gradient(#ffffffd9,#ffffffd9),url("' + settings.designImage + '")' : "";
    const qr = $("[data-live-qr]"), barcode = $("[data-live-barcode]");
    qr.hidden = settings.qrMode === "barcode" || settings.qrMode === "none";
    barcode.hidden = settings.qrMode === "qr" || settings.qrMode === "none";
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
    $("[data-settings-key]").forEach(button => {
      button.classList.toggle("is-selected", settings[button.dataset.settingsKey] === button.dataset.settingsValue);
    });
    $("[data-font-value]").forEach(el => el.textContent = (el.dataset.fontValue === "school" ? settings.schoolFont : settings.detailsFont) + "%");
    $("[data-settings-toggle]").forEach(input => input.checked = Boolean(settings[input.dataset.settingsToggle]));
    $("[data-color-field]").forEach(input => input.value = settings[input.dataset.colorField]);
    $("[data-school-field]").forEach(input => { if (document.activeElement !== input) input.value = settings[input.dataset.schoolField] ?? ""; });
    const studentSelect = $("[data-preview-student]");
    if (studentSelect) {
      const current = previewStudentId;
      studentSelect.innerHTML = records.map(item => '<option value="' + escapeHtml(item.id) + '">' + escapeHtml(item.name) + ' · ' + escapeHtml(item.roll) + '</option>').join("");
      studentSelect.value = records.some(item => item.id === current) ? current : (records[0]?.id || "");
      previewStudentId = studentSelect.value;
    }
  }
  function resetSettings(resetFonts = false) {
    const defaults = {
      labelLanguage: "auto", template: "classic", orientation: "portrait", qrMode: "both",
      schoolName: "आदर्श विद्या मंदिर सीनियर सेकेंडरी स्कूल",
      schoolAddress: "सिविल लाइन्स, मुख्य मार्ग, जयपुर - 302006",
      schoolPhone: "+91 98290-11223", session: "2026-27",
      principalName: "डॉ. आर. के. शर्मा", signLabel: "प्रधानाचार्य हस्ताक्षर",
      schoolFont: 100, detailsFont: 100, wordTheme: "classic", frameTheme: "royal",
      extraBold: false, multiColor: false, cropMarks: true,
      schoolText: "#ffffff", studentText: "#17243b", classText: "#203f86",
      labelText: "#53647d", detailText: "#17243b", fatherText: "#17243b",
      primaryColor: "#203f86", accentColor: "#b45309",
      designImage: "", logoImage: "", signImage: ""
    };
    if (resetFonts) {
      settings.schoolFont = defaults.schoolFont; settings.detailsFont = defaults.detailsFont;
      settings.wordTheme = defaults.wordTheme; settings.extraBold = defaults.extraBold;
      settings.multiColor = defaults.multiColor; settings.schoolText = defaults.schoolText;
      settings.studentText = defaults.studentText; settings.classText = defaults.classText;
      settings.labelText = defaults.labelText; settings.detailText = defaults.detailText; settings.fatherText = defaults.fatherText;
    } else settings = defaults;
    renderLiveCard();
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
    readPhoto(file, dataUrl => {
      const key = kind === "design" ? "designImage" : kind === "logo" ? "logoImage" : "signImage";
      settings[key] = dataUrl;
      renderLiveCard();
      showToast(kind === "design" ? "कस्टम ID Card डिज़ाइन जोड़ा गया (Preview)।" : kind === "logo" ? "स्कूल Logo जोड़ा गया (Preview)।" : "Principal Sign जोड़ा गया (Preview)।");
    });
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
  function backendMessage(message, error = false) {
    const el = $("[data-backend-status]");
    if (el) { el.textContent = message; el.dataset.error = error ? "true" : "false"; }
    if (error) showToast(message);
  }
  function normalizeStudent(record) {
    return { id: record.id, roll: record.rollNumber || "", name: record.studentName || "",
      cls: [record.className || "", record.section || ""].filter(Boolean).join("-"),
      father: record.fatherName || "", dob: record.dob || "", phone: record.phone || "",
      address: record.studentAddress || "", photo: record.studentPhoto || "",
      studentId: record.studentId || record.rollNumber || "" };
  }
  function studentPayload(record, creating = false) {
    const now = serverTimestamp();
    const payload = {
      studentName: record.name, studentId: record.studentId || record.roll, fatherName: record.father || "",
      motherName: "", schoolId: activeSchoolId, language: settings.labelLanguage === "en" ? "en" : "hi",
      schoolName: settings.schoolName || "", schoolAddress: settings.schoolAddress || "",
      schoolPhone: settings.schoolPhone || "", className: record.cls.split("-")[0] || record.cls,
      section: record.cls.includes("-") ? record.cls.split("-").slice(1).join("-") : "",
      rollNumber: record.roll, dob: record.dob || "", phone: record.phone || "",
      studentAddress: record.address || "", academicYear: settings.session || "",
      studentPhoto: record.photo || "", schoolLogo: settings.logoImage || "",
      orientation: settings.orientation, cardTheme: settings.template === "royal" ? "purple" : settings.template === "modern" ? "blue" : "navy",
      cardTopColor: settings.primaryColor, cardBottomColor: settings.accentColor,
      updatedAt: now, updatedByUid: activeUser.uid, updatedByName: activeProfile.name || activeUser.email || "Admin",
      deleted: false
    };
    if (creating) Object.assign(payload, {createdByUid:activeUser.uid,createdByName:activeProfile.name || activeUser.email || "Admin",createdAt:now});
    return payload;
  }
  async function writeStudentHistory(id, action, details) {
    await addDoc(collection(idCardDb, "schoolIdCards", id, "history"), {
      action, byUid: activeUser.uid, byName: activeProfile.name || activeUser.email || "Admin",
      at: serverTimestamp(), details: String(details || "").slice(0,250)
    });
  }
  async function ensureSchoolRecord() {
    const ref = doc(idCardDb, "schoolIdSchools", activeUser.uid);
    const snap = await getDoc(ref);
    if (snap.exists()) { activeSchoolId = snap.id; return snap.data(); }
    const existing = await getDocs(query(collection(idCardDb,"schoolIdSchools"),where("createdByUid","==",activeUser.uid)));
    if (!existing.empty) { activeSchoolId = existing.docs[0].id; return existing.docs[0].data(); }
    if (activeProfile.role !== "admin") throw new Error("NO_SCHOOL");
    activeSchoolId = activeUser.uid;
    const emptyMap = {schoolName:"",schoolAddress:"",studentName:"",studentId:"",fatherName:"",motherName:"",className:"",section:"",rollNumber:"",dob:"",schoolPhone:"",phone:"",academicYear:"",studentPhoto:"",schoolLogo:""};
    const now = serverTimestamp();
    await setDoc(ref,{name:settings.schoolName,schoolAddress:settings.schoolAddress,schoolPhone:settings.schoolPhone,
      cardTemplateLandscape:"",cardTemplatePortrait:"",templateMappingLandscape:emptyMap,templateMappingPortrait:emptyMap,
      idCardDesigner:{name:settings.schoolName,address:settings.schoolAddress,phone:settings.schoolPhone,logo:"",signature:"",orientation:"portrait",language:"auto",code:"both",theme:"navy",primary:settings.primaryColor,accent:settings.accentColor,text:settings.studentText,font:"medium",bold:false,templateMode:"classic",academicYear:settings.session,principalName:settings.principalName,principalTitle:settings.signLabel},
      createdByUid:activeUser.uid,createdByName:activeProfile.name || activeUser.email || "Admin",createdAt:now,updatedAt:now,updatedByUid:activeUser.uid,updatedByName:activeProfile.name || activeUser.email || "Admin"});
    return {};
  }
  async function loadBackendData() {
    try {
      if (!activeUser) throw new Error("NO_AUTH");
      const profileSnap = await getDoc(doc(idCardDb,"users",activeUser.uid));
      if (!profileSnap.exists() || profileSnap.data().status !== "active" || !["admin","worker"].includes(profileSnap.data().role)) throw new Error("NO_PROFILE");
      activeProfile = profileSnap.data();
      const school = await ensureSchoolRecord();
      if (school.idCardDesigner) {
        const d = school.idCardDesigner;
        Object.assign(settings,{schoolName:d.name || settings.schoolName,schoolAddress:d.address || "",schoolPhone:d.phone || "",
          logoImage:d.logo || "",signImage:d.signature || "",orientation:d.orientation || "portrait",
          labelLanguage:d.language === "en" ? "en" : "auto",qrMode:d.code || "both",
          primaryColor:d.primary || settings.primaryColor,accentColor:d.accent || settings.accentColor,
          studentText:d.text || settings.studentText,template:d.templateMode === "modern" ? "modern" : d.templateMode === "simple" ? "classic" : d.templateMode === "uploaded" ? "royal" : "classic",
          session:d.academicYear || settings.session,principalName:d.principalName || "",signLabel:d.principalTitle || ""});
      }
      const q = query(collection(idCardDb,"schoolIdCards"),where("schoolId","==",activeSchoolId),where("deleted","==",false));
      const result = await getDocs(q);
      records = result.docs.map(item => normalizeStudent({...item.data(),id:item.id}));
      if (!previewStudentId || !records.some(item => item.id === previewStudentId)) previewStudentId = records[0]?.id || "";
      backendReady = true;
      backendMessage("सेव किए गए विद्यार्थी रिकॉर्ड लोड हो गए।");
      renderRecords(); renderLiveCard();
    } catch (error) {
      console.error("ID Card data load failed",error);
      backendReady = false;
      records = [];
      backendMessage(error.message === "NO_AUTH" || error.message === "NO_PROFILE" ? "आपका लॉगिन सत्यापित नहीं हो सका। कृपया दोबारा लॉगिन करें।" : error.message === "NO_SCHOOL" ? "आपके खाते से कोई स्कूल जुड़ा नहीं है। Admin से स्कूल जोड़ने के लिए कहें।" : "विद्यार्थी रिकॉर्ड लोड नहीं हो सके। इंटरनेट जाँचकर फिर से प्रयास करें।",true);
      renderRecords();
    }
  }
  async function saveSchoolSettings() {
    if (!backendReady || !activeUser || !activeSchoolId) return backendMessage("पहले लॉगिन और स्कूल रिकॉर्ड लोड होने दें।",true);
    try {
      const ref = doc(idCardDb,"schoolIdSchools",activeSchoolId);
      const d = {name:settings.schoolName || "",schoolAddress:settings.schoolAddress || "",schoolPhone:settings.schoolPhone || "",
        cardTemplateLandscape:"",cardTemplatePortrait:"",templateMappingLandscape:{},templateMappingPortrait:{},
        idCardDesigner:{name:settings.schoolName || "",address:settings.schoolAddress || "",phone:settings.schoolPhone || "",
          logo:settings.logoImage || "",signature:settings.signImage || "",orientation:settings.orientation,
          language:settings.labelLanguage === "en" ? "en" : "auto",code:settings.qrMode || "both",
          theme:"custom",primary:settings.primaryColor,accent:settings.accentColor,text:settings.studentText,
          font:"medium",bold:!!settings.extraBold,templateMode:settings.template === "modern" ? "modern" : settings.template === "royal" ? "uploaded" : "classic",
          academicYear:settings.session || "",principalName:settings.principalName || "",principalTitle:settings.signLabel || "",
          extraBold:!!settings.extraBold,multiColor:!!settings.multiColor,wordColors:{}},
        updatedAt:serverTimestamp(),updatedByUid:activeUser.uid,updatedByName:activeProfile.name || activeUser.email || "Admin"};
      // Preserve existing required mapping objects and card template fields.
      const snap = await getDoc(ref);
      if (snap.exists()) {
        const old = snap.data();
        d.cardTemplateLandscape = old.cardTemplateLandscape || ""; d.cardTemplatePortrait = old.cardTemplatePortrait || "";
        d.templateMappingLandscape = old.templateMappingLandscape || {}; d.templateMappingPortrait = old.templateMappingPortrait || {};
        if (settings.designImage) {
          if (settings.designImage.length >= 350000) throw new Error("DESIGN_TOO_LARGE");
          if (settings.orientation === "landscape") d.cardTemplateLandscape = settings.designImage;
          else d.cardTemplatePortrait = settings.designImage;
        }
        await updateDoc(ref,d);
        await addDoc(collection(idCardDb,"schoolIdSchools",activeSchoolId,"history"),{
          action:"updated",byUid:activeUser.uid,byName:activeProfile.name || activeUser.email || "Admin",
          at:serverTimestamp(),details:"ID Card डिज़ाइन और स्कूल सेटिंग्स अपडेट की गईं",
          schoolName:d.name,schoolAddress:d.schoolAddress,schoolPhone:d.schoolPhone
        });
      } else throw new Error("SCHOOL_MISSING");
      backendMessage("स्कूल और ID Card डिज़ाइन सेव हो गया।");
    } catch (error) {
      console.error("ID Card settings save failed",error);
      backendMessage(error.message === "DESIGN_TOO_LARGE" ? "अपलोड किया गया कार्ड डिज़ाइन बहुत बड़ा है। छोटी इमेज चुनें।" : "डिज़ाइन सेव नहीं हो सका। कृपया जानकारी जाँचकर दोबारा प्रयास करें।",true);
    }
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
    if (!backendReady || !activeUser || !activeSchoolId) {
      $("[data-form-error]").textContent = "विद्यार्थी सेव नहीं हो सका। लॉगिन और इंटरनेट जाँचकर फिर प्रयास करें।";
      return;
    }
    const submitButton = form.querySelector('[type="submit"]');
    if (submitButton) submitButton.disabled = true;
    (async () => {
      try {
        if (record.photo.length > 390000) throw new Error("PHOTO_TOO_LARGE");
        if (wasEditing) {
          await updateDoc(doc(idCardDb,"schoolIdCards",editingId),studentPayload(record,false));
          await writeStudentHistory(editingId,"updated",record.name + " की जानकारी अपडेट की गई");
          records = records.map(item => item.id === editingId ? record : item);
        } else {
          const ref = doc(collection(idCardDb,"schoolIdCards"));
          await setDoc(ref,studentPayload(record,true));
          await writeStudentHistory(ref.id,"created",record.name + " का रिकॉर्ड बनाया गया");
          record.id = ref.id; records.push(record);
        }
        closeStudentForm(); currentPage = Math.max(1,Math.ceil(filteredRecords().length/pageSize));
        renderRecords(); renderLiveCard(); backendMessage(wasEditing ? "विद्यार्थी की जानकारी सेव हो गई।" : "नया विद्यार्थी सेव हो गया।");
      } catch(error) {
        console.error("Student save failed",error);
        $("[data-form-error]").textContent = error.message === "PHOTO_TOO_LARGE" ? "फोटो का आकार बहुत बड़ा है। छोटी फोटो चुनें।" : "जानकारी सेव नहीं हो सकी। कृपया दोबारा प्रयास करें।";
      } finally { if (submitButton) submitButton.disabled = false; }
    })();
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
    readPhoto(file, async dataUrl => {
      if (!backendReady || !activeUser) return backendMessage("फोटो सेव करने के लिए पहले लॉगिन करें।",true);
      if (dataUrl.length > 390000) return backendMessage("फोटो का आकार बड़ा है। छोटी फोटो चुनें।",true);
      const record = records.find(item => item.id === selectedPhotoTarget);
      if (!record) return;
      try {
        await updateDoc(doc(idCardDb,"schoolIdCards",selectedPhotoTarget),{studentPhoto:dataUrl,updatedAt:serverTimestamp(),updatedByUid:activeUser.uid,updatedByName:activeProfile.name || activeUser.email || "Admin"});
        records = records.map(item => item.id === selectedPhotoTarget ? {...item,photo:dataUrl} : item);
        renderRecords(); renderLiveCard(); backendMessage("विद्यार्थी की फोटो सेव हो गई।");
      } catch(error) { console.error("Student photo save failed",error); backendMessage("फोटो सेव नहीं हो सकी। कृपया छोटी फोटो चुनकर फिर प्रयास करें।",true); }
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
    if (action === "save-school-settings") { saveSchoolSettings(); return; }
    if (button.dataset.settingsKey) {
      const key = button.dataset.settingsKey, value = button.dataset.settingsValue;
      settings[key] = value;
      if (key === "wordTheme") applyWordTheme(value);
      if (key === "frameTheme") {
        const frameColors = {royal:"#203f86",maroon:"#8b1f2d",emerald:"#08765b",slate:"#334155",teal:"#006b68"};
        settings.primaryColor = frameColors[value] || frameColors.royal;
      }
      renderLiveCard(); return;
    }
    if (button.dataset.fontStep || button.dataset.fontPreset) {
      const [field, amount] = (button.dataset.fontStep || button.dataset.fontPreset).split(":");
      const key = field === "school" ? "schoolFont" : "detailsFont";
      settings[key] = button.dataset.fontPreset ? Number(amount) : Math.max(70, Math.min(140, settings[key] + Number(amount)));
      renderLiveCard(); return;
    }
    if (action === "toggle-menu") { root.classList.toggle("is-menu-open"); return; }
    if (action === "close-menu") { root.classList.remove("is-menu-open"); return; }
    if (action === "add-student") openStudentForm();
    else if (action === "edit-student") {
      const record = records.find(item => item.id === id);
      if (record) openStudentForm(record);
    } else if (action === "delete-student") {
      const record = records.find(item => item.id === id);
      if (record && window.confirm(record.name + " का रिकॉर्ड हटाएँ?")) {
        if (!backendReady) return backendMessage("रिकॉर्ड हटाने के लिए पहले डेटा लोड होना जरूरी है।",true);
        (async () => { try {
          await updateDoc(doc(idCardDb,"schoolIdCards",id),{deleted:true,deletedAt:serverTimestamp(),deletedByUid:activeUser.uid,deletedByName:activeProfile.name || activeUser.email || "Admin",updatedAt:serverTimestamp(),updatedByUid:activeUser.uid,updatedByName:activeProfile.name || activeUser.email || "Admin"});
          await writeStudentHistory(id,"deleted",record.name + " का रिकॉर्ड हटाया गया");
          records=records.filter(item=>item.id!==id);renderRecords();backendMessage("विद्यार्थी का रिकॉर्ड हटाया गया।");
        } catch(error){console.error("Student delete failed",error);backendMessage("रिकॉर्ड हटाया नहीं जा सका। कृपया दोबारा प्रयास करें।",true);} })();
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
    } else if (action === "go-home") { if (typeof window.mjkNavigateToPage === "function") window.mjkNavigateToPage("dashboard"); else { const dashboardButton = document.querySelector('#appShell [data-page="dashboard"]'); if (dashboardButton) dashboardButton.click(); else window.location.assign("./"); } }
    else if (action === "reset-settings") resetSettings(false);
    else if (action === "reset-fonts") resetSettings(true);
    else if (action === "clear-logo") { settings.logoImage = ""; renderLiveCard(); }
    else if (action === "clear-sign") { settings.signImage = ""; renderLiveCard(); }
  }

  window.addEventListener("click", handleClick, true);
  $(".mjk-id-card__drawer-backdrop").addEventListener("click", () => root.classList.remove("is-menu-open"));
  $("[data-student-modal] .mjk-id-card__modal-backdrop").addEventListener("click", closeStudentForm);
  form.addEventListener("submit", handleFormSubmit);
  $("[data-search]").addEventListener("input", () => { currentPage = 1; renderRecords(); });
  classFilter.addEventListener("change", () => { currentPage = 1; renderRecords(); });
  $("[data-sort]").addEventListener("change", renderRecords);
  $("[data-page-prev]").addEventListener("click", () => { currentPage = Math.max(1, currentPage - 1); renderRecords(); });
  $("[data-page-next]").addEventListener("click", () => { currentPage += 1; renderRecords(); });
  $("[data-select-all]").addEventListener("change", event => {
    $$("[data-select-record]").forEach(input => { input.checked = event.target.checked; });
    updateSelectionBar();
  });
  const delegatedInputHandler = event => {
    if (!root.contains(event.target)) return;
    const field = event.target.dataset.schoolField;
    if (field) { settings[field] = event.target.value; renderLiveCard(); }
  };
  window.addEventListener("input", delegatedInputHandler, true);
  const delegatedChangeHandler = event => {
    if (!root.contains(event.target)) return;
    if (event.target.matches("[data-settings-file]")) loadSettingsAsset(event.target.dataset.settingsFile, event.target.files?.[0]);
    const field = event.target.dataset.schoolField;
    if (field) { settings[field] = event.target.value; renderLiveCard(); }
    const colorField = event.target.dataset.colorField;
    if (colorField) { settings[colorField] = event.target.value; renderLiveCard(); }
    const toggle = event.target.dataset.settingsToggle;
    if (toggle) { settings[toggle] = event.target.checked; renderLiveCard(); }
    if (event.target.matches("[data-preview-student]")) { previewStudentId = event.target.value; renderLiveCard(); }
    if (event.target.matches("[data-select-record]")) updateSelectionBar();
    if (event.target.matches("[data-camera-input], [data-upload-input]")) handlePhotoChange(event);
    if (event.target.matches("[data-form-photo]")) {
      readPhoto(event.target.files?.[0], dataUrl => { formPhoto = dataUrl; renderFormPhoto(); });
    }
  };
  window.addEventListener("change", delegatedChangeHandler, true);
  $("[data-id-orientation]").forEach(button => button.addEventListener("click", () => {
    settings.orientation = button.dataset.idOrientation;
    $("[data-id-orientation]").forEach(item => item.classList.toggle("is-selected", item.dataset.idOrientation === settings.orientation));
    $('[data-settings-key="orientation"]').forEach(item => item.classList.toggle("is-selected", item.dataset.settingsValue === settings.orientation));
    renderLiveCard();
  }));
  $("[data-id-lang]").forEach(button => button.addEventListener("click", () => {
    settings.labelLanguage = button.dataset.idLang;
    $("[data-id-lang]").forEach(item => item.classList.toggle("is-selected", item.dataset.idLang === settings.labelLanguage));
    $('[data-settings-key="labelLanguage"]').forEach(item => item.classList.toggle("is-selected", item.dataset.settingsValue === settings.labelLanguage));
    renderLiveCard();
  }));

  renderRecords();
  renderLiveCard();
  let unsubscribeAuth = () => {};
  unsubscribeAuth = onAuthStateChanged(idCardAuth, user => {
    activeUser = user || null;
    activeProfile = null;
    activeSchoolId = null;
    backendReady = false;
    records = [];
    if (activeUser) {
      backendMessage("आपका लॉगिन जाँचा जा रहा है...");
      loadBackendData();
    } else {
      backendMessage("विद्यार्थी रिकॉर्ड देखने के लिए वेबसाइट में लॉगिन करें।", true);
      renderRecords();
    }
  }, error => {
    console.error("ID Card authentication state failed", error);
    backendMessage("लॉगिन की जानकारी नहीं मिल सकी। पेज रीफ्रेश करके फिर प्रयास करें।", true);
  });
  return {
    root, openTab,
    destroy() {
      clearTimeout(toastTimer);
      unsubscribeAuth();
      window.removeEventListener("click", handleClick, true);
      window.removeEventListener("input", delegatedInputHandler, true);
      window.removeEventListener("change", delegatedChangeHandler, true);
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
