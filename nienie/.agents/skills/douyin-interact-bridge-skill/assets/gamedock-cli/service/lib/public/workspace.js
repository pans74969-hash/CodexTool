// src/reports/readiness.ts
function isPerformanceStage(id) {
  return ["performance", "performance_assessment", "performance_optimization"].includes(id);
}

// src/frontend/types.ts
var echarts = window.echarts;

// src/frontend/components/timeline.ts
function renderTimeline(host, data, baseline) {
  let alignment = "\u5F55\u5236\u8D77\u70B9";
  if (baseline) {
    const anchor = data.stages.find(
      (stage) => baseline.stages.some((other) => other[0] === stage[0])
    );
    const baselineAnchor = anchor && baseline.stages.find((stage) => stage[0] === anchor[0]);
    const shift = (source, offset) => ({
      ...source,
      interactiveAt: source.interactiveAt === void 0 ? void 0 : source.interactiveAt - offset,
      from: source.from - offset,
      to: source.to - offset,
      metrics: source.metrics.map(([t, name, value]) => [t - offset, name, value]),
      stages: source.stages.map(([name, start, end]) => [name, start - offset, end - offset]),
      selections: source.selections.map((range) => ({
        ...range,
        from: range.from - offset,
        to: range.to - offset
      }))
    });
    data = shift(data, anchor?.[1] ?? 0);
    baseline = shift(baseline, baselineAnchor?.[1] ?? 0);
    if (anchor) alignment = `${anchor[0]} \u5F00\u59CB`;
    data = {
      ...data,
      from: Math.min(data.from, baseline.from),
      to: Math.max(data.to, baseline.to)
    };
  }
  const chart = echarts.init(host);
  const metricDefinitions = {
    fps: { name: "FPS", label: "FPS", color: "#4b8b70" },
    jankRate: { name: "Jank Rate", label: "\u5361\u987F\u7387 / %", color: "#c59d6c" },
    pss: { name: "PSS", label: "PSS / MiB", color: "#8174a1" },
    physicalFootprint: {
      name: "Physical Footprint",
      label: "Physical Footprint / MiB",
      color: "#8174a1"
    }
  };
  const memoryMetrics = data.config.metrics.filter(
    (key) => (key === "pss" || key === "physicalFootprint") && [data, baseline].some(
      (recording) => recording?.metrics.some((point) => point[1] === metricDefinitions[key].name)
    )
  );
  const groups = [
    data.config.metrics.filter((key) => key === "fps" || key === "jankRate"),
    memoryMetrics
  ].filter((group) => group.length);
  const grids = [{ left: 58, right: 70, top: 48, height: baseline ? 50 : 30 }];
  const xAxes = [
    {
      type: "value",
      gridIndex: 0,
      min: data.from,
      max: data.to,
      axisLabel: { show: !groups.length, formatter: (v) => v + " s" },
      axisLine: { show: false },
      axisTick: { show: false },
      splitLine: { show: false }
    }
  ];
  const yAxes = [
    {
      type: "category",
      gridIndex: 0,
      data: baseline ? ["\u4F18\u5316\u540E", "\u57FA\u7EBF"] : ["stage"],
      axisLabel: { color: "#7f9387", fontSize: 10 },
      axisLine: { show: false },
      axisTick: { show: false }
    }
  ];
  const series = [];
  let top = baseline ? 128 : 108;
  groups.forEach((metrics, g) => {
    const gridIndex = g + 1;
    const height = 148;
    grids.push({ left: 58, right: 70, top, height });
    xAxes.push({
      type: "value",
      gridIndex,
      min: data.from,
      max: data.to,
      axisLabel: {
        show: g === groups.length - 1,
        color: "#83988a",
        formatter: (v) => v + " s",
        fontSize: 10
      },
      axisTick: { show: false },
      axisLine: { show: g === groups.length - 1, lineStyle: { color: "#d7e4d9" } },
      splitLine: { lineStyle: { color: "#edf2ed" } }
    });
    metrics.forEach((key, m) => {
      const def = metricDefinitions[key];
      const axisIndex = yAxes.length;
      yAxes.push({
        type: "value",
        gridIndex,
        position: m ? "right" : "left",
        name: def.label,
        nameGap: 12,
        nameTextStyle: { color: def.color, fontSize: 10 },
        min: 0,
        axisLabel: { fontSize: 10, color: "#899b8e" },
        splitLine: { show: m === 0, lineStyle: { color: "#edf2ed" } }
      });
      for (const recording of baseline ? [
        { data: baseline, label: "\u57FA\u7EBF", dashed: true },
        { data, label: "\u4F18\u5316\u540E", dashed: false }
      ] : [{ data, label: "", dashed: false }])
        series.push({
          name: recording.label ? `${def.label} \xB7 ${recording.label}` : def.label,
          type: "line",
          xAxisIndex: gridIndex,
          yAxisIndex: axisIndex,
          data: recording.data.metrics.filter((p) => p[1] === def.name).map((p) => [
            p[0],
            key === "pss" || key === "physicalFootprint" ? p[2] / 1048576 : p[2]
          ]),
          markLine: m === 0 && g === 0 && recording.data.interactiveAt !== void 0 ? {
            symbol: "none",
            data: [
              { xAxis: recording.data.interactiveAt, name: `${recording.label}\u9996\u6B21\u53EF\u4EA4\u4E92` }
            ],
            label: { formatter: "{b}", position: "insideEndTop" },
            lineStyle: { type: recording.dashed ? "dashed" : "solid", color: "#856f9d" }
          } : void 0,
          showSymbol: false,
          lineStyle: {
            width: 1.5,
            color: def.color,
            type: recording.dashed ? "dashed" : "solid",
            opacity: recording.dashed ? 0.7 : 1
          },
          itemStyle: { color: def.color }
        });
    });
    top += height + 38;
  });
  host.style.height = top + 10 + "px";
  chart.resize();
  const stageRows = [
    ...data.stages.map((stage) => ({ stage, row: 0 })),
    ...baseline?.stages.map((stage) => ({ stage, row: 1 })) ?? []
  ];
  series.unshift({
    name: "stage",
    type: "custom",
    xAxisIndex: 0,
    yAxisIndex: 0,
    encode: { x: [1, 2], y: 0 },
    data: stageRows.map(({ stage: s, row }, i) => [
      row,
      Math.max(data.from, s[1]),
      Math.min(data.to, s[2]),
      i
    ]),
    renderItem: (params, api) => {
      const start = api.coord([api.value(1), api.value(0)]), end = api.coord([api.value(2), api.value(0)]);
      const s = stageRows[api.value(3)].stage;
      const rect = echarts.graphic.clipRectByRect(
        { x: start[0], y: start[1] - 10, width: end[0] - start[0], height: 20 },
        {
          x: params.coordSys.x,
          y: params.coordSys.y,
          width: params.coordSys.width,
          height: params.coordSys.height
        }
      );
      if (!rect) return;
      return {
        type: "group",
        children: [
          {
            type: "rect",
            shape: rect,
            style: { fill: s[0] === "idle" ? "#eff2ee" : "#d8e9df", stroke: "#c2d8c9" }
          },
          ...rect.width > 60 ? [
            {
              type: "text",
              style: {
                x: rect.x + rect.width / 2,
                y: start[1],
                text: s[0],
                fill: "#648570",
                fontSize: 10,
                align: "center",
                verticalAlign: "middle"
              }
            }
          ] : []
        ]
      };
    }
  });
  chart.setOption({
    animation: false,
    legend: baseline ? {
      top: 4,
      left: 58,
      data: series.filter((s) => s.type === "line").map((s) => s.name),
      textStyle: { color: "#648570", fontSize: 11 }
    } : void 0,
    title: baseline ? {
      text: `\u865A\u7EBF\uFF1A\u57FA\u7EBF  \xB7  \u5B9E\u7EBF\uFF1A\u4F18\u5316\u540E  \xB7  0 s = ${alignment}`,
      top: 25,
      right: 70,
      textStyle: { fontSize: 10, fontWeight: "normal", color: "#7f9387" }
    } : void 0,
    toolbox: { show: false },
    grid: grids,
    xAxis: xAxes,
    yAxis: yAxes,
    axisPointer: { link: [{ xAxisIndex: "all" }] },
    tooltip: {
      trigger: "axis",
      backgroundColor: "rgba(255,255,255,.98)",
      borderColor: "#d6e3d9",
      textStyle: { fontSize: 11, color: "#486852" },
      formatter: (params) => {
        const list = params.filter((p) => p.seriesType === "line");
        if (!list.length) return "";
        return `${Number(list[0].value[0]).toFixed(2)} s<br>` + list.map((p) => `${p.marker}${p.seriesName}\uFF1A${Number(p.value[1]).toFixed(2)}`).join("<br>");
      }
    },
    dataZoom: [
      {
        type: "slider",
        xAxisIndex: xAxes.map((_, i) => i),
        bottom: 0,
        height: 15,
        showDetail: false,
        brushSelect: false,
        borderColor: "#e2eae3",
        fillerColor: "rgba(95,145,114,.12)",
        handleSize: 8
      }
    ],
    series
  });
  const gridTops = grids.map((grid) => grid.top);
  const chartHeight = top + 10;
  function paintRanges() {
    const left = 58, right = chart.getWidth() - 70;
    const ranges = data.selections.map((range, i) => {
      const start = chart.convertToPixel({ xAxisIndex: xAxes.length - 1 }, range.from), end = chart.convertToPixel({ xAxisIndex: xAxes.length - 1 }, range.to);
      const x = Math.max(left, start), r = Math.min(right, end);
      const style = {
        text: range.label,
        fill: "#8b6c3f",
        fontSize: 11,
        fontWeight: 550,
        lineHeight: 16,
        verticalAlign: "top"
      };
      const naturalWidth = new echarts.graphic.Text({ style }).getBoundingRect().width;
      const width = Math.min(naturalWidth, Math.max(1, right - left));
      const labelStyle = {
        ...style,
        width: naturalWidth > width ? width : null,
        overflow: naturalWidth > width ? "breakAll" : null
      };
      const height2 = new echarts.graphic.Text({ style: labelStyle }).getBoundingRect().height;
      return {
        i,
        x,
        r,
        labelX: Math.max(left, Math.min(x, right - width)),
        width,
        height: height2,
        style: labelStyle,
        row: 0
      };
    });
    const rows = [];
    for (const range of ranges.filter((range2) => range2.r > range2.x).sort((a, b) => a.labelX - b.labelX)) {
      let row = rows.findIndex((row2) => row2.end + 10 <= range.labelX);
      if (row === -1) row = rows.push({ end: 0, height: 0 }) - 1;
      rows[row].end = range.labelX + range.width;
      rows[row].height = Math.max(rows[row].height, range.height);
      range.row = row;
    }
    let labelBottom = baseline ? 46 : 14;
    const rowTops = rows.map((row) => {
      const y = labelBottom;
      labelBottom += row.height + 6;
      return y;
    });
    const offset = Math.max(0, labelBottom - 6 - 30);
    grids.forEach((grid, i) => {
      grid.top = gridTops[i] + offset;
    });
    const height = chartHeight + offset;
    if (chart.getHeight() !== height) {
      host.style.height = height + "px";
      chart.resize();
    }
    const bottom = grids.at(-1).top + grids.at(-1).height;
    const graphic = ranges.flatMap((range) => [
      {
        id: "range-" + range.i,
        type: "rect",
        silent: true,
        z: 8,
        invisible: range.r <= range.x,
        shape: {
          x: range.x,
          y: 42 + offset,
          width: Math.max(0, range.r - range.x),
          height: bottom - 42 - offset
        },
        style: { fill: "rgba(194,160,110,.065)", stroke: "#bba17d", lineWidth: 1 }
      },
      {
        id: "range-label-" + range.i,
        type: "text",
        silent: true,
        z: 9,
        invisible: range.r <= range.x,
        style: { ...range.style, x: range.labelX, y: rowTops[range.row] ?? 14 }
      }
    ]);
    chart.setOption({ grid: grids, graphic });
  }
  paintRanges();
  chart.on("datazoom", paintRanges);
  const observer = new ResizeObserver(() => {
    chart.resize();
    paintRanges();
  });
  observer.observe(host);
  return {
    dispose() {
      observer.disconnect();
      chart.dispose();
    }
  };
}

