# New ID Card module

This directory is the clean starting point for the new ID Card frontend.

## Non-negotiable boundaries
- Build every ID Card screen and behavior from scratch.
- Do not copy or restore code, styles, markup, assets, or interaction patterns from the removed legacy ID Card system.
- Keep all selectors under the `.mjk-id-card` namespace. Never style global elements such as `body`, `button`, `input`, or `:root`.
- Keep module behavior inside this directory and expose only the small public entry point from `index.js`.
- Do not change Firebase configuration, authentication, Firestore rules, collections, existing records, or other backend behavior without separate explicit approval.
- Do not modify unrelated website pages or features.

## Files
- `index.js`: module entry point and lifecycle.
- `styles.css`: isolated styles, scoped to the module root.

## Integration
The main website loads this module through a dedicated hidden mount point. The module must remain inert until its mount point is explicitly made visible and a future ID Card feature is implemented.
