// Funções compartilhadas: conversa com o backend e slideshow
const BDR = window.BDR;
BDR.codigo = () => { try { return localStorage.getItem(BDR.CODIGO_CHAVE) || ""; } catch(e){ return ""; } };
BDR.senha  = () => { try { return localStorage.getItem("bdr_senha") || ""; } catch(e){ return ""; } };
BDR.salvarSenha = s => { try { localStorage.setItem("bdr_senha", s); } catch(e){} };
BDR.post = async corpo => (await fetch(BDR.API_URL, { method:"POST", headers:{ "Content-Type":"text/plain;charset=utf-8" }, body: JSON.stringify(corpo) })).json();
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
  (async function ciclo(){
    if (await atualizarLista()) { await proxima(); setInterval(proxima, segundos * 1000); setInterval(atualizarLista, 60000); }
  })();
};