// src/frontend/charts.ts
var COLORS = ["#517fa1", "#d99350", "#8d79b2", "#398b72"];
var METRICS = {
  FPS: { unit: "fps", label: "FPS \xB7 \u6E32\u67D3\u5E27\u7387" },
  "Max Frame Time": { unit: "ms", label: "Max Frame Time \xB7 \u7A97\u53E3\u6700\u5927\u5E27\u95F4\u9694" },
  "Jank Rate": { unit: "%", label: "Jank Rate \xB7 \u5361\u987F\u7387" },
  PSS: { unit: "MiB", label: "PSS \xB7 \u8FDB\u7A0B\u5185\u5B58", scale: 1048576 }
};
METRICS["Physical Footprint"] = {
  unit: "MiB",
  label: "Physical Footprint",
  scale: 1048576
};
METRICS["Diagnosis Count"] = { unit: "\u4E2A", label: "Diagnosis Count \xB7 \u7D2F\u8BA1\u8BCA\u65AD\u533A\u95F4" };
var KINDS = {
  long_frame: { label: "\u957F\u5E27", color: "#c64e40", metric: "Max Frame Time" },
  low_fps: { label: "\u5E27\u7387\u4E0D\u8DB3", color: "#b66059", metric: "FPS" },
  jank: { label: "\u5361\u987F", color: "#a68c4e", metric: "Jank Rate" },
  tti: { label: "\u53EF\u4EA4\u4E92\u8017\u65F6", color: "#856f9d", metric: "" },
  oom_risk: { label: "OOM \u98CE\u9669", color: "#887ba8", metric: "PSS" }
};
var esc = (s) => String(s ?? "").replace(
  /[&<>"']/g,
  (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]
);
var stageKeys = (r) => {
  const counts = {};
  return r.stages.map((s) => ({
    ...s,
    key: s.name + "::" + (counts[s.name] = (counts[s.name] || 0) + 1),
    occurrence: counts[s.name]
  }));
};
function period(r, scene) {
  if (scene === "all") {
    if (r.range) return r.range;
    const times = Object.values(r.metrics).flatMap((v) => v.map((p) => p[0]));
    return {
      start: 0,
      end: Math.max(
        r.duration || 0,
        ...times,
        ...r.stages.map((s) => s.end),
        ...(r.diagnoses || []).map((d) => d.end)
      ) + 1e-6
    };
  }
  return stageKeys(r).find((s) => s.key === scene);
}
function diagnosisValues(r, p) {
  if (!Array.isArray(r.diagnoses) || !p) return [];
  const changes = /* @__PURE__ */ new Map([
    [0, 0],
    [p.end - p.start, 0]
  ]);
  let count = 0;
  for (const d of r.diagnoses) {
    if (!(d.end > d.start) || d.start < p.start || d.start >= p.end) continue;
    changes.set(d.start - p.start, (changes.get(d.start - p.start) || 0) + 1);
  }
  return [...changes].sort((a, b) => a[0] - b[0]).map(([t, delta]) => [t, count += delta]);
}
function diagnosisHover(series, time) {
  return `<b>${time.toFixed(2)} s</b>` + series.map((s) => {
    const valid = Array.isArray(s.run.diagnoses) && time >= 0 && time <= s.period.end - s.period.start;
    const active = valid ? s.run.diagnoses.filter(
      (d) => d.end > d.start && d.start >= s.period.start && d.start < s.period.end && d.start <= time + s.period.start
    ) : [];
    const types = Object.entries(KINDS).map(([key, k]) => {
      const n = active.filter((d) => d.kind === key).length;
      return n ? `${k.label} ${n}` : "";
    }).filter(Boolean).join(" \xB7 ");
    return `<div style="margin-top:6px"><i class="dot" style="background:${s.color}"></i> ${esc(s.name)}\uFF1A<strong>${valid ? active.length + " \u4E2A" : "\u2014"}</strong>${types ? `<br><small>${esc(types)}</small>` : ""}</div>`;
  }).join("");
}
function values(r, m, p) {
  if (m === "Diagnosis Count") return diagnosisValues(r, p);
  return (r.metrics[m] || []).filter((x) => x[0] >= p.start && x[0] < p.end).map((x) => [x[0] - p.start, x[1] / (METRICS[m].scale || 1)]);
}
function initChart(el) {
  if (!el.dataset.scrollPassthrough) {
    el.addEventListener(
      "wheel",
      (e) => {
        if (!e.ctrlKey) e.stopPropagation();
      },
      { capture: true, passive: true }
    );
    el.dataset.scrollPassthrough = "true";
  }
  return echarts.init(el);
}
function baseOption(unit) {
  return {
    animation: false,
    textStyle: { fontFamily: "-apple-system, sans-serif" },
    grid: { left: 60, right: 30, top: 16, bottom: 45 },
    tooltip: { trigger: "axis", valueFormatter: (v) => Number(v).toFixed(2) + " " + unit },
    xAxis: {
      type: "value",
      name: "\u79D2",
      nameGap: 10,
      axisLine: { lineStyle: { color: "#ccd9d0" } },
      splitLine: { show: false },
      axisLabel: { color: "#75887f", formatter: (v) => String(Number(v.toFixed(1))) }
    },
    yAxis: {
      type: "value",
      min: 0,
      axisLabel: { color: "#75887f" },
      splitLine: { lineStyle: { color: "#edf1ed" } }
    },
    dataZoom: [
      {
        type: "inside",
        zoomOnMouseWheel: "ctrl",
        moveOnMouseWheel: false,
        moveOnMouseMove: false,
        preventDefaultMouseMove: false
      },
      {
        type: "slider",
        height: 14,
        bottom: 3,
        borderColor: "transparent",
        fillerColor: "#5e8e6c20",
        handleStyle: { color: "#75a48b" },
        textStyle: { fontSize: 9 }
      }
    ]
  };
}
function tolerance(points) {
  const deltas = points.slice(1).map((p, i) => p[0] - points[i][0]).filter((x) => x > 0).sort((a, b) => a - b);
  return deltas.length ? deltas[Math.floor(deltas.length / 2)] * 0.5 : 0;
}
function hoverRows(series, time, unit) {
  return `<b>${time.toFixed(2)} s</b>` + series.map((s) => {
    let best = null;
    for (const p of s.data)
      if (!best || Math.abs(p[0] - time) < Math.abs(best[0] - time)) best = p;
    const good = best && Math.abs(best[0] - time) <= s.tolerance;
    return `<div style="display:flex;gap:24px;justify-content:space-between"><span><i class="dot" style="background:${s.color}"></i> ${esc(s.name)}</span><strong>${good ? best[1].toFixed(2) + " " + unit : "\u2014"}</strong></div>`;
  }).join("") + '<div style="font-size:10px;color:#7b8b83;margin-top:5px">\u90BB\u8FD1\u91C7\u6837\u503C \xB7 \u8D85\u51FA\u534A\u4E2A\u91C7\u6837\u5468\u671F\u9644\u8FD1\u663E\u793A \u2014</div>';
}

// src/frontend/readiness.ts
var statuses = { pending: "\u672A\u5F00\u59CB", running: "\u672A\u5B8C\u6210", completed: "\u5DF2\u5B8C\u6210", waived: "\u53EF\u63A5\u53D7" };
function reportLink(item, base) {
  return `<a href="${esc(new URL(item.url, base).href)}">${esc(item.title)}</a>`;
}
function roundsHtml(rounds, base) {
  const metric = (value, unit = "") => value === void 0 ? "\u2014" : `${value.toFixed(2)}${unit}`;
  const rows = rounds.map((round) => {
    const status = round.passed === true ? "completed" : round.passed === false ? "running" : "pending";
    const label = round.passed === true ? "\u8FBE\u6807" : round.passed === false ? "\u672A\u8FBE\u6807" : "\u5F85\u5224\u5B9A";
    const summary = round.summary ? ` title="${esc(round.summary)}"` : "";
    return `<tr>
      <th scope="row">${round.round}</th>
      <td>${metric(round.metrics?.ttiMs, " ms")}</td>
      <td>${metric(round.metrics?.fpsMean)}</td>
      <td>${metric(round.metrics?.peakMemoryMiB, " MiB")}</td>
      <td><span class="rr-status rr-${status}"${summary}>${label}</span></td>
      <td class="rr-round-fix">${esc(round.fixSummary || "\u2014")}</td>
      <td><div class="rr-round-reports">${round.reports.map((report) => reportLink(report, base)).join("") || "\u2014"}</div></td>
    </tr>`;
  });
  return `<section class="rr-rounds">
    <h3>\u4F18\u5316\u8F6E\u6B21\u8BB0\u5F55</h3>
    <div class="rr-rounds-scroll"><table aria-label="\u4F18\u5316\u8F6E\u6B21\u8BB0\u5F55">
      <thead><tr><th scope="col">\u8F6E\u6B21</th><th scope="col">TTI</th><th scope="col">\u5E73\u5747 FPS</th><th scope="col">\u5CF0\u503C\u5185\u5B58</th><th scope="col">\u7ED3\u679C</th><th scope="col">\u4FEE\u590D\u8BF4\u660E</th><th scope="col">\u62A5\u544A</th></tr></thead>
      <tbody>${rows.join("")}</tbody>
    </table></div>
  </section>`;
}
function renderReadiness(host, report, assetBase = document.baseURI) {
  host.classList.add("analysis-report", "readiness-report");
  const goalHtml = (goal, performance2 = false) => `<div class="rr-goal${performance2 ? " rr-performance-goal" : ""}"><div class="rr-goal-heading"><span class="rr-status rr-${goal.status !== "waived" && goal.passed === false ? "running" : goal.status}">${goal.status !== "waived" && goal.passed === false ? "\u672A\u8FBE\u6807" : statuses[goal.status]}</span><strong>${esc(goal.title)}</strong></div>
    ${goal.facts.length ? `<dl class="rr-facts">${goal.facts.map((fact) => `<div><dt>${esc(fact.label)}</dt><dd>${fact.baseline ? `<span class="rr-before">${esc(fact.baseline)}</span> \u2192 ` : ""}${esc(fact.value)}</dd>${fact.change ? `<small class="rr-change ${fact.improved === true ? "rr-improved" : fact.improved === false ? "rr-regressed" : ""}">${esc(fact.change)}</small>` : ""}</div>`).join("")}</dl>` : ""}
    ${goal.baselineReport ? `<p class="rr-baseline-report">\u57FA\u7EBF\u62A5\u544A ${/^https?:\/\//i.test(goal.baselineReport) ? `<a href="${esc(goal.baselineReport)}">${esc(goal.baselineReport)}</a>` : esc(goal.baselineReport)}</p>` : ""}
    ${goal.failureReasons?.length ? `<p class="rr-failure"><strong>${goal.status === "waived" ? "\u5269\u4F59\u95EE\u9898" : goal.passed === false ? "\u672A\u8FBE\u6807\u539F\u56E0" : "\u672A\u5B8C\u6210\u539F\u56E0"}\uFF1A</strong>${goal.failureReasons.map(esc).join("\uFF1B")}\u3002</p>` : ""}
    ${goal.acceptance.length ? `<details class="rr-detail"><summary>\u51C6\u51FA\u8BF4\u660E</summary><ul>${goal.acceptance.map((item) => `<li>${esc(item)}</li>`).join("")}</ul></details>` : ""}
    ${goal.waiver ? `<p class="rr-waiver"><strong>\u63A5\u53D7\u4F9D\u636E\uFF1A</strong>${esc(goal.waiver)}</p>` : ""}
  </div>`;
  const packaging = report.stages.filter((stage) => stage.id !== "prepare" && !isPerformanceStage(stage.id)).flatMap(
    (stage) => stage.goals.map(
      (goal) => goalHtml({ ...goal, facts: goal.id === "export" ? [] : goal.facts })
    )
  );
  const performance = report.stages.flatMap(
    (stage, index) => isPerformanceStage(stage.id) ? stage.goals.map(
      (goal) => `<div class="rr-performance-result">
            ${goalHtml(goal, true)}
            ${goal.rounds?.length ? roundsHtml(goal.rounds, assetBase) : ""}
            ${stage.timeline ? `<div class="rr-chart" data-timeline="${index}"></div>` : ""}
          </div>`
    ) : []
  );
  host.innerHTML = `<header><h1>${esc(report.title)}</h1></header>
    <section class="rr-part rr-environment-part"><h2><span class="ar-number">01</span>\u6D4B\u8BD5\u73AF\u5883</h2>
      <dl class="rr-environment">${report.environment.map((item) => `<div><dt>${esc(item.label)}</dt><dd>${esc(item.value)}</dd></div>`).join("")}</dl>
    </section>
    <section class="rr-part rr-results"><h2><span class="ar-number">02</span>\u51C6\u51FA\u7ED3\u679C</h2>
      <div class="rr-result-layout">
        ${packaging.length ? `<div class="rr-secondary">${packaging.join("")}</div>` : ""}
        ${performance.length ? `<div class="rr-primary">${performance.join("")}</div>` : ""}
      </div>
    </section>
    <section class="rr-part rr-commentary"><h2><span class="ar-number">03</span>\u8865\u5145\u8BF4\u660E</h2>
      <div class="ar-markdown">${report.html || "<p>\u6682\u65E0\u8865\u5145\u8BF4\u660E\u3002</p>"}</div>
      ${report.reports.length ? `<ul>${report.reports.map((item) => `<li>${reportLink(item, assetBase)}</li>`).join("")}</ul>` : ""}
      ${report.limitations ? `<details class="ar-limitation"><summary>\u5C40\u9650\u8BF4\u660E</summary><div class="ar-markdown">${report.limitations}</div></details>` : ""}
    </section>`;
  const charts = report.stages.flatMap(
    (stage, i) => stage.timeline ? [
      renderTimeline(
        host.querySelector(`[data-timeline="${i}"]`),
        stage.timeline,
        stage.baseline
      )
    ] : []
  );
  return {
    dispose() {
      charts.forEach((chart) => chart.dispose());
      host.replaceChildren();
    }
  };
}

// src/frontend/navigation.ts
function renderNavigation(host, reports, readinessReports = []) {
  const params = new URLSearchParams(location.search);
  const selected = params.get("analysis");
  const readiness = params.get("readiness");
  const archive = params.get("section") === "archive";
  const icon = (path) => `<svg viewBox="0 0 20 20" aria-hidden="true"><path d="${path}"/></svg>`;
  const current = (value) => value ? ' aria-current="page"' : "";
  host.innerHTML = `
    <a class="workspace-nav-item" href="?"${current(!selected && !archive && !readiness)}>${icon("M3 16V9h3v7M9 16V4h3v12M15 16v-6h3v6")}<span>\u6027\u80FD\u8BC4\u4F30</span></a>
    <details class="workspace-nav-group" open>
      <summary>${icon("M4 2h8l4 4v12H4z M12 2v5h4 M7 10h6 M7 13h6")}<span>\u6027\u80FD\u5206\u6790</span><span class="workspace-nav-count">${reports.length}</span><span class="workspace-nav-chevron" aria-hidden="true">\u203A</span></summary>
      <div class="workspace-report-links">${reports.length ? reports.map((report) => `<a href="?analysis=${encodeURIComponent(report.name)}" title="${esc(report.title)}"${current(selected === report.name)}><span>${esc(report.title)}</span></a>`).join("") : '<p class="workspace-nav-empty">\u6682\u65E0\u5206\u6790\u62A5\u544A</p>'}</div>
    </details>
    <details class="workspace-nav-group" open>
      <summary>${icon("M4 2h12v16H4z M7 6l1 1 2-2 M11 6h2 M7 11l1 1 2-2 M11 11h2")}<span>\u51C6\u51FA\u62A5\u544A</span><span class="workspace-nav-count">${readinessReports.length}</span><span class="workspace-nav-chevron" aria-hidden="true">\u203A</span></summary>
      <div class="workspace-report-links">${readinessReports.length ? readinessReports.map((report) => `<a href="?readiness=${encodeURIComponent(report.name)}" title="${esc(report.title)}"${current(readiness === report.name)}><span>${esc(report.title)}</span></a>`).join("") : '<p class="workspace-nav-empty">\u6682\u65E0\u51C6\u51FA\u62A5\u544A</p>'}</div>
    </details>
    <div class="workspace-nav-divider"></div>
    <a class="workspace-nav-item" href="?section=archive"${current(archive)}>${icon("M3 3h14v4H3z M4 7v10h12V7 M8 10h4")}<span>\u6570\u636E\u5F52\u6863</span></a>`;
}

// src/frontend/components/call-tree.ts
function renderCallTree(host, payload) {
  host.classList.add("call-tree");
  host.innerHTML = `<div class="ar-table-scroll"><div data-tree="table"><div class="ar-grid ar-head"><div><strong>\u8C03\u7528\u8DEF\u5F84</strong></div><div data-tree="head-0"></div><div data-tree="head-1"></div><div class="ar-diff-only ar-change-head"><strong data-tree="difference"></strong><small>Total \u5DEE\u503C</small></div></div><div class="ar-grid"><div></div><div class="ar-axis"><div class="ar-scale"><span>0</span><span>50%</span><span>100%</span></div><span class="ar-axis-label"><span class="ar-self-label">Self</span> / <span class="ar-total-label">Total</span></span></div><div class="ar-axis ar-diff-only"><div class="ar-scale"><span>0</span><span>50%</span><span>100%</span></div><span class="ar-axis-label"><span class="ar-self-label">Self</span> / <span class="ar-total-label">Total</span></span></div><div class="ar-diff-only"></div></div><div data-tree="rows"></div></div></div><div class="ar-foot"><button class="ar-reset" data-tree="full" aria-pressed="false">\u5B8C\u6574\u6811</button><button class="ar-reset" data-tree="basis" aria-pressed="false">\u57FA\u6570\uFF1A\u5F53\u524D\u5B50\u6811 \u21C4</button><button class="ar-reset" data-tree="reset">\u91CD\u7F6E</button></div>`;
  const $ = (s) => host.querySelector(s);
  const sources = payload.columns;
  if (sources.length === 2)
    $("[data-tree=difference]").textContent = `${sources[1].label} \u2212 ${sources[0].label}`;
  let full = false;
  let display = payload.display;
  let index = new Map(payload.tree.nodes.map((n) => [n.id, n]));
  let root = index.get(display.node);
  const name = (n) => n.name.match(/\.wasm-function\[(.*)\]$/)?.[1] || n.name || "(anonymous)";
  let rows, states;
  function loadView() {
    const view = full ? payload.full : payload;
    display = view.display;
    index = new Map(view.tree.nodes.map((n) => [n.id, n]));
    root = index.get(display.node);
    $("[data-tree=full]").textContent = full ? "\u8FD4\u56DE\u6307\u5B9A\u6839" : "\u5B8C\u6574\u6811";
    $("[data-tree=full]").setAttribute("aria-pressed", String(full));
    rows = structuredClone(display.roots);
    states = /* @__PURE__ */ new Map();
    function visit(n) {
      states.set(n.id, n);
      n.children.forEach(visit);
    }
    rows.forEach(visit);
    render();
  }
  function toggle(row) {
    if (row.state === "leaf") return;
    if (row.state === "expanded") {
      row.state = "collapsed";
    } else {
      row.children = index.get(row.id).children.map((id) => {
        if (!states.has(id))
          states.set(id, {
            id,
            state: index.get(id).children.length ? "collapsed" : "leaf",
            children: [],
            highlighted: false
          });
        return states.get(id);
      });
      row.state = "expanded";
    }
    render();
  }
  let globalBasis = payload.basis === "global";
  const denominator = (side) => !globalBasis ? root.sides[side].totalSamples : sources[side].samples;
  const pct = (node, side, field) => 100 * (node.sides[side]?.[field] || 0) / denominator(side);
  function metric(node, side) {
    const cell = document.createElement("div");
    cell.className = "ar-metric";
    const track = document.createElement("div");
    track.className = "ar-track";
    const bar = document.createElement("div");
    bar.className = "ar-bar";
    bar.style.width = pct(node, side, "totalSamples") + "%";
    const self = document.createElement("div");
    self.className = "ar-selfbar";
    self.style.width = (node.sides[side]?.totalSamples ? 100 * node.sides[side].selfSamples / node.sides[side].totalSamples : 0) + "%";
    bar.append(self);
    track.append(bar);
    const value = document.createElement("div");
    value.className = "ar-numbers";
    const total = document.createElement("strong");
    total.textContent = pct(node, side, "totalSamples").toFixed(2) + "%";
    const own = document.createElement("span");
    own.className = "ar-self-value";
    own.textContent = pct(node, side, "selfSamples").toFixed(2) + "%";
    value.append(own, " / ", total);
    if (!node.sides[side]) value.textContent = "\u2014";
    cell.append(track, value);
    return cell;
  }
  function render() {
    $("[data-tree=basis]").textContent = globalBasis ? "\u57FA\u6570\uFF1A\u5168\u7247\u6BB5 \u21C4" : "\u57FA\u6570\uFF1A\u5F53\u524D\u5B50\u6811 \u21C4";
    $("[data-tree=basis]").setAttribute("aria-pressed", String(globalBasis));
    $("[data-tree=table]").classList.toggle("ar-single", sources.length === 1);
    $("[data-tree=head-1]").hidden = sources.length === 1;
    sources.forEach((s, i) => {
      const head = $("[data-tree=head-" + i + "]");
      head.replaceChildren();
      const title = document.createElement("strong");
      title.textContent = s.title ? `${s.label} \xB7 ${s.title}` : s.label;
      const range = document.createElement("small");
      range.textContent = `${(s.scope.startNs / 1e9).toFixed(2)}\u2013${(s.scope.endNs / 1e9).toFixed(2)} s \xB7 ${s.samples.toLocaleString()} \u6837\u672C`;
      head.append(title, range);
    });
    $("[data-tree=rows]").replaceChildren();
    function draw(row, depth = 0, ancestors = [], last = true) {
      const n = index.get(row.id);
      const el = document.createElement("div");
      el.className = "ar-grid ar-row" + (!depth ? " ar-root" : "") + (row.highlighted ? " ar-emphasis" : "");
      el.dataset.id = String(row.id);
      el.dataset.state = row.state;
      el.dataset.sourceIds = n.sides.map((s) => s?.id ?? "").join(",");
      const cell = document.createElement("div");
      cell.className = "ar-node";
      const twig = document.createElement("span");
      twig.className = "ar-twig";
      if (depth) {
        for (const ended of ancestors) {
          const segment2 = document.createElement("span");
          segment2.className = "ar-tree-segment" + (ended ? "" : " ar-continue");
          twig.append(segment2);
        }
        const segment = document.createElement("span");
        segment.className = "ar-tree-segment ar-join" + (last ? " ar-last" : "");
        twig.append(segment);
      }
      const button = document.createElement("button");
      button.className = "ar-toggle";
      button.textContent = row.state === "leaf" ? "\xB7" : row.state === "collapsed" ? "\u25B6" : "\u25BC";
      button.disabled = row.state === "leaf";
      button.setAttribute("aria-label", "\u5C55\u5F00\u6216\u6536\u8D77 " + name(n));
      button.onclick = () => toggle(row);
      const text = document.createElement("button");
      text.className = "ar-name";
      text.title = name(n);
      if (row.state === "partial") {
        const mark = document.createElement("span");
        mark.className = "ar-partial-mark";
        mark.textContent = "\u2026 ";
        text.append(mark);
      }
      text.append(name(n));
      text.onclick = () => toggle(row);
      cell.append(twig, button, text);
      el.append(cell, ...sources.map((s, i) => metric(n, i)));
      if (sources.length === 2) {
        const delta = pct(n, 1, "totalSamples") - pct(n, 0, "totalSamples");
        const change = document.createElement("div");
        change.className = "ar-delta " + (Math.abs(delta) < 5e-3 ? "ar-flat" : delta < 0 ? "ar-down" : "ar-up");
        change.textContent = (delta > 0 ? "+" : "") + delta.toFixed(2) + " pp";
        el.append(change);
      }
      $("[data-tree=rows]").append(el);
      if (row.state !== "collapsed")
        row.children.forEach(
          (child, i) => draw(child, depth + 1, depth ? [...ancestors, last] : [], i === row.children.length - 1)
        );
    }
    rows.forEach((r, i) => draw(r, 0, [], i === rows.length - 1));
  }
  $("[data-tree=basis]").onclick = () => {
    globalBasis = !globalBasis;
    render();
  };
  $("[data-tree=full]").onclick = () => {
    full = !full;
    loadView();
  };
  $("[data-tree=reset]").onclick = () => {
    globalBasis = payload.basis === "global";
    full = false;
    loadView();
  };
  loadView();
  return {
    dispose() {
      host.replaceChildren();
    }
  };
}

// src/frontend/analysis.ts
function renderAnalysis(host, report, assetBase) {
  const outline = [];
  const controllers = [];
  host.classList.add("analysis-report");
  host.innerHTML = `<header><h1>${esc(report.title)}</h1></header>`;
  function content(parent, html, className = "ar-markdown") {
    const element = document.createElement("div");
    element.className = className;
    element.innerHTML = html;
    for (const image of Array.from(element.querySelectorAll("img"))) {
      const src = image.getAttribute("src");
      if (!/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(src)) image.src = new URL(src, assetBase).href;
    }
    parent.append(element);
  }
  function evidence(parent, items) {
    for (const item of items) {
      const figure = document.createElement("figure"), target = document.createElement("div");
      if (item.title) figure.setAttribute("aria-label", item.title);
      figure.append(target);
      parent.append(figure);
      controllers.push(
        item.type === "timeline" ? renderTimeline(target, item.data) : renderCallTree(target, item.data)
      );
    }
  }
  function limitation(parent, html) {
    if (!html) return;
    const details = document.createElement("details");
    details.className = "ar-limitation";
    details.innerHTML = "<summary>\u5C40\u9650\u8BF4\u660E</summary>";
    content(details, html);
    parent.append(details);
  }
  function section(id, number, title, value) {
    const element = document.createElement("section");
    element.className = "ar-section";
    element.id = `${report.name}-${id}`;
    outline.push({ id: element.id, title: `${Number(number)}. ${title}`, depth: 0 });
    element.innerHTML = `<div class="ar-section-head"><span class="ar-number">${number}</span><h2>${title}</h2></div>`;
    host.append(element);
    if (value) {
      content(element, value.html);
      evidence(element, value.evidence);
      limitation(element, value.limitation);
    }
    return element;
  }
  section("problem", "01", "\u95EE\u9898\u5B9A\u4F4D", report.problem);
  const analysis = section("analysis", "02", "\u5206\u6790\u4E0E\u5B9E\u9A8C");
  report.analysis.forEach((item, i) => {
    const article = document.createElement("article");
    article.id = `${report.name}-${item.id}`;
    outline.push({ id: article.id, title: `2.${i + 1} ${item.title}`, depth: 1 });
    article.innerHTML = `<h3>2.${i + 1} ${esc(item.title)}</h3>`;
    analysis.append(article);
    if (item.abstract) content(article, item.abstract, "ar-callout ar-markdown");
    content(article, item.html);
    evidence(article, item.evidence);
    limitation(article, item.limitation);
  });
  const conclusion = section("conclusion", "03", "\u7ED3\u8BBA\u4E0E\u4E0B\u4E00\u6B65");
  content(conclusion, report.conclusion.html, "ar-summary ar-markdown");
  limitation(conclusion, report.conclusion.limitation);
  const navigation = document.createElement("nav");
  navigation.className = "ar-outline";
  navigation.setAttribute("aria-label", "\u62A5\u544A\u76EE\u5F55");
  navigation.innerHTML = '<span class="ar-outline-label">\u76EE\u5F55</span>';
  const list = document.createElement("ol");
  navigation.append(list);
  let nested;
  for (const entry of outline) {
    const item = document.createElement("li");
    item.innerHTML = `<a href="#${encodeURIComponent(entry.id)}">${esc(entry.title)}</a>`;
    if (entry.depth === 0) {
      list.append(item);
      nested = document.createElement("ol");
      item.append(nested);
    } else nested.append(item);
  }
  const layout = document.createElement("div");
  layout.className = "ar-layout";
  const body = document.createElement("div");
  body.className = "ar-body";
  for (const section2 of Array.from(host.querySelectorAll(":scope > .ar-section")))
    body.append(section2);
  layout.append(navigation, body);
  host.append(layout);
  const updateLocation = () => {
    navigation.querySelectorAll("a").forEach((link) => {
      if (link.hash === location.hash) link.setAttribute("aria-current", "location");
      else link.removeAttribute("aria-current");
    });
  };
  window.addEventListener("hashchange", updateLocation);
  updateLocation();
  return {
    dispose() {
      window.removeEventListener("hashchange", updateLocation);
      controllers.forEach((c) => c.dispose());
      host.replaceChildren();
    }
  };
}

// src/frontend/content.ts
function renderContent(container, run) {
  container.hidden = !run.assessment.html;
  container.innerHTML = run.assessment.html;
  for (const image of Array.from(container.querySelectorAll("img[src]"))) {
    const source = image.getAttribute("src");
    if (!/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(source)) image.src = run.assetUrl(source);
  }
}

// src/frontend/metrics.ts
function renderMetrics(container, RUNS, runs, metrics, baseline, scene = "all", group = "metrics") {
  metrics = new Set([...metrics].filter((metric) => metric !== "Max Frame Time"));
  const charts = [];
  container.querySelector("[data-charts]").innerHTML = "";
  if (!runs.length || !metrics.size || !scene) {
    container.querySelector("[data-summary]").innerHTML = "";
    container.querySelector("[data-charts]").innerHTML = '<div class="empty">\u9009\u62E9\u81F3\u5C11\u4E00\u4E2A\u7EC4\u522B\u548C\u4E00\u4E2A\u6307\u6807\u3002</div>';
    return { resize() {
    }, dispose() {
    } };
  }
  function stat(run, m, aggregation) {
    const p = period(run, scene);
    if (!p) return null;
    if (scene === "all" && run.metricSummary && (m === "FPS" || m === "Jank Rate"))
      return run.metricSummary[m] ?? null;
    if (m === "Diagnosis Count")
      return Array.isArray(run.diagnoses) ? run.diagnoses.filter((d) => d.end > d.start && d.start >= p.start && d.start < p.end).length : null;
    const v = values(run, m, p).map((x) => x[1]);
    return v.length ? aggregation === "max" ? Math.max(...v) : v.reduce((a, b) => a + b, 0) / v.length : null;
  }
  function delta(value, base, m) {
    if (value === null || base === null) return "\u65E0\u6CD5\u6BD4\u8F83";
    const diff = value - base;
    const direction = diff > 0 ? "\u2191" : diff < 0 ? "\u2193" : "\u2192";
    const percent = base === 0 ? "\u57FA\u7EBF\u4E3A 0" : `${direction} ${Math.abs(diff / base * 100).toFixed(1)}%`;
    return m === "Jank Rate" ? `${percent} \xB7 ${diff >= 0 ? "+" : ""}${diff.toFixed(2)} \u4E2A\u767E\u5206\u70B9` : `${diff >= 0 ? "+" : ""}${diff.toFixed(2)} ${METRICS[m].unit} \xB7 ${percent}`;
  }
  const summaryColumns = [...metrics].flatMap(
    (m) => m === "PSS" || m === "Physical Footprint" ? [
      { metric: m, aggregation: "max", label: `${m} \u5CF0\u503C` },
      { metric: m, aggregation: "mean", label: `${m} \u5747\u503C` }
    ] : [
      {
        metric: m,
        aggregation: "mean",
        label: m === "Jank Rate" ? "\u5361\u987F\u7387" : m === "Diagnosis Count" ? m : `${m} \u5747\u503C`
      }
    ]
  );
  container.querySelector("[data-summary]").innerHTML = "<table><thead><tr><th>\u6D4B\u8BD5\u7EC4</th>" + summaryColumns.map(({ metric: m, label }) => `<th>${label} (${METRICS[m].unit})</th>`).join("") + "</tr></thead><tbody>" + runs.map(
    (r) => `<tr><td><i class="dot" style="background:${COLORS[RUNS.indexOf(r) % COLORS.length]}"></i> ${esc(r.label)}${r === baseline ? ' <span class="tag">\u57FA\u7EBF</span>' : ""}</td>` + summaryColumns.map(({ metric: m, aggregation }) => {
      const v = stat(r, m, aggregation), base = baseline ? stat(baseline, m, aggregation) : null;
      return `<td class="num">${v === null ? "\u2014" : m === "Diagnosis Count" ? String(v) : v.toFixed(2)}<small class="delta">${baseline ? r === baseline ? "\u6BD4\u8F83\u57FA\u51C6" : delta(v, base, m) : ""}</small></td>`;
    }).join("") + "</tr>"
  ).join("") + "</tbody></table>";
  if (metrics.has("FPS") && metrics.has("Jank Rate")) {
    const block = document.createElement("div");
    block.className = "chart-wrap";
    block.innerHTML = '<div class="chart-title">FPS \xB7 \u6E32\u67D3\u5E27\u7387 / Jank Rate \xB7 \u5361\u987F\u7387</div><div class="chart"></div>';
    container.querySelector("[data-charts]").append(block);
    const chart = initChart(block.lastElementChild);
    const option = baseOption("fps");
    option.grid = { ...option.grid, top: 42, right: 60 };
    option.yAxis = [
      { ...option.yAxis, name: "fps", position: "left", axisLabel: { color: "#75887f" } },
      {
        ...option.yAxis,
        name: "%",
        max: 100,
        position: "right",
        splitLine: { show: false },
        axisLabel: { color: "#75887f" }
      }
    ];
    const series = runs.flatMap(
      (run) => ["FPS", "Jank Rate"].map((metric, axis) => {
        const data = values(run, metric, period(run, scene));
        return {
          name: (runs.length > 1 ? run.label + " \xB7 " : "") + (axis ? "\u5361\u987F\u7387" : "FPS"),
          data,
          axis,
          color: runs.length === 1 ? COLORS[axis] : COLORS[RUNS.indexOf(run) % COLORS.length],
          tolerance: tolerance(data)
        };
      })
    );
    option.legend = { type: "plain", data: series.map((s) => s.name), top: 0 };
    const layoutLegend = () => {
      const width = chart.getWidth() - 20;
      let rows = 1, used = 0;
      for (const item of series) {
        const itemWidth = new echarts.graphic.Text({ style: { text: item.name, fontSize: 12 } }).getBoundingRect().width + 45;
        if (used && used + itemWidth > width) {
          rows++;
          used = 0;
        }
        used += itemWidth;
      }
      const top = 42 + (rows - 1) * 24;
      block.lastElementChild.style.height = `${180 + (rows - 1) * 24}px`;
      chart.resize();
      chart.setOption({ grid: { ...option.grid, top } });
    };
    option.tooltip = {
      trigger: "axis",
      axisPointer: { type: "line", snap: false },
      formatter: (ps) => series.map((s) => hoverRows([s], Number(ps[0]?.axisValue ?? 0), s.axis ? "%" : "fps")).join("")
    };
    option.series = series.map((s) => ({
      name: s.name,
      type: "line",
      yAxisIndex: s.axis,
      data: s.data,
      showSymbol: false,
      lineStyle: { width: 1.8, color: s.color, type: s.axis ? "dashed" : "solid" },
      itemStyle: { color: s.color }
    }));
    chart.setOption(option);
    chart.group = group;
    layoutLegend();
    charts.push({ resize: layoutLegend, dispose: () => chart.dispose() });
  }
  for (const m of metrics) {
    if (metrics.has("FPS") && metrics.has("Jank Rate") && (m === "FPS" || m === "Jank Rate"))
      continue;
    const block = document.createElement("div");
    block.className = "chart-wrap";
    block.innerHTML = `<div class="chart-title">${METRICS[m].label}<span>${METRICS[m].unit}</span></div><div class="chart"></div>`;
    container.querySelector("[data-charts]").append(block);
    const c = initChart(block.lastElementChild), series = runs.map((r) => {
      const data = values(r, m, period(r, scene));
      return {
        run: r,
        period: period(r, scene),
        name: r.label,
        data,
        color: COLORS[RUNS.indexOf(r) % COLORS.length],
        tolerance: tolerance(data)
      };
    }), o = baseOption(METRICS[m].unit);
    if (m === "Diagnosis Count") o.yAxis.minInterval = 1;
    o.tooltip = {
      trigger: "axis",
      axisPointer: { type: "line", snap: false },
      formatter: (ps) => m === "Diagnosis Count" ? diagnosisHover(series, Number(ps[0]?.axisValue ?? 0)) : hoverRows(series, Number(ps[0]?.axisValue ?? 0), METRICS[m].unit)
    };
    o.series = series.map((s) => ({
      type: "line",
      step: m === "Diagnosis Count" ? "end" : false,
      name: s.name,
      data: s.data,
      showSymbol: false,
      lineStyle: { width: 1.8, color: s.color },
      itemStyle: { color: s.color },
      connectNulls: false
    }));
    c.setOption(o);
    c.group = group;
    charts.push(c);
  }
  echarts.connect(group);
  return {
    resize: () => charts.forEach((c) => c.resize()),
    dispose: () => {
      charts.forEach((c) => c.dispose());
      echarts.disconnect(group);
    }
  };
}

// ../core/protocol/dist/gen/errors_pb.js
var RpcErrorCode;
(function(RpcErrorCode2) {
  RpcErrorCode2[RpcErrorCode2["UNSPECIFIED"] = 0] = "UNSPECIFIED";
  RpcErrorCode2[RpcErrorCode2["CANCELED"] = 1] = "CANCELED";
  RpcErrorCode2[RpcErrorCode2["UNKNOWN"] = 2] = "UNKNOWN";
  RpcErrorCode2[RpcErrorCode2["INVALID_ARGUMENT"] = 3] = "INVALID_ARGUMENT";
  RpcErrorCode2[RpcErrorCode2["DEADLINE_EXCEEDED"] = 4] = "DEADLINE_EXCEEDED";
  RpcErrorCode2[RpcErrorCode2["NOT_FOUND"] = 5] = "NOT_FOUND";
  RpcErrorCode2[RpcErrorCode2["ALREADY_EXISTS"] = 6] = "ALREADY_EXISTS";
  RpcErrorCode2[RpcErrorCode2["PERMISSION_DENIED"] = 7] = "PERMISSION_DENIED";
  RpcErrorCode2[RpcErrorCode2["RESOURCE_EXHAUSTED"] = 8] = "RESOURCE_EXHAUSTED";
  RpcErrorCode2[RpcErrorCode2["FAILED_PRECONDITION"] = 9] = "FAILED_PRECONDITION";
  RpcErrorCode2[RpcErrorCode2["ABORTED"] = 10] = "ABORTED";
  RpcErrorCode2[RpcErrorCode2["OUT_OF_RANGE"] = 11] = "OUT_OF_RANGE";
  RpcErrorCode2[RpcErrorCode2["UNIMPLEMENTED"] = 12] = "UNIMPLEMENTED";
  RpcErrorCode2[RpcErrorCode2["INTERNAL"] = 13] = "INTERNAL";
  RpcErrorCode2[RpcErrorCode2["UNAVAILABLE"] = 14] = "UNAVAILABLE";
  RpcErrorCode2[RpcErrorCode2["DATA_LOSS"] = 15] = "DATA_LOSS";
  RpcErrorCode2[RpcErrorCode2["UNAUTHENTICATED"] = 16] = "UNAUTHENTICATED";
})(RpcErrorCode || (RpcErrorCode = {}));

// ../core/protocol/dist/gen/device_network_pb.js
var AddressFamily;
(function(AddressFamily2) {
  AddressFamily2[AddressFamily2["UNSPECIFIED"] = 0] = "UNSPECIFIED";
  AddressFamily2[AddressFamily2["IPV4"] = 1] = "IPV4";
  AddressFamily2[AddressFamily2["IPV6"] = 2] = "IPV6";
})(AddressFamily || (AddressFamily = {}));

// ../core/protocol/dist/gen/device_process_pb.js
var ProcessVisibility;
(function(ProcessVisibility2) {
  ProcessVisibility2[ProcessVisibility2["UNKNOWN"] = 0] = "UNKNOWN";
  ProcessVisibility2[ProcessVisibility2["FOREGROUND"] = 1] = "FOREGROUND";
  ProcessVisibility2[ProcessVisibility2["BACKGROUND"] = 2] = "BACKGROUND";
})(ProcessVisibility || (ProcessVisibility = {}));

// ../core/protocol/dist/gen/perfetto_pb.js
var TrackEvent_Type;
(function(TrackEvent_Type2) {
  TrackEvent_Type2[TrackEvent_Type2["UNSPECIFIED"] = 0] = "UNSPECIFIED";
  TrackEvent_Type2[TrackEvent_Type2["SLICE_BEGIN"] = 1] = "SLICE_BEGIN";
  TrackEvent_Type2[TrackEvent_Type2["SLICE_END"] = 2] = "SLICE_END";
  TrackEvent_Type2[TrackEvent_Type2["INSTANT"] = 3] = "INSTANT";
  TrackEvent_Type2[TrackEvent_Type2["COUNTER"] = 4] = "COUNTER";
})(TrackEvent_Type || (TrackEvent_Type = {}));
var ClockSnapshot_Clock_BuiltinClocks;
(function(ClockSnapshot_Clock_BuiltinClocks2) {
  ClockSnapshot_Clock_BuiltinClocks2[ClockSnapshot_Clock_BuiltinClocks2["UNKNOWN"] = 0] = "UNKNOWN";
  ClockSnapshot_Clock_BuiltinClocks2[ClockSnapshot_Clock_BuiltinClocks2["REALTIME"] = 1] = "REALTIME";
  ClockSnapshot_Clock_BuiltinClocks2[ClockSnapshot_Clock_BuiltinClocks2["REALTIME_COARSE"] = 2] = "REALTIME_COARSE";
  ClockSnapshot_Clock_BuiltinClocks2[ClockSnapshot_Clock_BuiltinClocks2["MONOTONIC"] = 3] = "MONOTONIC";
  ClockSnapshot_Clock_BuiltinClocks2[ClockSnapshot_Clock_BuiltinClocks2["MONOTONIC_COARSE"] = 4] = "MONOTONIC_COARSE";
  ClockSnapshot_Clock_BuiltinClocks2[ClockSnapshot_Clock_BuiltinClocks2["MONOTONIC_RAW"] = 5] = "MONOTONIC_RAW";
  ClockSnapshot_Clock_BuiltinClocks2[ClockSnapshot_Clock_BuiltinClocks2["BOOTTIME"] = 6] = "BOOTTIME";
  ClockSnapshot_Clock_BuiltinClocks2[ClockSnapshot_Clock_BuiltinClocks2["BUILTIN_CLOCK_MAX_ID"] = 63] = "BUILTIN_CLOCK_MAX_ID";
})(ClockSnapshot_Clock_BuiltinClocks || (ClockSnapshot_Clock_BuiltinClocks = {}));
var DebugAnnotation_NestedValue_NestedType;
(function(DebugAnnotation_NestedValue_NestedType2) {
  DebugAnnotation_NestedValue_NestedType2[DebugAnnotation_NestedValue_NestedType2["UNSPECIFIED"] = 0] = "UNSPECIFIED";
  DebugAnnotation_NestedValue_NestedType2[DebugAnnotation_NestedValue_NestedType2["DICT"] = 1] = "DICT";
  DebugAnnotation_NestedValue_NestedType2[DebugAnnotation_NestedValue_NestedType2["ARRAY"] = 2] = "ARRAY";
})(DebugAnnotation_NestedValue_NestedType || (DebugAnnotation_NestedValue_NestedType = {}));
var CounterDescriptor_BuiltinCounterType;
(function(CounterDescriptor_BuiltinCounterType2) {
  CounterDescriptor_BuiltinCounterType2[CounterDescriptor_BuiltinCounterType2["COUNTER_UNSPECIFIED"] = 0] = "COUNTER_UNSPECIFIED";
  CounterDescriptor_BuiltinCounterType2[CounterDescriptor_BuiltinCounterType2["COUNTER_THREAD_TIME_NS"] = 1] = "COUNTER_THREAD_TIME_NS";
  CounterDescriptor_BuiltinCounterType2[CounterDescriptor_BuiltinCounterType2["COUNTER_THREAD_INSTRUCTION_COUNT"] = 2] = "COUNTER_THREAD_INSTRUCTION_COUNT";
})(CounterDescriptor_BuiltinCounterType || (CounterDescriptor_BuiltinCounterType = {}));
var CounterDescriptor_Unit;
(function(CounterDescriptor_Unit2) {
  CounterDescriptor_Unit2[CounterDescriptor_Unit2["UNSPECIFIED"] = 0] = "UNSPECIFIED";
  CounterDescriptor_Unit2[CounterDescriptor_Unit2["TIME_NS"] = 1] = "TIME_NS";
  CounterDescriptor_Unit2[CounterDescriptor_Unit2["COUNT"] = 2] = "COUNT";
  CounterDescriptor_Unit2[CounterDescriptor_Unit2["SIZE_BYTES"] = 3] = "SIZE_BYTES";
})(CounterDescriptor_Unit || (CounterDescriptor_Unit = {}));
var Frame_Kind;
(function(Frame_Kind2) {
  Frame_Kind2[Frame_Kind2["UNKNOWN"] = 0] = "UNKNOWN";
  Frame_Kind2[Frame_Kind2["NATIVE"] = 1] = "NATIVE";
  Frame_Kind2[Frame_Kind2["KERNEL"] = 2] = "KERNEL";
  Frame_Kind2[Frame_Kind2["INTERPRETED"] = 3] = "INTERPRETED";
  Frame_Kind2[Frame_Kind2["JIT"] = 4] = "JIT";
  Frame_Kind2[Frame_Kind2["GC"] = 5] = "GC";
  Frame_Kind2[Frame_Kind2["RUNTIME"] = 6] = "RUNTIME";
})(Frame_Kind || (Frame_Kind = {}));
var StackSample_CounterDescriptor_Scope;
(function(StackSample_CounterDescriptor_Scope2) {
  StackSample_CounterDescriptor_Scope2[StackSample_CounterDescriptor_Scope2["UNSPECIFIED"] = 0] = "UNSPECIFIED";
  StackSample_CounterDescriptor_Scope2[StackSample_CounterDescriptor_Scope2["GLOBAL"] = 1] = "GLOBAL";
  StackSample_CounterDescriptor_Scope2[StackSample_CounterDescriptor_Scope2["CPU"] = 2] = "CPU";
})(StackSample_CounterDescriptor_Scope || (StackSample_CounterDescriptor_Scope = {}));
var StackSample_Mode;
(function(StackSample_Mode2) {
  StackSample_Mode2[StackSample_Mode2["UNKNOWN"] = 0] = "UNKNOWN";
  StackSample_Mode2[StackSample_Mode2["USER"] = 1] = "USER";
  StackSample_Mode2[StackSample_Mode2["KERNEL"] = 2] = "KERNEL";
  StackSample_Mode2[StackSample_Mode2["HYPERVISOR"] = 3] = "HYPERVISOR";
  StackSample_Mode2[StackSample_Mode2["GUEST_USER"] = 4] = "GUEST_USER";
  StackSample_Mode2[StackSample_Mode2["GUEST_KERNEL"] = 5] = "GUEST_KERNEL";
})(StackSample_Mode || (StackSample_Mode = {}));
var StackSample_Unit;
(function(StackSample_Unit2) {
  StackSample_Unit2[StackSample_Unit2["UNSPECIFIED"] = 0] = "UNSPECIFIED";
  StackSample_Unit2[StackSample_Unit2["NANOSECONDS"] = 1] = "NANOSECONDS";
  StackSample_Unit2[StackSample_Unit2["CPU_CYCLES"] = 2] = "CPU_CYCLES";
  StackSample_Unit2[StackSample_Unit2["INSTRUCTIONS"] = 3] = "INSTRUCTIONS";
  StackSample_Unit2[StackSample_Unit2["BYTES"] = 4] = "BYTES";
  StackSample_Unit2[StackSample_Unit2["PAGE_FAULTS"] = 5] = "PAGE_FAULTS";
  StackSample_Unit2[StackSample_Unit2["CACHE_MISSES"] = 6] = "CACHE_MISSES";
  StackSample_Unit2[StackSample_Unit2["CACHE_REFERENCES"] = 7] = "CACHE_REFERENCES";
  StackSample_Unit2[StackSample_Unit2["BRANCH_MISSES"] = 8] = "BRANCH_MISSES";
  StackSample_Unit2[StackSample_Unit2["COUNT"] = 9] = "COUNT";
})(StackSample_Unit || (StackSample_Unit = {}));
var BuiltinClock;
(function(BuiltinClock2) {
  BuiltinClock2[BuiltinClock2["UNKNOWN"] = 0] = "UNKNOWN";
  BuiltinClock2[BuiltinClock2["REALTIME"] = 1] = "REALTIME";
  BuiltinClock2[BuiltinClock2["REALTIME_COARSE"] = 2] = "REALTIME_COARSE";
  BuiltinClock2[BuiltinClock2["MONOTONIC"] = 3] = "MONOTONIC";
  BuiltinClock2[BuiltinClock2["MONOTONIC_COARSE"] = 4] = "MONOTONIC_COARSE";
  BuiltinClock2[BuiltinClock2["MONOTONIC_RAW"] = 5] = "MONOTONIC_RAW";
  BuiltinClock2[BuiltinClock2["BOOTTIME"] = 6] = "BOOTTIME";
  BuiltinClock2[BuiltinClock2["TSC"] = 9] = "TSC";
  BuiltinClock2[BuiltinClock2["PERF"] = 10] = "PERF";
  BuiltinClock2[BuiltinClock2["TRACE_FILE"] = 11] = "TRACE_FILE";
  BuiltinClock2[BuiltinClock2["MAX_ID"] = 63] = "MAX_ID";
})(BuiltinClock || (BuiltinClock = {}));

// ../core/protocol/dist/gen/profiling_pb.js
var TargetMode;
(function(TargetMode2) {
  TargetMode2[TargetMode2["UNSPECIFIED"] = 0] = "UNSPECIFIED";
  TargetMode2[TargetMode2["EXISTING"] = 1] = "EXISTING";
  TargetMode2[TargetMode2["FOLLOW"] = 3] = "FOLLOW";
  TargetMode2[TargetMode2["NEW"] = 2] = "NEW";
})(TargetMode || (TargetMode = {}));

// ../core/protocol/dist/gen/game_pb.js
var ReportGameStateRequest_State;
(function(ReportGameStateRequest_State2) {
  ReportGameStateRequest_State2[ReportGameStateRequest_State2["UNSPECIFIED"] = 0] = "UNSPECIFIED";
  ReportGameStateRequest_State2[ReportGameStateRequest_State2["GAME_STARTED"] = 1] = "GAME_STARTED";
  ReportGameStateRequest_State2[ReportGameStateRequest_State2["FIRST_PAINT"] = 2] = "FIRST_PAINT";
  ReportGameStateRequest_State2[ReportGameStateRequest_State2["INTERACTIVE"] = 3] = "INTERACTIVE";
})(ReportGameStateRequest_State || (ReportGameStateRequest_State = {}));

// ../core/protocol/dist/profiling.js
var EventCategory = {
  gameLog: "game.log",
  gameStartup: "game.startup",
  performanceDiagnosis: "performance.diagnosis",
  gameStage: "game.stage",
  gameTask: "game.task",
  gameEvent: "game.event",
  gameCounter: "gm.counter",
  devToolCpu: "devtool.cpu",
  devToolHeapSnapshot: "devtool.heap_snapshot",
  diagnosisPrefix: "diagnosis."
};

// ../core/protocol/dist/gen/client_wire_pb.js
var ClientPlatform;
(function(ClientPlatform2) {
  ClientPlatform2[ClientPlatform2["UNSPECIFIED"] = 0] = "UNSPECIFIED";
  ClientPlatform2[ClientPlatform2["WEB"] = 1] = "WEB";
  ClientPlatform2[ClientPlatform2["TT"] = 2] = "TT";
  ClientPlatform2[ClientPlatform2["IOS"] = 3] = "IOS";
  ClientPlatform2[ClientPlatform2["ANDROID"] = 4] = "ANDROID";
  ClientPlatform2[ClientPlatform2["OTHER"] = 5] = "OTHER";
})(ClientPlatform || (ClientPlatform = {}));

// src/frontend/round.ts
var roundHtml = '<div class="round-body"><section class="static-content" id="diagnosis-section"><h3 class="chapter-title">\u8BCA\u65AD <span id="diagnosis-count" class="diagnosis-count"></span></h3><p id="diagnosis-breakdown" class="muted"></p><div class="environment" id="environment"></div><div class="subhead"><span class="muted">\u70B9\u51FB\u533A\u95F4\u67E5\u770B\u6307\u6807\u4E0E\u4E1A\u52A1\u73B0\u573A</span></div><div id="diagnosis-chart" class="diagnosis-chart"></div><p class="muted" id="diagnosis-empty" hidden>\u672C\u6B21\u8BCA\u65AD\u6CA1\u6709\u89C4\u5219\u547D\u4E2D\u3002</p><div id="diagnosis-detail" class="detail" hidden><div class="detail-title"><strong id="detail-title"></strong><span id="detail-evidence" class="muted"></span></div><div id="detail-chart" class="detail-chart"></div></div></section><section id="analysis-report" class="incoming-changes" hidden></section></div>';
function renderRound(panel, r, options = {}) {
  panel.innerHTML = roundHtml.replace(/id="([^"]+)"/g, (_, id) => `id="${r.id}-${id}"`);
  const $ = (id) => panel.querySelector("#" + r.id + "-" + id);
  const expandDiagnosis = options.expandDiagnosis !== false;
  if (!expandDiagnosis) {
    $("diagnosis-detail").remove();
    panel.querySelector(".subhead").remove();
  }
  let diagChart, detailChart, selectedDiag, mounted = false, near = !options.lazy;
  const diagnosed = Array.isArray(r.diagnoses), diagnoses = r.diagnoses || [];
  $("diagnosis-count").textContent = diagnosed ? diagnoses.length ? diagnoses.length + " \u4E2A\u95EE\u9898\u533A\u95F4" : r.diagnosisWarnings.length ? "\u5DF2\u6267\u884C\u89C4\u5219\u672A\u53D1\u73B0\u95EE\u9898" : "\u672A\u53D1\u73B0\u8BCA\u65AD\u95EE\u9898" : "\u5C1A\u672A\u8BCA\u65AD";
  $("diagnosis-breakdown").textContent = Object.entries(KINDS).map(([key, k]) => {
    const n = diagnoses.filter((d) => d.kind === key).length;
    return n ? k.label + " " + n : "";
  }).filter(Boolean).join(" \xB7 ");
  $("diagnosis-breakdown").hidden = !diagnoses.length;
  if (r.diagnosisWarnings.length) {
    $("analysis-report").hidden = false;
    $("analysis-report").innerHTML = `<h3>\u8BCA\u65AD\u6570\u636E\u9650\u5236</h3><p>${r.diagnosisWarnings.map(esc).join("<br>")}</p>`;
  }
  const env = r.environment || {}, device = r.device || {};
  const fields = [
    ["\u53EF\u4EA4\u4E92\u8017\u65F6\uFF08TTI\uFF09", r.ttiMs === void 0 ? void 0 : `${r.ttiMs.toFixed(0)} ms`],
    ["Session", r.sessionId],
    ["\u65F6\u957F", `${r.duration.toFixed(2)} s`],
    [
      "\u8BBE\u5907",
      [device.manufacturer, device.model].filter(Boolean).join(" ") || (options.environmentContainer ? "\u672A\u8BB0\u5F55" : "")
    ],
    [
      "\u7CFB\u7EDF",
      [device.platform, device.osVersion].filter(Boolean).join(" ") || (options.environmentContainer ? "\u672A\u8BB0\u5F55" : "")
    ],
    ["\u5E94\u7528", env.app],
    [
      "\u91C7\u96C6\u65F6\u95F4",
      env.startedAt ? new Date(env.startedAt).toLocaleString("zh-CN", { hour12: false }) : null
    ]
  ];
  const environment = $("environment");
  if (options.environmentContainer) options.environmentContainer.append(environment);
  environment.innerHTML = fields.filter(([, v]) => v).map(([k, v]) => `<div><span>${esc(k)}</span><strong>${esc(v)}</strong></div>`).join("");
  function evidence(d) {
    const a = d.args;
    if (d.kind === "tti") return `\u9996\u6B21\u53EF\u4EA4\u4E92 ${Number(a.elapsedMs).toFixed(0)} ms`;
    return d.kind === "low_fps" ? `\u6700\u4F4E ${Number(a.min_fps).toFixed(1)} fps` : d.kind === "oom_risk" ? `\u5CF0\u503C ${Number(a.peak_memory_mib).toFixed(0)} MiB` : d.kind === "jank" ? `\u5CF0\u503C ${Number(a.max_jank_percent).toFixed(1)}%` : `\u5CF0\u503C ${Number(a.peak_frame_time_ms ?? a.peakFrameTimeMs).toFixed(1)} ms`;
  }
  function renderDiagnosis() {
    diagChart = initChart($("diagnosis-chart"));
    if (expandDiagnosis && !selectedDiag && diagnoses.length) selectedDiag = diagnoses[0];
    const kinds = Object.keys(KINDS), end = period(r, "all").end;
    const events = [
      ...diagnoses.map((d) => ({
        ...d,
        lane: kinds.indexOf(d.kind),
        color: KINDS[d.kind].color
      })),
      ...r.stages.map((s) => ({
        ...s,
        lane: kinds.length,
        color: "#739d86",
        isStage: true
      }))
    ];
    diagChart.setOption({
      animation: false,
      grid: { left: 72, right: 20, top: 12, bottom: 28 },
      tooltip: {
        formatter: (p) => {
          const d = events[p.dataIndex];
          return esc(d.name) + "<br>" + d.start.toFixed(2) + "\u2013" + d.end.toFixed(2) + " s" + (d.isStage ? "" : "<br>" + evidence(d));
        }
      },
      xAxis: {
        type: "value",
        min: 0,
        max: end,
        axisLabel: { formatter: (v) => Number(v.toFixed(1)) + "s", color: "#75887f" },
        splitLine: { lineStyle: { color: "#eef2ed" } }
      },
      yAxis: {
        type: "category",
        data: [...kinds.map((k) => KINDS[k].label), "Stage"],
        axisLine: { show: false },
        axisTick: { show: false }
      },
      series: [
        {
          type: "custom",
          renderItem: (params, api) => {
            const d = events[params.dataIndex], a = api.coord([api.value(1), api.value(0)]), b = api.coord([api.value(2), api.value(0)]);
            const shape = echarts.graphic.clipRectByRect(
              { x: a[0], y: a[1] - 8, width: Math.max(4, b[0] - a[0]), height: 16 },
              params.coordSys
            );
            if (!shape) return;
            return {
              type: "group",
              children: [
                {
                  type: "rect",
                  shape,
                  style: {
                    fill: d.color,
                    opacity: 0.85,
                    stroke: !d.isStage && d.id === selectedDiag?.id ? "#243e36" : "transparent",
                    lineWidth: 2
                  }
                },
                ...d.isStage && shape.width > 28 ? [
                  {
                    type: "text",
                    style: {
                      text: d.name,
                      x: shape.x + 3,
                      y: shape.y + 8,
                      verticalAlign: "middle",
                      fill: "#fff",
                      fontSize: 9,
                      width: shape.width - 6,
                      overflow: "truncate"
                    }
                  }
                ] : []
              ]
            };
          },
          encode: { x: [1, 2], y: 0 },
          data: events.map((d) => [d.lane, d.start, d.end])
        }
      ]
    });
    if (expandDiagnosis)
      diagChart.on("click", (p) => {
        const d = events[p.dataIndex];
        if (d.isStage) return;
        selectedDiag = diagnoses.find((x) => x.id === d.id);
        diagChart.dispose();
        renderDiagnosis();
        $("diagnosis-detail").scrollIntoView({ behavior: "smooth", block: "center" });
      });
    $("diagnosis-empty").hidden = !!diagnoses.length;
    if (!diagnosed) $("diagnosis-empty").textContent = "\u5C1A\u672A\u8BCA\u65AD";
    else if (r.diagnosisWarnings.length)
      $("diagnosis-empty").textContent = "\u5DF2\u6267\u884C\u7684\u89C4\u5219\u6CA1\u6709\u547D\u4E2D\uFF1B\u90E8\u5206\u8BCA\u65AD\u672A\u6267\u884C\uFF0C\u89C1\u8BCA\u65AD\u6570\u636E\u9650\u5236\u3002";
    if (selectedDiag) showDiagnosis(selectedDiag, false);
  }
  function showDiagnosis(d, scroll) {
    selectedDiag = d;
    const m = d.kind === "oom_risk" && !r.metrics.PSS ? "Physical Footprint" : KINDS[d.kind].metric;
    $("diagnosis-detail").hidden = false;
    $("detail-title").textContent = KINDS[d.kind].label + " \xB7 " + d.start.toFixed(2) + "\u2013" + d.end.toFixed(2) + " s";
    $("detail-evidence").textContent = evidence(d);
    $("detail-chart").hidden = !m;
    if (!m) {
      if (scroll) $("diagnosis-detail").scrollIntoView({ block: "nearest" });
      return;
    }
    const fullEnd = period(r, "all").end, span = Math.max(16, d.end - d.start + 8), center = (d.start + d.end) / 2, lo = Math.max(0, Math.min(center - span / 2, fullEnd - span)), hi = Math.min(fullEnd, lo + span);
    const matching = r.stages.filter((s) => s.start < d.end && s.end > d.start);
    $("detail-evidence").textContent = evidence(d) + " \xB7 " + (matching.map((s) => s.name).join(" / ") || "\u672A\u6807\u8BB0\u9636\u6BB5");
    const events = (r.business || []).filter(
      (e) => [EventCategory.gameStage, EventCategory.gameTask, EventCategory.gameEvent].includes(e.category) && e.start < hi && (e.duration < 0 || e.start + e.duration > lo || e.duration === 0 && e.start >= lo)
    );
    const taskEnds = [];
    const items = events.map((e) => {
      let lane = "Stage";
      if (e.category === EventCategory.gameTask) {
        let i = taskEnds.findIndex((end) => end <= e.start);
        if (i < 0) i = taskEnds.length;
        taskEnds[i] = e.duration < 0 ? hi : e.start + e.duration;
        lane = "Task " + (i + 1);
      } else if (e.category === EventCategory.gameEvent) lane = "Event";
      return { ...e, lane, end: e.duration < 0 ? hi : e.start + e.duration };
    });
    const lanes = [...new Set(items.map((e) => e.lane))];
    const h = Math.max(34, lanes.length * 24);
    $("detail-chart").style.height = 260 + h + "px";
    detailChart ??= initChart($("detail-chart"));
    detailChart.resize();
    const o = baseOption(METRICS[m].unit);
    o.grid = [
      { left: 72, right: 24, top: 20, height: 150 },
      { left: 72, right: 24, top: 205, height: h }
    ];
    o.xAxis = [
      { ...o.xAxis, min: lo, max: hi, gridIndex: 0 },
      { ...o.xAxis, min: lo, max: hi, gridIndex: 1 }
    ];
    o.yAxis = [
      { ...o.yAxis, gridIndex: 0 },
      {
        type: "category",
        gridIndex: 1,
        data: lanes,
        axisTick: { show: false },
        axisLine: { show: false },
        axisLabel: { fontSize: 10 }
      }
    ];
    o.dataZoom = o.dataZoom.map((z) => ({
      ...z,
      xAxisIndex: [0, 1],
      filterMode: "weakFilter"
    }));
    const metricPoints = (r.metrics[m] || []).filter((x) => x[0] >= lo && x[0] <= hi).map((x) => [x[0], x[1] / (METRICS[m].scale || 1)]);
    o.tooltip = {
      trigger: "axis",
      axisPointer: { type: "line", axis: "x", snap: false },
      formatter: (ps) => hoverRows(
        [
          {
            name: METRICS[m].label,
            data: metricPoints,
            color: KINDS[d.kind].color,
            tolerance: tolerance(metricPoints)
          }
        ],
        Number(ps.find((p) => p.seriesIndex === 0)?.axisValue ?? ps[0]?.axisValue ?? 0),
        METRICS[m].unit
      )
    };
    o.series = [
      {
        type: "line",
        showSymbol: true,
        symbolSize: 4,
        data: metricPoints,
        lineStyle: { color: KINDS[d.kind].color, width: 2 },
        markArea: {
          silent: true,
          itemStyle: { color: KINDS[d.kind].color + "20" },
          data: [[{ xAxis: d.start }, { xAxis: d.end }]]
        }
      },
      {
        type: "custom",
        tooltip: {
          trigger: "item",
          formatter: (p) => esc(items[p.dataIndex].name) + "<br>" + items[p.dataIndex].start.toFixed(2) + "\u2013" + items[p.dataIndex].end.toFixed(2) + " s" + (items[p.dataIndex].data ? "<br>" + esc(items[p.dataIndex].data) : "")
        },
        xAxisIndex: 1,
        yAxisIndex: 1,
        encode: { x: [1, 2], y: 0 },
        data: items.map((e) => [lanes.indexOf(e.lane), e.start, e.end]),
        renderItem: (params, api) => {
          const item = items[params.dataIndex], a = api.coord([api.value(1), api.value(0)]), b = api.coord([api.value(2), api.value(0)]);
          const shape = echarts.graphic.clipRectByRect(
            { x: a[0], y: a[1] - 9, width: Math.max(4, b[0] - a[0]), height: 18 },
            params.coordSys
          );
          if (!shape) return;
          return {
            type: "group",
            children: [
              {
                type: "rect",
                shape,
                style: {
                  fill: item.category === EventCategory.gameStage ? "#6f9e86" : item.category === EventCategory.gameTask ? "#779bb5" : "#bd966a"
                }
              },
              ...shape.width > 45 ? [
                {
                  type: "text",
                  style: {
                    text: item.name,
                    x: shape.x + 5,
                    y: shape.y + 9,
                    verticalAlign: "middle",
                    fill: "#fff",
                    fontSize: 10,
                    width: shape.width - 10,
                    overflow: "truncate"
                  }
                }
              ] : []
            ]
          };
        }
      }
    ];
    detailChart.setOption(o, true);
    if (scroll) $("diagnosis-detail").scrollIntoView({ behavior: "smooth", block: "center" });
  }
  function update() {
    if ((options.isOpen?.() ?? true) && near) {
      if (!mounted) {
        mounted = true;
        renderDiagnosis();
      }
    } else if (!(options.isOpen?.() ?? true) && mounted) {
      diagChart?.dispose();
      detailChart?.dispose();
      diagChart = detailChart = void 0;
      mounted = false;
    }
  }
  const observer = new IntersectionObserver(
    (entries) => {
      near = entries[0].isIntersecting;
      update();
    },
    { rootMargin: "150px" }
  );
  if (options.lazy) observer.observe(panel.querySelector(".static-content"));
  update();
  panel.addEventListener("toggle", update);
  return {
    resize() {
      if (mounted) {
        diagChart?.resize();
        detailChart?.resize();
      }
    },
    panel,
    dispose() {
      observer.disconnect();
      panel.removeEventListener("toggle", update);
      diagChart?.dispose();
      detailChart?.dispose();
    }
  };
}

// src/frontend/assessment.ts
function renderAssessment(host, report, runs) {
  const comparison = "comparison" in report ? report.comparison : void 0;
  host.innerHTML = `<header class="workspace-heading"><h1>${esc(report.title)}</h1><div data-environment></div></header>
    <section class="section card assessment-content" data-content hidden></section>
    <section class="section" data-rounds></section>
    <div data-metrics-sections></div>`;
  const get = (selector) => host.querySelector(selector);
  renderContent(get("[data-content]"), runs[0]);
  const rounds = get("[data-rounds]");
  if (comparison) {
    get("[data-metrics-sections]").after(rounds);
    rounds.innerHTML = "<h2>\u5404\u8F6E\u5B8C\u6574\u8BCA\u65AD</h2>";
  }
  const controllers = [];
  const uniqueRuns = [...new Map(runs.map((run) => [run.sessionId, run])).values()];
  for (const run of uniqueRuns) {
    const panel = document.createElement(comparison ? "details" : "div");
    panel.className = "card round-panel";
    panel.innerHTML = (comparison ? `<summary><strong>Session ${esc(run.sessionId)}</strong><span>${run.duration.toFixed(2)} s</span></summary>` : "") + "<div data-round></div>";
    rounds.append(panel);
    controllers.push(
      renderRound(
        panel.querySelector("[data-round]"),
        { ...run, range: void 0 },
        {
          expandDiagnosis: false,
          ...comparison ? { lazy: true, isOpen: () => panel.open } : { environmentContainer: get("[data-environment]") }
        }
      )
    );
    panel.addEventListener(
      "toggle",
      () => panel.querySelector("[data-round]").dispatchEvent(new Event("toggle"))
    );
  }
  const charts = [];
  let offset = 0;
  const groups = comparison ?? [void 0];
  groups.forEach((group, index) => {
    const count = group ? 1 + group.targets.length : 1;
    const selected = runs.slice(offset, offset + count);
    offset += count;
    const section = document.createElement("section");
    section.className = "section";
    const title = group?.title ?? (group ? `\u6027\u80FD\u5BF9\u6BD4 ${index + 1}` : "\u6027\u80FD\u4F53\u9A8C\u6982\u89C8");
    section.innerHTML = `<h2>${esc(title)}</h2><div class="card" data-metrics>${group ? `<div class="controls"><div class="control-row">${selected.map((run, i) => {
      const p = period(run, "all"), d = run.device;
      const device = [d?.manufacturer, d?.model, d?.platform, d?.osVersion].filter(Boolean).join(" ");
      return `<span class="tag">${i === 0 ? "\u57FA\u51C6 \xB7 " : ""}${esc(run.label)}${device ? " \xB7 " + esc(device) : ""} \xB7 ${p.start.toFixed(2)}\u2013${p.end.toFixed(2)} s\uFF08${(p.end - p.start).toFixed(2)} s\uFF09</span>`;
    }).join("")}</div><p class="muted">\u5404\u533A\u95F4\u8D77\u70B9\u5BF9\u9F50\uFF0C\u6A2A\u8F74\u4E3A\u7ECF\u8FC7\u79D2\u6570</p></div>` : ""}<div class="summary" data-summary></div><div data-charts></div></div>`;
    get("[data-metrics-sections]").append(section);
    const available = Object.keys(METRICS).filter(
      (m) => m !== "Max Frame Time" && m !== "Diagnosis Count" && selected.some((run) => run.metrics[m]?.length)
    );
    charts.push(
      renderMetrics(
        section.querySelector("[data-metrics]"),
        selected,
        selected,
        new Set(group?.metrics ?? available),
        group ? selected[0] : void 0,
        "all",
        `assessment-${index}`
      )
    );
  });
  window.addEventListener("resize", () => {
    charts.forEach((chart) => chart.resize());
    controllers.forEach((controller) => controller.resize());
  });
}

// src/frontend/data.ts
function seconds(value) {
  const match = /^(\d+(?:\.\d+)?)(s|ms|us|ns)$/.exec(value);
  return Number(match[1]) * { s: 1, ms: 1e-3, us: 1e-6, ns: 1e-9 }[match[2]];
}
async function loadRuns(path = location.pathname) {
  const response = await fetch(path.replace(/\/$/, "") + "/data.json");
  if (!response.ok) throw new Error(`\u65E0\u6CD5\u8BFB\u53D6\u5F52\u6863\uFF1AHTTP ${response.status}`);
  const data = await response.json();
  const assetUrl = (path2) => {
    const root = new URL(data.root, location.origin), url = new URL(path2, root);
    if (url.origin !== root.origin || !url.pathname.startsWith(root.pathname))
      throw new Error("\u5F52\u6863\u8DEF\u5F84\u5FC5\u987B\u4F4D\u4E8E\u5DE5\u4F5C\u7A7A\u95F4\u5185");
    return url.href;
  };
  const RUNS = data.records.map(
    ({ entry: e, source, assessment, overview, timeline }, index) => {
      const d = timeline, record = overview.session;
      const metrics = {};
      for (const p of d.metrics)
        (metrics[p.name === "Frame Time" ? "Max Frame Time" : p.name] ??= []).push([p.t, p.value]);
      Object.values(metrics).forEach((points) => points.sort((a, b) => a[0] - b[0]));
      const summary = assessment.summaries?.find(
        (item) => item.source.sid === source.sid && item.source.range?.from === source.range?.from && item.source.range?.to === source.range?.to
      )?.processes;
      return {
        id: `run-${index}-${e.sessionId}`,
        sessionId: e.sessionId,
        ttiMs: overview.metrics?.ttiMs,
        label: source.label ?? e.sessionId,
        title: "",
        assessment,
        traceUrl: assetUrl(e.directory + "/session.pftrace"),
        metrics,
        metricSummary: summary ? {
          FPS: summary.length === 1 ? summary[0].fpsMean : void 0,
          "Jank Rate": summary.length === 1 ? summary[0].jankMeanPercent : void 0
        } : void 0,
        stages: d.stages.map((s) => ({ ...s, end: s.end < s.start ? record.durationSeconds : s.end })).sort((a, b) => a.start - b.start),
        diagnoses: d.diagnosed ? d.diagnoses.sort((a, b) => a.start - b.start) : void 0,
        cpuSamples: d.cpuSamples,
        device: record.device,
        environment: { startedAt: record.startedAtUnixMs, app: record.app },
        duration: record.durationSeconds,
        range: source.range ? { start: seconds(source.range.from), end: seconds(source.range.to) } : void 0,
        diagnosisWarnings: overview.data?.warnings ?? [],
        business: d.business.sort((a, b) => a.start - b.start),
        assetUrl
      };
    }
  );
  return { archive: data.archive, report: data.report, RUNS };
}
async function ready() {
  await document.fonts.ready;
  await Promise.all(Array.from(document.images).map((image) => image.decode()));
  await new Promise(
    (resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
  );
  document.documentElement.dataset.reportReady = "true";
}
function failed(error) {
  const status = document.getElementById("load-status") ?? document.querySelector("main");
  status.textContent = "\u52A0\u8F7D\u5931\u8D25\uFF1A" + error.message;
  document.documentElement.dataset.reportError = error.message;
  console.error(error);
}

// src/frontend/workspace.ts
async function main() {
  const { archive } = await loadRuns();
  const root = new URL(location.pathname.replace(/\/?$/, "/"), location.origin);
  renderNavigation(
    document.getElementById("workspace-navigation"),
    archive.analyses ?? [],
    archive.readinessReports ?? []
  );
  const readinessName = new URLSearchParams(location.search).get("readiness");
  if (readinessName) {
    if (!archive.readinessReports?.some((item) => item.name === readinessName))
      throw new Error(`\u6CA1\u6709\u51C6\u51FA\u62A5\u544A ${readinessName}`);
    const base = new URL(`reports/readiness/${encodeURIComponent(readinessName)}/`, root);
    const response = await fetch(new URL("data.json", base));
    if (!response.ok) throw new Error(`\u65E0\u6CD5\u8BFB\u53D6\u62A5\u544A\uFF1AHTTP ${response.status}`);
    const report = await response.json();
    renderReadiness(document.querySelector("main"), report, base.href);
    document.title = report.title;
    await ready();
    return;
  }
  const name = new URLSearchParams(location.search).get("analysis");
  if (name) {
    const selected = archive.analyses?.find((a) => a.name === name);
    if (!selected) throw new Error(`\u6CA1\u6709\u5206\u6790\u62A5\u544A ${name}`);
    const base = new URL(`reports/analyses/${encodeURIComponent(name)}/`, root);
    const response = await fetch(new URL("data.json", base));
    if (!response.ok) throw new Error(`\u65E0\u6CD5\u8BFB\u53D6\u62A5\u544A\uFF1AHTTP ${response.status}`);
    const report = await response.json();
    const main3 = document.querySelector("main");
    main3.replaceChildren();
    const host = document.createElement("div");
    main3.append(host);
    renderAnalysis(host, report, base.href);
    document.title = report.title;
    await ready();
    if (location.hash)
      document.getElementById(decodeURIComponent(location.hash.slice(1)))?.scrollIntoView();
    return;
  }
  if (new URLSearchParams(location.search).get("section") === "archive") {
    document.title = "\u6570\u636E\u5F52\u6863";
    document.querySelector("main").innerHTML = `<header class="workspace-heading"><h1>\u6570\u636E\u5F52\u6863</h1></header><section class="card" style="padding:24px"><div class="source-list">${archive.entries.map((entry) => `<details><summary>${esc(entry.sessionId)}</summary><p><a href="${esc(new URL(entry.directory + "/session.pftrace", root).href)}" download>\u4E0B\u8F7D Perfetto</a></p></details>`).join("") || '<p class="muted">\u6682\u65E0\u5F52\u6863\u6570\u636E</p>'}</div></section>`;
    await ready();
    return;
  }
  const main2 = document.querySelector("main");
  const assessment = new URLSearchParams(location.search).get("assessment");
  if (assessment) {
    const { report, RUNS } = await loadRuns(
      new URL(`reports/assessments/${encodeURIComponent(assessment)}`, root).pathname
    );
    if (!report) throw new Error("\u8BC4\u4F30\u62A5\u544A\u4E0D\u5B58\u5728");
    document.title = report.title;
    renderAssessment(main2, report, RUNS);
  } else {
    document.title = "\u6027\u80FD\u8BC4\u4F30";
    main2.innerHTML = `<header class="workspace-heading"><h1>\u6027\u80FD\u8BC4\u4F30</h1></header><section class="section">${(archive.assessments ?? []).map((report) => `<a class="card assessment-report-link" href="?assessment=${encodeURIComponent(report.name)}"><h2>${esc(report.title)}</h2><p class="muted">${report.sessionIds.map((sid) => `Session ${esc(sid)}`).join(" \xB7 ")}</p></a>`).join("") || '<p class="muted">\u6682\u65E0\u8BC4\u4F30\u62A5\u544A</p>'}</section>`;
  }
  await ready();
}
void main().catch(failed);
