# Vidyarthi ID Studio — isolated Firestore-backed module

This is a fresh, isolated ID Card Management module. It does not restore or reuse the removed legacy ID Card frontend.

## Live data behavior

- Uses the host website's existing Firebase Authentication and Firestore project through a narrow authenticated bridge.
- Only an active Admin or Worker session can read or change ID Card data.
- School registry/settings are stored in `schoolIdSchools/{schoolId}`.
- Student records are stored in `schoolIdCards/{cardId}` and streamed to the UI with Firestore `onSnapshot`.
- The module no longer seeds or displays fake sample students. The gallery shows actual non-deleted Firestore records for the selected school.
- Create, edit, photo upload/camera, soft delete, school details, logo, principal signature, uploaded template, orientation, theme, QR/barcode visibility, typography, and print settings persist to Firestore.
- Every create/update/delete writes a subcollection audit entry at `schoolIdCards/{cardId}/history/{historyId}`.
- Soft-deleted records are hidden from the active gallery; the stored record and audit trail remain.
- Student photos and school assets are compressed before storage to respect the existing Firestore document-field size limits.
- QR content is limited to the student record ID, roll number, and class. It does not encode phone, date of birth, or address.

## Student entry workflow

- New student entry opens a dedicated full-screen form with grouped student, guardian, contact, and photo sections.
- The form provides Portrait (54 × 85.6 mm) and Landscape (85.6 × 54 mm) card selection with a live preview.
- The preview scales to the available viewport using a resize observer; the entry layout switches between desktop columns and a mobile single-column flow.
- Hindi and English UI/card text use Noto Sans Devanagari and Noto Sans with system font fallbacks.
- Camera capture and image upload are available. Saving and adding the next student keeps the current class and suggests the next numeric roll number when existing class rolls are numeric.
- Individual student cards download and share as PDF. The Studio no longer exposes a PNG card-export action.

## ID Card Studio and A4

- Gallery cards render from the live Firestore student records and the selected school's saved settings.
- Search, class filters, sorting, Portrait/Landscape, themes, typography, QR/barcode selection, live preview, individual PDF download/share, browser print, and A4 sheets of up to 10 cards remain available.
- Firestore snapshots automatically refresh the records and gallery when data changes.

## Shared entry point

The module exposes `window.mjkIdCardStudio.upsertStudent(record)` and the custom event `mjk:id-card:upsert`. The upsert method is asynchronous and persists the record to the same Firestore collection used by the Studio.

Example:
```js
await window.mjkIdCardStudio?.upsertStudent({
  id: "source-record-id",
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

## Security and integration boundary

- The module reuses the existing Firebase project and the existing `schoolIdCards` / `schoolIdSchools` Firestore rules; it does not change the host Login, Billing, Payment, Dashboard, or unrelated features.
- Firestore remains default-deny outside explicitly declared collection rules.
- The module does not use localStorage or sessionStorage as a substitute for the database.
- If more than one school exists and the active account has no matching `schoolId`, the module stops with a clear message instead of silently loading another school's records.
- The currently selected school is the account's `schoolId`, the matching school registry entry, or the sole available school. If no registry exists, the module initializes the configured default school registry with blank address and phone fields rather than fabricated contact details.

## Folder ownership

- `index.js`: isolated UI, Firestore subscription, student CRUD, gallery, card rendering, exports, and A4 print.
- `styles.css`: scoped ID Card styling.
- `studio.css`: scoped gallery, A4 sheet, responsive Studio, and fullscreen workspace styles.
- `README.md`: module behavior and integration boundary.

The host website exposes `#mjkIdCardWorkspaceMount` and a narrow `window.mjkIdCardBackend` bridge backed by the existing Firebase Auth/Firestore instances. Keep the module code and CSS scoped to `.mjk-id-card`.
