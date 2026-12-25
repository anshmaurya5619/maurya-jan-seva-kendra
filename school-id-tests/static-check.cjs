const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const os = require('node:os');

const root = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const rules = fs.readFileSync(path.join(root, 'firestore.rules'), 'utf8');
const moduleSource = fs.readFileSync(path.join(root, 'id-card/index.js'), 'utf8');
const studioCss = fs.readFileSync(path.join(root, 'id-card/studio.css'), 'utf8');
const moduleCss = fs.readFileSync(path.join(root, 'id-card/styles.css'), 'utf8');
const responsiveCss = fs.readFileSync(path.join(root, 'assets/responsive-layout.css'), 'utf8');

function check(condition, message) { assert.ok(condition, message); }

// Host application and preserved non-ID-card functionality.
check(html.includes('id="appShell"') && html.includes('id="page-dashboard"'), 'Authenticated dashboard must remain present');
check(!html.includes('आपका 12 घंटे का Login Session समाप्त हो गया है'), 'Expired-session login page must not show a redundant expiry notice');
check(html.includes("localStorage.removeItem('mjkLastAppPage')}catch(_){}await signInWithEmailAndPassword"), 'A fresh login must start at the dashboard instead of restoring an old deep link');
check(html.includes('id="page-billing"') && /function showPage\(page(?:,[^)]*)?\)/.test(html), 'Existing billing and page navigation must remain present');
check(html.includes('id="cscKendraNav"') && html.includes("doc(db,'cscKendraLinks'"), 'Existing CSC Kendra manager must remain present');
check(html.includes('function dateInputValue()') && html.includes('function storedDateKey(value)'), 'Existing India-local bill date handling must remain present');
check(rules.includes('match /cscKendraLinks/{linkId}'), 'Existing CSC Kendra rules must remain present');
check(rules.includes('match /{document=**} { allow read, write: if false; }'), 'Firestore default-deny rule must remain');

// The new ID Card route belongs to the authenticated workspace, not outside it.
const appShellStart = html.indexOf('id="appShell"');
const idCardPage = html.indexOf('id="page-id-card"');
const footer = html.indexOf('<footer', idCardPage);
check(appShellStart >= 0 && idCardPage > appShellStart && footer > idCardPage, 'ID Card page must be mounted inside the authenticated app before the footer');
check(html.includes('id="mjkIdCardWorkspaceMount"'), 'Dedicated ID Card mount point must exist');
check(html.includes("classList.toggle('mjk-id-card-fullscreen',page==='id-card')"), 'ID Card navigation must activate full-screen mode');
check(/\.\/id-card\/index\.js\?v=\d{8}-\d+/.test(html), 'Current isolated ID Card module must be cache-busted');
check(html.includes('./assets/responsive-layout.css?v=20261224-4'), 'Current responsive layout overrides must be cache-busted');

