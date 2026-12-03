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
const handoff = ["", "Kirim undangan ini kepada mentor pilihan Anda. Ia dapat membaca target Anda dan mengusulkan latihan.",
  "Kirim usulan kepada peserta agar ia dapat membaca dan menyepakatinya.",
  "Peserta dapat membuka tautan ini setelah berlatih untuk mencatat hasil. Mentor dapat membacanya untuk melihat kesepakatan atau masukan terakhir.",
  "Kirim hasil praktik kepada mentor agar ia dapat memberi umpan balik.",
  "Kirim ringkasan kepada peserta. Kedua pihak dapat menyimpan atau mencetak salinannya."];
const examples = {
  goal: "Saya ingin mampu menjelaskan pecahan kepada siswa SMP.",
  start: "Saya sudah mencoba dengan gambar, tetapi masih kesulitan menjelaskan penyebut.",
  advice: "Latih penjelasan selama lima menit dan minta pendengar memberi satu contoh.",
  schedule: "Sabtu pukul 10.00 WIB selama 20 menit, melalui telepon.",
  agreed: "Saya setuju dengan waktunya dan akan menyiapkan dua contoh.",
  practice: "Peserta dapat menjelaskan kembali contoh pertama. Pada contoh kedua ia masih memerlukan bantuan.",
  review: "Gambar yang Anda gunakan mudah dipahami. Beri jeda setelah setiap pertanyaan."
};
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
    if (data.getAll(key).length !== 1) return false;
    if (key === "sid") { if (!/^[a-f0-9-]{36}$/i.test(val)) return false; continue; }
    if (key === "v") { if (!data.has("sid") || !/^[1-9]\d{0,8}$/.test(val)) return false; continue; }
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
function version(data) {
  return Number(data.get("v")) || stageOf(data);
}
function newerSaved(data) {
  if (!data.has("sid")) return null;
  const entries = JSON.parse(localStorage.getItem("bs-sessions") || "[]");
  for (const item of entries) {
    if (item.id !== data.get("sid")) continue;
    const url = new URL(item.href);
    if (url.origin !== location.origin || url.pathname !== "/latihan.html") continue;
    const saved = new URLSearchParams(url.hash.slice(1));
    if (saved.get("sid") === data.get("sid") && check(saved) && version(saved) > version(data)) return url.href;
  }
  return null;
}
function showNewer(data) {
  const href = newerSaved(data);
  if (!href) return false;
  el("newer").hidden = false;
  el("resume").href = href;
  el("save").hidden = true;
  el("form").hidden = true;
  el("status").textContent = "Anda membuka salinan lama. Lanjutkan dari catatan yang lebih baru.";
  return true;
}
function sharing(data) {
  const upcoming = stageOf(data);
  el("who").textContent = destination[upcoming];
  el("handoff").textContent = handoff[upcoming];
  el("url").value = makeLink(data);
  el("open").href = el("url").value;
  el("open").textContent = ["", "Lihat undangan mentor", "Lihat usulan untuk peserta", "Catat hasil praktik", "Lihat hasil untuk mentor", "Lihat ringkasan"][upcoming];
  el("send").hidden = typeof navigator.share !== "function";
  el("share").hidden = false;
}
function next(data) {
  current = data;
  const upcoming = stageOf(data);
  sharing(data);
  // The sender can reload the handoff; recipients get the participant view from the shared URL.
  const receipt = new URL(el("url").value);
  receipt.searchParams.set("kirim", "1");
  history.replaceState(null, "", receipt.href);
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
  try { if (showNewer(current)) return; } catch { /* Storage is optional. */ }
  if (!liveMode && stage > 0 && new URLSearchParams(location.search).get("kirim") === "1") {
    next(current);
    return;
  }
  if (!liveMode && stage === 5) { sharing(current); el("open").hidden = true; }
  if (!fields.length) return;
  for (const key of fields) {
    const label = document.createElement("label"), field = document.createElement("textarea");
    label.htmlFor = key; label.textContent = names[key];
    field.id = key; field.name = key; field.required = true; field.maxLength = limits[key]; field.rows = key === "schedule" ? 2 : 3;
    field.placeholder = "Contoh: " + examples[key];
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
  data.set("v",String(version(values) + 1));
  for (const key of stages[stage][2]) {
    const field = el(key), value = field.value.trim();
    if (!value) { field.setCustomValidity("Isi bagian ini terlebih dahulu."); field.reportValidity(); return; }
    data.set(key,value);
  }
  if (el("repeat")?.checked) {
    data.set("revision",data.get("review")); data.delete("practice"); data.delete("review");
  }
  try { if (showNewer(values)) return; } catch { /* Storage is optional. */ }
  next(data);
};
el("form").oninput = e => e.target.setCustomValidity("");
el("send").onclick = async () => {
  try {
    await navigator.share({title:"BantuSiap · " + el("who").textContent, url:el("url").value});
  } catch (error) {
    if (error.name !== "AbortError") el("status").textContent = "Pilih Salin tautan lalu kirim melalui aplikasi pesan Anda.";
  }
};
el("copy").onclick = async () => {
  try { await navigator.clipboard.writeText(el("url").value); el("status").textContent = "Tautan tersalin."; }
  catch { el("url").select(); el("status").textContent = "Salin teks yang dipilih."; }
};
el("save").onclick = () => {
  try {
    if (showNewer(current)) return;
    if (!current.has("sid")) current.set("sid",crypto.randomUUID());
    const list = JSON.parse(localStorage.getItem("bs-sessions") || "[]");
    const entry = {id:current.get("sid"), title:current.get("goal"), phase:stages[stageOf(current)][0], href:makeLink(current)};
    localStorage.setItem("bs-sessions",JSON.stringify([entry,...list.filter(item=>item.id !== entry.id)].slice(0,30)));
    el("status").textContent = "Tersimpan. Buka Riwayat saya di beranda perangkat ini.";
  } catch { el("status").textContent = "Penyimpanan perangkat tidak tersedia. Simpan tautan sesi."; }
};
el("print").onclick = () => window.print();
window.addEventListener("hashchange", () => location.reload());
const liveMode = values.has("room") || (!values.size && new URLSearchParams(location.search).get("mode") === "bersama");
if (!liveMode) render();
