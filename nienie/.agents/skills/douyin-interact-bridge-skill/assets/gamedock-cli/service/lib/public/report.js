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

// src/frontend/content.ts
function renderContent(container, run) {
  container.hidden = !run.assessment.html;
  container.innerHTML = run.assessment.html;
  for (const image of Array.from(container.querySelectorAll("img[src]"))) {
    const source = image.getAttribute("src");
    if (!/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(source)) image.src = run.assetUrl(source);
  }
}

// src/frontend/types.ts
var echarts = window.echarts;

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

// src/frontend/report.ts
async function main() {
  const { RUNS, report } = await loadRuns();
  if (!report || !RUNS.length) throw new Error("\u8BC4\u4F30\u62A5\u544A\u4E0D\u5B58\u5728");
  document.title = report.title;
  renderAssessment(document.querySelector("main"), report, RUNS);
  await ready();
}
void main().catch(failed);
