# Memory for Two E1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: use superpowers:executing-plans.

**Goal:** Deliver complete original first chapter in isolated sandbox.
**Architecture:** Add standalone story JSON, scenes/assets, catalog, runtime, recap/rewind target. Existing engine and API; isolate unpublished paid season.
**Tech stack:** TypeScript, React, Vitest, Deno, Playwright.
**Spec:** docs/superpowers/specs/2026-12-28-memory-for-two-design.md
**Global constraints:** base 088c67a; no production, billing price, DB migrations or changes to existing two stories; chapter E2–E5 in development; original art and progressive reading.
**Review focus:** earliest choice; all choice paths terminate and carry distinct flags; correct story ID persistence; no season invoices; paid replay existing rules and no reset without confirmation; small-phone controls.

### Task 1: New episode and integration
- [ ] RED test runtime/catalog, all paths, flags, art, recap/rewind, first choice, no paid season product; Deno route test valid status and impossible season invoice.
- [ ] Implement memory-for-two-s1-e1 (mem_ep1_city to mem_ep1_end), 4 choices with 3 branches, scene-specific CG, fresh manifest; runtime/catalog/recap/replay. Existing score fields scoped to story: junhoScore→Kael, taeyunScore→Rei, truthScore→verified evidence. Prefix flags mem_.
- [ ] No season invoice until price approval: special authenticated status for exact pilot story/season with owned false, priceStars 0 (informational), UI first episode free/remaining in development; seasonAccess remains unsupported, paid replay remains normal.
- [ ] GREEN tests, validators and build. Browser paths: start, each first choice, save/reload and separate story, all paths end, recap no writes, reduced motion and screenshots 320/390.
