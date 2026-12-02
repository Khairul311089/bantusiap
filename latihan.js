"use strict";

const byId = (id) => document.getElementById(id);
const params = new URLSearchParams(location.hash.slice(1));
const fields = { goal: 240, start: 360, advice: 480 };

function valid(value, limit) {
  return typeof value === "string" && value.trim().length > 0 && value.length <= limit;
}

function readInput(id) {
  const field = byId(id);
  const value = field.value.trim();
  field.setCustomValidity(value ? "" : "Isi bagian ini terlebih dahulu.");
  field.reportValidity();
  return value;
}

function showLink(values, label) {
  const url = new URL(location.pathname, location.origin);
  url.hash = new URLSearchParams(values).toString();
  byId("destination").textContent = label;
  byId("url").value = url.href;
  byId("share").hidden = false;
  byId("status").textContent = "";
  byId("url").focus();
  byId("url").select();
}

const goal = params.get("goal");
const start = params.get("start");
const advice = params.get("advice");
if (location.hash) {
  byId("learner").hidden = true;
  byId("fresh").hidden = false;
  if (valid(goal, fields.goal) && valid(start, fields.start) &&
      (advice === null || valid(advice, fields.advice))) {
    byId("summary").hidden = false;
    byId("target").textContent = goal;
    byId("baseline").textContent = start;
    byId("heading").textContent = advice ? "Latihan dari pendamping Anda" : "Anda diundang untuk mendampingi";
    byId("intro").textContent = advice ? "Baca saran pendamping di bawah ini. Silakan mencobanya saat Anda siap." : "Peserta ingin belajar dari pengalaman Anda. Setelah membaca rencananya, sarankan satu latihan yang dapat ia coba sendiri.";
    byId("mentor").hidden = advice !== null;
    byId("feedback").hidden = advice === null;
    byId("answer").textContent = advice ?? "";
  } else {
    byId("heading").textContent = "Tautan latihan tidak lengkap";
    byId("intro").textContent = "Minta pengirim menyalin ulang seluruh tautan, atau buat rencana baru.";
  }
}

document.addEventListener("input", (event) => {
  if (event.target instanceof HTMLTextAreaElement) {
    event.target.setCustomValidity("");
    byId("share").hidden = true;
  }
});

byId("learner").addEventListener("submit", (event) => {
  event.preventDefault();
  const goal = readInput("goal");
  const start = readInput("start");
  if (goal && start) showLink({ goal, start }, "Salin tautan ini, lalu kirim kepada pendamping Anda");
});

byId("mentor").addEventListener("submit", (event) => {
  event.preventDefault();
  const advice = readInput("advice");
  if (advice) showLink({ goal, start, advice }, "Kirim tautan balasan ini ke peserta");
});

byId("copy").addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(byId("url").value);
    byId("status").textContent = "Tautan tersalin.";
  } catch {
    byId("url").focus();
    byId("url").select();
    byId("status").textContent = "Salin teks yang dipilih.";
  }
});