// The old ID Card frontend was intentionally replaced; the new module is isolated.
check(moduleSource.includes('function renderStudioCards()') && moduleSource.includes('data-studio-gallery'), 'Studio gallery must render student cards');
check(moduleSource.includes('ID Card स्टूडियो व A4 (10 कार्ड) प्रिंट') && !moduleSource.includes('data-action="login"'), 'Reference header must omit redundant login control');
check(moduleSource.includes('openTab(labels[restoredUiState.activeTab] ? restoredUiState.activeTab : "records"'), 'ID Card route must restore the last valid tab or default to the Studio gallery');
check(moduleSource.includes('data-action="toggle-menu"') && moduleSource.includes('data-id-tab="records"'), 'Reference hamburger must retain the ID Card navigation drawer');
check(moduleSource.includes('function printStudioCards') && moduleSource.includes('i+=10'), 'A4 print must group up to ten cards per sheet');
check(moduleSource.includes('function renderStudentCardPdf') && moduleSource.includes('data-action="download-student"') && !moduleSource.includes('data-action="studio-png"'), 'Student card export must use PDF rather than PNG');
check(moduleSource.includes('mjk:id-card:upsert') && moduleSource.includes('upsertStudent: upsertExternalStudent'), 'Other ID Card entry points must be able to sync records');
check(moduleSource.includes('function initIdCardModule') && moduleSource.includes('destroy()'), 'ID Card module must have an isolated lifecycle');
check(html.includes('window.mjkIdCardBackend') && html.includes('onSnapshot'), 'Authenticated Firebase bridge must expose live Firestore operations');
check(moduleSource.includes('initializeBackend()') && moduleSource.includes('listenStudents'), 'ID Card module must subscribe to live Firestore records');
check(moduleSource.includes('void initializeBackend();'), 'ID Card module mount must actually start authenticated Firestore initialization');
check(moduleSource.includes('data-action="back-to-records"') && moduleSource.includes('action === "back-to-records"'), 'Every ID Card subpage must provide an in-module return to Student Records');
check(moduleSource.includes('data-action="exit-to-dashboard"') && moduleSource.includes('action === "exit-to-dashboard"') && html.includes("addEventListener('mjk:id-card:exit'"), 'ID Card main screen must provide a working Dashboard exit action');
check(moduleSource.includes('class="mjk-id-card__quiet" data-action="exit-to-dashboard"') && moduleCss.includes('.mjk-id-card__topbar>.mjk-id-card__quiet{') && moduleCss.includes('.mjk-id-card__topbar{\n  display:flex!important;'), 'Dashboard exit must use the same compact Back control style and a flex-based responsive header');
check(moduleCss.includes('.mjk-id-card__topbar>[data-action="exit-to-dashboard"]{') && moduleCss.includes('background:#eef4ff;') && moduleCss.includes('box-shadow:inset 2px 0 0 #e7b84b;'), 'Dashboard exit should be subtly highlighted without changing its compact dimensions');
check(moduleCss.includes('min-height:42px;') && moduleCss.includes('font-size:13px;') && moduleCss.includes('@media(max-width:680px){\n  .mjk-id-card__nav-btn{\n    min-height:44px;'), 'ID Card menu items should be more readable and easier to tap on mobile');
check(moduleSource.includes('mjkIdCardInternal') && moduleSource.includes('openTab("records", { scroll: false, history: false })'), 'Browser back from an ID Card subpage must return to ID Card records before leaving the module');
check(html.includes("localStorage.removeItem('mjkLastAppPage')}catch(_){}await signInWithEmailAndPassword"), 'Fresh login must land on dashboard while valid-session refresh restores the saved page');
check(html.includes("onSnapshot(query(collection(db,'schoolIdCards'),where('schoolId','==',schoolId))") && html.includes('async scanRecovery(selectedSchoolId,selectedSchoolName)') && html.includes("getDocs(collection(db,'schoolIdCards'))"), 'Live records must be school-filtered and legacy recovery must use an explicit read-only audit');
check(html.includes('uniqueSelectedName=!!selected&&matchingSchools.length===1') && html.includes('registeredIds.has(sid)'), 'Recovery audit must distinguish unique school-name matches and registered school IDs');
check(html.includes('async listHistory(schoolId)'), 'ID Card history must load only the selected school Firestore audit events');
check(moduleSource.includes('function loadHistory()') && moduleSource.includes('data-history-list'), 'ID Card history screen must render real audit events');
check(moduleSource.includes('if(!backendApi||!backendSchoolId)') && !moduleSource.includes('if(!backendConnected||!backendApi||!backendSchoolId)'), 'History must not fail while the student live listener is still taking its first snapshot');
check(moduleSource.includes('function exportStudentCsv()') && moduleSource.includes('function exportStudentJson()'), 'CSV and JSON backup actions must be implemented');
check(!moduleSource.includes('यह स्क्रीन अलग चरण में बनेगी'), 'ID Card history and backup pages must not remain placeholders');
check(moduleSource.includes('backendApi.createStudent') && moduleSource.includes('backendApi.updateStudent') && moduleSource.includes('backendApi.softDeleteStudent'), 'Student create, update, and delete must persist to Firestore');
check(moduleSource.includes('backendApi.saveSchool') && moduleSource.includes('queueSettingsSave'), 'School design and settings must persist to Firestore');
check(!moduleSource.includes('PREVIEW_RECORDS') && !moduleSource.includes('Preview Mode'), 'Fake preview student records and preview-only messaging must be removed');
check(rules.includes('match /schoolIdCards/{cardId}') && rules.includes('match /schoolIdSchools/{schoolId}'), 'Firestore ID Card and school registry rules must remain enabled');
check(!moduleSource.includes('schoolIdForm'), 'Removed legacy ID Card frontend must not be restored');
check(studioCss.includes('.mjk-studio-grid') && studioCss.includes('.mjk-studio-sheet--landscape'), 'Studio gallery and A4 layout styles must exist');
check(moduleSource.includes('button.setAttribute("aria-pressed",String(active))') && moduleSource.includes('if (button.dataset.studioView)') && moduleSource.includes('if (!["cards", "a4"].includes(nextView)) return;'), 'Studio view buttons must update a single explicit active state on click');
check(moduleSource.includes('if (button.dataset.studioView)') && moduleSource.includes('studioView = nextView;') && moduleSource.includes('studioView\n'), 'A4 sheet and card-list buttons must switch views, update highlight, and persist the selected view');
check(studioCss.includes('.mjk-id-card .mjk-studio-btn.mjk-studio-btn--selected') && studioCss.includes('background:#203f86!important;') && studioCss.includes('color:#fff!important;'), 'Selected studio toolbar buttons must retain strong visible contrast');
check(html.includes('./id-card/studio.css?v=20261225-48'), 'Updated studio toolbar CSS must be cache-busted');
check(moduleCss.includes('.mjk-id-card'), 'Module stylesheet must be scoped to the ID Card module');
check(responsiveCss.includes('#appShell.mjk-id-card-fullscreen>.sidebar{display:none!important}'), 'Full-screen ID Card route must hide the host dashboard sidebar');
check(responsiveCss.includes('#appShell.mjk-id-card-fullscreen #page-id-card{display:block!important'), 'Full-screen ID Card route must render inside the host workspace');
check(responsiveCss.includes('body:has(#appShell.mjk-id-card-fullscreen) > .topbar{display:none!important}'), 'Full-screen ID Card route must hide the host public header');

