const LIMITE_ESTOQUE_BAIXO = 5;

let db = null;
const configOk = SUPABASE_URL && !SUPABASE_URL.includes("COLE_AQUI") &&
                 SUPABASE_ANON_KEY && !SUPABASE_ANON_KEY.includes("COLE_AQUI");
if (configOk) db = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

const $ = (sel, el = document) => el.querySelector(sel);
const app = $("#app");

const fmtNum = (n) => {
  const x = Number(n);
  return Number.isInteger(x) ? String(x) : x.toFixed(2).replace(/\.?0+$/, "").replace(".", ",");
};
const embalagem = (v) => `${fmtNum(v.tamanho)} ${v.unidade}`;
const hojeISO = () => new Date().toISOString().slice(0, 10);
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, c => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;" }[c]));

function showToast(msg, tipo = "success") {
  const cores = { success: "bg-success", error: "bg-error", info: "bg-secondary" };
  const t = document.createElement("div");
  t.className = `fixed bottom-6 left-1/2 -translate-x-1/2 z-50 text-white px-5 py-3 rounded-md shadow-lg font-medium ${cores[tipo]}`;
  t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 3000);
}

function card(inner, extra = "") {
  return `<div class="bg-surface border border-outline-light rounded-lg shadow-sm ${extra}">${inner}</div>`;
}
function pageHeader(titulo, sub = "") {
  return `<div class="mb-6">
    <h1 class="font-display font-bold text-2xl sm:text-3xl text-primary">${esc(titulo)}</h1>
    ${sub ? `<p class="text-on-surface-variant mt-1">${esc(sub)}</p>` : ""}
  </div>`;
}
function dataHoje() {
  return new Date().toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "long", year: "numeric" });
}

function seloCesta(nome) {
  const m = { P: "bg-accent-green", M: "bg-accent-blue", G: "bg-error" };
  return `<span class="inline-flex items-center justify-center w-7 h-7 rounded-full text-white text-sm font-bold ${m[nome] || "bg-primary"}">${esc(nome)}</span>`;
}

function openModal(titulo, bodyHtml, onReady) {
  const root = $("#modal-root");
  root.innerHTML = `
    <div class="fixed inset-0 bg-black/40 z-50 flex items-start sm:items-center justify-center p-4 overflow-y-auto">
      <div class="bg-surface rounded-lg shadow-xl w-full max-w-lg my-8">
        <div class="flex items-center justify-between px-6 py-4 border-b border-outline-light">
          <h2 class="font-display font-bold text-xl text-primary">${esc(titulo)}</h2>
          <button id="modal-x" class="text-on-surface-variant hover:text-primary"><span class="material-symbols-outlined">close</span></button>
        </div>
        <div class="p-6">${bodyHtml}</div>
      </div>
    </div>`;
  $("#modal-x").onclick = closeModal;
  if (onReady) onReady(root);
}
function closeModal() { $("#modal-root").innerHTML = ""; }

async function getVariacoes() {
  const { data, error } = await db
    .from("variacoes")
    .select("id,tamanho,unidade,quantidade_estoque,ativo, itens(id,nome,ativo,vai_na_cesta, categorias(id,nome))");
  if (error) throw error;
  return (data || [])
    .filter(v => v.ativo && v.itens && v.itens.ativo)
    .map(v => ({
      id: v.id, tamanho: v.tamanho, unidade: v.unidade, estoque: Number(v.quantidade_estoque),
      item: v.itens.nome, vai_na_cesta: v.itens.vai_na_cesta, categoria: v.itens.categorias?.nome || "—",
    }))
    .sort((a, b) => a.categoria.localeCompare(b.categoria) || a.item.localeCompare(b.item) || a.tamanho - b.tamanho);
}
const getCategorias = async () => (await db.from("categorias").select("*").order("nome")).data || [];
const getTiposCesta = async () => (await db.from("tipos_cesta").select("*").order("nome")).data || [];

async function pageInicio() {
  const [esperadas, variacoes] = await Promise.all([
    db.from("v_cestas_esperadas").select("*"),
    getVariacoes(),
  ]);
  const esp = esperadas.data || [];
  const totalCestas = esp.reduce((s, e) => s + Number(e.esperadas), 0);
  const baixo = variacoes.filter(v => v.estoque < LIMITE_ESTOQUE_BAIXO);

  app.innerHTML = pageHeader("Início", dataHoje()) + `
    <div class="mb-6">
      <a href="#compras" class="inline-flex bg-accent-orange text-white font-semibold px-6 h-14 rounded-md shadow hover:opacity-90 items-center gap-2">
        <span class="material-symbols-outlined">shopping_cart</span> Ver lista de compras
      </a>
      <p class="text-on-surface-variant text-sm mt-2">O que falta comprar pras cestas do mês (dá pra gerar o PDF lá).</p>
    </div>
    <div class="grid gap-5 sm:grid-cols-2">
      ${card(`<div class="p-5">
        <div class="flex items-center gap-2 text-on-surface-variant"><span class="material-symbols-outlined text-accent-green">shopping_basket</span> Cestas esperadas no mês</div>
        <div class="font-display font-bold text-4xl text-primary mt-2">${totalCestas}</div>
        <div class="flex gap-2 mt-3">${esp.map(e => `<span class="flex items-center gap-1">${seloCesta(e.cesta)}<b>${e.esperadas}</b></span>`).join("")}</div>
      </div>`)}
      ${card(`<div class="p-5">
        <div class="flex items-center gap-2 text-on-surface-variant"><span class="material-symbols-outlined text-warning">warning</span> Itens com estoque baixo</div>
        <div class="font-display font-bold text-4xl text-primary mt-2">${baixo.length}</div>
        <div class="text-sm text-on-surface-variant mt-1">abaixo de ${LIMITE_ESTOQUE_BAIXO} em estoque</div>
      </div>`)}
    </div>

    <div class="grid gap-5 sm:grid-cols-2 mt-6">
      <a href="#recebimento" class="block">${card(`<div class="p-5 flex items-center gap-4 hover:bg-surface-variant/40 transition">
        <span class="material-symbols-outlined text-4xl text-accent-orange">input</span>
        <div><div class="font-display font-semibold text-lg text-primary">Contagem</div>
        <div class="text-on-surface-variant text-sm">Contar as doações que chegaram</div></div>
        <span class="material-symbols-outlined ml-auto text-on-surface-variant">arrow_forward</span></div>`)}</a>
      <a href="#montagem" class="block">${card(`<div class="p-5 flex items-center gap-4 hover:bg-surface-variant/40 transition">
        <span class="material-symbols-outlined text-4xl text-accent-green">shopping_basket</span>
        <div><div class="font-display font-semibold text-lg text-primary">Montagem de cestas</div>
        <div class="text-on-surface-variant text-sm">Marcar as cestas montadas no dia</div></div>
        <span class="material-symbols-outlined ml-auto text-on-surface-variant">arrow_forward</span></div>`)}</a>
    </div>

    ${baixo.length ? card(`<div class="p-5">
      <h3 class="font-display font-semibold text-lg text-primary mb-3">Precisam de reposição</h3>
      <div class="flex flex-wrap gap-2">
        ${baixo.map(v => `<span class="inline-flex items-center gap-1 bg-error-container text-on-error-container px-3 py-1 rounded-full text-sm">
          ${esc(v.item)} <span class="opacity-70">(${esc(embalagem(v))})</span> · ${fmtNum(v.estoque)}</span>`).join("")}
      </div></div>`, "mt-6") : ""}
  `;
}

// Cor das linhas alternadas: troque só aqui (ex.: secondary/25, secondary/40, secondary/60).
const LISTRA = "odd:bg-white even:bg-secondary/40";
const fmtDia = (iso) => iso.split("-").reverse().join("/");
const fmtDiaLongo = (iso) => new Date(iso + "T12:00:00").toLocaleDateString("pt-BR",
  { weekday: "long", day: "2-digit", month: "long", year: "numeric" });
const fmtHora = (ts) => ts ? new Date(ts).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }) : "";

// ---------- Calendário próprio (no lugar do calendário do navegador) ----------
// campoData(id, valor) gera o campo; ativarCalendario(id) liga o calendário.
// O valor fica num <input type="hidden" id="..."> (formato AAAA-MM-DD) e dispara "change" ao escolher um dia.
const MESES = ["Janeiro","Fevereiro","Março","Abril","Maio","Junho","Julho","Agosto","Setembro","Outubro","Novembro","Dezembro"];
const calendarios = {};

function campoData(id, valor) {
  return `<div class="relative" data-cal="${id}">
    <input type="hidden" id="${id}" value="${valor}">
    <button type="button" class="cal-btn relative w-full h-14 pl-12 pr-10 rounded-lg border-2 border-outline-light bg-surface-ground
        text-left font-semibold text-lg text-primary hover:border-secondary focus:outline-none focus:border-secondary transition">
      <span class="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-secondary">calendar_month</span>
      <span class="cal-texto">${valor ? fmtDia(valor) : "Escolha o dia"}</span>
      <span class="cal-seta material-symbols-outlined absolute right-3 top-1/2 -translate-y-1/2 text-on-surface-variant transition-transform">expand_more</span>
    </button>
    <div class="cal-pop hidden absolute z-40 left-0 mt-2 w-[328px] max-w-[calc(100vw-2.5rem)] bg-surface rounded-lg shadow-xl border border-outline-light p-4"></div>
  </div>`;
}

