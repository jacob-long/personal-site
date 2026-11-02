/* Local data and local topology: no live polling endpoints are required. */
"use strict";
(async function () {
  const cycle = document.getElementById("cycle");
  const metric = document.getElementById("metric");
  const minimum = document.getElementById("minimum");
  const state = document.getElementById("state");
  const map = document.getElementById("map");
  const detail = document.getElementById("detail");
  try {
    const response = await fetch("maps.json", { cache: "no-cache" });
    if (!response.ok) throw new Error(`Data request failed (${response.status})`);
    const data = await response.json();
    const names = new Map(data.states.map(s => [s.location, s.name]));
    const allStates = data.states.map(s => s.location);
    const party = x => Math.abs(x).toFixed(1) === "0.0" ? "" : x > 0 ? "D" : "R";
    const biasLabel = (x, digits = 1) => party(x) ? `+${Math.abs(x).toFixed(digits)} ${party(x)}` : (0).toFixed(digits);
    const number = x => metric.value === "bias" ? biasLabel(x) : x.toFixed(1);
    function valueLabel(x) {
      const span = document.createElement("span");
      span.textContent = number(x);
      if (metric.value === "bias" && party(x)) span.className = `polling-bias-${party(x).toLowerCase()}`;
      return span;
    }
    const count = (n, noun) => `${n} ${noun}${n === 1 ? "" : "s"}`;
    const records = () => cycle.value === "average" ? data.averages.filter(r => r.minimum_polls === Number(minimum.value)) : data.estimates.filter(r => String(r.year) === cycle.value);
    const shown = r => r && (cycle.value === "average" || r.polls >= Number(minimum.value));
    let current = new Map();
    for (const s of data.states) {
      // Rebuild the initial placeholder without innerHTML from external content.
      const option = document.createElement("option");
      option.value = s.location; option.textContent = s.name;
      if (s.location === "PA") option.selected = true;
      if (s === data.states[0]) state.replaceChildren();
      state.append(option);
    }
    function inspect(abbr) {
      const row = current.get(abbr);
      const title = document.createElement("strong");
      title.textContent = `${names.get(abbr)} · ${cycle.options[cycle.selectedIndex].text}`;
      detail.replaceChildren(title);
      const p = document.createElement("p");
      if (!shown(row)) {
        p.textContent = row ? `Only ${count(row.polls, "qualifying poll record")}; estimate withheld.` : cycle.value === "average"
          ? `No cycles meet the minimum of ${minimum.value} poll records.`
          : "No qualifying poll records in this cycle.";
      } else {
        const key = metric.value;
        const direction = key === "bias" ? (party(row.bias) === "D" ? " · Democratic overstatement" : party(row.bias) === "R" ? " · Republican overstatement" : " · Near zero at displayed precision") : " points";
        p.textContent = `${number(row[key])}${direction}. 95% interval: ${number(row[`${key}_low`])} to ${number(row[`${key}_high`])}.`;
      }
      detail.append(p);
      if (shown(row)) {
        const n = document.createElement("p");
        n.textContent = cycle.value === "average" ? `${count(row.polls, "poll record")} across ${count(row.cycles, "eligible cycle")}; weighted by poll count.` : `${count(row.polls, "poll record")} · ${count(row.pollsters, "pollster")} · ${count(row.races, "contest")}.`;
        detail.append(n);
      }
    }
    async function render() {
      const rows = records();
      current = new Map(rows.map(r => [r.location, r]));
      const valid = rows.filter(shown);
      document.getElementById("coverage").textContent = `${valid.length} states shown. Gray: no eligible estimate at a minimum of ${minimum.value} poll records per cycle. This display cutoff does not change the fitted model.`;
      const key = metric.value;
      const isBias = key === "bias";
      const title = isBias ? "Bias (points)" : "Error (points)";
      document.getElementById("legend").textContent = isBias
        ? "Blue / D: overestimated Democrats · Red / R: overestimated Republicans · White: near zero. All values are percentage points."
        : "Darker purple: larger absolute error. All values are percentage points.";
      map.setAttribute("aria-label", `${title}, ${cycle.options[cycle.selectedIndex].text}. Exact values are in the state selector and data table.`);
      const traces = [{
        type: "choropleth", locationmode: "USA-states", locations: allStates,
        z: allStates.map(() => 0), colorscale: [[0, "#e1e5e8"], [1, "#e1e5e8"]], showscale: false,
        text: allStates.map(s => `${names.get(s)}: no eligible estimate at the ${minimum.value}-poll cutoff`),
        hovertemplate: "%{text}<extra></extra>", marker: { line: { color: "white", width: .8 } }
      }, {
        type: "choropleth", locationmode: "USA-states", locations: valid.map(r => r.location),
        z: valid.map(r => r[key]), zmin: isBias ? -8 : 0, zmax: isBias ? 8 : 12,
        colorscale: isBias ? [[0, "#b54242"], [.5, "#f7f7f7"], [1, "#2867a3"]] : [[0, "#f4f0f8"], [.5, "#9270b2"], [1, "#43265f"]],
        customdata: valid.map(r => [names.get(r.location), number(r[key]), number(r[`${key}_low`]), number(r[`${key}_high`]), r.polls]),
        hovertemplate: "<b>%{customdata[0]}</b><br>Estimate: %{customdata[1]} points<br>95% interval: %{customdata[2]} to %{customdata[3]}<br>%{customdata[4]} poll records<extra></extra>",
        marker: { line: { color: "white", width: .8 } },
        colorbar: { title: { text: title, side: "right" }, thickness: 12, len: .65,
          ...(isBias ? { tickmode: "array", tickvals: [-8, -4, 0, 4, 8], ticktext: [-8, -4, 0, 4, 8].map(x => biasLabel(x, 0)) } : { tickformat: ".0f" }) }
      }];
      await Plotly.react(map, traces, {
        geo: { scope: "usa", projection: { type: "albers usa" }, bgcolor: "rgba(0,0,0,0)", showlakes: false, showland: true, landcolor: "#e1e5e8" },
        margin: { l: 0, r: 0, t: 0, b: 0 }, paper_bgcolor: "#fff", dragmode: false,
        font: { family: "system-ui, sans-serif", size: 11 }
      }, { responsive: true, displayModeBar: false, scrollZoom: false, topojsonURL: "/data/polling-errors-2024/" });
      const tbody = document.getElementById("rows");
      document.getElementById("record-heading").textContent = cycle.value === "average" ? "Eligible records" : "Poll records";
      tbody.replaceChildren();
      for (const s of data.states) {
        const r = current.get(s.location);
        const tr = document.createElement("tr");
        const name = document.createElement("td"); name.textContent = s.name;
        const estimate = document.createElement("td");
        const interval = document.createElement("td");
        if (shown(r)) {
          estimate.append(valueLabel(r[key]));
          interval.append(valueLabel(r[`${key}_low`]), " to ", valueLabel(r[`${key}_high`]));
        } else {
          estimate.textContent = "Insufficient data";
          interval.textContent = "—";
        }
        const polls = document.createElement("td"); polls.textContent = r?.polls || 0;
        tr.append(name, estimate, interval, polls);
        tbody.append(tr);
      }
      inspect(state.value);
    }
    await render();
    cycle.addEventListener("change", render);
    metric.addEventListener("change", render);
    minimum.addEventListener("change", render);
    state.addEventListener("change", () => inspect(state.value));
    map.on("plotly_click", event => { state.value = event.points[0].location; inspect(state.value); });
  } catch (error) {
    document.getElementById("legend").textContent = "The interactive map could not load.";
    detail.textContent = "You can still download the state estimates using the link below.";
    console.error(error);
  }
})();
