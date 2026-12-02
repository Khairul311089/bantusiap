"use strict";

const el = id => document.getElementById(id);
const values = new URLSearchParams(location.hash.slice(1));
const names = {
  goal: "Target peserta", start: "Titik awal", advice: "Usulan latihan dari mentor",
  schedule: "Waktu atau durasi yang diusulkan", agreed: "Kesepakatan peserta",
  practice: "Hasil praktik peserta", revision: "Catatan perbaikan terakhir", review: "Umpan balik mentor"
};
const presets = {
  tentor: "Saya ingin berlatih mengajarkan pecahan kepada siswa SMP.",
  digital: "Saya ingin mampu memandu seseorang menggunakan panggilan video.",
  usaha: "Saya ingin berlatih menerima dan mencatat pesanan pelanggan."
};
const limits = { goal: 240, start: 360, advice: 480, schedule: 120, agreed: 240, practice: 480, revision: 480, review: 480 };
const stages = [
  ["Buat rencana latihan", "Ceritakan kemampuan yang ingin Anda latih dan apa yang sudah Anda coba.", ["goal", "start"], "Buat undangan untuk mentor"],
  ["Usulkan latihan", "Sebagai mentor, tentukan satu latihan yang realistis dan kapan peserta dapat mencobanya.", ["advice", "schedule"], "Kirim usulan kepada peserta"],
  ["Sepakati rencana", "Sebagai peserta, tinjau usulan mentor. Catat waktu dan hasil yang Anda sepakati. Bila perlu perubahan, diskusikan sebelum melanjutkan.", ["agreed"], "Simpan kesepakatan"],
  ["Catat hasil praktik", "Ceritakan apa yang Anda lakukan, apa yang berhasil, dan bagian yang masih sulit.", ["practice"], "Kirim hasil kepada mentor"],
  ["Tinjau hasil latihan", "Sebagai mentor, beri masukan yang dapat diterapkan peserta pada kesempatan berikutnya.", ["review"], "Selesaikan latihan"],
  ["Latihan selesai", "Ringkasan ini dapat dikirim kepada peserta, disimpan di perangkat, atau dicetak.", [], ""]
];
const destination = ["", "Undangan untuk mentor", "Usulan untuk peserta", "Kesepakatan siap dibagikan", "Hasil praktik untuk mentor", "Ringkasan untuk peserta"];
function stageOf(data) {
  if (!data.has("goal")) return 0;
  if (!data.has("advice")) return 1;
  if (!data.has("agreed")) return 2;
  if (!data.has("practice")) return 3;
  return data.has("review") ? 5 : 4;
}
function check(data) {
  if (!data.size) return true;
  if (!data.has("goal") || !data.has("start")) return false;
  for (const [key, val] of data) {
    if (key === "sid") { if (!/^[a-f0-9-]{36}$/i.test(val)) return false; continue; }
    if (!Object.hasOwn(limits,key) || !val.trim() || val.length > limits[key] || data.getAll(key).length !== 1) return false;
  }
  return (!data.has("schedule") || data.has("advice")) && (!data.has("agreed") || data.has("advice")) &&
    (!data.has("practice") || data.has("agreed")) && (!data.has("revision") || data.has("agreed")) &&
    (!data.has("review") || data.has("practice"));
}
function record(data) {
  const details = el("details");
  details.replaceChildren();
  for (const [key, label] of Object.entries(names)) {
    if (!data.has(key)) continue;
    const title = document.createElement("dt"), value = document.createElement("dd");
    title.textContent = label; value.textContent = data.get(key);
    details.append(title, value);
  }
  el("record").hidden = !data.has("goal");
}
function makeLink(data) {
  const url = new URL("/latihan.html", location.origin);
  url.hash = data.toString();
  return url.href;
}
let current = new URLSearchParams(values);
let stage = stageOf(current);
function next(data) {
  current = data;
  const upcoming = stageOf(data);
  el("who").textContent = destination[upcoming];
  el("url").value = makeLink(data);
  el("open").href = el("url").value;
  el("open").textContent = upcoming === 5 ? "Buka ringkasan →" : "Buka tahap berikutnya →";
  el("share").hidden = false;
  el("form").hidden = true;
  el("save").hidden = false;
  el("print").hidden = upcoming !== 5;
  record(data);
  el("heading").textContent = upcoming === 5 ? "Latihan selesai" : "Catatan siap dibagikan";
  el("intro").textContent = upcoming === 3 ? "Bagikan kesepakatan kepada mentor. Setelah berlatih, buka tahap berikutnya untuk mencatat hasil." : "Kirim salinan terbaru agar peserta dan mentor membaca catatan yang sama.";
  el("url").focus(); el("url").select();
}
function render() {
  if (!check(current)) {
    el("heading").textContent = "Tautan latihan belum lengkap";
    el("intro").textContent = "Mintalah tautan terbaru kepada pengirim atau mulai kembali dari beranda.";
    return;
  }
  const [heading, intro, fields, submit] = stages[stage];
  el("phase").textContent = stage === 5 ? "Ringkasan sesi" : "Tahap " + (stage + 1) + " dari 5";
  el("heading").textContent = heading; el("intro").textContent = intro;
  el("steps").children[Math.min(stage,4)].setAttribute("aria-current","step");
  record(current);
  el("save").hidden = stage === 0; el("print").hidden = stage !== 5;
  if (!fields.length) return;
  for (const key of fields) {
    const label = document.createElement("label"), field = document.createElement("textarea");
    label.htmlFor = key; label.textContent = names[key];
    field.id = key; field.name = key; field.required = true; field.maxLength = limits[key]; field.rows = key === "schedule" ? 2 : 3;
    if (key === "goal") field.value = presets[new URLSearchParams(location.search).get("tema")] || "";
    el("fields").append(label,field);
  }
  if (stage === 4) {
    const label = document.createElement("label"), box = document.createElement("input");
    box.type = "checkbox"; box.id = "repeat"; label.className = "check";
    label.append(box," Minta peserta mengulang praktik sesuai masukan ini");
    box.onchange = () => el("submit").textContent = box.checked ? "Kirim permintaan perbaikan" : submit;
    el("fields").append(label);
  }
  el("form").hidden = false; el("submit").textContent = submit;
}
el("form").onsubmit = e => {
  e.preventDefault();
  const data = new URLSearchParams(values);
  if (!data.has("sid")) data.set("sid",crypto.randomUUID());
  for (const key of stages[stage][2]) {
    const field = el(key), value = field.value.trim();
    if (!value) { field.setCustomValidity("Isi bagian ini terlebih dahulu."); field.reportValidity(); return; }
    data.set(key,value);
  }
  if (el("repeat")?.checked) {
    data.set("revision",data.get("review")); data.delete("practice"); data.delete("review");
  }
  next(data);
};
el("form").oninput = e => e.target.setCustomValidity("");
el("copy").onclick = async () => {
  try { await navigator.clipboard.writeText(el("url").value); el("status").textContent = "Tautan tersalin."; }
  catch { el("url").select(); el("status").textContent = "Salin teks yang dipilih."; }
};
el("save").onclick = () => {
  try {
    if (!current.has("sid")) current.set("sid",crypto.randomUUID());
    const list = JSON.parse(localStorage.getItem("bs-sessions") || "[]");
    const entry = {id:current.get("sid"), title:current.get("goal"), phase:stages[stageOf(current)][0], href:makeLink(current)};
    localStorage.setItem("bs-sessions",JSON.stringify([entry,...list.filter(item=>item.id !== entry.id)].slice(0,30)));
    el("status").textContent = "Tersimpan. Buka Riwayat saya di beranda perangkat ini.";
  } catch { el("status").textContent = "Penyimpanan perangkat tidak tersedia. Simpan tautan sesi."; }
};
el("print").onclick = () => window.print();
window.addEventListener("hashchange", () => location.reload());
render();
