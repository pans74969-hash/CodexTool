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

// src/frontend/charts.ts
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
var esc = (s) => String(s ?? "").replace(
  /[&<>"']/g,
  (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]
);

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

// src/frontend/data.ts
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

// src/frontend/analysis-page.ts
async function main() {
  const base = new URL(location.pathname.replace(/\/?$/, "/"), location.origin);
  const response = await fetch(new URL("data.json", base));
  if (!response.ok) throw new Error(`\u65E0\u6CD5\u8BFB\u53D6\u62A5\u544A\uFF1AHTTP ${response.status}`);
  const report = await response.json();
  document.title = report.title;
  renderAnalysis(document.getElementById("analysis"), report, base.href);
  document.getElementById("load-status").hidden = true;
  await ready();
  if (location.hash)
    document.getElementById(decodeURIComponent(location.hash.slice(1)))?.scrollIntoView();
}
void main().catch(failed);