function ativarCalendario(id, { legenda = "" } = {}) {
  const box = document.querySelector(`[data-cal="${id}"]`);
  const input = box.querySelector("input");
  const btn = box.querySelector(".cal-btn");
  const pop = box.querySelector(".cal-pop");
  let marcados = new Set();
  let ano, mes;
  const irPara = (iso) => { const d = new Date((iso || hojeISO()) + "T12:00:00"); ano = d.getFullYear(); mes = d.getMonth(); };
  const iso = (a, m, d) => `${a}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;

  function desenhar() {
    const hoje = hojeISO(), sel = input.value;
    const inicio = new Date(ano, mes, 1).getDay();
    const total = new Date(ano, mes + 1, 0).getDate();
    let dias = "";
    for (let i = 0; i < inicio; i++) dias += `<span></span>`;
    for (let d = 1; d <= total; d++) {
      const k = iso(ano, mes, d);
      const ehSel = k === sel, ehHoje = k === hoje, tem = marcados.has(k);
      dias += `<button type="button" data-dia="${k}" class="relative h-10 w-10 mx-auto rounded-full text-sm font-medium transition
          ${ehSel ? "bg-primary text-white font-bold shadow" : ehHoje ? "ring-2 ring-secondary text-primary font-bold hover:bg-surface-variant" : "text-on-surface hover:bg-surface-variant"}">
          ${d}${tem ? `<span class="absolute bottom-1 left-1/2 -translate-x-1/2 w-1.5 h-1.5 rounded-full ${ehSel ? "bg-white" : "bg-accent-orange"}"></span>` : ""}
        </button>`;
    }
    pop.innerHTML = `
      <div class="flex items-center justify-between mb-3">
        <button type="button" data-nav="-1" class="w-10 h-10 rounded-full hover:bg-surface-variant text-primary flex items-center justify-center">
          <span class="material-symbols-outlined">chevron_left</span></button>
        <div class="font-display font-semibold text-primary">${MESES[mes]} ${ano}</div>
        <button type="button" data-nav="1" class="w-10 h-10 rounded-full hover:bg-surface-variant text-primary flex items-center justify-center">
          <span class="material-symbols-outlined">chevron_right</span></button>
      </div>
      <div class="grid grid-cols-7 text-center text-xs font-semibold text-on-surface-variant mb-1">
        ${["D","S","T","Q","Q","S","S"].map(x => `<span class="h-8 flex items-center justify-center">${x}</span>`).join("")}
      </div>
      <div class="grid grid-cols-7 gap-y-1">${dias}</div>
      <div class="flex items-center justify-between mt-3 pt-3 border-t border-outline-light">
        <span class="text-xs text-on-surface-variant flex items-center gap-1">
          ${marcados.size && legenda ? `<span class="w-2 h-2 rounded-full bg-accent-orange"></span> ${esc(legenda)}` : ""}</span>
        <button type="button" data-hoje class="text-secondary font-semibold text-sm px-3 h-9 rounded-md hover:bg-surface-variant">Hoje</button>
      </div>`;
    pop.querySelectorAll("[data-nav]").forEach(b => b.onclick = (ev) => {
      ev.stopPropagation();
      mes += Number(b.dataset.nav);
      if (mes < 0) { mes = 11; ano--; } if (mes > 11) { mes = 0; ano++; }
      desenhar();
    });
    pop.querySelectorAll("[data-dia]").forEach(b => b.onclick = () => escolher(b.dataset.dia));
    pop.querySelector("[data-hoje]").onclick = () => escolher(hoje);
  }

  function abrir() { irPara(input.value); desenhar(); pop.classList.remove("hidden"); box.querySelector(".cal-seta").classList.add("rotate-180"); }
  function fechar() { pop.classList.add("hidden"); box.querySelector(".cal-seta").classList.remove("rotate-180"); }
  function definir(v) { input.value = v; box.querySelector(".cal-texto").textContent = v ? fmtDia(v) : "Escolha o dia"; }
  function escolher(v) { fechar(); if (v === input.value) return; definir(v); input.dispatchEvent(new Event("change")); }

  btn.onclick = () => pop.classList.contains("hidden") ? abrir() : fechar();
  const foraDoCalendario = (ev) => {
    if (!document.body.contains(box)) return document.removeEventListener("click", foraDoCalendario);
    if (!box.contains(ev.target)) fechar();
  };
  document.addEventListener("click", foraDoCalendario);
  box.addEventListener("keydown", (ev) => { if (ev.key === "Escape") fechar(); });

  return calendarios[id] = {
    definir,
    marcar(lista) { marcados = new Set(lista); if (!pop.classList.contains("hidden")) desenhar(); },
  };
}

async function pageRecebimento(dataInicial = hojeISO()) {
  const variacoes = await getVariacoes();
  const porId = Object.fromEntries(variacoes.map(v => [v.id, v]));

  app.innerHTML = pageHeader("Contagem de alimentos", "Digite o que chegou. Entra no estoque na hora.") + `
    ${card(`<div class="p-5 grid gap-5 sm:grid-cols-2">
      <div>
        <span class="block text-sm font-semibold text-on-surface-variant mb-2">Dia da contagem</span>
        ${campoData("rec-data", dataInicial)}
        <p id="rec-data-longa" class="text-sm text-on-surface-variant mt-2 first-letter:uppercase"></p>
      </div>
      <div>
        <span class="block text-sm font-semibold text-on-surface-variant mb-2">Ver contagem de outro dia</span>
        <div class="relative">
          <span class="material-symbols-outlined absolute z-10 left-3 top-1/2 -translate-y-1/2 text-secondary pointer-events-none">history</span>
          <select id="rec-dias" class="w-full h-14 pl-12 pr-10 rounded-lg border-2 border-outline-light bg-surface-ground
                   font-semibold text-primary cursor-pointer appearance-none bg-none focus:border-secondary focus:ring-0">
            <option value="">Carregando…</option>
          </select>
          <span class="material-symbols-outlined absolute z-10 right-3 top-1/2 -translate-y-1/2 text-on-surface-variant pointer-events-none">expand_more</span>
        </div>
        <a href="#itens" class="inline-flex items-center gap-1 text-secondary font-medium text-sm mt-2">
          <span class="material-symbols-outlined text-base">add</span> Cadastrar um item novo</a>
      </div>
    </div>`, "mb-5")}
    <div id="rec-feitas"></div>
    <div id="rec-grupos" class="space-y-5"></div>
    <div class="sticky bottom-0 bg-surface-ground pt-4 mt-6">
      <button id="rec-salvar" class="w-full sm:w-auto bg-accent-green text-white font-semibold px-8 h-14 rounded-md shadow hover:opacity-90 flex items-center justify-center gap-2">
        <span class="material-symbols-outlined">save</span> Salvar contagem</button>
    </div>`;

  // Filtro (lista com seta) dos dias que já têm contagem salva.
  async function carregarDias() {
    const { data: linhas, error } = await db.from("entradas").select("data").order("data", { ascending: false });
    const sel = $("#rec-dias");
    if (error) { sel.innerHTML = `<option value="">Não consegui carregar os dias</option>`; return; }
    const porDia = {};
    (linhas || []).forEach(l => { porDia[l.data] = (porDia[l.data] || 0) + 1; });
    const atual = $("#rec-data").value;
    const dias = Object.entries(porDia);
    calendarios["rec-data"]?.marcar(Object.keys(porDia));
    sel.innerHTML = !dias.length ? `<option value="">Nenhuma contagem salva ainda</option>` :
      `<option value="" ${porDia[atual] ? "" : "selected"}>Escolha um dia…</option>` +
      dias.map(([dia, n]) => `<option value="${dia}" ${dia === atual ? "selected" : ""}>${fmtDia(dia)} · ${n} ${n === 1 ? "item" : "itens"}</option>`).join("");
  }

  // Lista de todos os produtos para digitar a contagem nova.
  function renderGrupos() {
    const digitado = {};
    document.querySelectorAll(".rec-input").forEach(i => { if (i.value) digitado[i.dataset.var] = i.value; });
    const porCat = agrupar(variacoes, v => v.categoria);
    $("#rec-grupos").innerHTML = `<h2 class="font-display font-semibold text-xl text-primary">Digitar contagem nova</h2>` +
      Object.entries(porCat).map(([cat, itens]) => card(`
      <div class="p-5">
        <h3 class="font-display font-semibold text-lg text-primary mb-3">${esc(cat)}</h3>
        <div class="rounded-md overflow-hidden border border-outline-light">
          ${itens.map(v => `<div class="flex items-center gap-3 px-3 py-2 ${LISTRA}">
            <div class="flex-1"><span class="font-medium">${esc(v.item)}</span>
              <span class="text-on-surface-variant text-sm">· ${esc(embalagem(v))}</span></div>
            <span class="text-sm text-on-surface-variant">estoque hoje: <b>${fmtNum(v.estoque)}</b></span>
            <input type="number" min="0" step="1" inputmode="numeric" data-var="${v.id}" value="${esc(digitado[v.id] || "")}"
              class="rec-input w-24 h-12 text-center rounded-md border-outline" placeholder="0">
          </div>`).join("")}
        </div>
      </div>`)).join("");
  }

  // Lista do que já foi contado no dia escolhido, com botão de excluir.
  // Ao excluir, o próprio banco tira a quantidade do estoque (trigger em entradas).
  async function carregarFeitas() {
    const box = $("#rec-feitas");
    const dia = $("#rec-data").value || hojeISO();
    const { data: ents, error } = await db.from("entradas")
      .select("id,quantidade,variacao_id,criado_em, variacoes(tamanho,unidade, itens(nome))")
      .eq("data", dia).order("criado_em", { ascending: false });
    if (error) { box.innerHTML = ""; return showToast("Erro ao carregar a contagem: " + error.message, "error"); }
    if (!ents.length) { box.innerHTML = ""; return; }
    box.innerHTML = card(`<div class="p-5">
      <h2 class="font-display font-semibold text-xl text-primary">
        Contagem salva no dia ${fmtDia(dia)} <span class="text-on-surface-variant text-base font-sans font-normal">(${ents.length} linhas)</span></h2>
      <p class="text-on-surface-variant text-sm my-3">Em ordem de digitação, a mais recente no topo. Contou errado? Toque na lixeira para corrigir ou apagar.</p>
      <div class="rounded-md overflow-hidden border border-outline-light">
        ${ents.map(e => `<div class="flex items-center gap-3 px-3 py-2 ${LISTRA}">
          <span class="text-xs text-on-surface-variant tabular-nums w-12">${fmtHora(e.criado_em)}</span>
          <div class="flex-1"><span class="font-medium">${esc(e.variacoes?.itens?.nome || "Item")}</span>
            <span class="text-on-surface-variant text-sm">${e.variacoes ? "· " + esc(embalagem(e.variacoes)) : ""}</span></div>
          <span class="font-semibold w-12 text-right">${fmtNum(e.quantidade)}</span>
          <button data-del="${e.id}" title="Corrigir ou apagar esta linha"
            class="rec-del w-12 h-12 flex items-center justify-center rounded-md text-error hover:bg-error-container">
            <span class="material-symbols-outlined">delete</span></button>
        </div>`).join("")}
      </div>
    </div>`, "mb-5");
    box.querySelectorAll(".rec-del").forEach(btn => btn.onclick = () =>
      abrirCorrecao(ents.find(x => x.id === Number(btn.dataset.del)), dia));
  }

  // Janela para corrigir uma linha: apaga a linha errada e, se quiser, salva o valor certo no lugar.
  // O banco ajusta o estoque sozinho (tira o valor antigo ao apagar e soma o novo ao incluir).
  function abrirCorrecao(e, dia) {
    const nome = e.variacoes?.itens?.nome || "Item";
    const emb = e.variacoes ? embalagem(e.variacoes) : "";
    const antigo = Number(e.quantidade);
    openModal("Corrigir contagem", `
      <p class="text-on-surface-variant">${esc(nome)} <span class="text-sm">· ${esc(emb)}</span> — dia ${fmtDia(dia)}</p>
      <p class="mt-1">Foi salvo: <b class="text-primary text-lg">${fmtNum(antigo)}</b></p>
      <label class="block mt-5">
        <span class="text-sm font-semibold text-on-surface-variant">Qual é o valor certo?</span>
        <input id="cor-valor" type="number" min="1" step="1" inputmode="numeric" placeholder="Digite o valor certo"
          class="mt-2 w-full h-14 px-4 rounded-lg border-2 border-outline-light text-center text-2xl font-bold text-primary focus:border-secondary focus:ring-0">
      </label>
      <div class="grid gap-3 mt-6">
        <button id="cor-salvar" class="h-14 rounded-md bg-accent-green text-white font-semibold flex items-center justify-center gap-2 hover:opacity-90">
          <span class="material-symbols-outlined">check</span> Salvar valor certo</button>
        <button id="cor-apagar" class="h-14 rounded-md border-2 border-error text-error font-semibold flex items-center justify-center gap-2 hover:bg-error-container">
          <span class="material-symbols-outlined">delete</span> Só apagar, sem colocar valor</button>
        <button id="cor-cancelar" class="h-12 rounded-md text-on-surface-variant font-medium hover:bg-surface-variant">Cancelar</button>
      </div>`, () => {
      const inp = $("#cor-valor");
      setTimeout(() => inp.focus(), 50);
      $("#cor-cancelar").onclick = closeModal;

      const corrigir = async (novo) => {
        document.querySelectorAll("#modal-root button").forEach(b => b.disabled = true);
        const del = await db.from("entradas").delete().eq("id", e.id);
        if (del.error) {
          document.querySelectorAll("#modal-root button").forEach(b => b.disabled = false);
          return showToast("Erro ao corrigir: " + del.error.message, "error");
        }
        const v = porId[e.variacao_id];
        if (v) v.estoque -= antigo;
        if (novo > 0) {
          const ins = await db.from("entradas").insert({ data: dia, variacao_id: e.variacao_id, quantidade: novo });
          if (ins.error) {
            showToast(`A linha errada foi apagada, mas o valor novo não salvou (${ins.error.message}). Digite ${novo} de novo na contagem.`, "error");
          } else {
            if (v) v.estoque += novo;
            showToast(`Corrigido: ${nome} agora é ${fmtNum(novo)}.`);
          }
        } else {
          showToast(`${nome} apagado da contagem do dia ${fmtDia(dia)}.`);
        }
        closeModal();
        renderGrupos();
        carregarFeitas();
        carregarDias();
      };

      $("#cor-salvar").onclick = () => {
        const novo = Number(inp.value);
        if (!inp.value || !(novo > 0)) { inp.focus(); return showToast("Digite o valor certo, ou use \"Só apagar\".", "info"); }
        if (novo === antigo) { closeModal(); return showToast("O valor é o mesmo, nada mudou.", "info"); }
        corrigir(novo);
      };
      inp.onkeydown = (ev) => { if (ev.key === "Enter") $("#cor-salvar").click(); };
      $("#cor-apagar").onclick = () => corrigir(0);
    });
  }

  function trocarDia() {
    const d = $("#rec-data").value;
    $("#rec-data-longa").textContent = d ? fmtDiaLongo(d) : "";
    carregarFeitas();
    carregarDias();
  }

  $("#rec-salvar").onclick = async () => {
    const data = $("#rec-data").value || hojeISO();
    const linhas = [...document.querySelectorAll(".rec-input")]
      .map(i => ({ variacao_id: Number(i.dataset.var), quantidade: Number(i.value) }))
      .filter(l => l.quantidade > 0)
      .map(l => ({ ...l, data }));
    if (!linhas.length) return showToast("Digite ao menos uma quantidade.", "info");
    const { error } = await db.from("entradas").insert(linhas);
    if (error) return showToast("Erro ao salvar: " + error.message, "error");
    showToast(`Contagem salva! ${linhas.length} item(ns) no estoque.`);
    pageRecebimento(data);
  };

  ativarCalendario("rec-data", { legenda: "dia com contagem" });
  $("#rec-data").onchange = trocarDia;
  $("#rec-dias").onchange = (ev) => {
    if (!ev.target.value) return;
    calendarios["rec-data"].definir(ev.target.value);
    trocarDia();
  };
  renderGrupos();
  trocarDia();
}

async function pageSaida(dataInicial = hojeISO()) {
  const variacoes = await getVariacoes();
  const porId = Object.fromEntries(variacoes.map(v => [v.id, v]));

  app.innerHTML = pageHeader("Saída de itens", "Digite o que saiu. Sai do estoque na hora.") + `
    ${card(`<div class="p-5 grid gap-5 sm:grid-cols-2">
      <div>
        <span class="block text-sm font-semibold text-on-surface-variant mb-2">Dia da saída</span>
        ${campoData("sai-data", dataInicial)}
        <p id="sai-data-longa" class="text-sm text-on-surface-variant mt-2 first-letter:uppercase"></p>
      </div>
      <div>
        <span class="block text-sm font-semibold text-on-surface-variant mb-2">Ver saídas de outro dia</span>
        <div class="relative">
          <span class="material-symbols-outlined absolute z-10 left-3 top-1/2 -translate-y-1/2 text-secondary pointer-events-none">history</span>
          <select id="sai-dias" class="w-full h-14 pl-12 pr-10 rounded-lg border-2 border-outline-light bg-surface-ground
                   font-semibold text-primary cursor-pointer appearance-none bg-none focus:border-secondary focus:ring-0">
            <option value="">Carregando…</option>
          </select>
          <span class="material-symbols-outlined absolute z-10 right-3 top-1/2 -translate-y-1/2 text-on-surface-variant pointer-events-none">expand_more</span>
        </div>
      </div>
    </div>`, "mb-5")}
    <div class="flex items-center gap-2 bg-warning-container text-on-warning-container px-4 py-3 rounded-md mb-5 text-sm">
      <span class="material-symbols-outlined">info</span>
      Use aqui para tirar itens do estoque fora da montagem (ex.: doação avulsa, perda, vencimento).
    </div>
    <div id="sai-feitas"></div>
    <div id="sai-grupos" class="space-y-5"></div>
    <div class="sticky bottom-0 bg-surface-ground pt-4 mt-6">
      <button id="sai-salvar" class="w-full sm:w-auto bg-error text-white font-semibold px-8 h-14 rounded-md shadow hover:opacity-90 flex items-center justify-center gap-2">
        <span class="material-symbols-outlined">remove</span> Descontar do estoque</button>
    </div>`;

  async function carregarDias() {
    const { data: linhas, error } = await db.from("saidas").select("data").order("data", { ascending: false });
    const sel = $("#sai-dias");
    if (error) { sel.innerHTML = `<option value="">Não consegui carregar os dias</option>`; return; }
    const porDia = {};
    (linhas || []).forEach(l => { porDia[l.data] = (porDia[l.data] || 0) + 1; });
    const atual = $("#sai-data").value;
    const dias = Object.entries(porDia);
    calendarios["sai-data"]?.marcar(Object.keys(porDia));
    sel.innerHTML = !dias.length ? `<option value="">Nenhuma saída salva ainda</option>` :
      `<option value="" ${porDia[atual] ? "" : "selected"}>Escolha um dia…</option>` +
      dias.map(([dia, n]) => `<option value="${dia}" ${dia === atual ? "selected" : ""}>${fmtDia(dia)} · ${n} ${n === 1 ? "item" : "itens"}</option>`).join("");
  }

  function renderGrupos() {
    const digitado = {};
    document.querySelectorAll(".sai-input").forEach(i => { if (i.value) digitado[i.dataset.var] = i.value; });
    const porCat = agrupar(variacoes, v => v.categoria);
    $("#sai-grupos").innerHTML = `<h2 class="font-display font-semibold text-xl text-primary">Digitar o que saiu</h2>` +
      Object.entries(porCat).map(([cat, itens]) => card(`
      <div class="p-5">
        <h3 class="font-display font-semibold text-lg text-primary mb-3">${esc(cat)}</h3>
        <div class="rounded-md overflow-hidden border border-outline-light">
          ${itens.map(v => `<div class="flex items-center gap-3 px-3 py-2 ${LISTRA}">
            <div class="flex-1"><span class="font-medium">${esc(v.item)}</span>
              <span class="text-on-surface-variant text-sm">· ${esc(embalagem(v))}</span></div>
            <span class="text-sm text-on-surface-variant">estoque hoje: <b>${fmtNum(v.estoque)}</b></span>
            <input type="number" min="0" step="1" inputmode="numeric" data-var="${v.id}" data-estoque="${v.estoque}" value="${esc(digitado[v.id] || "")}"
              class="sai-input w-24 h-12 text-center rounded-md border-outline" placeholder="0">
          </div>`).join("")}
        </div>
      </div>`)).join("");
  }

  async function carregarFeitas() {
    const box = $("#sai-feitas");
    const dia = $("#sai-data").value || hojeISO();
    const { data: ents, error } = await db.from("saidas")
      .select("id,quantidade,variacao_id,criado_em, variacoes(tamanho,unidade, itens(nome))")
      .eq("data", dia).order("criado_em", { ascending: false });
    if (error) { box.innerHTML = ""; return showToast("Erro ao carregar as saídas: " + error.message, "error"); }
    if (!ents.length) { box.innerHTML = ""; return; }
    box.innerHTML = card(`<div class="p-5">
      <h2 class="font-display font-semibold text-xl text-primary">
        Saídas do dia ${fmtDia(dia)} <span class="text-on-surface-variant text-base font-sans font-normal">(${ents.length} linhas)</span></h2>
      <p class="text-on-surface-variant text-sm my-3">Em ordem de digitação, a mais recente no topo. Errou? Toque na lixeira para corrigir ou apagar (o estoque volta).</p>
      <div class="rounded-md overflow-hidden border border-outline-light">
        ${ents.map(e => `<div class="flex items-center gap-3 px-3 py-2 ${LISTRA}">
          <span class="text-xs text-on-surface-variant tabular-nums w-12">${fmtHora(e.criado_em)}</span>
          <div class="flex-1"><span class="font-medium">${esc(e.variacoes?.itens?.nome || "Item")}</span>
            <span class="text-on-surface-variant text-sm">${e.variacoes ? "· " + esc(embalagem(e.variacoes)) : ""}</span></div>
          <span class="font-semibold w-12 text-right text-error">-${fmtNum(e.quantidade)}</span>
          <button data-del="${e.id}" title="Corrigir ou apagar esta linha"
            class="sai-del w-12 h-12 flex items-center justify-center rounded-md text-error hover:bg-error-container">
            <span class="material-symbols-outlined">delete</span></button>
        </div>`).join("")}
      </div>
    </div>`, "mb-5");
    box.querySelectorAll(".sai-del").forEach(btn => btn.onclick = () =>
      abrirCorrecao(ents.find(x => x.id === Number(btn.dataset.del)), dia));
  }

  function abrirCorrecao(e, dia) {
    const nome = e.variacoes?.itens?.nome || "Item";
    const emb = e.variacoes ? embalagem(e.variacoes) : "";
    const antigo = Number(e.quantidade);
    openModal("Corrigir saída", `
      <p class="text-on-surface-variant">${esc(nome)} <span class="text-sm">· ${esc(emb)}</span> — dia ${fmtDia(dia)}</p>
      <p class="mt-1">Saiu: <b class="text-error text-lg">${fmtNum(antigo)}</b></p>
      <label class="block mt-5">
        <span class="text-sm font-semibold text-on-surface-variant">Qual é o valor certo?</span>
        <input id="cor-valor" type="number" min="1" step="1" inputmode="numeric" placeholder="Digite o valor certo"
          class="mt-2 w-full h-14 px-4 rounded-lg border-2 border-outline-light text-center text-2xl font-bold text-primary focus:border-secondary focus:ring-0">
      </label>
      <div class="grid gap-3 mt-6">
        <button id="cor-salvar" class="h-14 rounded-md bg-error text-white font-semibold flex items-center justify-center gap-2 hover:opacity-90">
          <span class="material-symbols-outlined">check</span> Salvar valor certo</button>
        <button id="cor-apagar" class="h-14 rounded-md border-2 border-error text-error font-semibold flex items-center justify-center gap-2 hover:bg-error-container">
          <span class="material-symbols-outlined">undo</span> Só apagar, devolver ao estoque</button>
        <button id="cor-cancelar" class="h-12 rounded-md text-on-surface-variant font-medium hover:bg-surface-variant">Cancelar</button>
      </div>`, () => {
      const inp = $("#cor-valor");
      setTimeout(() => inp.focus(), 50);
      $("#cor-cancelar").onclick = closeModal;

      const corrigir = async (novo) => {
        document.querySelectorAll("#modal-root button").forEach(b => b.disabled = true);
        const del = await db.from("saidas").delete().eq("id", e.id);
        if (del.error) {
          document.querySelectorAll("#modal-root button").forEach(b => b.disabled = false);
          return showToast("Erro ao corrigir: " + del.error.message, "error");
        }
        const v = porId[e.variacao_id];
        if (v) v.estoque += antigo;
        if (novo > 0) {
          const ins = await db.from("saidas").insert({ data: dia, variacao_id: e.variacao_id, quantidade: novo });
          if (ins.error) {
            showToast(`A linha errada foi apagada, mas o valor novo não salvou (${ins.error.message}). Digite ${novo} de novo.`, "error");
          } else {
            if (v) v.estoque -= novo;
            showToast(`Corrigido: ${nome} agora saiu ${fmtNum(novo)}.`);
          }
        } else {
          showToast(`${nome} apagado das saídas do dia ${fmtDia(dia)}. Estoque devolvido.`);
        }
        closeModal();
        renderGrupos();
        carregarFeitas();
        carregarDias();
      };

      $("#cor-salvar").onclick = () => {
        const novo = Number(inp.value);
        if (!inp.value || !(novo > 0)) { inp.focus(); return showToast("Digite o valor certo, ou use \"Só apagar\".", "info"); }
        if (novo === antigo) { closeModal(); return showToast("O valor é o mesmo, nada mudou.", "info"); }
        corrigir(novo);
      };
      inp.onkeydown = (ev) => { if (ev.key === "Enter") $("#cor-salvar").click(); };
      $("#cor-apagar").onclick = () => corrigir(0);
    });
  }

  function trocarDia() {
    const d = $("#sai-data").value;
    $("#sai-data-longa").textContent = d ? fmtDiaLongo(d) : "";
    carregarFeitas();
    carregarDias();
  }

  $("#sai-salvar").onclick = async () => {
    const data = $("#sai-data").value || hojeISO();
    const inputs = [...document.querySelectorAll(".sai-input")].filter(i => Number(i.value) > 0);
    if (!inputs.length) return showToast("Digite ao menos uma quantidade.", "info");
    const excede = inputs.filter(i => Number(i.value) > Number(i.dataset.estoque));
    if (excede.length) {
      const nomes = excede.map(i => (porId[Number(i.dataset.var)]?.item || "item")).join(", ");
      if (!confirm(`Alguns itens vão ficar com estoque negativo (${nomes}). Descontar mesmo assim?`)) return;
    }
    const linhas = inputs.map(i => ({ data, variacao_id: Number(i.dataset.var), quantidade: Number(i.value) }));
    const { error } = await db.from("saidas").insert(linhas);
    if (error) return showToast("Erro ao salvar: " + error.message, "error");
    showToast(`Saída registrada! ${linhas.length} item(ns) descontado(s).`);
    pageSaida(data);
  };

  ativarCalendario("sai-data", { legenda: "dia com saída" });
  $("#sai-data").onchange = trocarDia;
  $("#sai-dias").onchange = (ev) => {
    if (!ev.target.value) return;
    calendarios["sai-data"].definir(ev.target.value);
    trocarDia();
  };
  renderGrupos();
  trocarDia();
}

async function pageMontagem() {
  const data = (location.hash.split("?")[1] && new URLSearchParams(location.hash.split("?")[1]).get("d")) || hojeISO();
  const [tipos, esperadas, mont, hist] = await Promise.all([
    getTiposCesta(),
    db.from("v_cestas_esperadas").select("*"),
    db.from("montagens").select("tipo_cesta_id,quantidade").eq("data", data),
    db.from("montagens").select("data,quantidade,tipo_cesta_id, tipos_cesta(nome)").order("data", { ascending: false }),
  ]);
  const espMap = Object.fromEntries((esperadas.data || []).map(e => [e.tipo_cesta_id, Number(e.esperadas)]));
  const montMap = {};
  (mont.data || []).forEach(m => { montMap[m.tipo_cesta_id] = (montMap[m.tipo_cesta_id] || 0) + m.quantidade; });

  const histAgg = {};
  (hist.data || []).forEach(m => {
    const k = m.data + "|" + m.tipo_cesta_id;
    if (!histAgg[k]) histAgg[k] = { data: m.data, tipoId: m.tipo_cesta_id, nome: m.tipos_cesta?.nome || "?", total: 0 };
    histAgg[k].total += m.quantidade;
  });
  const histList = Object.values(histAgg);
  const brData = (iso) => iso.split("-").reverse().join("/");
  const histCard = card(`<div class="p-5">
    <h3 class="font-display font-semibold text-lg text-primary mb-1">Histórico de montagens</h3>
    <p class="text-on-surface-variant text-sm mb-3">Tudo que já foi montado. "Desfazer" devolve os itens ao estoque.</p>
    ${histList.length ? `<div class="space-y-2">
      ${histList.map(h => `<div class="flex items-center gap-3 border-b border-outline-light/60 py-2">
        ${seloCesta(h.nome)}
        <div class="flex-1"><span class="font-medium">${h.total} cesta(s) ${esc(h.nome)}</span>
          <span class="text-sm text-on-surface-variant">· ${brData(h.data)}</span></div>
        <button class="mt-undo text-error hover:opacity-80 text-sm font-medium flex items-center gap-1" data-data="${h.data}" data-tipo="${h.tipoId}" data-nome="${esc(h.nome)}">
          <span class="material-symbols-outlined text-base">undo</span> Desfazer</button>
      </div>`).join("")}
    </div>` : `<p class="text-on-surface-variant text-sm">Nenhuma cesta montada ainda.</p>`}
  </div>`, "mt-5");

  const coresCard = { P: "accent-green", M: "accent-blue", G: "error" };

  app.innerHTML = pageHeader("Montagem de cestas", "Marque as cestas montadas no dia.") + `
    ${card(`<div class="p-5">
      <span class="block text-sm font-semibold text-on-surface-variant mb-2">Dia da montagem</span>
      <div class="max-w-sm">${campoData("mt-data", data)}</div>
      <p class="text-sm text-on-surface-variant mt-2 first-letter:uppercase">${fmtDiaLongo(data)}</p>
    </div>`, "mb-5")}
    <div class="flex items-center gap-2 bg-warning-container text-on-warning-container px-4 py-3 rounded-md mb-5 text-sm">
      <span class="material-symbols-outlined">info</span>
      Ao confirmar, os ingredientes de cada cesta são descontados do estoque.
    </div>
    <div class="bg-surface border border-outline-light rounded-lg shadow-sm p-5 mb-5">
      <h3 class="font-display font-semibold text-lg text-primary">Cestas esperadas no mês</h3>
      <p class="text-on-surface-variant text-sm mb-3">Quantas cestas de cada tipo vamos montar neste mês.</p>
      <div class="flex flex-wrap items-end gap-4">
        ${tipos.map(t => `<label class="block">
          <span class="text-sm font-medium flex items-center gap-1">${seloCesta(t.nome)} Cesta ${esc(t.nome)}</span>
          <input type="number" min="0" step="1" value="${espMap[t.id] || 0}" data-esp="${t.id}"
            class="esp-input mt-1 w-24 h-12 text-center rounded-md border-outline">
        </label>`).join("")}
        <button id="esp-salvar" class="bg-secondary text-white font-semibold px-5 h-12 rounded-md hover:opacity-90">Salvar</button>
      </div>
    </div>
    <div class="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
      ${tipos.map(t => {
        const esp = espMap[t.id] || 0, feito = montMap[t.id] || 0;
        const pct = esp ? Math.min(100, Math.round(feito / esp * 100)) : (feito ? 100 : 0);
        const cor = coresCard[t.nome] || "primary";
        return card(`<div class="p-5">
          <div class="flex items-center gap-3">
            ${seloCesta(t.nome)}
            <div class="font-display font-semibold text-lg text-primary">Cesta ${esc(t.nome)}</div>
          </div>
          <div class="mt-4 flex items-end gap-2">
            <span class="font-display font-bold text-4xl text-${cor}">${feito}</span>
            <span class="text-on-surface-variant mb-1">/ ${esp} esperadas</span>
          </div>
          <div class="w-full h-2 bg-surface-variant rounded-full mt-2 overflow-hidden">
            <div class="h-full bg-${cor}" style="width:${pct}%"></div>
          </div>
          <div class="flex items-center gap-2 mt-4">
            <input type="number" min="1" step="1" value="1" data-tipo="${t.id}"
              class="mt-input w-20 h-12 text-center rounded-md border-outline">
            <button data-add="${t.id}" data-nome="${esc(t.nome)}"
              class="mt-add flex-1 bg-${cor} text-white font-semibold h-12 rounded-md hover:opacity-90 flex items-center justify-center gap-1">
              <span class="material-symbols-outlined">add</span> Confirmar</button>
          </div>
        </div>`);
      }).join("")}
    </div>
    ${histCard}`;

  document.querySelectorAll(".mt-undo").forEach(btn => btn.onclick = async () => {
    if (!confirm(`Desfazer as cestas ${btn.dataset.nome} de ${btn.dataset.data.split("-").reverse().join("/")}? Os itens voltam ao estoque.`)) return;
    const { error } = await db.from("montagens").delete().eq("data", btn.dataset.data).eq("tipo_cesta_id", Number(btn.dataset.tipo));
    if (error) return showToast("Erro: " + error.message, "error");
    showToast("Montagem desfeita. Estoque devolvido.");
    pageMontagem();
  });

  ativarCalendario("mt-data", { legenda: "dia com montagem" });
  $("#mt-data").onchange = (e) => { location.hash = `#montagem?d=${e.target.value}`; };
  db.from("montagens").select("data").then(({ data: ms }) =>
    calendarios["mt-data"]?.marcar((ms || []).map(m => m.data)));

  $("#esp-salvar").onclick = async () => {
    for (const i of document.querySelectorAll(".esp-input")) {
      const { error } = await db.from("tipos_cesta").update({ esperadas: Number(i.value) }).eq("id", Number(i.dataset.esp));
      if (error) return showToast("Erro: " + error.message, "error");
    }
    showToast("Cestas esperadas salvas!");
    pageMontagem();
  };

  document.querySelectorAll(".mt-add").forEach(btn => btn.onclick = async () => {
    const tipo = Number(btn.dataset.add);
    const input = document.querySelector(`.mt-input[data-tipo="${tipo}"]`);
    const qtd = Number(input.value);
    if (!qtd || qtd < 1) return showToast("Informe quantas cestas montou.", "info");
    const { error } = await db.from("montagens").insert({ data: $("#mt-data").value || hojeISO(), tipo_cesta_id: tipo, quantidade: qtd });
    if (error) return showToast("Erro: " + error.message, "error");
    showToast(`${qtd} cesta(s) ${btn.dataset.nome} registrada(s). Estoque atualizado.`);
    pageMontagem();
  });
}

