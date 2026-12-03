"use strict";

const search = document.getElementById("search");
document.getElementById("join").onsubmit = event => {
  event.preventDefault();
  const field = document.getElementById("invite");
  try {
    const link = new URL(field.value.trim());
    if (link.origin !== location.origin || link.pathname !== "/latihan.html" || !link.hash || link.username || link.password) {
      throw new Error();
    }
    location.assign("/latihan.html" + link.hash);
  } catch {
    document.getElementById("join-status").textContent = "Tempel tautan sesi lengkap dari BantuSiap, termasuk bagian setelah tanda #.";
    field.focus();
  }
};
const cards = Array.from(document.querySelectorAll("#choices .card"));
search.oninput = () => {
  const query = search.value.trim().toLocaleLowerCase("id");
  for (const card of cards) card.hidden = !card.textContent.toLocaleLowerCase("id").includes(query);
  document.getElementById("empty").hidden = cards.some(card => !card.hidden);
};

try {
  const list = JSON.parse(localStorage.getItem("bs-sessions") || "[]");
  const saved = document.getElementById("saved");
  for (const item of list) {
    const url = new URL(item.href);
    if (url.origin !== location.origin || url.pathname !== "/latihan.html") continue;
    if (!saved.querySelector("a")) saved.replaceChildren();
    const link = document.createElement("a");
    const status = document.createElement("small");
    link.href = url.href;
    link.textContent = item.title;
    status.textContent = item.phase;
    link.append(status);
    saved.append(link);
  }
} catch {
  document.getElementById("saved").textContent = "Riwayat perangkat tidak dapat dibuka.";
}
