# Vidyarthi ID Studio — isolated frontend module

This is a fresh ID Card module in its own folder. It does not restore or reuse the removed ID Card frontend.

## Current functionality

### Student Records
- Six sample records are supplied for visual preview.
- Search by student name, roll number, father's name, mobile, address, or class.
- Filter by class and sort by class/roll, roll number, or name.
- Add/edit student details in a modal; attach a photo by upload or camera.
- Delete preview records.
- New records, edits, and photo changes refresh the Studio gallery immediately.

### ID Card Studio and A4
- Shows one rendered card for every student record.
- Uses the selected school name, academic session, logo, principal signature, student photo, class/roll, and available student details.
- Applies the selected template, orientation, theme, typography, colors, language, and QR/barcode visibility to every gallery card.
- Search/filter/sort the Studio gallery independently from Student Records.
- Switch between card gallery and A4 sheet preview, grouped in batches of up to 10 cards per page.
- Individual actions: live preview, print, Save PDF (through the browser print dialog), Save PNG, and edit.
- Bulk A4 print creates one print job with up to 10 cards on each sheet.
- QR content is limited to the internal record ID, roll number, and class; it does not encode the student's phone, date of birth, or address.
- QR and Code 128 generation use the qrcodejs and JsBarcode browser libraries loaded from jsDelivr. PNG export uses html2canvas.

### Shared entry point
The module exposes `window.mjkIdCardStudio.upsertStudent(record)` and the custom event `mjk:id-card:upsert`. Other authenticated ID Card entry points can send a record through this interface; the Studio uses the same in-memory records array and rerenders the gallery.

Example:
```js
window.mjkIdCardStudio?.upsertStudent({
  id: "school-record-id",
  name: "विद्यार्थी का नाम",
  cls: "9-B",
  roll: "201",
  father: "पिता का नाम",
  dob: "2013-01-19",
  phone: "9876543210",
  address: "पता",
  photo: ""
});
```

## Data and security boundary

All six sample rows and add/edit/delete/photo operations are still frontend Preview Mode data held only in browser memory. They reset after a full page reload and are not written to localStorage, Firebase, Firestore, APIs, or any remote service. The new Studio does not change Firebase configuration, Firestore rules, existing website authentication, billing, payment, or unrelated website features.

Persistent multi-user records, school-level data isolation, and server-side authorization require a separately reviewed data-source and rules change. They are intentionally not claimed by this frontend-only change.

## Folder ownership
- `index.js`: isolated page shell, student records, Studio gallery, card rendering, per-card actions, and A4 print/export.
- `styles.css`: scoped ID Card module styling and existing live designer.
- `studio.css`: scoped card gallery, A4 sheet, responsive studio, and full-viewport ID Card workspace styles.
- `README.md`: module scope and data boundary.

## Integration boundary
The host website exposes one mount point: `#mjkIdCardWorkspaceMount`. The module is loaded from this folder. Keep the module's code and CSS scoped to `.mjk-id-card`; do not add global page styles here.