async function pageEstoque() {
  const variacoes = await getVariacoes();
  app.innerHTML = pageHeader("Estoque") + `
    <div class="relative mb-5 max-w-md">
      <span class="material-symbols-outlined absolute z-10 left-3 top-1/2 -translate-y-1/2 text-on-surface-variant">search</span>
      <input id="est-busca" type="text" placeholder="Buscar item…" class="w-full h-12 pl-11 pr-4 rounded-md border-outline">
    </div>
    <div id="est-lista"></div>`;

  const render = (filtro = "") => {
    const f = filtro.toLowerCase();
    const lista = variacoes.filter(v => v.item.toLowerCase().includes(f));
    const porCat = agrupar(lista, v => v.categoria);
    $("#est-lista").innerHTML = Object.entries(porCat).map(([cat, itens]) => card(`
      <div class="p-5">
        <h3 class="font-display font-semibold text-lg text-primary mb-3">${esc(cat)}</h3>
        <table class="w-full text-left">
          <thead><tr class="text-on-surface-variant text-sm border-b border-outline-light">
            <th class="py-2 font-medium">Item</th><th class="py-2 font-medium">Embalagem</th>
            <th class="py-2 font-medium text-right">Em estoque</th><th class="py-2"></th></tr></thead>
          <tbody>
          ${itens.map(v => {
            const baixo = v.estoque < LIMITE_ESTOQUE_BAIXO;
            return `<tr class="border-b border-outline-light/60">
              <td class="py-2.5 font-medium">${esc(v.item)}${v.vai_na_cesta ? "" : ` <span class="text-xs bg-surface-variant text-on-surface-variant px-2 py-0.5 rounded-full">só contabiliza</span>`}</td>
              <td class="py-2.5 text-on-surface-variant">${esc(embalagem(v))}</td>
              <td class="py-2.5 text-right font-semibold ${baixo ? "text-error" : ""}">${fmtNum(v.estoque)}</td>
              <td class="py-2.5 text-right">${baixo ? `<span class="text-xs bg-error-container text-on-error-container px-2 py-0.5 rounded-full">baixo</span>` : ""}</td>
            </tr>`;
          }).join("")}
          </tbody>
        </table>
      </div>`)).join("") || `<p class="text-on-surface-variant">Nenhum item encontrado.</p>`;
  };
  render();
  $("#est-busca").oninput = (e) => render(e.target.value);
}