// Parse the isolated ES module with Node before publishing.
const syntaxPath = path.join(os.tmpdir(), 'mjk-id-card-module-' + process.pid + '.mjs');
try {
  fs.writeFileSync(syntaxPath, moduleSource, 'utf8');
  const result = spawnSync(process.execPath, ['--check', syntaxPath], { encoding: 'utf8' });
  assert.equal(result.status, 0, 'ID Card module JavaScript syntax: ' + (result.stderr || result.stdout || 'unknown error'));
} finally {
  try { fs.unlinkSync(syntaxPath); } catch (_) {}
}

check(html.includes('async scanRecovery(selectedSchoolId,selectedSchoolName)') && html.includes("format:'MJK-ID-CARD-RECOVERY-AUDIT'") && moduleSource.includes('कोई डेटा अपने-आप नए स्कूल में नहीं जोड़ा जाएगा'), 'Legacy recovery must be an explicit read-only audit before any record migration');
check(html.includes('uniqueSelectedName=!!selected&&matchingSchools.length===1') && html.includes('registeredIds.has(sid)'), 'Recovery audit must not auto-assign records across registered schools');
check(html.includes('async listHistory(schoolId)') && html.includes("where('schoolId','==',schoolId)") && !html.includes("where('schoolName','==',String(schoolName"), 'History must include only the selected school records');
check(moduleSource.includes('applyIdCardPreference("labelLanguage", button.dataset.idLang)') && moduleSource.includes('function applyIdCardPreference(key, value)') && moduleSource.includes('renderLiveCard();\n    renderStudioCards();'), 'Language changes must refresh the live preview and all Studio cards');
check(html.includes('async restoreStudent(id,schoolId)') && html.includes("action:'restored'"), 'Deleted student cards must be restorable only within their selected school with an audit event');
check(moduleSource.includes('data-action="restore-student"') && moduleSource.includes('backendApi.restoreStudent(id,backendSchoolId)'), 'History screen must expose and execute school-scoped restore for deleted cards');

check(moduleSource.includes('पहले ऊपर से स्कूल चुनें; फिर CSV Export करें।') && moduleSource.includes('पहले ऊपर से स्कूल चुनें; फिर JSON Backup बनाएँ।'), 'Backup actions must distinguish missing school selection from a database outage');
check(moduleSource.includes('schoolName: settings.schoolName || backendSchool?.name') && moduleSource.includes('stampImage: settings.stampImage || ""'), 'Resetting visual settings must preserve selected school identity and official assets');
check(moduleSource.includes('currentPage += 1; renderRecords(); saveIdCardUiState();'), 'Pagination changes must persist the current page state');
// Every visible action button must have a delegated click-handler branch.
const actionNames = [...new Set([...moduleSource.matchAll(/data-action=["']([^"']+)["']/g)].map(match => match[1]))];
const clickHandlerStart = moduleSource.indexOf('function handleClick(event)');
const clickHandlerEnd = moduleSource.indexOf('const schoolSelector=', clickHandlerStart);
const clickHandler = moduleSource.slice(clickHandlerStart, clickHandlerEnd);
for (const action of actionNames) {
  check(clickHandler.includes('"'+action+'"') || clickHandler.includes("'"+action+"'"), 'Visible ID Card action must be handled: '+action);
}
check(moduleSource.includes('function scanRecovery()') && moduleSource.includes('backendApi.scanRecovery('), 'Recovery button must call the database audit function');
check(moduleSource.includes('new window.QRCode(qr') && moduleSource.includes('function applyStudioCardSettings'), 'Live preview and Studio cards must generate real QR codes');
check(html.includes('async scanRecovery(selectedSchoolId,selectedSchoolName)') && html.includes('getDocs(collection(db,\'schoolIdCards\'))'), 'Recovery audit must read actual Firestore student records');



