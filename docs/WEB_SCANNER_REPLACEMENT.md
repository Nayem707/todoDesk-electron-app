# Form Assistant → Web Scanner Replacement

## 1. Form Assistant removal summary

Removed the Form Assistant feature end-to-end: Playwright-driven form detection/autofill UI, IPC, preload API, main services, repository, and `test:forms` script.

**User data:** migration **v16** drops `form_analyses` (Form Assistant history only). Todos, audits, quizzes, malware scans, etc. are untouched.

## 2. Shared dependencies preserved

| Asset | Still used by |
|-------|----------------|
| `electron/webAnalyze/urlSafety.js` | Web Scanner, Web Audit, Traceroute |
| `electron/webAnalyze/safeFetch.js` | Web Scanner, Web Audit |
| `electron/webAnalyze/errors.js` | Web Analyze tools |
| `electron/webAnalyze/browserSession.js` | **Web Audit only** (Playwright) |
| `playwright-core` | Web Audit (kept) |

## 3. Web Scanner architecture

HTTP-based security posture scan (no page JS execution), separate from Web Audit (SEO/a11y/perf via Playwright).

```
electron/webScanner/
  webScannerService.js   # start/cancel/history/export
  scanRunner.js          # orchestration
  findings.js            # finding model + score
  analyzers/             # tls, headers, cookies, dns, exposure, technology, reputation
electron/database/webScannerRepository.js
```

## 4. New modules and files

- Main: `electron/webScanner/**`, `webScannerRepository.js`
- Renderer: `src/pages/webanalize/scanner/WebScannerPage.tsx`, `hooks/useWebScanner.ts`, `services/webScannerService.ts`, `types/webScanner.ts`
- Tests: `scripts/test-web-scanner.mjs`
- Docs: this file

## 5. Removed modules and files

- `electron/formAssistant/**`
- `electron/database/formAnalysisRepository.js`
- `src/pages/FormAssistantPage.tsx`, hooks/services/types/components for Form Assistant
- `scripts/test-form-assistant.mjs`
- Preload `formAssistantAPI` / IPC `formAssistant:*`

## 6. Database migration details

- **v16** `replace-form-assistant-with-web-scanner`: `DROP TABLE IF EXISTS form_analyses`; create `web_scans`.
- Historical migration **v6** still creates `form_analyses` for upgrade path from ancient DBs; v16 removes it.

## 7. New dependencies

**None.** Uses Node `tls`/`dns`, existing `safeFetch`/`urlSafety`.

PDF export skipped (no new PDF library); export is **JSON / CSV / text** via clipboard.

## 8. Security implementation

- SSRF: `parseTargetUrl` + `assertPublicHost` + per-redirect checks in `safeFetch`
- No command execution; no downloading-and-executing site scripts
- Bounded timeouts/body size; exposure probes are read-only GETs with tiny bodies
- Reputation never claims “malware-free”

## 9. Test / regression results

- `npm run test:web-scanner` — pass
- `npm run test:db` — pass
- `npm run test:scanner` — pass
- `npx tsc --noEmit` — pass

## 10. Updated feature inventory (11)

1. Projects & Todos  
2. Clipboard History  
3. Markdown Editor  
4. AI Assistant  
5. **Web Scanner** *(replaces Form Assistant)*  
6. Web Audit  
7. Traceroute  
8. Malware Scanner  
9. Quiz  
10. Settings  
11. Application Shell  

## 11. Remaining limitations

- No VirusTotal live API (stub/status finding only)
- No PDF export
- Exposure path list is a fixed common set, not exhaustive
- Tech detection is header/HTML-heuristic, not a full Wappalyzer DB
- Single concurrent web scan (`BUSY`)

## 12. Future web backend

Expose `start/status/result/history/export` over HTTPS with the same report JSON; keep SSRF policy server-side. Desktop keeps local sql.js; web needs auth + shared worker pool.