async function pageFamilias() {
  const [{ data: familias }, tipos] = await Promise.all([
    db.from("familias").select("*, tipos_cesta(nome)").order("nome_responsavel"),
    getTiposCesta(),
  ]);

  app.innerHTML = pageHeader("Famílias acolhidas", `${(familias || []).filter(f => f.ativo).length} famílias ativas`) + `
    <div class="flex justify-end mb-4">
      <button id="fam-nova" class="bg-secondary text-white font-semibold px-5 h-12 rounded-md hover:opacity-90 flex items-center gap-2">
        <span class="material-symbols-outlined">add</span> Nova família</button>
    </div>
    ${card(`<div class="p-0 overflow-x-auto">
      <table class="w-full text-left min-w-[640px]">
        <thead><tr class="text-on-surface-variant text-sm border-b border-outline-light bg-surface-variant/30">
          <th class="py-3 px-5 font-medium">Responsável</th><th class="py-3 px-2 font-medium">Pessoas</th>
          <th class="py-3 px-2 font-medium">Cesta</th><th class="py-3 px-2 font-medium">Telefone</th>
          <th class="py-3 px-2 font-medium">Situação</th></tr></thead>
        <tbody>
        ${(familias || []).map(f => `<tr class="border-b border-outline-light/60">
          <td class="py-3 px-5 font-medium">${esc(f.nome_responsavel)}${f.observacoes ? `<div class="text-xs text-on-surface-variant">${esc(f.observacoes)}</div>` : ""}</td>
          <td class="py-3 px-2">${f.qtd_pessoas ?? "—"}</td>
          <td class="py-3 px-2">${f.tipos_cesta ? seloCesta(f.tipos_cesta.nome) : "—"}</td>
          <td class="py-3 px-2 text-on-surface-variant">${esc(f.telefone || "—")}</td>
          <td class="py-3 px-2">${f.ativo
            ? `<span class="text-xs bg-success-container text-on-success-container px-2 py-0.5 rounded-full">ativa</span>`
            : `<span class="text-xs bg-surface-variant text-on-surface-variant px-2 py-0.5 rounded-full">inativa</span>`}</td>
        </tr>`).join("") || `<tr><td colspan="5" class="py-6 px-5 text-on-surface-variant">Nenhuma família cadastrada ainda.</td></tr>`}
        </tbody>
      </table></div>`)}`;

  $("#fam-nova").onclick = () => {
    openModal("Nova família", `
      <form id="fam-form" class="space-y-4">
        <label class="block"><span class="text-sm font-medium">Nome do responsável *</span>
          <input name="nome_responsavel" required class="mt-1 w-full h-12 px-3 rounded-md border-outline"></label>
        <div class="grid grid-cols-2 gap-4">
          <label class="block"><span class="text-sm font-medium">Telefone</span>
            <input name="telefone" class="mt-1 w-full h-12 px-3 rounded-md border-outline"></label>
          <label class="block"><span class="text-sm font-medium">Nº de pessoas</span>
            <input name="qtd_pessoas" type="number" min="1" class="mt-1 w-full h-12 px-3 rounded-md border-outline"></label>
        </div>
        <label class="block"><span class="text-sm font-medium">Endereço</span>
          <input name="endereco" class="mt-1 w-full h-12 px-3 rounded-md border-outline"></label>
        <label class="block"><span class="text-sm font-medium">Tipo de cesta</span>
          <select name="tipo_cesta_id" class="mt-1 w-full h-12 px-3 rounded-md border-outline">
            <option value="">— selecione —</option>
            ${tipos.map(t => `<option value="${t.id}">${esc(t.nome)} — ${esc(t.descricao || "")}</option>`).join("")}
          </select></label>
        <label class="block"><span class="text-sm font-medium">Observações</span>
          <textarea name="observacoes" rows="2" class="mt-1 w-full px-3 py-2 rounded-md border-outline"></textarea></label>
        <div class="flex justify-end gap-2 pt-2">
          <button type="button" id="fam-cancel" class="px-4 h-12 rounded-md border border-outline">Cancelar</button>
          <button type="submit" class="px-5 h-12 rounded-md bg-secondary text-white font-semibold">Salvar</button>
        </div>
      </form>`, () => {
        $("#fam-cancel").onclick = closeModal;
        $("#fam-form").onsubmit = async (e) => {
          e.preventDefault();
          const fd = Object.fromEntries(new FormData(e.target));
          const reg = {
            nome_responsavel: fd.nome_responsavel.trim(),
            telefone: fd.telefone || null,
            endereco: fd.endereco || null,
            qtd_pessoas: fd.qtd_pessoas ? Number(fd.qtd_pessoas) : null,
            tipo_cesta_id: fd.tipo_cesta_id ? Number(fd.tipo_cesta_id) : null,
            observacoes: fd.observacoes || null,
          };
          const { error } = await db.from("familias").insert(reg);
          if (error) return showToast("Erro: " + error.message, "error");
          closeModal(); showToast("Família cadastrada!"); pageFamilias();
        };
      });
  };
}

