# LUMI multilingual implementation plan
> Required: native implementation in isolated sandbox, test each stage.
**Goal:** four languages with unchanged story progress.
**Architecture:** typed language state; display-only dictionaries keyed by canonical text; independent per-episode language overlays bound to stable graph IDs.
**Tech stack:** React/TypeScript, existing Vite/Vitest/Playwright.
**Spec:** docs/superpowers/specs/2026-12-28-multilingual-design.md

1. Test supported Telegram locale normalization, preference persistence, safe fallback and translation templates. Add locale state and UI settings.
2. Translate catalogue, menus, payment and reread labels; keep underlying status, prices and identifiers unchanged. Test screen switching.
3. Build validator that permits only localized display fields and rejects missing/extra text fields or changed identifiers. Translate and review all 11 episodes (49k source words), recap and share text. Enable locale per whole episode only when complete.
4. Verify each language at 320/390 px, progressive save and reread, payment copy/route unchanged. Record source and coverage, then request permission to release.
