// Token Launch Radar — dashboard app (no network: data comes from data.js).
(function () {
  const B = window.BOARD;
  const rows = B.rowsData;
  const $ = (id) => document.getElementById(id);
  const fmt$ = (n) => n >= 1e9 ? "$" + (n / 1e9).toFixed(2) + "B" : n >= 1e6 ? "$" + (n / 1e6).toFixed(1) + "M" : "$" + Math.round(n / 1e3) + "K";
  const fmtN = (n) => n >= 1000 ? (n / 1000).toFixed(0) + "k" : String(n);

  const cats = [...new Set(rows.map((r) => r.category))].sort();
  const chains = [...new Set(rows.flatMap((r) => r.chains))].sort();
  for (const c of cats) $("cat").insertAdjacentHTML("beforeend", `<option>${c}</option>`);
  for (const c of chains) $("chain").insertAdjacentHTML("beforeend", `<option>${c}</option>`);

  $("stats").innerHTML =
    stat(rows.length, "protocols tracked") +
    stat(fmt$(B.totalTvlUsd), "total TVL") +
    stat(fmt$(B.totalImpliedValueUsd), "total implied value") +
    stat(B.pointsPrograms, "points programs live");
  function stat(v, l) { return `<div class="stat"><b>${v}</b><span>${l}</span></div>`; }

  const params = new URLSearchParams(location.search);
  if (params.get("category")) $("cat").value = params.get("category");
  if (params.get("chain")) $("chain").value = params.get("chain");
  if (params.get("points") === "1") $("pointsOnly").checked = true;
  if (params.get("sort")) $("sort").value = params.get("sort");
  if (params.get("q")) $("q").value = params.get("q");

  function filtered() {
    const q = $("q").value.trim().toLowerCase();
    const cat = $("cat").value, chain = $("chain").value, pts = $("pointsOnly").checked;
    let out = rows.filter((r) =>
      (!q || r.name.toLowerCase().includes(q) || r.note.toLowerCase().includes(q)) &&
      (!cat || r.category === cat) &&
      (!chain || r.chains.includes(chain)) &&
      (!pts || r.pointsProgram));
    const s = $("sort").value;
    const key = { score: (r) => r.score, implied: (r) => r.impliedValueUsd, tvl: (r) => r.tvlUsd, fees: (r) => r.monthlyFeesUsd, users: (r) => r.users30d }[s];
    return out.slice().sort((a, b) => key(b) - key(a));
  }

  function render() {
    const list = filtered();
    $("count").textContent = `${list.length} of ${rows.length} protocols`;
    $("empty").hidden = list.length > 0;
    $("rows").innerHTML = list.map((r) => `<tr data-name="${r.name.replace(/"/g, "")}">
      <td>${r.rank}</td>
      <td><strong>${r.name}</strong></td>
      <td>${r.category}</td>
      <td>${r.chains.map((c) => `<span class="tag">${c}</span>`).join("")}</td>
      <td class="num">${fmt$(r.tvlUsd)}</td>
      <td class="num">${fmt$(r.monthlyFeesUsd)}</td>
      <td class="num"><strong>${fmt$(r.impliedValueUsd)}</strong></td>
      <td><span class="scorebar"><i style="width:${r.score}%"></i></span>${r.score}</td>
      <td>${r.pointsProgram ? '<span class="badge">● points</span>' : '<span class="badge none">no points</span>'}</td>
    </tr>`).join("");
    document.querySelectorAll("#rows tr").forEach((tr) =>
      tr.addEventListener("click", () => showDetail(tr.dataset.name)));
  }

  function showDetail(name) {
    const r = rows.find((x) => x.name === name);
    if (!r) return;
    document.querySelectorAll("#rows tr").forEach((tr) => tr.classList.toggle("sel", tr.dataset.name === name));
    $("detail").hidden = false;
    $("detailBody").innerHTML = `
      <h2>${r.name} <span style="color:var(--muted);font-size:15px">#${r.rank} · ${r.category}</span></h2>
      <div class="kv"><span>Chains: <b>${r.chains.join(", ")}</b></span><span>TVL: <b>${fmt$(r.tvlUsd)}</b></span>
      <span>Fees/mo: <b>${fmt$(r.monthlyFeesUsd)}</b></span><span>Users 30d: <b>${fmtN(r.users30d)}</b></span>
      <span>Age: <b>${r.ageMonths} mo</b></span><span>Implied value: <b>${fmt$(r.impliedValueUsd)}</b></span>
      <span>Score: <b>${r.score}/100</b></span><span>Points: <b>${r.pointsProgram ? "live" : "none"}</b></span></div>
      <p>${r.note}</p>
      <h3>How to farm it</h3><ol>${r.farmPlan.map((s) => `<li>${s}</li>`).join("")}</ol>
      <h3>Comparable tokenized protocols</h3><p>${r.comparables.join(" · ")}</p>
      <h3>Risks</h3><ul>${r.risks.map((s) => `<li>${s}</li>`).join("")}</ul>`;
    $("detail").scrollIntoView({ behavior: "auto", block: "start" });
  }

  $("closeDetail").addEventListener("click", () => { $("detail").hidden = true; });
  ["q", "cat", "chain", "pointsOnly", "sort"].forEach((id) =>
    $(id).addEventListener("input", render));
  render();
  if (params.get("protocol")) {
    if (params.get("detailOnly") === "1") {
      document.querySelector(".board-wrap").style.display = "none";
      document.querySelector(".method").style.display = "none";
    }
    showDetail(params.get("protocol"));
  }
})();
