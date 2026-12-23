/**
 * Vidyarthi ID Studio — clean frontend module.
 * Phase 1: isolated full-page workspace and internal navigation only.
 * No Firebase, Firestore, legacy ID-card code, or student-data writes.
 */
const ROOT_ID = "mjkIdCardWorkspaceMount";

export function initIdCardModule(root = document.getElementById(ROOT_ID)) {
  if (!root || root.dataset.initialized === "true") return null;
  root.dataset.initialized = "true";
  root.classList.add("mjk-id-card");

  root.innerHTML = `
    <div class="mjk-id-card__app">
      <header class="mjk-id-card__topbar">
        <div class="mjk-id-card__brand">
          <span class="mjk-id-card__brand-mark" aria-hidden="true">ID</span>
          <div><strong>Vidyarthi ID Studio</strong><small>Student ID Card Management</small></div>
        </div>
        <div class="mjk-id-card__top-actions">
          <span class="mjk-id-card__school-label">आदर्श विद्या मंदिर सीनियर सेकेंडरी स्कूल</span>
          <button type="button" class="mjk-id-card__quiet" data-id-lang="hi">हिंदी</button>
          <button type="button" class="mjk-id-card__quiet" data-id-lang="en">English</button>
          <button type="button" class="mjk-id-card__login">Admin / School Login</button>
        </div>
      </header>

      <div class="mjk-id-card__layout">
        <aside class="mjk-id-card__sidebar" aria-label="ID Card menu">
          <div class="mjk-id-card__side-heading"><span>कार्य मेनू</span><span class="mjk-id-card__live-dot"></span></div>
          <nav class="mjk-id-card__nav">
            <button type="button" class="mjk-id-card__nav-btn is-active" data-id-tab="records"><span>♙</span><span>विद्यार्थी रिकॉर्ड</span><b>0</b></button>
            <button type="button" class="mjk-id-card__nav-btn" data-id-tab="studio"><span>▣</span><span>ID Card व A4 (10 कार्ड) प्रिंट</span></button>
            <button type="button" class="mjk-id-card__nav-btn" data-id-tab="history"><span>◷</span><span>स्कूल कार्ड इतिहास</span><b>0</b></button>
            <button type="button" class="mjk-id-card__nav-btn" data-id-tab="backup"><span>▤</span><span>Excel एक्सपोर्ट व बैकअप</span></button>
            <button type="button" class="mjk-id-card__nav-btn" data-id-tab="settings"><span>⚙</span><span>डिज़ाइन, Logo व Sign</span></button>
          </nav>

          <section class="mjk-id-card__admin-card">
            <div class="mjk-id-card__admin-title"><span>♢ Admin / School</span><span class="mjk-id-card__lock">🔒 लॉक</span></div>
            <p>स्कूल की जानकारी और ID Card डिज़ाइन प्रबंधित करें।</p>
            <button type="button" class="mjk-id-card__admin-login">↪ Admin / School Login</button>
          </section>

          <section class="mjk-id-card__side-settings">
            <label>भाषा चुनें (Language)</label>
            <div class="mjk-id-card__choice"><button type="button" class="is-selected" data-id-lang="hi">हिंदी</button><button type="button" data-id-lang="en">English</button></div>
            <label>कार्ड ओरिएंटेशन (Orientation)</label>
            <div class="mjk-id-card__choice"><button type="button" class="is-selected" data-id-orientation="portrait">Portrait</button><button type="button" data-id-orientation="landscape">Landscape</button></div>
            <dl class="mjk-id-card__stats">
              <div><dt>कुल विद्यार्थी:</dt><dd>—</dd></div>
              <div><dt>कुल कक्षाएँ:</dt><dd>—</dd></div>
              <div><dt>फोटो उपलब्ध:</dt><dd>—</dd></div>
            </dl>
          </section>
        </aside>

        <main class="mjk-id-card__main">
          <div class="mjk-id-card__breadcrumb">आदर्श विद्या मंदिर सीनियर सेकेंडरी स्कूल <span>/</span> <strong>विद्यार्थी रिकॉर्ड</strong></div>
          <section class="mjk-id-card__page is-active" data-id-page="records">
            <div class="mjk-id-card__page-heading"><div><h1>विद्यार्थी रिकॉर्ड व प्रबंधन</h1><p>कक्षा और रोल नंबर के अनुसार रिकॉर्ड खोजें, जोड़ें और प्रिंट करें।</p></div><button type="button" class="mjk-id-card__primary" disabled>＋ नया विद्यार्थी</button></div>
            <div class="mjk-id-card__placeholder"><span class="mjk-id-card__placeholder-icon">♙</span><h2>विद्यार्थी रिकॉर्ड स्क्रीन</h2><p>अगले चरण में यहाँ सर्च, क्लास फ़िल्टर, विद्यार्थी जोड़ने का फ़ॉर्म और रिकॉर्ड टेबल बनेगी।</p></div>
          </section>
          <section class="mjk-id-card__page" data-id-page="studio"><div class="mjk-id-card__page-heading"><div><h1>ID Card स्टूडियो व A4 प्रिंट</h1><p>Portrait / Landscape कार्ड और 10 कार्ड वाली A4 शीट।</p></div></div><div class="mjk-id-card__placeholder"><h2>ID Card Studio</h2><p>यह स्क्रीन अगले चरण में बनेगी।</p></div></section>
          <section class="mjk-id-card__page" data-id-page="history"><div class="mjk-id-card__page-heading"><div><h1>अलग-अलग स्कूल का ID Card इतिहास</h1><p>स्कूल के अनुसार पुराने प्रिंट और बदलाव का इतिहास।</p></div></div><div class="mjk-id-card__placeholder"><h2>History Log</h2><p>यह स्क्रीन अगले चरण में बनेगी।</p></div></section>
          <section class="mjk-id-card__page" data-id-page="backup"><div class="mjk-id-card__page-heading"><div><h1>Excel एक्सपोर्ट व बैकअप</h1><p>रिकॉर्ड एक्सपोर्ट और बैकअप प्रबंधन।</p></div></div><div class="mjk-id-card__placeholder"><h2>Excel व Backup</h2><p>यह स्क्रीन अगले चरण में बनेगी।</p></div></section>
          <section class="mjk-id-card__page" data-id-page="settings"><div class="mjk-id-card__page-heading"><div><h1>ID Card डिज़ाइन, स्कूल Logo व Principal Sign</h1><p>स्कूल की पहचान, कार्ड टेम्पलेट और प्रिंट सेटिंग।</p></div></div><div class="mjk-id-card__placeholder"><h2>Design & School Settings</h2><p>यह स्क्रीन अगले चरण में बनेगी।</p></div></section>
        </main>
      </div>
    </div>
  `;

  const navButtons = [...root.querySelectorAll("[data-id-tab]")];
  const pages = [...root.querySelectorAll("[data-id-page]")];
  const breadcrumb = root.querySelector(".mjk-id-card__breadcrumb strong");
  const labels = {
    records: "विद्यार्थी रिकॉर्ड",
    studio: "ID Card स्टूडियो व A4 प्रिंट",
    history: "अलग-अलग स्कूल का ID Card इतिहास",
    backup: "Excel एक्सपोर्ट व बैकअप",
    settings: "ID Card डिज़ाइन, स्कूल Logo व Principal Sign"
  };

  function openTab(id) {
    navButtons.forEach(button => {
      const active = button.dataset.idTab === id;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-current", active ? "page" : "false");
    });
    pages.forEach(page => page.classList.toggle("is-active", page.dataset.idPage === id));
    if (breadcrumb) breadcrumb.textContent = labels[id] || labels.records;
  }

  navButtons.forEach(button => button.addEventListener("click", () => openTab(button.dataset.idTab)));

  root.querySelectorAll("[data-id-orientation]").forEach(button => {
    button.addEventListener("click", () => {
      root.querySelectorAll("[data-id-orientation]").forEach(item => item.classList.toggle("is-selected", item === button));
    });
  });

  root.querySelectorAll("[data-id-lang]").forEach(button => {
    button.addEventListener("click", () => {
      root.querySelectorAll("[data-id-lang]").forEach(item => item.classList.toggle("is-selected", item.dataset.idLang === button.dataset.idLang));
    });
  });

  return { root, openTab, destroy() { root.replaceChildren(); delete root.dataset.initialized; } };
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", () => initIdCardModule(), { once: true });
} else {
  initIdCardModule();
}
