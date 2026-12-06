// Funções compartilhadas: conversa com o backend e slideshow
const BDR = window.BDR;
BDR.codigo = () => { try { return localStorage.getItem(BDR.CODIGO_CHAVE) || ""; } catch(e){ return ""; } };
BDR.senha  = () => { try { return localStorage.getItem("bdr_senha") || ""; } catch(e){ return ""; } };
BDR.salvarSenha = s => { try { localStorage.setItem("bdr_senha", s); } catch(e){} };
BDR.chave = () => { try { return localStorage.getItem("bdr_vivo") || ""; } catch(e){ return ""; } };
BDR.salvarChave = k => { try { localStorage.setItem("bdr_vivo", String(k).trim().toUpperCase()); } catch(e){} };
BDR.post = async corpo0 => { const corpo = Object.assign({ chave: BDR.chave() }, corpo0); return BDR._post(corpo); };
BDR._post = async corpo => (await fetch(BDR.API_URL, { method:"POST", headers:{ "Content-Type":"text/plain;charset=utf-8" }, body: JSON.stringify(corpo) })).json();
BDR.get  = async params => (await fetch(BDR.API_URL + "?" + new URLSearchParams(params))).json();

// Slideshow: mostra as fotos da pasta (só com a senha de admin), em ordem aleatória, e puxa as novas.
BDR.slideshow = function(el, { segundos = 8, lado = 1600 } = {}){
  const A = document.createElement("img"), B = document.createElement("img");
  [A, B].forEach(i => { i.className = "slide"; el.appendChild(i); });
  const aviso = document.createElement("div"); aviso.className = "slide-aviso"; el.appendChild(aviso);
  let frente = A, lista = [], fila = [], cache = new Map();

  async function carregar(f){
    if (cache.has(f.id)) return cache.get(f.id);
    const r = await BDR.post({ acao:"foto", senha:BDR.senha(), id:f.id, lado });
    if (!r.ok) throw new Error(r.erro);
    const url = "data:" + r.tipo + ";base64," + r.dados;
    cache.set(f.id, url);
    if (cache.size > 12) cache.delete(cache.keys().next().value);
    return url;
  }
  async function atualizarLista(){
    const r = await BDR.post({ acao:"fotosListar", senha:BDR.senha() });
    if (!r.ok) { aviso.textContent = r.erro === "senha" ? "Senha de admin incorreta." : "Erro: " + r.erro; return false; }
    lista = r.itens;
    aviso.textContent = lista.length ? "" : "Ainda não chegou nenhuma foto. 🍻";
    return true;
  }
  async function proxima(){
    if (!fila.length) fila = [...lista].sort(() => Math.random() - .5);
    const f = fila.shift(); if (!f) return;
    try {
      const url = await carregar(f);
      const tras = frente === A ? B : A;
      tras.src = url;
      await tras.decode().catch(() => {});
      tras.classList.add("ativo"); frente.classList.remove("ativo"); frente = tras;
    } catch(e){ /* pula esta */ }
  }
  // Roda sem parar; se faltar internet na partida, tenta de novo a cada 20 s.
  (async function ciclo(){
    let ok = false; try { ok = await atualizarLista(); } catch(e){}
    if (!ok) { setTimeout(ciclo, 20000); return; }
    await proxima(); setInterval(proxima, segundos * 1000);
    setInterval(() => atualizarLista().catch(() => {}), 60000);
  })();
};

// Modo ao vivo: tranca a página até o dia da festa / até digitar a chave (ou tocar o adesivo NFC).
BDR.exigirVivo = async function(aoLiberar){
  let r;
  try { r = await BDR.get({ acao:"vivo", codigo:BDR.codigo(), chave:BDR.chave() }); } catch(e){ return aoLiberar(); }  // sem rede: deixa tentar
  if (!r.ok || r.ativo) return aoLiberar();
  const t = document.createElement("div");
  t.className = "cartao"; t.style.textAlign = "center";
  t.innerHTML = r.motivo === "cedo"
    ? '<h2 class="titulo">🔒 Ainda não abriu</h2><p class="info">Esta parte abre no dia da festa, <strong>26/12 a partir do meio-dia</strong>.</p>'
    : '<h2 class="titulo">🔒 Modo ao vivo</h2><p class="info">Encoste o celular no adesivo do balcão ou digite a senha do dia.</p>' +
      '<form><input class="campo" id="chaveVivo" placeholder="SENHA" style="text-align:center;letter-spacing:3px;text-transform:uppercase"><button class="btn" type="submit">Liberar</button><div class="erro" id="erroVivo"></div></form>';
  document.querySelectorAll("main > .cartao, main > #lista").forEach(e => e.style.display = "none");
  document.querySelector("main").appendChild(t);
  const f = t.querySelector("form");
  if (f) f.addEventListener("submit", async e => {
    e.preventDefault(); BDR.salvarChave(document.getElementById("chaveVivo").value);
    const r2 = await BDR.get({ acao:"vivo", codigo:BDR.codigo(), chave:BDR.chave() });
    if (r2.ativo) location.reload(); else document.getElementById("erroVivo").textContent = "Senha errada.";
  });
};
