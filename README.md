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