async function pageItens() {
  const [categorias, { data: itens }] = await Promise.all([
    getCategorias(),
    db.from("itens").select("id,nome,vai_na_cesta,ativo, categorias(nome), variacoes(id,tamanho,unidade)").order("nome"),
  ]);

  app.innerHTML = pageHeader("Itens", "Cadastre novos tipos de alimento ou higiene.") + `
    <div class="grid gap-6 lg:grid-cols-2">
      ${card(`<div class="p-5">
        <h3 class="font-display font-semibold text-lg text-primary mb-4">Cadastrar novo item</h3>
        <form id="item-form" class="space-y-4">
          <label class="block"><span class="text-sm font-medium">Nome *</span>
            <input name="nome" required class="mt-1 w-full h-12 px-3 rounded-md border-outline" placeholder="Ex.: Gelatina"></label>
          <label class="block"><span class="text-sm font-medium">Categoria *</span>
            <select name="categoria_id" required class="mt-1 w-full h-12 px-3 rounded-md border-outline">
              ${categorias.map(c => `<option value="${c.id}">${esc(c.nome)}</option>`).join("")}
            </select></label>
          <div class="grid grid-cols-2 gap-4">
            <label class="block"><span class="text-sm font-medium">Tamanho *</span>
              <input name="tamanho" type="number" step="0.001" min="0" required class="mt-1 w-full h-12 px-3 rounded-md border-outline" placeholder="Ex.: 1"></label>
            <label class="block"><span class="text-sm font-medium">Unidade *</span>
              <input name="unidade" required class="mt-1 w-full h-12 px-3 rounded-md border-outline" placeholder="kg, g, L, ml, unidade" list="unidades">
              <datalist id="unidades"><option>kg</option><option>g</option><option>L</option><option>ml</option><option>unidade</option><option>lata</option><option>pacote</option></datalist></label>
          </div>
          <label class="flex items-center justify-between gap-3 bg-surface-variant/40 px-4 py-3 rounded-md cursor-pointer">
            <span><span class="font-medium">Vai na cesta?</span>
              <span class="block text-xs text-on-surface-variant">Desligue para itens que só contabilizam (ex.: gelatina).</span></span>
            <input name="vai_na_cesta" type="checkbox" checked class="w-6 h-6 rounded text-accent-green">
          </label>
          <button type="submit" class="w-full bg-accent-green text-white font-semibold h-12 rounded-md hover:opacity-90">Cadastrar item</button>
        </form>
      </div>`)}

      ${card(`<div class="p-5">
        <h3 class="font-display font-semibold text-lg text-primary mb-4">Itens cadastrados</h3>
        <div class="space-y-2 max-h-[520px] overflow-y-auto pr-1">
          ${(itens || []).map(i => `<div class="flex items-center gap-3 py-2 border-b border-outline-light/60">
            <div class="flex-1">
              <span class="font-medium">${esc(i.nome)}</span>
              <span class="text-xs text-on-surface-variant">· ${esc(i.categorias?.nome || "")}</span>
              <div class="text-xs text-on-surface-variant">${(i.variacoes || []).map(v => esc(fmtNum(v.tamanho) + " " + v.unidade)).join(" · ") || "sem tamanho"}</div>
            </div>
            ${i.vai_na_cesta
              ? `<span class="text-xs bg-success-container text-on-success-container px-2 py-0.5 rounded-full whitespace-nowrap">vai na cesta</span>`
              : `<span class="text-xs bg-surface-variant text-on-surface-variant px-2 py-0.5 rounded-full whitespace-nowrap">só contabiliza</span>`}
            <button class="item-edit text-on-surface-variant hover:text-primary p-1" data-id="${i.id}" title="Editar item">
              <span class="material-symbols-outlined">edit</span></button>
          </div>`).join("") || `<p class="text-on-surface-variant">Nenhum item ainda.</p>`}
        </div>
      </div>`)}
    </div>`;

  $("#item-form").onsubmit = async (e) => {
    e.preventDefault();
    const fd = Object.fromEntries(new FormData(e.target));
    const nome = fd.nome.trim();
    const categoria_id = Number(fd.categoria_id);

    const { data: existente } = await db.from("itens")
      .select("id").eq("categoria_id", categoria_id).eq("nome", nome).maybeSingle();

    let itemId = existente?.id;
    if (!itemId) {
      const { data: novo, error } = await db.from("itens").insert({
        nome, categoria_id, vai_na_cesta: !!fd.vai_na_cesta,
      }).select().single();
      if (error) return showToast("Erro: " + error.message, "error");
      itemId = novo.id;
    }

    const tamanho = Number(fd.tamanho), unidade = fd.unidade.trim();
    const { error: e2 } = await db.from("variacoes").insert({ item_id: itemId, tamanho, unidade });
    if (e2) {
      const dup = /duplicate|unique/i.test(e2.message);
      return showToast(dup
        ? `${nome} já tem o tamanho ${fmtNum(tamanho)} ${unidade}.`
        : "Erro: " + e2.message, "error");
    }
    showToast(existente ? `Tamanho adicionado a ${nome}!` : "Item cadastrado!");
    pageItens();
  };

  document.querySelectorAll(".item-edit").forEach(b => b.onclick = () => editItem(Number(b.dataset.id)));
}

