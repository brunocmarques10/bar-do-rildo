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
  const LIMITE_VIDEO = 250 * 1024 * 1024;   // vídeos maiores que isso mostram só a capa
  const MAX_VIDEO_S = 60;                   // corta vídeos longos para a festa não parar
  const A = document.createElement("img"), B = document.createElement("img"), V = document.createElement("video");
  [A, B, V].forEach(i => { i.className = "slide"; el.appendChild(i); });
  V.muted = true; V.playsInline = true; V.setAttribute("muted", "");
  let somLigado = false;   // começa mudo; o admin liga o som por um botão (clique = permissão do navegador)
  const controle = {
    som(on){ somLigado = !!on; V.muted = !somLigado; if (controle.aoMudarSom) controle.aoMudarSom(somLigado); return somLigado; },
    temSom(){ return somLigado; }
  };
  const aviso = document.createElement("div"); aviso.className = "slide-aviso"; el.appendChild(aviso);
  let frente = A, lista = [], fila = [], cache = new Map(), token = null, tokenAte = 0, blobAtual = null;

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
  async function obterToken(){
    if (token && Date.now() < tokenAte) return token;
    const r = await BDR.post({ acao:"token", senha:BDR.senha() });
    if (!r.ok) throw new Error(r.erro);
    token = r.token; tokenAte = Date.now() + 45 * 60 * 1000;
    return token;
  }
  function eVideo(f){ return String(f.tipo || "").indexOf("video/") === 0; }

  // Mostra uma imagem (foto ou capa de vídeo) e devolve quando já está na tela
  async function mostrarImagem(url){
    const tras = frente === A ? B : A;
    tras.src = url;
    // espera a imagem ficar pronta, mas nunca trava se o navegador demorar (ex.: aba em segundo plano)
    await Promise.race([tras.decode().catch(() => {}), new Promise(ok => setTimeout(ok, 1500))]);
    V.classList.remove("ativo"); tras.classList.add("ativo"); frente.classList.remove("ativo"); frente = tras;
  }

  // Toca o vídeo até o fim (no máximo MAX_VIDEO_S) e devolve quando terminar
  async function tocarVideo(f){
    const t = await obterToken();
    const r = await fetch("https://www.googleapis.com/drive/v3/files/" + encodeURIComponent(f.id) + "?alt=media",
      { headers: { Authorization: "Bearer " + t } });
    if (!r.ok) throw new Error("download " + r.status);
    const blob = await r.blob();
    const url = URL.createObjectURL(blob);
    V.src = url; V.currentTime = 0;
    await new Promise((ok, erro) => { V.onloadeddata = ok; V.onerror = () => erro(new Error("formato")); });
    A.classList.remove("ativo"); B.classList.remove("ativo"); V.classList.add("ativo");
    const velho = blobAtual; blobAtual = url; if (velho) URL.revokeObjectURL(velho);
    V.muted = !somLigado;
    try { await V.play(); }
    catch(e){
      // o navegador pode recusar vídeo com som sem um clique antes: toca mudo e avisa o botão
      if (somLigado) { controle.som(false); try { await V.play(); } catch(e2){ throw new Error("play"); } }
      else throw new Error("play");
    }
    await new Promise(ok => {
      const fim = () => { V.onended = null; V.onerror = null; clearTimeout(corte); ok(); };
      const corte = setTimeout(fim, MAX_VIDEO_S * 1000);
      V.onended = fim; V.onerror = fim;
    });
  }

  // Uma rodada: mostra o próximo item e diz quanto tempo esperar antes do seguinte
  async function proxima(){
    if (!fila.length) fila = [...lista].sort(() => Math.random() - .5);
    const f = fila.shift(); if (!f) return segundos * 1000;
    try {
      if (eVideo(f) && (f.tamanho || 0) <= LIMITE_VIDEO) {
        try { await tocarVideo(f); return 500; }
        catch(e){ /* sem permissão, arquivo grande ou formato não suportado: cai para a capa */ }
      }
      await mostrarImagem(await carregar(f));
    } catch(e){ return 1500; }
    return segundos * 1000;
  }
  async function girar(){
    let espera = segundos * 1000;
    try { espera = await proxima(); } catch(e){}
    setTimeout(girar, espera);
  }
  // Roda sem parar; se faltar internet na partida, tenta de novo a cada 20 s.
  (async function ciclo(){
    let ok = false; try { ok = await atualizarLista(); } catch(e){}
    if (!ok) { setTimeout(ciclo, 20000); return; }
    girar();
    setInterval(() => atualizarLista().catch(() => {}), 60000);
  })();
  return controle;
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
