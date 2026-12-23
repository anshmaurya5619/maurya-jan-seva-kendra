/**
 * New ID Card workspace shell.
 * This is a clean implementation; no legacy ID Card code is used.
 */
const ROOT_ID = "mjkIdCardWorkspaceMount";

export function initIdCardModule(root = document.getElementById(ROOT_ID)) {
  if (!root || root.dataset.initialized === "true") return null;

  root.classList.add("mjk-id-card");
  root.dataset.initialized = "true";
  root.innerHTML = `
    <header class="mjk-id-card__header">
      <div>
        <p class="mjk-id-card__eyebrow">MAURYA JAN SEVA KENDRA</p>
        <h2 class="mjk-id-card__title">नया ID Card सिस्टम</h2>
        <p class="mjk-id-card__intro">यह नया कार्यक्षेत्र है। इसे पुराने सिस्टम से अलग, चरण-दर-चरण बनाया जाएगा।</p>
      </div>
      <span class="mjk-id-card__status">नया मॉड्यूल</span>
    </header>
    <section class="mjk-id-card__empty" aria-label="ID Card workspace status">
      <div class="mjk-id-card__symbol" aria-hidden="true">ID</div>
      <h3>कार्यस्थल तैयार है</h3>
      <p>अभी कोई पुराना रिकॉर्ड या पुराना डिजाइन यहाँ नहीं जोड़ा गया है।</p>
    </section>
  `;

  return {
    root,
    destroy() {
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
