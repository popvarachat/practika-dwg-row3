# Practika DWG / PDF to Excel Row 3

Web app: https://popvarachat.github.io/practika-dwg-row3/

Choose a DWG or PDF, analyze it, then copy the Row 3 values to Excel. The browser connects automatically to the installed local CAD service. There is no Pairing Key field.

## Use on an installed workstation

1. Open the **Practika DWG Row3** Windows Start menu shortcut. It starts the local services quietly and opens the app.
2. Choose a DWG or PDF and press **วิเคราะห์และสร้าง Row 3**.
3. Check the result, then copy to cell A3 or download CSV. Missing worksheet columns remain blank so the values stay aligned.

The local application is also available at http://127.0.0.1:8770/ while its service is running. GitHub Pages provides the same frontend. A browser may request local-network access when using the GitHub URL.

## PDF support

PDF extraction currently maps explicitly labelled dimensions to Row3. Reading text or OCR successfully does not mean that dimensions beside drawing lines have been associated with PLAN, ELEVATION or SECTION views. That spatial mapping is not implemented yet. Selecting a page or FG does not fill this gap, and ERP integration alone cannot supply it. Unsupported drawing layouts return a clear reason and no guessed values.

- PDF with native text is read directly and keeps page/bounding-box evidence.
- Scanned PDF uses local Thai/English OCR. Check the values against the original PDF before including OCR values in CSV/copy.
- Multi-page drawings request a page selection when more than one page is relevant. Values from separate pages are not mixed.
- Use the local original-PDF link to inspect the selected source.
- DWG/PDF size limit 25 MB; PDF limit 50 pages. Password-protected files must be unlocked before upload.

## How processing works

- LibreDWG and ezdxf read CAD text, dimensions and geometry from the uploaded DWG.
- The private service invokes an actual MCP server on the same workstation.
- When the measured extraction needs assistance, the installed MechVL local model can inspect a directly rendered CAD image and suggest dimension associations. No PDF preparation is needed.
- Suggestions from the model remain marked for review and are not silently included in copied/exported values.
- DWG and PDF uploads stay on the local workstation. Source drawings, customer data, models, and service credentials are not stored in this public repository.

## Current scope

Row 3 mapping supports FGKRS-001 and FGKRS-003. FGKRS-004 mapping, ERP SO/WO integration, editing the original Excel workbook, and automatic manufacturing approval are not implemented. A cabinet drawing cannot be mapped to bathroom-partition fields solely by matching similar dimension values.

MechVL is a local assistance component. Large drawings are inspected through a bounded view; this is not verification of the entire drawing. If local AI is unavailable, the CAD extraction result remains usable.

## Repository contents

This public repository contains only the static frontend. The local CAD/MCP engine is maintained privately. The installed workstation needs that engine and its dependencies. DWG input also needs the CAD converter; PDF input does not. GitHub Pages alone does not run local Python or AI.

### Drawing-number evidence (December 2026)

For drawing sheets with dimensions positioned beside PLAN, ELEVATION and SECTION linework, the app now shows printed numeric candidates grouped by PDF page, with a separate review-only suggestion when repeated height/leg numbers match a visible additive dimension chain. These are **not** populated Row3 cells and are never copied or exported. PDF point coordinates are never treated as millimetres. A page can include multiple bathroom banks; the correct SO, FG, dimension role and room group still require verified association before Row3 export.

The actual STD4 LFB25 workbook uses different meanings for the same cell addresses in different worksheets. On FGKRS-001, B3 is rear-recess room count, C3 overall height and D3 overall depth. On FGKRS-004, B3 is front-area length, C3 is the widest-room value with a related C4 value, and D3 is overall height. The engine must not reuse one sheet's field names in another. The FGKRS-004 Row3 export remains blocked because of the C4 dependency.

## ERP JDE read-only link (December 2026)

