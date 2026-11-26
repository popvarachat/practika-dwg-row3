# Practika DWG → Row 3 · Engineering Web App

Public, static **GitHub Pages frontend** for the Practika Engineering CAD Row 3 pilot.

**Live interface:** https://popvarachat.github.io/practika-dwg-row3/

The source DWG **is never uploaded to GitHub**. The web app sends it directly to an authorized **local MCP bridge on the engineer's workstation** (127.0.0.1:8770) after the engineer enters a one-time pairing key displayed by the local bridge.

## Scope
- Upload one DWG, select model / FG if required, see **Excel Row 3 only**.
- Values have evidence status. Missing or unverified values are left blank when exported.
- The public website cannot read CAD drawings by itself. A private local MCP server is required.
- This pilot does not fetch WO from ERP, write the original Excel template, or submit production orders.
- ENG approval is still required. This is **not an automatic production cutting-list system**.

## Privacy & Security
- Only static HTML, CSS, JS and this README are stored in the public repository.
- No customer drawings, ERP data, passwords, session tokens, converter binaries, or proprietary engineering rules are committed.
- The private MCP backend is managed separately and is not accessible from the public Internet.
- Browsers may prompt for permission to connect to a loopback service.

## Operator flow
1. Start the authorized local MCP bridge installed by IT.
2. Open the live interface and paste the temporary pairing key.
3. Choose DWG, standard and FG as necessary.
4. Click Connect, then Analyze.
5. Check the Row 3 values and evidence status; copy or export the confirmed subset.

### Software boundary
GitHub Pages is static; it does not execute Python/LibreDWG/MCP tools. Production-wide deployment should use an authenticated private HTTPS backend and explicit permissions, without exposing the ERP or raw MCP service publicly.
