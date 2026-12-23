# Vidyarthi ID Studio — new frontend module

This module is a fresh, isolated ID Card frontend. It does not reuse the removed ID Card implementation.

## Current phase: Student Records UI
- Six visual preview rows are provided from the supplied design reference.
- Search by student name, roll number, father's name, mobile number, address, or class.
- Filter by class and sort by class/roll, roll number, or name.
- Select individual/all visible rows and use the pagination controls.
- Add and edit student details in a modal form.
- Remove a preview row, attach a photo from the device, or launch the camera input.
- Row print/PDF controls route to the future Studio screen; actual card rendering and export are a later phase.

## Important data boundary
All six rows are frontend preview data. New/edit/delete/photo actions exist only in browser memory. They are lost on reload and are not written to localStorage, Firebase, Firestore, or any remote service. The data source and permissions must be agreed before a later backend integration.

## Folder ownership
- `index.js`: page shell, internal navigation, student list interactions, in-memory preview state and form handling.
- `styles.css`: ID Card styles scoped to `.mjk-id-card`, plus a narrowly scoped host-page rule for `#appShell.mjk-id-card-fullscreen` so only the dedicated ID Card page hides the host sidebar/header and receives full width.
- `README.md`: module scope and implementation boundaries.

## Integration boundary
The host website includes one mount point: `#mjkIdCardWorkspaceMount`. The module is loaded by a separate stylesheet and ES module script from this folder. Keep all code inside this module unless a narrowly scoped host integration change is required.

## Non-negotiable rules
- Do not restore, copy, or adapt any old ID Card HTML, CSS, JavaScript, assets, or interaction logic.
- Do not write global CSS selectors or change global page typography, body, buttons, inputs, or root variables. The only host layout exception is the unique `mjk-id-card-fullscreen` state, toggled while the ID Card page is active and removed when leaving it.
- Do not edit the website's existing authentication, Firebase configuration, Firestore rules, collections, or data.
- Do not modify unrelated website features.
- Finish and verify one screen/feature before starting the next.
