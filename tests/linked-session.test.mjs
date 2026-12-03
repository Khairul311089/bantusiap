import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { webcrypto } from 'node:crypto';

const script = readFileSync(new URL('../latihan.js', import.meta.url), 'utf8');
const html = readFileSync(new URL('../latihan.html', import.meta.url), 'utf8');
const origin = 'https://bantusiap.example';

function visit(href, saved = new Map()) {
  const dom = new Map();
  function element() {
    return {
      children: [], value: '', textContent: '',
      setAttribute() {}, focus() {}, select() {}, setCustomValidity() {}, reportValidity() {},
      replaceChildren() { this.children = []; },
      append(...children) {
        this.children.push(...children);
        for (const child of children) if (child?.id) dom.set(child.id, child);
      },
    };
  }
  for (const [,id] of html.matchAll(/ id="([^"]+)"/g)) dom.set(id, element());
  dom.get('steps').children = Array.from({length:5},element);
  const get = id => dom.get(id);
  const location = new URL(href,origin);
  runInNewContext(script,{
    document:{ getElementById:get, createElement:element },
    location, history:{replaceState(_state,_title,href){location.href=href;}}, navigator:{}, window:{addEventListener(){}},
    crypto:webcrypto, URL, URLSearchParams,
    localStorage:{ getItem:key=>saved.get(key),setItem:(key,value)=>saved.set(key,value) }
  });
  return {get, location, submit(fields) {
    for (const [key,value] of Object.entries(fields)) get(key).value = value;
    get('form').onsubmit({preventDefault(){}});
    return get('url').value;
  }};
}

test('peserta dan mentor dapat merevisi praktik, menutup sesi, lalu menyimpan ringkasan',()=>{
  const saved = new Map();
  let view = visit('/latihan.html?tema=tentor');
  assert.match(view.get('goal').value,/pecahan/);
  view = visit(view.submit({goal:'Menjelaskan pecahan',start:'Latihan memakai kertas lipat'}));
  view = visit(view.submit({advice:'Jelaskan setengah tambah seperempat',schedule:'Sabtu, 15 menit'}));
  view = visit(view.submit({agreed:'Sabtu pagi lewat panggilan video'}));
  view = visit(view.submit({practice:'Saya sudah menjelaskan dengan gambar'}));
  view.get('repeat').checked = true;
  view = visit(view.submit({review:'Coba minta siswa menjelaskan kembali'}));
  assert.equal(view.get('heading').textContent,'Catat hasil praktik');
  view = visit(view.submit({practice:'Siswa dapat memberi contoh sendiri'}));
  view = visit(view.submit({review:'Siap mencoba pada kelompok kecil'}),saved);
  assert.equal(view.get('heading').textContent,'Latihan selesai');
  view.get('save').onclick();
  assert.equal(JSON.parse(saved.get('bs-sessions'))[0].phase,'Latihan selesai');
});

test('tautan lama tetap dapat dilanjutkan dan catatan tak lengkap ditolak',()=>{
  assert.equal(visit('/latihan.html#goal=Tentor&start=Pemula&advice=Simulasi').get('heading').textContent,'Sepakati rencana');
  assert.equal(visit('/latihan.html#review=Selesai').get('heading').textContent,'Tautan latihan belum lengkap');
});

test('setelah dimuat ulang pengirim masih dapat membagikan undangan dan mentor mendapat formulir',()=>{
  const sender = visit('/latihan.html');
  const link = sender.submit({goal:'Memandu panggilan',start:'Sudah pernah mencoba'});
  const receipt = visit(sender.location.href);
  assert.equal(receipt.get('url').value,link);
  assert.equal(receipt.get('form').hidden,true);
  assert.equal(visit(link).get('form').hidden,false);
});

test('salinan lama tidak menggantikan kemajuan yang lebih baru di perangkat',()=>{
  const saved = new Map();
  const invitation = visit('/latihan.html').submit({goal:'Mengajar pecahan',start:'Belajar sendiri'});
  const mentor = visit(invitation,saved);
  const proposal = mentor.submit({advice:'Lipat satu kertas',schedule:'Sabtu pagi'});
  mentor.get('save').onclick();
  const stale = visit(invitation,saved);
  assert.equal(stale.get('resume').href,proposal);
  assert.equal(stale.get('form').hidden,true);
  stale.get('save').onclick();
  assert.equal(JSON.parse(saved.get('bs-sessions'))[0].href,proposal);
});
