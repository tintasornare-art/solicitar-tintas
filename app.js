// Cole aqui a URL da implantação do Apps Script (termina em /exec).
const API_URL = "https://script.google.com/macros/s/AKfycbywM4Fg6ZsISP9WsNp4GfIzvGyfJ25lqC363DIh1emUPdlDN7YrzO662ccFBdwGPfR7XQ/exec";

const STATUS = ["Pendente","Em separação","Em produção","Entregue","Cancelado"];
const CAMPOS = ["solicitante","codigo","tinta","sayer","base","litros","contrato","op","semana","ealt","amostra","retrabalho","motivo","obs"];
const $ = id => document.getElementById(id);
let pedidos = [], catalogo = [], admin = false, chave = "";

async function api(acao, extra) {
  // Sem cabeçalho Content-Type: assim o navegador não faz preflight, que o Apps Script não responde.
  const r = await fetch(API_URL, { method: "POST", body: JSON.stringify({ acao, chave, ...extra }) });
  const d = await r.json();
  if (d.erro) throw new Error(d.erro);
  return d;
}

const dataBR = t => { const d = new Date(t); return isNaN(d) ? "" : d.toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }); };

function render() {
  const f = $("filtro").value, tb = $("tb");
  tb.textContent = "";
  const lista = pedidos.filter(p => !f || p.status === f).sort((a, b) => String(b.criado).localeCompare(String(a.criado)));
  for (const p of lista) {
    const tr = tb.insertRow();
    const extras = [p.contrato, p.op, p.semana && "Semana: " + p.semana, p.ealt && "EALT: " + p.ealt, p.amostra && "Amostra: " + p.amostra, p.retrabalho && "Retrabalho: " + p.retrabalho];
    for (const t of [dataBR(p.criado), [p.codigo, p.tinta].filter(Boolean).join(" - "), p.litros, p.solicitante, extras.filter(Boolean).join(" / "), [p.motivo, p.obs].filter(Boolean).join(" — ")])
      tr.insertCell().textContent = t ?? "";
    const td = tr.insertCell();
    if (admin) {
      const sel = document.createElement("select");
      sel.setAttribute("aria-label", "Status do pedido");
      for (const x of STATUS) sel.add(new Option(x, x));
      sel.value = p.status;
      sel.onchange = async () => {
        try { await api("status", { id: p.id, status: sel.value }); p.status = sel.value; render(); }
        catch (e) { $("msg").textContent = e.message; sel.value = p.status; }
      };
      td.append(sel);
    } else {
      const b = document.createElement("span");
      b.className = "st s" + STATUS.indexOf(p.status);
      b.textContent = p.status;
      td.append(b);
    }
  }
  $("vazio").textContent = lista.length ? "" : "Nenhum pedido ainda.";
}

async function carregar() {
  const d = await api("listar");
  pedidos = d.pedidos;
  admin = d.admin;
  $("csv").hidden = !admin;
  render();
}

$("acesso").onsubmit = async e => {
  e.preventDefault();
  chave = $("chave").value;
  $("vazio").textContent = "Carregando…";
  try {
    await carregar();
    catalogo = (await api("catalogo")).catalogo;
    $("cat").textContent = "";
    for (const i of catalogo) { const o = document.createElement("option"); o.value = i.codigo; o.label = i.tinta; $("cat").append(o); }
    $("enviar").disabled = false;
    $("acesso").parentElement.hidden = true;
  } catch (err) {
    $("vazio").textContent = "";
    alert("Não foi possível entrar: " + err.message);
  }
};

$("codigo").addEventListener("input", () => {
  const i = catalogo.find(x => String(x.codigo) === $("codigo").value.trim());
  $("tinta").value = i ? i.tinta : "";
  $("sayer").value = i ? i.sayer : "";
  $("base").value = i ? i.base : "";
});

for (const s of STATUS) $("filtro").add(new Option(s, s));
$("filtro").onchange = render;

$("f").addEventListener("submit", async e => {
  e.preventDefault();
  const pedido = {};
  for (const c of CAMPOS) pedido[c] = $(c).value.trim();
  $("enviar").disabled = true;
  $("msg").textContent = "Enviando…";
  try {
    await api("criar", { pedido });
    $("f").reset();
    $("solicitante").value = pedido.solicitante;
    $("msg").textContent = "Pedido enviado.";
    await carregar().catch(() => { $("msg").textContent = "Pedido enviado. Atualize a página para ver a lista."; });
  } catch (err) {
    $("msg").textContent = "Não foi possível confirmar o envio: " + err.message;
  }
  $("enviar").disabled = false;
});

$("csv").onclick = () => {
  const cel = v => { let s = String(v ?? ""); if (/^[=+\-@]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; };
  const linhas = [["DATA", ...CAMPOS.map(c => c.toUpperCase()), "STATUS"],
    ...pedidos.map(p => [dataBR(p.criado), ...CAMPOS.map(c => c === "litros" ? String(p[c]).replace(".", ",") : p[c]), p.status])];
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob(["﻿" + linhas.map(l => l.map(cel).join(";")).join("\r\n")], { type: "text/csv" }));
  a.download = "solicitacoes-tinta.csv";
  a.click();
  URL.revokeObjectURL(a.href);
};