async function editItem(id) {
  const { data: item } = await db.from("itens")
    .select("id,nome,vai_na_cesta, categorias(nome), variacoes(id,tamanho,unidade)").eq("id", id).single();
  if (!item) return showToast("Item não encontrado.", "error");

  const vars = (item.variacoes || []).slice().sort((a, b) => a.tamanho - b.tamanho);
  const varIds = vars.map(v => v.id);
  let usados = new Set();
  if (varIds.length) {
    const { data: ci } = await db.from("cesta_itens").select("variacao_id").in("variacao_id", varIds);
    usados = new Set((ci || []).map(r => r.variacao_id));
  }

  openModal(`Editar: ${item.nome}`, `
    <div class="space-y-4">
      <label class="block"><span class="text-sm font-medium">Nome</span>
        <input id="ed-nome" value="${esc(item.nome)}" class="mt-1 w-full h-12 px-3 rounded-md border-outline"></label>
      <label class="flex items-center justify-between gap-3 bg-surface-variant/40 px-4 py-3 rounded-md cursor-pointer">
        <span class="font-medium">Vai na cesta?</span>
        <input id="ed-vnc" type="checkbox" ${item.vai_na_cesta ? "checked" : ""} class="w-6 h-6 rounded text-accent-green">
      </label>
      <button id="ed-salvar" class="w-full bg-secondary text-white font-semibold h-12 rounded-md hover:opacity-90">Salvar alterações</button>

      <div>
        <div class="text-sm font-medium mb-2">Tamanhos</div>
        <div class="space-y-2">
          ${vars.length ? vars.map(v => `<div class="flex items-center gap-2 border border-outline-light rounded-md px-3 py-2">
            <span class="flex-1">${esc(fmtNum(v.tamanho) + " " + v.unidade)}
              ${usados.has(v.id) ? `<span class="text-xs text-on-surface-variant">(usado em cesta)</span>` : ""}</span>
            <button class="ed-del-var text-error hover:opacity-80 p-1" data-vid="${v.id}" data-lbl="${esc(fmtNum(v.tamanho) + " " + v.unidade)}" data-usado="${usados.has(v.id) ? 1 : 0}" title="Apagar tamanho">
              <span class="material-symbols-outlined">delete</span></button>
          </div>`).join("") : `<p class="text-on-surface-variant text-sm">Sem tamanhos.</p>`}
        </div>
      </div>

      <div class="pt-2 border-t border-outline-light">
        <button id="ed-del-item" class="w-full text-error border border-error/40 font-semibold h-11 rounded-md hover:bg-error-container">Apagar o item inteiro</button>
      </div>
    </div>`, () => {
    $("#ed-salvar").onclick = async () => {
      const nome = $("#ed-nome").value.trim();
      if (!nome) return showToast("O nome não pode ficar vazio.", "info");
      const { error } = await db.from("itens").update({ nome, vai_na_cesta: $("#ed-vnc").checked }).eq("id", id);
      if (error) return showToast("Erro: " + error.message, "error");
      closeModal(); showToast("Item atualizado!"); pageItens();
    };

    document.querySelectorAll(".ed-del-var").forEach(b => b.onclick = async () => {
      const vid = Number(b.dataset.vid), lbl = b.dataset.lbl, usado = b.dataset.usado === "1";
      if (!confirm(usado
        ? `Apagar o tamanho ${lbl}? Ele está na composição de alguma cesta e também será removido de lá.`
        : `Apagar o tamanho ${lbl}?`)) return;
      await db.from("cesta_itens").delete().eq("variacao_id", vid);
      await db.from("entradas").delete().eq("variacao_id", vid);
      const { error } = await db.from("variacoes").delete().eq("id", vid);
      if (error) return showToast("Erro: " + error.message, "error");
      showToast(`Tamanho ${lbl} apagado.`);
      editItem(id);
    });

    $("#ed-del-item").onclick = async () => {
      if (!confirm(`Apagar o item "${item.nome}" e todos os seus tamanhos? Isso também remove ele das cestas.`)) return;
      if (varIds.length) {
        await db.from("cesta_itens").delete().in("variacao_id", varIds);
        await db.from("entradas").delete().in("variacao_id", varIds);
        await db.from("variacoes").delete().in("id", varIds);
      }
      const { error } = await db.from("itens").delete().eq("id", id);
      if (error) return showToast("Erro: " + error.message, "error");
      closeModal(); showToast(`Item "${item.nome}" apagado.`); pageItens();
    };
  });
}

