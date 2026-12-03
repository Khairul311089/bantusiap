"use strict";

// Shared sessions use the same fields and stage labels as the original invitation flow.
if (liveMode) {
  let config, room = values.get("room"), key = values.get("key"), role, revision;
  const actions = ["", "propose", "agree", "practice", "finish"];
  const turns = ["peserta","mentor","peserta","peserta","mentor"];
  const hex = bytes => Array.from(bytes, byte => byte.toString(16).padStart(2,"0")).join("");
  const mentorKey = async () => hex(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode("BantuSiap:mentor:" + key))));
  const liveLink = token => location.origin + "/latihan.html#" + new URLSearchParams({room,key:token});
  async function rpc(name, payload) {
    if (!config) {
      const setup = await fetch("/api/ruang/config");
      if (!setup.ok) throw new Error("Koneksi sesi belum tersedia. Silakan coba kembali.");
      config = await setup.json();
    }
    const response = await fetch(config.url + "/rest/v1/rpc/bs_" + name + "_room",{
      method:"POST",headers:{apikey:config.key,"Content-Type":"application/json"},
      body:JSON.stringify(payload),referrerPolicy:"no-referrer"
    });
    const body = await response.json();
    if (!response.ok) {
      throw new Error(body.code === "P0001" ? body.message : "Sesi belum dapat diakses. Periksa koneksi lalu coba kembali.");
    }
    return body;
  }
  function notice(error) { el("status").textContent = error.message || "Koneksi terputus. Silakan coba kembali."; }
  function fieldsForTurn() {
    el("fields").replaceChildren();
    el("form").hidden = true;
    for (const item of el("steps").children) item.removeAttribute("aria-current");
    // Render only the public notes. The role token never enters the session summary.
    render();
    el("save").hidden = true;
    el("share").hidden = true;
    el("phase").textContent = stage === 5 ? "Sesi bersama · Selesai" : "Sesi bersama · Tahap " + (stage+1) + " dari 5";
    if (stage < 5 && role !== turns[stage]) {
      el("form").hidden = true;
      el("heading").textContent = "Menunggu " + turns[stage];
      el("intro").textContent = "Giliran " + turns[stage] + " untuk melanjutkan. Pilih Muat perkembangan saat rekan Anda selesai.";
    } else if (stage === 0) {
      el("intro").textContent = "Tulis target dan pengalaman awal. Saat Anda membuat sesi, BantuSiap menyimpan catatan di Supabase agar dapat dibuka dari dua perangkat.";
      el("submit").textContent = "Buat sesi dan undangan mentor";
    } else if (stage === 5) {
      el("intro").textContent = "Peserta dan mentor dapat membuka atau mencetak ringkasan yang sama.";
    } else {
      el("submit").textContent = ["","Simpan usulan mentor","Sepakati latihan","Serahkan hasil praktik","Selesaikan latihan"][stage];
    }
  }
  async function display(state) {
    role = state.role; revision = state.revision; current = new URLSearchParams(state.notes); stage = stageOf(current);
    fieldsForTurn();
    el("live-tools").hidden = false;
    el("own-link").value = liveLink(key);
    el("invite-mentor").hidden = role !== "peserta";
    if (role === "peserta") el("mentor-link").value = liveLink(await mentorKey());
  }
  async function refresh() {
    await display(await rpc("read",{room_id:room,access_key:key}));
  }
  async function copyField(id) {
    const field = el(id);
    try { await navigator.clipboard.writeText(field.value); el("status").textContent = "Tautan tersalin."; }
    catch { field.focus(); field.select(); el("status").textContent = "Salin tautan yang dipilih."; }
  }
  el("copy-own").onclick = () => copyField("own-link");
  el("copy-mentor").onclick = () => copyField("mentor-link");
  el("reload-live").onclick = () => refresh().then(()=>{el("status").textContent="Perkembangan dimuat.";}).catch(notice);
  el("save-live").onclick = () => {
    try {
      const list = JSON.parse(localStorage.getItem("bs-sessions") || "[]");
      const entry = {id:room,title:current.get("goal"),phase:"Sesi bersama · " + role,href:liveLink(key)};
      localStorage.setItem("bs-sessions",JSON.stringify([entry,...list.filter(i=>i.id !== room)].slice(0,30)));
      el("status").textContent = "Tautan peran Anda tersimpan di Riwayat saya pada perangkat ini.";
    } catch { el("status").textContent = "Salin tautan pribadi Anda untuk menyimpan sesi."; }
  };
  el("form").onsubmit = async event => {
    event.preventDefault();
    if (el("submit").disabled) return;
    const fields = {};
    for (const field of stages[stage][2]) {
      const input = el(field);
      fields[field] = input.value.trim();
      if (!fields[field]) { input.setCustomValidity("Isi bagian ini terlebih dahulu."); input.reportValidity(); return; }
    }
    el("submit").disabled = true;
    try {
      if (stage === 0) {
        room ??= crypto.randomUUID(); key ??= hex(crypto.getRandomValues(new Uint8Array(32)));
        await rpc("create",{room_id:room,learner:key,mentor:await mentorKey(),goal:fields.goal,start_text:fields.start});
        history.replaceState(null,"",liveLink(key));
        await refresh();
        el("status").textContent = "Sesi dibuat. Kirim undangan mentor, lalu simpan tautan pribadi Anda.";
      } else {
        const result = await rpc("update",{room_id:room,access_key:key,expected:revision,
          changes:{action:el("repeat")?.checked ? "revise" : actions[stage],...fields}});
        await display(result);
        el("status").textContent = "Perubahan tersimpan dalam sesi bersama.";
      }
    } catch (error) { notice(error); }
    finally { el("submit").disabled = false; }
  };
  el("privacy").textContent = "Sesi bersama bisa diakses lewat tautan peran selama 60 hari sejak dibuat. Catatan disimpan di Supabase. Hindari data pribadi, alamat, dan informasi pembayaran.";
  if (room || key || values.size) {
    el("heading").textContent = "Membuka sesi bersama";
    if (!/^[0-9a-f-]{36}$/i.test(room || "") || !/^[0-9a-f]{64}$/.test(key || "")) notice(new Error("Tautan tidak lengkap. Minta tautan asli kepada pengirim."));
    else refresh().catch(error => {el("heading").textContent="Sesi belum dapat dibuka"; notice(error);});
  } else {
    role = "peserta"; current = new URLSearchParams(); stage = 0; fieldsForTurn();
  }
}