The local bridge supports authenticated POST /api/erp with status, open and lookup.
It uses the existing notebook Playwright CLI session row3erp and the read-only
Sales Order Inquiry P4210 screen. The user logs into JDE on the notebook independently;
the app never handles passwords, cookies, login forms or write-back.

A PDF may supply a printed customer Sale Order, project reference and product family.
The filename may supply a candidate JDE order number. These are not ERP verified
until live JDE inquiry rows are returned for the exact same order number. After login,
open P4210 Sales Order Inquiry in the JDE browser window and press
ตรวจ SO จาก JDE. The UI displays the retrieved SO lines, quantity,
related WO and FG where available. If the PDF's printed Sale Order does not match
JDE Customer PO, automatic FG binding is withheld. Multiple lines require selection.

The notebook now has an authenticated, headed, persistent Playwright browser
for a live JDE P4210 Sales Order Inquiry. It was verified to fetch all JDE
grid pages and match an uploaded PDF's project code to the JDE Customer PO,
without reading or writing JDE credentials. The app shows SO groups, FG,
WO and ordered quantities in the verified result. The old collector snapshots
are never represented as live ERP. JDE data may only populate source context:
it cannot by itself resolve which dimension line in PLAN/ELEVATION/SECTION
corresponds to an Excel Row3 cell. Therefore PDF dimension-to-Row3 extraction
still requires engineering mapping and confirmation before manufacture.


## Current live-PDF workflow — 2 December 2026

The normal URL is **DWG / PDF real drawing upload**, with no Demo button or manual
Pairing Key. Dropping or selecting a PDF starts actual extraction immediately
from the uploaded PDF. When one sheet contains PLAN, ELEVATION and SECTION,
that sheet is selected first; change pages with the visible selector.

Real PDF native-text values can populate visible Row3 **review candidates**
(A3 per-room rule, C3 overall height and F3 leg height in the validated
five-page project sample) sourced from printed drawing evidence. They are
marked as preliminary, cannot be copied/exported into Excel and are never
approved for production until Engineering verifies the dimension association
and FG/WO. Other cells stay blank rather than using a synthetic example.
Optional live JDE P4210 context can crosscheck SO/FG/WO and dimension text,
but absence of a signed-in JDE session does not prevent local PDF reading.

Existing supported DWG extraction still works with the native CAD reader.
The legacy synthetic DWG is retained solely behind an explicit demo=1 query
parameter for reproducible demonstrations; real files NEVER use that data.

Public GitHub pages contain UI source and the synthetic demo, never customer
drawings, ERP records, model weights or credentials. Uploaded drawing bytes
stay on the authorized local workstation.


## Real scanned PDF extraction — 2 December 2026

OpenThai OCR on the authorized notebook now reads image-only PDF engineering
sheets and proposes Row3 values from repeated printed dimensions in
PLAN, ELEVATION and SECTION. The scan must have an identifiable LFB
product, STD4/STD5 type, WC plan and separate drawing view captions.
An overall height and leg height are proposed only when matching dimensions
appear in both elevation and section; depth must agree between plan and section.
The parser does not measure drawing pixels or silently fill dimensions that
cannot be unambiguously associated with worksheet fields.

Source evidence, OCR confidence, PDF page and a review status are retained.
No ERP identity is inferred from a sales drawing alone, and no scanned PDF
is ever approved for manufacturing by the system. The source is not
committed to either repository.

The Engineer-reviewed checkbox permits partial Row3 export only after
the operator explicitly checks the values against the drawing. This export
is named ROW3_ENG_REVIEW_NOT_APPROVED_FOR_PRODUCTION.csv, not a production
authorization. Unmatched columns remain blank, preserving Excel A3:M3.
All other PDFs that lack the drawing fingerprint remain blocked safely.

The keyless synthetic DWG demo remains available only if demo=1 is explicitly
requested. Ordinary PDF upload is real OCR, never a synthetic substitute.