function agrupar(arr, keyFn) {
  return arr.reduce((acc, x) => { const k = keyFn(x); (acc[k] = acc[k] || []).push(x); return acc; }, {});
}

// Calcula o que falta comprar: o que as cestas esperadas precisam menos o que tem no estoque.
async function calcularListaCompras() {
  const [esperadas, comp] = await Promise.all([
    db.from("v_cestas_esperadas").select("*"),
    db.from("cesta_itens").select("tipo_cesta_id, quantidade, variacoes(id, tamanho, unidade, quantidade_estoque, itens(nome, categorias(nome)))"),
  ]);
  if (esperadas.error) throw esperadas.error;
  if (comp.error) throw comp.error;

  const espMap = Object.fromEntries((esperadas.data || []).map(e => [e.tipo_cesta_id, Number(e.esperadas)]));
  const need = {};
  for (const row of comp.data || []) {
    const v = row.variacoes;
    if (!v) continue;
    if (!need[v.id]) need[v.id] = {
      item: v.itens?.nome || "?", tamanho: v.tamanho, unidade: v.unidade,
      // Estoque negativo (produto nunca contado, mas usado em montagem) conta como zero.
      categoria: v.itens?.categorias?.nome || "Outros", precisa: 0, estoque: Math.max(0, Number(v.quantidade_estoque)),
    };
    need[v.id].precisa += (espMap[row.tipo_cesta_id] || 0) * Number(row.quantidade);
  }

  const todos = Object.values(need)
    .map(n => ({ ...n, precisa: Math.ceil(n.precisa), falta: Math.max(0, Math.ceil(n.precisa - n.estoque)) }))
    .sort((a, b) => a.categoria.localeCompare(b.categoria) || a.item.localeCompare(b.item) || a.tamanho - b.tamanho);

  return {
    semComposicao: !(comp.data || []).length,
    totalCestas: Object.values(espMap).reduce((s, n) => s + n, 0),
    esperadas: esperadas.data || [],
    faltam: todos.filter(n => n.falta > 0),
    completos: todos.filter(n => n.falta === 0),
  };
}