check(moduleSource.includes('data-count-studio>0</b>') && moduleSource.includes('data-count-history>0</b>') && moduleSource.includes('$("[data-count-studio]").textContent = String(records.length);'), 'ID Card menu must display live record/card counts and a database-loaded history count');
check(moduleSource.includes('labelLanguage: "hi"') && moduleSource.includes('mjk-id-card__preference-active') && moduleSource.includes('aria-pressed", String(active)'), 'Hindi or English must always have an explicit selected state and update accessible pressed state');
check(moduleCss.includes('.mjk-id-card .mjk-id-card__top-actions [data-id-lang].is-selected') && moduleCss.includes('background:#203f86!important;') && moduleCss.includes('color:#fff!important;'), 'Selected language and orientation controls must remain visibly highlighted');

check(moduleSource.includes('if (button.dataset.idLang)') && moduleSource.includes('applyIdCardPreference("labelLanguage", button.dataset.idLang);') && moduleSource.includes('if (button.dataset.idOrientation)') && moduleSource.includes('applyIdCardPreference("orientation", button.dataset.idOrientation);'), 'Language and orientation buttons must be handled by the root capture click handler');
check(moduleSource.includes('card.dataset.orientation = settings.orientation;') && moduleSource.includes('renderStudioCards();') && moduleSource.includes('const useEnglishLabels = settings.labelLanguage === "en"'), 'Preference changes must update live card labels and orientation rendering');
check(html.includes('./id-card/index.js?v=20261225-81'), 'The deployed page must request the new ID Card script cache version');

check(moduleSource.includes('localStorage.setItem("mjk-id-card-selected-school-v1",school.id)') && moduleSource.includes('function applySchoolSettings(school)') && moduleSource.includes('settings={...defaultSchoolSettings};'), 'Manual school choice must persist and each school must load isolated saved settings');
check(html.includes("localStorage.getItem('mjk-id-card-selected-school-v1')") && html.includes("schools.find(x=>x.id===savedSchoolId)"), 'The selected school must be restored on refresh for the active staff account');
check(html.includes("uniqueSelectedName=!!selected&&matchingSchools.length===1") && html.includes("category='unassignedMatch'") && html.includes("category='otherRegisteredSchool'") && !html.includes("where('schoolName','==',String(schoolName"), 'Legacy recovery must classify old records for review and never merge them into the selected school live list');
check(html.includes('stopCurrent=onSnapshot') && html.includes('if(stopCurrent)stopCurrent()') && !html.includes('stopLegacy=onSnapshot'), 'Only the selected school listener may update the student list and it must stop on school switch');
check(moduleSource.includes('$("[data-count-studio]").textContent = String(records.length);') && moduleSource.includes('records=items.map(firestoreRecord);'), 'Menu ID Card count must follow the selected school live database records');
check(html.includes('./id-card/index.js?v=20261225-81'), 'Page must request the refreshed ID Card script');

check(html.includes("(schools.length===1?schools[0]:null)") && !html.includes("||schools[0]") && !html.includes("await setDoc(ref,{name,schoolAddress:''"), 'A stale school selection must not silently choose or create a replacement school; keep the registered list intact');

check(html.includes("mjk:id-card:backend-ready") && html.includes("dispatchEvent(new Event('mjk:id-card:backend-ready'))"), 'Host Firebase bridge must announce readiness to the isolated ID Card module');
check(moduleSource.includes('function waitForIdCardBackendBridge(timeoutMs=15000)') && moduleSource.includes('await waitForIdCardBackendBridge()') && moduleSource.includes('window.setInterval(check,50)'), 'ID Card startup must wait for the host Firebase bridge instead of failing on module load order');
check(moduleSource.includes('selector.innerHTML=\'<option value="">स्कूल चुनें</option>\'+availableSchools.map') && moduleSource.includes('availableSchools.length>1'), 'The school selector must render all registered schools even when no school is automatically selected');
check(!html.includes("await setDoc(ref,{name,schoolAddress:''"), 'Opening ID Card must never create a placeholder school when the registry is empty');
check(html.includes('./id-card/index.js?v=20261225-81'), 'The page must load the bridge-race-safe ID Card module version');


