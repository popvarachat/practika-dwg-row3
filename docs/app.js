"use strict";

// Drawing bytes go only to the loopback bridge. The session is acquired automatically
// and kept in memory, with no credentials stored in the page or browser storage.
const LOCAL_ORIGIN = ["127.0.0.1", "localhost"].includes(location.hostname);
const API = LOCAL_ORIGIN ? "" : "http://127.0.0.1:8770";
const MAX_BYTES = 25 * 1024 * 1024;
const NAMES = {
  A3: "จำนวนห้อง", B3: "ห้องหลบบาร์", C3: "สูงรวม", D3: "ลึกรวม",
  F3: "สูงขา", H3: "บ่าหลบแนวนอน", I3: "บ่าหลบแนวตั้ง", M3: "แผ่นหน้า"
};
const SUPPORTED = new Set(["CAD_DIMENSION_MATCH", "ENGINEERING_RULE", "EXPLICIT_TEXT", "PDF_TEXT_MATCH"]);
const $ = selector => document.querySelector(selector);
let selectedFile = null, lastResult = null, connected = false;
let activeJob = null, revision = 0, healthRevision = 0;
let sessionToken = "", sessionExpiresAt = 0;
let pdfBlobUrl = "", cadAIMessage = "";
const PDF_HELP = "อ่านข้อความจาก PDF โดยตรง หรือใช้ OCR ในเครื่องสำหรับไฟล์สแกน";

