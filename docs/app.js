"use strict";

// DWG bytes go only to the loopback bridge. The session is acquired automatically
// and kept in memory, with no credentials stored in the page or browser storage.
const LOCAL_ORIGIN = ["127.0.0.1", "localhost"].includes(location.hostname);
const API = LOCAL_ORIGIN ? "" : "http://127.0.0.1:8770";
const MAX_BYTES = 25 * 1024 * 1024;
const DEMO_NAME = "DEMO_SYNTHETIC_FGKRS-001_STD5.dwg";
const NAMES = {
  A3: "จำนวนห้อง", B3: "ห้องหลบบาร์", C3: "สูงรวม", D3: "ลึกรวม",
  F3: "สูงขา", H3: "บ่าหลบแนวนอน", I3: "บ่าหลบแนวตั้ง", M3: "แผ่นหน้า"
};
const SUPPORTED = new Set(["CAD_DIMENSION_MATCH", "ENGINEERING_RULE", "EXPLICIT_TEXT"]);
const $ = selector => document.querySelector(selector);
let selectedFile = null, lastResult = null, connected = false;
let activeJob = null, revision = 0, healthRevision = 0;
let sessionToken = "", sessionExpiresAt = 0;

function message(text, type = "") {
  const element = $("#request-note");
  element.textContent = text;
  element.dataset.tone = type;
}
function refreshAnalyze() {
  $("#analyze-btn").disabled = !selectedFile || Boolean(activeJob);
  $("#demo-btn").disabled = Boolean(activeJob);
  $("#analyze-text").textContent = activeJob ? "กำลังอ่าน DWG และประมวลผลในเครื่อง…" : "วิเคราะห์และสร้าง Row 3";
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
function clearResult() {
  lastResult = null;
  $("#result-body").hidden = true;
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
  $("#file-label").textContent = "คลิกเลือก หรือวางไฟล์ .dwg ที่นี่";
  $("#file-hint").textContent = "รองรับ AutoCAD DWG ขนาดไม่เกิน 25 MB";
}
function isDemoFile() {
  return selectedFile && selectedFile.name === DEMO_NAME;
}
async function loadDemo() {
  if (activeJob) return;
  $("#demo-btn").disabled = true;
  try {
    const res = await fetch("./samples/" + DEMO_NAME, { cache: "no-store" });
    if (!res.ok) throw new Error("โหลดไฟล์ทดสอบไม่สำเร็จ");
    const bytes = await res.arrayBuffer();
    if (bytes.byteLength < 100 || bytes.byteLength > 65536) throw new Error("ขนาดไฟล์ทดสอบผิดปกติ");
    $("#standard").value = "STD5";
    $("#fg").value = "FGKRS-001";
    $("#so").value = "";
    selectFile(new File([bytes], DEMO_NAME, { type: "application/acad" }));
    message("กำลังใช้ DWG สังเคราะห์สำหรับสาธิต ไม่ใช่แบบงานจริง");
    await analyze();
  } catch (error) {
    message("เปิด Demo ไม่สำเร็จ · " + error.message, "error");
  } finally {
    refreshAnalyze();
  }
}
function selectFile(file) {
  invalidate();
  selectedFile = null;
  resetFileLabel();
  if (!file) return refreshAnalyze();
  if (!file.name.toLowerCase().endsWith(".dwg")) {
    message("รองรับเฉพาะไฟล์นามสกุล .dwg", "error");
    return refreshAnalyze();
  }
  if (file.size > MAX_BYTES || file.size < 100) {
    message("ขนาดไฟล์ต้องอยู่ระหว่าง 100 Byte ถึง 25 MB", "error");
    return refreshAnalyze();
  }
  selectedFile = file;
  $("#file-label").textContent = file.name;
  $("#file-hint").textContent = (file.size / 1048576).toFixed(2) + " MB · อ่านไฟล์บนเครื่องนี้";
  if (/FGCWCCF/i.test(file.name)) {
    message("ไฟล์นี้เป็นแบบงานตู้ FGCWCCF ยังไม่มีแม่แบบ Row 3 ของตระกูลนี้ หาก Present ให้กดปุ่มทดลอง Demo", "error");
  } else {
    message("เลือกไฟล์แล้ว กดวิเคราะห์และสร้าง Row 3 ได้เลย");
  }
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
  const supported = SUPPORTED.has(cell.status);
  return { value: String(value) + (supported ? "" : "†"),
    status: supported ? "confirmed" : "review", hint: supported ? "มีหลักฐาน" : "ค่าเบื้องต้น" };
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
function render(result) {
  lastResult = result;
  $("#empty-state").hidden = true;
  $("#result-body").hidden = false;
  const blocked = result.status === "BLOCKED";
  $("#result-state").textContent = isDemoFile() && !blocked ? "DEMO · Row 3" :
    blocked ? "ยังสร้าง Row 3 ไม่ได้" : "ผลเบื้องต้น";
  $("#result-state").className = "result-state " + (blocked ? "warning" : "success");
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
    td.title = key + " · " + (handle ? "CAD Text Handle " + handle : cell.status || "UNKNOWN");
    values.appendChild(td);
    if (view.status === "confirmed") supported += 1;
    else if (view.status === "review") candidates += 1;
    else missing += 1;
  }
  $("#evidence").textContent = blocked
    ? "โปรดดูเหตุผลจากแบบและข้อสังเกตด้านล่าง"
    : "มีหลักฐาน " + supported + " ช่อง · ค่าเบื้องต้น " + candidates + " ช่อง · ยังไม่มีข้อมูล " + missing +
      " ช่อง · คัดลอกเฉพาะค่าที่มีหลักฐาน โดยคงตำแหน่งคอลัมน์ Excel";
  const warnings = $("#warnings");
  warnings.replaceChildren();
  if (isDemoFile()) {
    warnings.appendChild(setElement("div",
      "DEMO / SYNTHETIC TEST: ตัวเลขทั้งหมดมาจากไฟล์ DWG สังเคราะห์สำหรับสาธิต ไม่ใช่ผลตรวจงานลูกค้า ห้ามใช้ผลิตจริง"));
  }
  for (const warning of Array.isArray(result.warnings) ? result.warnings : []) {
    warnings.appendChild(setElement("div", String(warning), blocked ? "blocked" : ""));
  }
  renderAI(result.local_ai, fieldNames);
  $("#copy-btn").disabled = blocked || !supported;
  $("#csv-btn").disabled = blocked || !supported;
  $("#results").scrollIntoView({ behavior: "smooth", block: "start" });
}
function acceptedColumns() {
  if (!lastResult || lastResult.status === "BLOCKED") return null;
  const cells = lastResult.cells || {};
  const keys = Object.keys(cells).filter(key => /^[A-M]3$/.test(key));
  if (!keys.length) return null;
  const highest = Math.max(...keys.map(key => key.charCodeAt(0) - 65));
  const columns = Array.from({ length: highest + 1 }, (_, index) => String.fromCharCode(65 + index) + "3");
  const accepted = columns.map(key => {
    const cell = cells[key], value = numericValue(cell);
    return cell && SUPPORTED.has(cell.status) && value !== null ? String(value) : "";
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
  link.href = url; link.download = isDemoFile() ?
    "ROW3_DEMO_NOT_FOR_PRODUCTION.csv" : "ROW3_Engineer_Review.csv"; link.click();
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
    if (!response.ok || data.online !== true) throw new Error("ตัวอ่าน CAD ยังไม่พร้อม");
    if (check === healthRevision) {
      setConnected(true, "ตัวอ่าน CAD พร้อมใช้งาน");
      const ai = data.local_ai;
      $("#ai-status").textContent = ai && typeof ai.message === "string" ? ai.message : "";
      if (!silent && !activeJob) message("เชื่อมต่อแล้ว เลือก DWG และกดวิเคราะห์ได้เลย", "success");
    }
    return true;
  } catch (error) {
    if (signal && signal.aborted) throw error;
    if (check === healthRevision) {
      setConnected(false, "ยังเชื่อมตัวอ่าน CAD บนเครื่องไม่ได้");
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
  form.set("dwg", file, file.name);
  form.set("standard", $("#standard").value);
  form.set("fg", $("#fg").value);
  form.set("so", $("#so").value.trim());
  refreshAnalyze();
  message("กำลังอ่าน DWG และตรวจข้อมูล Row 3 การใช้ AI ในเครื่องอาจใช้เวลาสักครู่");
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
    const blocked = output.data.status === "BLOCKED";
    const reason = blocked && Array.isArray(output.data.warnings) ?
      output.data.warnings.filter(item => typeof item === "string" && item.trim())[0] : "";
    message(blocked ? "ยังสร้าง Row 3 จากแบบนี้ไม่ได้ · " +
      (reason || "ต้องตรวจแม่แบบที่รองรับ") :
      "อ่าน Row 3 แล้ว ตรวจค่าจากแบบก่อนคัดลอกลง Excel", blocked ? "error" : "success");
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
  message("เลือก DWG ใหม่เพื่อวิเคราะห์");
  refreshAnalyze();
}
$("#demo-btn").addEventListener("click", loadDemo);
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
    message(selectedFile ? "รายละเอียดแบบเปลี่ยนแล้ว กดวิเคราะห์เพื่อรับผลใหม่" : "เลือก DWG เพื่อเริ่มวิเคราะห์");
  });
}
$("#connect-btn").addEventListener("click", () => connect(false));
$("#analyze-btn").addEventListener("click", analyze);
$("#cancel-btn").addEventListener("click", () => {
  invalidate();
  message("หยุดรอผลบนหน้านี้แล้ว งานที่ส่งไปอาจยังประมวลผลอยู่ในเครื่อง");
});
$("#copy-btn").addEventListener("click", copyRow);
$("#csv-btn").addEventListener("click", exportCSV);
$("#reset-btn").addEventListener("click", reset);
const presentationDemo = new URLSearchParams(location.search).get("demo") === "1";
connect().then(ready => {
  if (ready && presentationDemo && !selectedFile && !activeJob) {
    loadDemo();
  } else if (presentationDemo && !ready) {
    message("Demo ต้องใช้ CAD MCP บน Notebook กรุณาเปิด Practika DWG Row3 แล้วรีเฟรช", "error");
  }
});
