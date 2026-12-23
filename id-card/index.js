/**
 * New ID Card frontend module.
 * This file intentionally contains no legacy ID Card implementation.
 * Add new functionality here only, keeping it isolated from the host website.
 */

const ROOT_ID = "idCardModuleRoot";

export function initIdCardModule(root = document.getElementById(ROOT_ID)) {
  if (!root) return null;

  root.classList.add("mjk-id-card");
  root.dataset.module = "id-card";
  root.dataset.moduleVersion = "1";

  // New ID Card UI will be mounted here after its requirements and screens
  // are designed. Keep this entry point inert until then.
  return {
    root,
    destroy() {
      delete root.dataset.module;
      delete root.dataset.moduleVersion;
      root.classList.remove("mjk-id-card");
      root.replaceChildren();
    }
  };
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", () => initIdCardModule(), { once: true });
} else {
  initIdCardModule();
}
