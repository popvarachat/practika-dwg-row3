"use strict";

// GitHub Pages is static. All DWG bytes go to the authenticated 127.0.0.1 bridge,
// never to GitHub Pages, GitHub repositories, or a public API.
const LOCAL_ORIGIN = (location.hostname === "127.0.0.1" || location.hostname === "localhost");
const API = LOCAL_ORIGIN ? "" : "http://127.0.0.1:8770";
const MAX_BYTES = 25 * 1024 * 1024;
const NAMES = {
  A3:"จำนวนห้อง",B3:"ห้องหลบบาร์",C3:"สูงรวม",D3:"ลึกรวม",
  F3:"สูงขา",H3:"บ่าหลบแนวนอน",I3:"บ่าหลบแนวตั้ง",M3:"แผ่นหน้า"
};
const SUPPORTED = ["CAD_DIMENSION_MATCH","ENGINEERING_RULE","EXPLICIT_TEXT"];
const $ = (selector) => document.querySelector(selector);
let selectedFile = null, connected = false, lastResult = null;

function message(text, type="") {
  const el = $("#request-note");
  el.textContent = text;
  el.style.color = type === "error" ? "#a54844" : type === "success" ? "#247c59" : "";
}
function setConnected(value, label) {
  connected = value;
  $("#status-dot").className = "dot " + (value ? "connected" : "offline");
  $("#bridge-status").textContent = label;
  refreshAnalyze();
}
function refreshAnalyze() {
  $("#analyze-btn").disabled = !(selectedFile && connected && $("#bridge-key").value.trim());
}
function selectFile(file) {
  selectedFile = null;
  if (!file) return refreshAnalyze();
  if (!file.name.toLowerCase().endsWith(".dwg")) {
    message("รองรับเฉพาะไฟล์นามสกุล .dwg","error");
    return refreshAnalyze();
  }
  if (file.size > MAX_BYTES || file.size < 100) {
    message("ขนาดไฟล์ไม่ถูกต้อง (รองรับ 100 Byte ถึง 25 MB)","error");
    return refreshAnalyze();
  }
  selectedFile = file;
  $("#file-label").textContent = file.name;
  $("#file-hint").textContent = (file.size/1048576).toFixed(2) + " MB · จะส่งเฉพาะไปยัง MCP ภายในเครื่อง";
  message("พร้อมวิเคราะห์: กรุณาตรวจการเชื่อมต่อและ Pairing Key");
  refreshAnalyze();
}
function displayCell(cell) {
  if (cell.value === null || cell.value === undefined) return {value:"—",status:"missing",hint:"ไม่มีข้อมูล"};
  const status = SUPPORTED.includes(cell.status) ? "confirmed" : "review";
  return {value:String(cell.value)+(status==="review"?"†":""),
          status,hint:status==="review"?"รอ ENG ยืนยัน":"มีหลักฐาน"};
}
function setElement(tag,text,className) {
  const n=document.createElement(tag);
  if (text!==undefined && text!==null) n.textContent=text;
  if (className) n.className=className;
  return n;
}
function render(result) {
  lastResult = result;
  $("#empty-state").hidden = true;
  $("#result-body").hidden = false;
  const blocked = result.status === "BLOCKED";
  const state = $("#result-state");
  state.textContent = blocked ? "ไม่อนุญาตให้ถอด" : "ENG ต้องตรวจรับ";
  state.className = "result-state " + (blocked ? "warning" : "success");
  const cells=result.cells||{};
  const columns=Object.keys(cells);
  const head=$("#column-heads"), vals=$("#column-values");
  head.replaceChildren();vals.replaceChildren();
  let confirmed=0, candidate=0, missing=0;
  for (const key of columns) {
    const th=setElement("th");
    th.appendChild(setElement("span",key));
    th.appendChild(setElement("small",NAMES[key]||key));
    head.appendChild(th);
    const cell=cells[key], view=displayCell(cell);
    const td=setElement("td",null,view.status);
    td.appendChild(document.createTextNode(view.value));
    td.appendChild(setElement("small",view.hint));
    const evidence=cell.evidence;
    const handle=typeof evidence==="object" && evidence && !Array.isArray(evidence) ?
                 (evidence.text_handle||""):"";
    td.title=key+": "+(handle ? "CAD Text Handle "+handle : cell.status || "UNKNOWN");
    vals.appendChild(td);
    if(view.status==="confirmed") confirmed++;
    else if(view.status==="review") candidate++;
    else missing++;
  }
  $("#evidence").textContent=blocked ?
    "ระบบปิดกั้น Drawing ที่ไม่ตรงตระกูล FG / เงื่อนไขมาตรฐาน และไม่สร้างค่าแทน" :
    "ช่องที่มีหลักฐาน " + confirmed + " · ค่าเบื้องต้นรอยืนยัน " + candidate +
    " · ยังไม่มีข้อมูล " + missing + "  |  ส่งออกเฉพาะค่าที่ยืนยันแล้ว";
  const warnings=$("#warnings");warnings.replaceChildren();
  for(const w of result.warnings||[]) warnings.appendChild(setElement("div",w,blocked?"blocked":""));
  $("#copy-btn").disabled=blocked;
  $("#csv-btn").disabled=blocked;
  $("#results").scrollIntoView({behavior:"smooth",block:"start"});
}
function acceptedColumns() {
  if (!lastResult || lastResult.status==="BLOCKED") return null;
  const cells=lastResult.cells;
  const highest = Math.max(...Object.keys(cells).map(k=>k.charCodeAt(0)-65));
  const columns = Array.from({length:highest+1},(_,i)=>String.fromCharCode(65+i)+"3");
  const accepted = columns.map(k=>cells[k]&&SUPPORTED.includes(cells[k].status)?String(cells[k].value??""):"");
  return {columns,accepted};
}
async function copyRow() {
  const data=acceptedColumns();
  if (!data) return;
  try {
    await navigator.clipboard.writeText(data.accepted.join("\t"));
    message("คัดลอกค่า Row 3 ที่มีหลักฐานแล้ว สามารถวางใน Excel ได้","success");
  } catch {
    message("เบราว์เซอร์ไม่อนุญาตคัดลอกอัตโนมัติ โปรดใช้ CSV แทน","error");
  }
}
function exportCSV(){
  const data=acceptedColumns();
  if(!data)return;
  const row=(items)=>items.map(x=>'"'+String(x).replaceAll('"','""')+'"').join(",");
  const content="\uFEFF"+row(data.columns)+"\r\n"+row(data.accepted)+"\r\n";
  const blob=new Blob([content],{type:"text/csv;charset=utf-8"});
  const url=URL.createObjectURL(blob);
  const a=document.createElement("a");a.href=url;a.download="ROW3_Engineer_Review.csv";a.click();
  setTimeout(()=>URL.revokeObjectURL(url),1800);
  message("ส่งออก CSV เฉพาะ Row 3 ที่ยืนยันหลักฐานแล้ว","success");
}
async function connect() {
  $("#connect-btn").disabled=true;
  message("กำลังตรวจ Local MCP...");
  try {
    const res=await fetch(API+"/api/health",{method:"GET",cache:"no-store"});
    if(!res.ok)throw new Error("HTTP "+res.status);
    const data=await res.json();
    if(data.online!==true)throw new Error("API ไม่พร้อม");
    setConnected(true,"เชื่อม Local Bridge สำเร็จ");
    message("MCP Bridge พร้อมใช้งาน (Pairing Key ตรวจจริงเมื่อส่งไฟล์)","success");
  } catch {
    setConnected(false,"เชื่อม MCP ไม่สำเร็จ");
    message("ต้องเปิด Local Bridge บนเครื่อง Engineer และอนุญาตการเชื่อมต่อ Local Network ใน Chrome","error");
  } finally {$("#connect-btn").disabled=false;}
}
async function analyze() {
  if (!selectedFile||!connected)return;
  const secret=$("#bridge-key").value.trim();
  if (!secret) return message("กรุณาใส่ Pairing Key","error");
  const form=new FormData();
  form.set("dwg",selectedFile,selectedFile.name);
  form.set("standard",$("#standard").value);
  form.set("fg",$("#fg").value);
  form.set("so",$("#so").value.trim());
  const button=$("#analyze-btn");
  button.disabled=true;
  $("#analyze-text").textContent="กำลังอ่าน DWG ผ่าน CAD MCP...";
  message("ระบบกำลังแปลง DWG และประเมินหลักฐานของแต่ละช่อง Row 3");
  try {
    const res=await fetch(API+"/api/row3",{
      method:"POST",headers:{"X-Row3-Key":secret},body:form,cache:"no-store"
    });
    const result=await res.json();
    if(!res.ok)throw new Error(result.error || ("HTTP "+res.status));
    render(result);
    message(result.status==="BLOCKED"?"Drawing ไม่ตรงเงื่อนไข จึงหยุดการถอดแบบ":
            "คืนค่า Row 3 แล้ว กรุณาตรวจช่องที่ยังไม่มีหลักฐาน",
            result.status==="BLOCKED"?"error":"success");
  }catch(e){
    message("ประมวลผลไม่สำเร็จ: "+e.message,"error");
  }finally{
    $("#analyze-text").textContent="วิเคราะห์และสร้าง Row 3";
    refreshAnalyze();
  }
}
function reset() {
  selectedFile=null;lastResult=null;
  $("#dwg-file").value="";$("#file-label").textContent="คลิกเลือก หรือวางไฟล์ .dwg ที่นี่";
  $("#file-hint").textContent="รองรับ AutoCAD DWG ขนาดไม่เกิน 25 MB";
  $("#result-body").hidden=true;$("#empty-state").hidden=false;
  $("#result-state").textContent="ยังไม่มีผล";$("#result-state").className="result-state";
  message("เลือก DWG ใหม่เพื่อวิเคราะห์");refreshAnalyze();
}
$("#dwg-file").addEventListener("change",e=>selectFile(e.target.files[0]));
const drop=$("#drop-zone");
drop.addEventListener("dragover",e=>{e.preventDefault();drop.classList.add("dragging")});
drop.addEventListener("dragleave",()=>drop.classList.remove("dragging"));
drop.addEventListener("drop",e=>{e.preventDefault();drop.classList.remove("dragging");selectFile(e.dataTransfer.files[0])});
$("#bridge-key").addEventListener("input",refreshAnalyze);
$("#toggle-secret").addEventListener("click",()=>{
  const input=$("#bridge-key");input.type=input.type==="password"?"text":"password";
  $("#toggle-secret").textContent=input.type==="password"?"แสดง":"ซ่อน";
});
$("#connect-btn").addEventListener("click",connect);
$("#analyze-btn").addEventListener("click",analyze);
$("#copy-btn").addEventListener("click",copyRow);
$("#csv-btn").addEventListener("click",exportCSV);
$("#reset-btn").addEventListener("click",reset);

