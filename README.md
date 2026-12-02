# Practika DWG to Excel Row 3

Web app: https://popvarachat.github.io/practika-dwg-row3/

Choose a DWG, analyze it, then copy the Row 3 values to Excel. The browser connects automatically to the installed local CAD service. There is no Pairing Key field.

## Use on an installed workstation

1. Open the **Practika DWG Row3** Windows Start menu shortcut. It starts the local services quietly and opens the app.
2. Choose the DWG and press **วิเคราะห์และสร้าง Row 3**.
3. Check the result, then copy to cell A3 or download CSV. Missing worksheet columns remain blank so the values stay aligned.

The local application is also available at http://127.0.0.1:8770/ while its service is running. GitHub Pages provides the same frontend. A browser may request local-network access when using the GitHub URL.

## How processing works

- LibreDWG and ezdxf read CAD text, dimensions and geometry from the uploaded DWG.
- The private service invokes an actual MCP server on the same workstation.
- When the measured extraction needs assistance, the installed MechVL local model can inspect a directly rendered CAD image and suggest dimension associations. No PDF preparation is needed.
- Suggestions from the model remain marked for review and are not silently included in copied/exported values.
- DWG uploads stay on the local workstation. Source drawings, customer data, models, and service credentials are not stored in this public repository.

## Current scope

Row 3 mapping supports FGKRS-001 and FGKRS-003. FGKRS-004 mapping, ERP SO/WO integration, editing the original Excel workbook, and automatic manufacturing approval are not implemented. A cabinet drawing cannot be mapped to bathroom-partition fields solely by matching similar dimension values.

MechVL is a local assistance component. Large drawings are inspected through a bounded view; this is not verification of the entire drawing. If local AI is unavailable, the CAD extraction result remains usable.

## Repository contents

This public repository contains only the static frontend. The local CAD/MCP engine is maintained privately. The installed workstation needs that engine, its dependencies and CAD converter; GitHub Pages alone does not run local Python or AI.


## Presentation version (2 December 2026)

The primary/main web app is restored to the original **DWG-only, automatic local
MCP connection** that first displayed all 8 Row3 cells in a controlled test.

Use the button **ทดลอง Demo · แสดง Row 3 ทันที**. It loads a completely
synthetic CAD file, sends it to the localhost CAD MCP analyzer and displays:
A3=1, B3=1, C3=1915, D3=1600, F3=90, H3=190, I3=1090, M3=360.
Clipboard/CSV preserve physical Excel columns A3:M3. A demo export is named
ROW3_DEMO_NOT_FOR_PRODUCTION.csv.

The demonstration drawing has no real customer or production data and is
**not suitable for manufacturing**. Real customer DWG files without matching
FGKRS labels may still correctly return BLOCKED; this presentation demonstrates
only the verified original extraction workflow.

Newer PDF/ERP and spatial-dimension research code is safely preserved on
backup/pre-present-20261202 in the relevant private/public GitHub repositories
and in the earlier commit history. Main now intentionally excludes those later
features for a focused demonstration.


### One-click presentation URL

On the notebook running CAD MCP, visit:
http://127.0.0.1:8770/?v=20261202-present-auto&demo=1

The demo=1 URL runs the synthetic DWG through the real local MCP
automatically and renders the eight Row3 values without requiring a file
selection or another click. It is clearly labelled DEMO/SYNTHETIC;
these are NOT production data.

Without demo=1, users can still upload their own DWG. Unrelated cabinet
types such as FGCWCCF0411 are intentionally blocked until a matching
engineering Excel workbook and interpretation rules are verified.