async function pageCompras() {
  const lista = await calcularListaCompras();
  const mes = new Date().toLocaleDateString("pt-BR", { month: "long", year: "numeric" });

  if (lista.semComposicao) {
    app.innerHTML = pageHeader("Lista de compras", mes) + card(`<div class="p-5 text-on-surface-variant">
      Primeiro cadastre o que vai em cada cesta (tela <a href="#itens" class="text-secondary font-medium">Itens</a>).</div>`);
    return;
  }

  const linha = (n) => `<tr class="${LISTRA}">
      <td class="px-3 py-2"><span class="font-medium">${esc(n.item)}</span>
        <span class="text-on-surface-variant text-sm">· ${esc(embalagem(n))}</span></td>
      <td class="px-3 py-2 text-right text-on-surface-variant">${fmtNum(n.precisa)}</td>
      <td class="px-3 py-2 text-right text-on-surface-variant">${fmtNum(n.estoque)}</td>
      <td class="px-3 py-2 text-right font-bold text-primary text-lg">${n.falta}</td>
    </tr>`;
  const tabela = (itens) => `<div class="rounded-md overflow-x-auto border border-outline-light">
      <table class="w-full text-left">
        <thead class="bg-surface-variant text-on-surface-variant text-sm">
          <tr><th class="px-3 py-2 font-semibold">Produto</th>
            <th class="px-3 py-2 font-semibold text-right">Precisa</th>
            <th class="px-3 py-2 font-semibold text-right">Tem</th>
            <th class="px-3 py-2 font-semibold text-right">Comprar</th></tr>
        </thead>
        <tbody>${itens.map(linha).join("")}</tbody>
      </table></div>`;
  const porCat = agrupar(lista.faltam, n => n.categoria);

  app.innerHTML = pageHeader("Lista de compras", `O que falta comprar pras cestas de ${mes}.`) + `
    <div class="flex flex-wrap items-center gap-4 mb-5">
      <button id="btn-pdf" class="bg-accent-orange text-white font-semibold px-6 h-14 rounded-md shadow hover:opacity-90 flex items-center gap-2"
        ${lista.faltam.length ? "" : "disabled"}>
        <span class="material-symbols-outlined">picture_as_pdf</span> Gerar PDF</button>
      <div class="flex items-center gap-2 text-on-surface-variant">
        Para <b class="text-primary">${lista.totalCestas}</b> cestas:
        ${lista.esperadas.map(e => `<span class="flex items-center gap-1">${seloCesta(e.cesta)}<b>${e.esperadas}</b></span>`).join("")}
      </div>
    </div>
    <div class="flex items-center gap-2 bg-surface-variant text-on-surface-variant px-4 py-3 rounded-md mb-5 text-sm">
      <span class="material-symbols-outlined">info</span>
      <span><b>Comprar</b> = o que as cestas precisam (<b>Precisa</b>) menos o que já tem no estoque (<b>Tem</b>).</span>
    </div>
    <div class="space-y-5">
      ${lista.faltam.length ? Object.entries(porCat).map(([cat, itens]) => card(`<div class="p-5">
        <h3 class="font-display font-semibold text-lg text-primary mb-3">${esc(cat)}</h3>
        ${tabela(itens)}</div>`)).join("")
      : card(`<div class="p-5 text-on-surface-variant">Tudo em estoque! Nada a comprar. 🎉</div>`)}
      ${lista.completos.length ? card(`<details class="p-5">
        <summary class="cursor-pointer font-display font-semibold text-lg text-primary">
          Já tem o suficiente <span class="text-on-surface-variant text-base font-sans font-normal">(${lista.completos.length} produtos)</span></summary>
        <div class="mt-3">${tabela(lista.completos)}</div>
      </details>`) : ""}
    </div>`;

  $("#btn-pdf").onclick = () => gerarPdfCompras(lista);
}

function gerarPdfCompras(lista) {
  if (!window.jspdf) return showToast("A biblioteca de PDF não carregou. Recarregue a página.", "error");
  const { faltam, totalCestas } = lista;
  if (!faltam.length) return showToast("Tudo em estoque! Nada a comprar.", "success");

  const { jsPDF } = window.jspdf;
  const doc = new jsPDF();
  const mes = new Date().toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
  let y = 20;

  doc.setFont("helvetica", "bold"); doc.setFontSize(18); doc.setTextColor(19, 32, 74);
  doc.text("Lista de Compras", 14, y); y += 7;
  doc.setFont("helvetica", "normal"); doc.setFontSize(11); doc.setTextColor(74, 85, 104);
  doc.text(`Pastoral da Partilha - ${mes}`, 14, y); y += 6;
  doc.setFontSize(10);
  doc.text(`Para ${totalCestas} cestas esperadas. "Comprar" = o que as cestas precisam menos o que já tem no estoque.`, 14, y); y += 10;

  // Colunas (alinhadas à direita)
  const X_PRECISA = 150, X_TEM = 172, X_COMPRAR = 196;
  const cabecalho = () => {
    doc.setFont("helvetica", "bold"); doc.setFontSize(10); doc.setTextColor(74, 85, 104);
    doc.text("Precisa", X_PRECISA, y, { align: "right" });
    doc.text("Tem", X_TEM, y, { align: "right" });
    doc.text("Comprar", X_COMPRAR, y, { align: "right" });
    y += 2; doc.setDrawColor(203, 213, 225); doc.line(14, y, X_COMPRAR, y); y += 6;
  };
  cabecalho();

  let cat = "";
  for (const n of faltam) {
    if (y > 275) { doc.addPage(); y = 20; cabecalho(); }
    if (n.categoria !== cat) {
      cat = n.categoria; y += 2;
      doc.setFont("helvetica", "bold"); doc.setFontSize(13); doc.setTextColor(19, 32, 74);
      doc.text(cat, 14, y); y += 7;
    }
    doc.setFont("helvetica", "normal"); doc.setFontSize(12); doc.setTextColor(26, 32, 44);
    doc.text(`( )   ${n.item} - ${fmtNum(n.tamanho)} ${n.unidade}`, 18, y);
    doc.setTextColor(74, 85, 104);
    doc.text(fmtNum(n.precisa), X_PRECISA, y, { align: "right" });
    doc.text(fmtNum(n.estoque), X_TEM, y, { align: "right" });
    doc.setFont("helvetica", "bold"); doc.setTextColor(19, 32, 74);
    doc.text(String(n.falta), X_COMPRAR, y, { align: "right" });
    y += 8;
  }

  doc.save(`lista-de-compras-${hojeISO()}.pdf`);
  showToast("PDF da lista de compras gerado!");
}

const NAV = [
  { id: "inicio",      label: "Início",              icon: "home",            color: "" },
  { id: "recebimento", label: "Contagem",            icon: "input",           color: "text-accent-orange" },
  { id: "saida",       label: "Saída de itens",      icon: "output",          color: "text-error" },
  { id: "montagem",    label: "Montagem de cestas",  icon: "shopping_basket", color: "text-accent-green" },
  { id: "estoque",     label: "Estoque",             icon: "inventory_2",     color: "text-accent-blue" },
  { id: "compras",     label: "Lista de compras",    icon: "shopping_cart",   color: "text-accent-orange" },
  { id: "itens",      label: "Itens",               icon: "tune",            color: "" },
];
const ROTAS = {
  inicio: pageInicio, recebimento: pageRecebimento, saida: pageSaida, montagem: pageMontagem,
  estoque: pageEstoque, familias: pageFamilias, itens: pageItens, compras: pageCompras,
};

function renderNav(ativa) {
  $("#nav").innerHTML = NAV.map(n => `
    <a href="#${n.id}" class="nav-link flex items-center gap-3 px-3 py-3 rounded-md hover:bg-white/5 transition ${n.id === ativa ? "active" : ""}">
      <span class="material-symbols-outlined text-[26px] ${n.color}">${n.icon}</span>
      <span class="font-medium">${n.label}</span>
    </a>`).join("");
}

async function router() {
  if (!configOk) return telaSemConfig();
  const rota = (location.hash.replace("#", "").split("?")[0]) || "inicio";
  const fn = ROTAS[rota] || pageInicio;
  renderNav(ROTAS[rota] ? rota : "inicio");
  fecharMenuMobile();
  app.innerHTML = `<div class="text-on-surface-variant">Carregando…</div>`;
  try { await fn(); }
  catch (err) {
    app.innerHTML = pageHeader("Ops!") + card(`<div class="p-5">
      <p class="text-error font-medium">Não consegui falar com o banco de dados.</p>
      <p class="text-on-surface-variant mt-2 text-sm">Detalhe: ${esc(err.message || err)}</p>
      <p class="text-on-surface-variant mt-2 text-sm">Confira se você rodou os 4 arquivos SQL no Supabase e se a URL/chave no <b>config.js</b> estão certas.</p>
    </div>`);
  }
}

function telaSemConfig() {
  renderNav("inicio");
  app.innerHTML = pageHeader("Falta conectar ao banco") + card(`<div class="p-6 space-y-3">
    <p>Pra funcionar, o app precisa da URL e da chave do seu projeto no Supabase.</p>
    <ol class="list-decimal ml-5 space-y-1 text-on-surface-variant">
      <li>No Supabase, abra <b>Settings → API</b>.</li>
      <li>Copie a <b>Project URL</b> e a chave <b>anon public</b>.</li>
      <li>Cole no arquivo <b>config.js</b> e recarregue a página.</li>
    </ol>
  </div>`);
}

function abrirMenuMobile() { $("#sidebar").classList.remove("-translate-x-full"); $("#backdrop").classList.remove("hidden"); }
function fecharMenuMobile() { if (window.innerWidth < 1024) { $("#sidebar").classList.add("-translate-x-full"); $("#backdrop").classList.add("hidden"); } }
$("#btn-menu")?.addEventListener("click", abrirMenuMobile);
$("#backdrop")?.addEventListener("click", fecharMenuMobile);

window.addEventListener("hashchange", router);
window.addEventListener("DOMContentLoaded", router);
router();