function message(text, type = "") {
  const element = $("#request-note");
  element.textContent = text;
  element.dataset.tone = type;
}
function refreshAnalyze() {
  $("#analyze-btn").disabled = !selectedFile || Boolean(activeJob);
  $("#analyze-text").textContent = activeJob ? "กำลังอ่านแบบและประมวลผลในเครื่อง…" :
    lastResult && lastResult.status === "PAGE_SELECTION_REQUIRED" ? "เลือกหน้า PDF เพื่อวิเคราะห์" : "วิเคราะห์และสร้าง Row 3";
  $("#cancel-btn").hidden = !activeJob;
  $("#analyze-btn").setAttribute("aria-busy", String(Boolean(activeJob)));
}
function setConnected(value, label) {
  connected = value;
  $("#status-dot").className = "dot " + (value ? "connected" : "offline");
  $("#bridge-status").textContent = label;
  $("#connect-btn").hidden = value;
  if (!value) { sessionToken = ""; sessionExpiresAt = 0; }
}
function refreshAIStatus() {
  const pdf = selectedFile && selectedFile.name.toLowerCase().endsWith(".pdf");
  $("#ai-status").textContent = connected ? (pdf ? PDF_HELP : cadAIMessage) : "";
}
function clearResult() {
  lastResult = null;
  $("#pdf-reviewed").checked = false;
  $("#pdf-review-panel").hidden = true;
  $("#source-note").hidden = true;
  $("#dimension-review").hidden = true;
  $("#result-body").hidden = true;
  $("#page-selection").hidden = true;
  $("#empty-state").hidden = false;
  $("#result-state").textContent = "ยังไม่มีผล";
  $("#result-state").className = "result-state";
  $("#copy-btn").disabled = true;
  $("#csv-btn").disabled = true;
}
function invalidate() {
  revision += 1;
  if (activeJob) activeJob.controller.abort();
  activeJob = null;
  clearResult();
  refreshAnalyze();
}
function resetFileLabel() {
  $("#file-label").textContent = "คลิกเลือก หรือวางไฟล์ DWG / PDF ที่นี่";
  $("#file-hint").textContent = "รองรับ DWG และ PDF ขนาดไม่เกิน 25 MB";
  $("#file-type-art").textContent = "DWG / PDF";
}
function resetPDFFile() {
  if (pdfBlobUrl) URL.revokeObjectURL(pdfBlobUrl);
  pdfBlobUrl = "";
  $("#pdf-open").hidden = true;
  $("#pdf-open").removeAttribute("href");
  $("#pdf-page-field").hidden = true;
  $("#pdf-page").replaceChildren(new Option("ตรวจให้อัตโนมัติ", "0"));
}
function isBlocked(result) {
  return ["BLOCKED", "PAGE_SELECTION_REQUIRED", "ERROR", "PASSWORD_REQUIRED"].includes(result && result.status);
}
function acceptedCell(cell) {
  if (!cell || numericValue(cell) === null) return false;
  return SUPPORTED.has(cell.status) ||
    (cell.status === "PDF_OCR_REVIEW" && lastResult && lastResult.input_type === "pdf" &&
     !isBlocked(lastResult) && $("#pdf-reviewed").checked);
}
function applyPDFPages(result) {
  if (!selectedFile || !selectedFile.name.toLowerCase().endsWith(".pdf")) return;
  const selector = $("#pdf-page"), previous = selector.value;
  const options = Array.isArray(result.page_options) ? result.page_options : [];
  const pageNumbers = new Set();
  const choices = [new Option("ตรวจให้อัตโนมัติ", "0")];
  for (const item of options) {
    const number = Number(item && item.page);
    if (!Number.isInteger(number) || number < 1 || number > 10000 || pageNumbers.has(number)) continue;
    pageNumbers.add(number);
    const label = typeof item.label === "string" ? item.label.trim().slice(0, 100) : "";
    const labelledPage = /^หน้า\s*(\d+)(?:\s|[·:–-]|$)/.exec(label);
    const title = labelledPage && Number(labelledPage[1]) === number ? label :
      "หน้า " + number + (label ? " · " + label : "");
    choices.push(new Option(title, String(number)));
  }
  selector.replaceChildren(...choices);
  selector.value = choices.some(option => option.value === previous) ? previous : "0";
  $("#pdf-page-field").hidden = false;
  if (result.status === "PAGE_SELECTION_REQUIRED") {
    $("details.options").open = true;
  }
}
function focusPageSelection() {
  $("#page-selection").scrollIntoView({ behavior: "smooth", block: "center" });
  $("#page-selection-page").focus({ preventScroll: true });
}
function changePDFPage(value) {
  const autoAnalyze = lastResult && lastResult.status === "PAGE_SELECTION_REQUIRED" &&
    selectedFile && selectedFile.name.toLowerCase().endsWith(".pdf") && Number(value) > 0;
  $("#pdf-page").value = value;
  invalidate();
  if (autoAnalyze) { analyze(); return; }
  message(selectedFile ? "หน้า PDF เปลี่ยนแล้ว กดวิเคราะห์เพื่อรับผลใหม่" : "เลือก DWG หรือ PDF เพื่อเริ่มวิเคราะห์");
}
function selectFile(file) {
  invalidate();
  selectedFile = null;
  resetFileLabel();
  resetPDFFile();
  refreshAIStatus();
  if (!file) return refreshAnalyze();
  if (!/\.(dwg|pdf)$/i.test(file.name)) {
    message("รองรับไฟล์นามสกุล .dwg และ .pdf", "error");
    return refreshAnalyze();
  }
  if (file.size > MAX_BYTES || file.size < 100) {
    message("ขนาดไฟล์ต้องอยู่ระหว่าง 100 Byte ถึง 25 MB", "error");
    return refreshAnalyze();
  }
  selectedFile = file;
  refreshAIStatus();
  const pdf = file.name.toLowerCase().endsWith(".pdf");
  $("#file-type-art").textContent = pdf ? "PDF" : "DWG";
  $("#pdf-page-field").hidden = !pdf;
  if (pdf) {
    pdfBlobUrl = URL.createObjectURL(new Blob([file], { type: "application/pdf" }));
    $("#pdf-open").href = pdfBlobUrl;
    $("#pdf-open").hidden = false;
  }
  $("#file-label").textContent = file.name;
  $("#file-hint").textContent = (file.size / 1048576).toFixed(2) + " MB · อ่านไฟล์บนเครื่องนี้";
  message("เลือกไฟล์แล้ว กดวิเคราะห์และสร้าง Row 3 ได้เลย");
  refreshAnalyze();
}
function setElement(tag, text, className) {
  const element = document.createElement(tag);
  if (text !== undefined && text !== null) element.textContent = text;
  if (className) element.className = className;
  return element;
}
function numericValue(cell) {
  return cell && typeof cell.value === "number" && Number.isFinite(cell.value) ? cell.value : null;
}
function displayCell(cell) {
  const value = numericValue(cell);
  if (value === null) return { value: "—", status: "missing", hint: "ไม่มีข้อมูล" };
  const supported = acceptedCell(cell);
  let hint = supported ? "มีหลักฐาน" : "ค่าเบื้องต้น";
  if (cell.status === "PDF_TEXT_MATCH") hint = "ข้อความใน PDF";
  if (cell.status === "PDF_OCR_REVIEW") hint = supported ? "ตรวจจาก PDF แล้ว" : "OCR · รอตรวจ";
  return { value: String(value) + (supported ? "" : "†"),
    status: supported ? "confirmed" : "review", hint };
}
function renderAI(ai, fieldNames = NAMES) {
  const element = $("#ai-result");
  element.replaceChildren();
  element.hidden = !ai || typeof ai !== "object";
  if (element.hidden) return;
  element.appendChild(setElement("strong", "AI ในเครื่อง" + (ai.model ? " · " + ai.model : "")));
  if (typeof ai.message === "string") element.appendChild(setElement("p", ai.message));
  if (typeof ai.summary === "string" && ai.summary) element.appendChild(setElement("p", ai.summary));
  const source = ai.candidates;
  const entries = Array.isArray(source)
    ? source.filter(item => item && typeof item === "object")
      .map(item => Array.isArray(item) ? item : [item.cell || item.address || item.key, item])
    : source && typeof source === "object" ? Object.entries(source) : [];
  const proposals = entries.map(([cell, candidate]) => ({
    cell, value: numericValue(typeof candidate === "number" ? { value: candidate } : candidate)
  })).filter(item => typeof item.cell === "string" && /^[A-M]3$/.test(item.cell) && item.value !== null);
  if (proposals.length) {
    element.appendChild(setElement("p", "AI พบข้อเสนอเพิ่มเติม " + proposals.length + " รายการ ซึ่งยังไม่รวมในค่าที่คัดลอกหรือดาวน์โหลด"));
    const list = setElement("ul");
    for (const item of proposals) {
      const label = fieldNames[item.cell] || NAMES[item.cell] || "";
      const unit = ["A3", "B3"].includes(item.cell) ? "" : " mm";
      list.appendChild(setElement("li", item.cell + " = " + item.value + unit +
        (label ? " · " + label : "") + " (ค่าเสนอจาก AI)"));
    }
    element.appendChild(list);
  }
}
function pageNumberFrom(result) {
  return Number(result && (result.selected_page || result.page_selected)) || 0;
}
function renderDimensionReview(review, selectedPage) {
  const panel = $("#dimension-review");
  panel.replaceChildren();
  const pages = review && Array.isArray(review.pages) ? review.pages : [];
  if (!pages.length) { panel.hidden = true; return; }
  panel.hidden = false;
  panel.appendChild(setElement("h3", "ตัวเลขที่พบใน Drawing · ยังไม่ใช่ค่า Row 3"));
  panel.appendChild(setElement("p",
    "ระบบอ่านข้อความมิติได้จริง โดยบอกหน้าและชุดรูปที่พบ แต่ยังไม่ได้ยืนยันความหมายของเส้นมิติและสูตร Excel จึงไม่คัดลอกตัวเลขเหล่านี้ลง Row 3 อัตโนมัติ"));
  const proposals = Array.isArray(review.proposals) ? review.proposals : [];
  if (proposals.length) {
    const section = setElement("div", null, "dimension-proposals");
    section.appendChild(setElement("strong", "ค่าที่ซ้ำในรูปด้าน / รูปตัด เพื่อให้ ENG ตรวจ"));
    for (const item of proposals) {
      const page = Number(item.source_page) || selectedPage;
      section.appendChild(setElement("p",
        item.label + ": " + item.value + " · พบ " + item.occurrences +
        " ตำแหน่ง (PDF หน้า " + page + ") · ยังไม่ยืนยันหรือส่งออก"));
    }
    panel.appendChild(section);
  }
  for (const page of pages.filter(item => {
    const n = Number(item.page);
    // Group the two female drawing sheets together when the plan is selected.
    return n === selectedPage || (selectedPage === 3 && n === 4) ||
      (selectedPage === 4 && n === 3);
  })) {
    const section = setElement("div", null, "dimension-page");
    section.appendChild(setElement("strong", String(page.label || "PDF หน้า " + page.page)));
    const counts = Array.isArray(page.counts) ? page.counts : [];
    const values = counts.slice(0, 26).map(item => String(item.value) +
      (Number(item.occurrences) > 1 ? " (" + item.occurrences + " จุด)" : "")).join(" · ");
    section.appendChild(setElement("p", values || "ยังไม่พบตัวเลขมิติ"));
    panel.appendChild(section);
  }
}
function render(result, keepReview = false) {
  lastResult = result;
  if (!keepReview) $("#pdf-reviewed").checked = false;
  applyPDFPages(result);
  $("#empty-state").hidden = true;
  $("#result-body").hidden = false;
  const blocked = isBlocked(result);
  const needsPage = result.status === "PAGE_SELECTION_REQUIRED";
  const needsMapping = result.status === "BLOCKED" && result.pdf_diagnostics &&
    result.pdf_diagnostics.mapping_status === "VIEW_DIMENSION_ASSOCIATION_REQUIRED";
  $(".row3-scroller").hidden = Boolean(needsMapping);
  $(".caption").hidden = Boolean(needsMapping);
  $("#evidence").classList.toggle("mapping-required", Boolean(needsMapping));
  $("#result-state").textContent = needsPage ? "รอเลือกหน้า PDF" :
    blocked ? "ยังสร้าง Row 3 ไม่ได้" : "ผลเบื้องต้น";
  $("#result-state").className = "result-state " + (blocked ? "warning" : "success");
  $("#page-selection").hidden = !needsPage;
  $("#row3-content").hidden = needsPage;
  if (needsPage) {
    const count = Number(result.page_count || result.pages);
    $("#page-selection-title").textContent = Number.isInteger(count) && count > 0 ?
      "PDF นี้มี " + count + " หน้า · เลือกหน้าที่ต้องการอ่าน" : "เลือกหน้า PDF ที่ต้องการอ่าน";
    const choices = [...$("#pdf-page").options].filter(option => Number(option.value) > 0);
    const first = choices[0], last = choices[choices.length - 1];
    const prompt = new Option(first && last ? "เลือกหน้า " + first.value + "–" + last.value + " เพื่อวิเคราะห์" : "เลือกหน้า PDF", "0");
    prompt.disabled = true;
    prompt.selected = true;
    $("#page-selection-page").replaceChildren(prompt, ...choices.map(option => option.cloneNode(true)));
    $("#copy-btn").disabled = true;
    $("#csv-btn").disabled = true;
    focusPageSelection();
    return;
  }
  const cells = result.cells || {};
  const fieldNames = result.field_names || NAMES;
  const columns = Object.keys(cells).filter(key => /^[A-M]3$/.test(key)).sort();
  const head = $("#column-heads"), values = $("#column-values");
  head.replaceChildren(); values.replaceChildren();
  let supported = 0, candidates = 0, missing = 0;
  for (const key of columns) {
    const th = setElement("th");
    th.appendChild(setElement("span", key));
    th.appendChild(setElement("small", fieldNames[key] || NAMES[key] || key));
    head.appendChild(th);
    const cell = cells[key] || {}, view = displayCell(cell);
    const td = setElement("td", null, view.status);
    td.appendChild(document.createTextNode(view.value));
    td.appendChild(setElement("small", view.hint));
    const evidence = cell.evidence;
    const handle = evidence && typeof evidence === "object" && !Array.isArray(evidence) ? evidence.text_handle : "";
    const evidenceItems = Array.isArray(evidence) ? evidence : [evidence];
    const pages = [...new Set(evidenceItems.filter(Boolean).map(item =>
      Number(item.page || item.page_number)).filter(page => Number.isInteger(page) && page > 0))];
    td.title = key + " · " + (pages.length ? "PDF หน้า " + pages.join(", ") :
      handle ? "CAD Text Handle " + handle : cell.status || "UNKNOWN");
    values.appendChild(td);
    if (view.status === "confirmed") supported += 1;
    else if (view.status === "review") candidates += 1;
    else missing += 1;
  }
  $("#evidence").textContent = needsMapping
    ? "อ่าน PDF ได้แล้ว แต่ยังจับคู่เส้นมิติในแบบนี้เข้าช่อง Row 3 ไม่ได้ จึงยังไม่มีค่าที่พร้อมคัดลอก โปรดดูรายละเอียดด้านล่าง"
    : blocked ? "โปรดดูเหตุผลจากแบบและข้อสังเกตด้านล่าง"
    : "มีหลักฐาน " + supported + " ช่อง · ค่าเบื้องต้น " + candidates + " ช่อง · ยังไม่มีข้อมูล " + missing +
      " ช่อง · คัดลอกเฉพาะค่าที่มีหลักฐาน โดยคงตำแหน่งคอลัมน์ Excel";
  const warnings = $("#warnings");
  warnings.replaceChildren();
  for (const warning of Array.isArray(result.warnings) ? result.warnings : []) {
    warnings.appendChild(setElement("div", String(warning), blocked ? "blocked" : ""));
  }
  const pdf = result.input_type === "pdf";
  renderDimensionReview(pdf ? result.pdf_dimension_review : null, pageNumberFrom(result));
  renderAI(pdf ? null : result.local_ai, fieldNames);
  if (pdf) {
    $("#ai-result").hidden = false;
    $("#ai-result").replaceChildren(setElement("strong", "การอ่าน PDF"), setElement("p", PDF_HELP));
  }
  $("#pdf-review-panel").hidden = !pdf || blocked ||
    !Object.values(cells).some(cell => cell.status === "PDF_OCR_REVIEW" && numericValue(cell) !== null);
  const pageNumber = Number(result.selected_page || result.page_selected);
  const pageCount = Number(result.page_count || result.pages);
  $("#source-note").hidden = !pdf;
  $("#source-note").textContent = pdf ? "แหล่งข้อมูล PDF" +
    (Number.isInteger(pageNumber) && pageNumber > 0 ? " · หน้า " + pageNumber : "") +
    (Number.isInteger(pageCount) && pageCount > 0 ? " · ทั้งหมด " + pageCount + " หน้า" : "") +
    " · ขนาดอ้างอิงจากตัวเลขที่พิมพ์ในแบบ" : "";
  $("#copy-btn").disabled = blocked || !supported;
  $("#csv-btn").disabled = blocked || !supported;
  if (!keepReview && result.status !== "PAGE_SELECTION_REQUIRED") {
    $("#results").scrollIntoView({ behavior: "smooth", block: "start" });
  }
}
function acceptedColumns() {
  if (!lastResult || isBlocked(lastResult)) return null;
  const cells = lastResult.cells || {};
  const keys = Object.keys(cells).filter(key => /^[A-M]3$/.test(key));
  if (!keys.length) return null;
  const highest = Math.max(...keys.map(key => key.charCodeAt(0) - 65));
  const columns = Array.from({ length: highest + 1 }, (_, index) => String.fromCharCode(65 + index) + "3");
  const accepted = columns.map(key => {
    const cell = cells[key], value = numericValue(cell);
    return acceptedCell(cell) && value !== null ? String(value) : "";
  });
  return { columns, accepted };
}
async function copyRow() {
  const data = acceptedColumns();
  if (!data) return;
  try {
    await navigator.clipboard.writeText(data.accepted.join("\t"));
    message("คัดลอกแล้ว เลือกเซลล์ A3 ใน Excel แล้ววางได้เลย", "success");
  } catch {
    message("เบราว์เซอร์ไม่อนุญาตคัดลอกอัตโนมัติ กรุณาใช้ดาวน์โหลด CSV", "error");
  }
}
function exportCSV() {
  const data = acceptedColumns();
  if (!data) return;
  const row = items => items.map(value => '"' + String(value).replaceAll('"', '""') + '"').join(",");
  const content = "\uFEFF" + row(data.columns) + "\r\n" + row(data.accepted) + "\r\n";
  const url = URL.createObjectURL(new Blob([content], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url; link.download = "ROW3_Engineer_Review.csv"; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1800);
  message("ดาวน์โหลด CSV แล้ว ค่าว่างและตำแหน่งคอลัมน์ถูกเก็บไว้ครบ", "success");
}
async function requestJSON(path, options = {}, timeout = 10000, parentSignal) {
  const controller = new AbortController();
  let timedOut = false;
  const abort = () => controller.abort();
  if (parentSignal) {
    if (parentSignal.aborted) controller.abort();
    else parentSignal.addEventListener("abort", abort, { once: true });
  }
  const timer = setTimeout(() => { timedOut = true; controller.abort(); }, timeout);
  try {
    const response = await fetch(API + path, { ...options, cache: "no-store", signal: controller.signal });
    const data = await response.json();
    return { response, data };
  } catch (error) {
    if (timedOut) throw new Error("รอผลเกินเวลาที่กำหนด กรุณาลองอีกครั้ง");
    throw error;
  } finally {
    clearTimeout(timer);
    if (parentSignal) parentSignal.removeEventListener("abort", abort);
  }
}
async function connect(silent = true, signal) {
  const check = ++healthRevision;
  $("#connect-btn").disabled = true;
  try {
    const { response, data } = await requestJSON("/api/health", { method: "GET" }, 10000, signal);
    if (!response.ok || data.online !== true) throw new Error("ตัวอ่านแบบ ยังไม่พร้อม");
    if (check === healthRevision) {
      setConnected(true, "ตัวอ่านแบบ พร้อมใช้งาน");
      const ai = data.local_ai;
      cadAIMessage = ai && typeof ai.message === "string" ? ai.message : "";
      refreshAIStatus();
      if (!silent && !activeJob) message("เชื่อมต่อแล้ว เลือก DWG หรือ PDF และกดวิเคราะห์ได้เลย", "success");
    }
    return true;
  } catch (error) {
    if (signal && signal.aborted) throw error;
    if (check === healthRevision) {
      setConnected(false, "ยังเชื่อมตัวอ่านแบบ บนเครื่องไม่ได้");
      $("#ai-status").textContent = "";
      if (!silent && !activeJob) message("เปิด Practika DWG Row3 บนเครื่อง แล้วกดลองเชื่อมต่ออีกครั้ง หากเบราว์เซอร์ถามให้อนุญาตเครือข่ายภายใน", "error");
    }
    return false;
  } finally {
    if (check === healthRevision) $("#connect-btn").disabled = false;
  }
}
async function getSession(signal, force = false) {
  if (!force && sessionToken && Date.now() < sessionExpiresAt) return sessionToken;
  const { response, data } = await requestJSON("/api/session", {
    method: "POST", headers: { "Content-Type": "application/json", "X-Row3-Client": "browser" }, body: "{}"
  }, 10000, signal);
  if (!response.ok || typeof data.session_token !== "string" || !data.session_token) {
    throw new Error(data.error || "ยังเชื่อมต่อบริการบนเครื่องไม่ได้");
  }
  sessionToken = data.session_token;
  sessionExpiresAt = Date.now() + Math.max(0, Number(data.expires_in || 0) - 30) * 1000;
  return sessionToken;
}
async function analyze() {
  if (!selectedFile || activeJob) return;
  clearResult();
  const job = { revision, controller: new AbortController() };
  activeJob = job;
  const current = () => activeJob === job && revision === job.revision;
  const file = selectedFile;
  const form = new FormData();
  form.set("drawing", file, file.name);
  form.set("page", file.name.toLowerCase().endsWith(".pdf") ? $("#pdf-page").value : "0");
  form.set("standard", $("#standard").value);
  form.set("fg", $("#fg").value);
  form.set("so", $("#so").value.trim());
  refreshAnalyze();
  message(file.name.toLowerCase().endsWith(".pdf") ?
    "กำลังอ่าน PDF และตรวจข้อมูล Row 3 แบบสแกนอาจใช้เวลาสำหรับ OCR ในเครื่อง" :
    "กำลังอ่าน DWG และตรวจข้อมูล Row 3 การใช้ AI ในเครื่องอาจใช้เวลาสักครู่");
  try {
    if (!await connect(true, job.controller.signal)) {
      throw new Error("เปิด Practika DWG Row3 บนเครื่องก่อน แล้วกดวิเคราะห์อีกครั้ง");
    }
    let token = await getSession(job.controller.signal);
    let output;
    for (let attempt = 0; attempt < 2; attempt += 1) {
      output = await requestJSON("/api/row3", {
        method: "POST", headers: { "X-Row3-Session": token }, body: form
      }, 300000, job.controller.signal);
      if (output.response.status !== 401 || attempt === 1) break;
      token = await getSession(job.controller.signal, true);
    }
    if (!current()) return;
    if (!output.response.ok) throw new Error(output.data.error || "ประมวลผลไม่สำเร็จ");
    if (!output.data.cells || typeof output.data.cells !== "object") throw new Error("ผลลัพธ์ไม่มีข้อมูล Row 3");
    render(output.data);
    message(output.data.status === "PAGE_SELECTION_REQUIRED" ?
      "ยังไม่ได้วิเคราะห์หน้าแบบ เลือกหน้า PDF ในกล่องด้านล่างเพื่อเริ่มอ่านหน้านั้นอัตโนมัติ" :
      isBlocked(output.data) ? "ยังสร้าง Row 3 จากแบบนี้ไม่ได้ โปรดดูรายละเอียดด้านล่าง" :
      "อ่าน Row 3 แล้ว ตรวจค่าจากแบบก่อนคัดลอกลง Excel",
      output.data.status === "PAGE_SELECTION_REQUIRED" ? "" : isBlocked(output.data) ? "error" : "success");
  } catch (error) {
    if (current() && !job.controller.signal.aborted) {
      message(error instanceof TypeError ? "การเชื่อมต่อขัดข้อง โปรดตรวจว่าโปรแกรมบนเครื่องยังเปิดอยู่ และเบราว์เซอร์อนุญาตเครือข่ายภายใน" :
        "ประมวลผลไม่สำเร็จ · " + error.message, "error");
    }
  } finally {
    if (current()) { activeJob = null; refreshAnalyze(); }
  }
}
function reset() {
  invalidate();
  selectedFile = null;
  $("#dwg-file").value = "";
  resetFileLabel();
  resetPDFFile();
  message("เลือก DWG หรือ PDF ใหม่เพื่อวิเคราะห์");
  refreshAIStatus();
  refreshAnalyze();
}
$("#dwg-file").addEventListener("change", event => selectFile(event.target.files[0]));
const drop = $("#drop-zone");
drop.addEventListener("keydown", event => {
  if (event.key === "Enter" || event.key === " ") { event.preventDefault(); $("#dwg-file").click(); }
});
drop.addEventListener("dragover", event => { event.preventDefault(); drop.classList.add("dragging"); });
drop.addEventListener("dragleave", () => drop.classList.remove("dragging"));
drop.addEventListener("drop", event => {
  event.preventDefault(); drop.classList.remove("dragging"); selectFile(event.dataTransfer.files[0]);
});
for (const selector of ["#standard", "#fg", "#so"]) {
  $(selector).addEventListener(selector === "#so" ? "input" : "change", () => {
    invalidate();
    message(selectedFile ? "รายละเอียดแบบเปลี่ยนแล้ว กดวิเคราะห์เพื่อรับผลใหม่" : "เลือก DWG หรือ PDF เพื่อเริ่มวิเคราะห์");
  });
}
$("#pdf-page").addEventListener("change", event => changePDFPage(event.target.value));
$("#page-selection-page").addEventListener("change", event => changePDFPage(event.target.value));
$("#pdf-reviewed").addEventListener("change", () => {
  if (!lastResult || isBlocked(lastResult) || lastResult.input_type !== "pdf") {
    $("#pdf-reviewed").checked = false;
    return;
  }
  render(lastResult, true);
  message($("#pdf-reviewed").checked ? "รวมค่าที่ตรวจจาก PDF แล้วในการคัดลอกและ CSV" :
    "ค่าจาก OCR จะยังไม่รวมในการส่งออก");
});
$("#connect-btn").addEventListener("click", () => connect(false));
$("#analyze-btn").addEventListener("click", () => {
  if (lastResult && lastResult.status === "PAGE_SELECTION_REQUIRED") { focusPageSelection(); return; }
  analyze();
});
$("#cancel-btn").addEventListener("click", () => {
  invalidate();
  message("หยุดรอผลบนหน้านี้แล้ว งานที่ส่งไปอาจยังประมวลผลอยู่ในเครื่อง");
});
$("#copy-btn").addEventListener("click", copyRow);
$("#csv-btn").addEventListener("click", exportCSV);
$("#reset-btn").addEventListener("click", reset);
connect();