check(moduleSource.includes('["father", record.father], ["mother", record.mother], ["dob", record.dob]') && moduleSource.includes('detailFields.map(([key, value])'), 'Card detail rows must render in a fixed semantic order regardless of data-entry order');
check(moduleSource.includes('data-density="\' + density') && moduleSource.includes('card.dataset.density ='), 'Card density must adapt to optional-field count and long text without changing physical print dimensions');
check(moduleCss.includes('data-density="compact"') && moduleCss.includes('data-density="dense"') && moduleCss.includes('overflow-wrap:anywhere'), 'Compact and dense card layouts must prevent long details from overlapping or clipping');


check(moduleSource.includes('syncStudentOrientationControls();') && moduleSource.includes('item.classList.toggle("mjk-id-card__preference-active", active)') && moduleSource.includes('item.setAttribute("aria-pressed", String(active))'), 'Portrait and Landscape controls must expose the active state consistently to sighted and assistive users');
check(moduleCss.includes('.mjk-student-orientation-options button[aria-pressed="true"]') && moduleCss.includes('✓ चुना गया') && moduleCss.includes('background:linear-gradient(135deg,#203f86,#3159a2)'), 'The selected orientation must have a strong blue highlight and explicit selected indicator');
check(moduleSource.includes("if ($('[data-id-page=\"studio\"]')?.classList.contains(\"is-active\")) renderStudioCards();"), 'Changing orientation outside the Studio must not rebuild the full student gallery and slow the form');
check(moduleSource.includes('styles.css",import.meta.url).href+"?v=20261225-48"') && html.includes('./id-card/index.js?v=20261225-81'), 'Updated orientation styling and script must bypass browser cache');

console.log('PASS: ID Card workspace, isolation, responsive routing, legacy recovery, history restore, and preserved host checks');

check(rules.includes('function canManageIdCardSchool(schoolId)') && rules.includes('schoolId.size() > 0') && rules.includes('exists(/databases/$(database)/documents/schoolIdSchools/$(schoolId))'), 'ID Card writes must target a registered school');
check(rules.includes('request.resource.data.schoolId == resource.data.schoolId') && rules.includes('canManageIdCardSchool(resource.data.schoolId)'), 'Student schoolId must be immutable and updates/deletes must remain inside the original school');
check(html.includes("where('schoolId','==',schoolId)") && !html.includes("where('schoolName','==',String(schoolName"), 'The live student list must use only the selected schoolId and never merge records by school name');
check(html.includes('softDeleteStudent(id,schoolId)') && html.includes('existing.data().schoolId!==schoolId'), 'Edit, delete, and restore operations must verify the target record belongs to the currently selected school');
check(rules.includes('getAfter(/databases/$(database)/documents/schoolIdCards/$(cardId)).data.schoolId'), 'Student history writes must be scoped to the parent card school');
check(rules.includes('allow read: if admin() || (active() && canManageIdCardSchool(resource.data.schoolId))'), 'Admins must retain read-only access to unassigned legacy records for the recovery audit');

check(moduleSource.includes('const openStudentModal=$("[data-student-modal]")') && moduleSource.includes('closeStudentForm();'), 'Changing schools must close any open student form to prevent saving one school student into another school');
check(moduleSource.includes('const targetSchoolId=backendSchoolId') && moduleSource.includes('saveSchool(targetSchoolId,targetSettings)'), 'Debounced school settings saves must capture their original school and settings snapshot');

check(moduleSource.includes('const targetSchoolId=backendSchoolId,targetSchool=backendSchool,targetSettings='), 'Student form submit must capture the selected school before asynchronous photo processing');
check(moduleSource.includes('if(backendSchoolId!==targetSchoolId)throw new Error('), 'A school switch during student save must stop the save instead of writing into the newly selected school');
check(rules.includes('allow read: if active() && canManageIdCardSchool(schoolId);') && rules.includes('allow create: if active() && canManageIdCardSchool(schoolId)'), 'School settings history must remain inside the matching school');
check(rules.includes('allow read: if active() && (admin() || profile().schoolId == schoolId);') && rules.includes('admin() || profile().schoolId == schoolId'), 'Admin school-list access and Worker school assignment must be scoped without granting cross-school access');
