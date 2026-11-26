(() => {
  const panel = document.querySelector('[data-market-endpoint]');
  if (!panel) return;

  const svg = panel.querySelector('.market-chart-svg');
  const status = panel.querySelector('[data-market-status]');
  const tooltip = panel.querySelector('[data-market-tooltip]');
  const nf = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });
  const compact = new Intl.NumberFormat('en-IN', { notation: 'compact', maximumFractionDigits: 1 });
  const categoryColors = ['#315efb', '#37a8bf', '#8b72dc', '#f0ae43', '#29a77a', '#e06e7a'];
  const plot = { left: 66, right: 982, top: 20, bottom: 228, volumeTop: 244, volumeBottom: 286 };
  const selectors = {
    area: '[data-chart-area]',
    line: '[data-chart-line]',
    tracer: '[data-chart-tracer]',
    bars: '[data-volume-bars]',
    yLabels: '[data-y-labels]',
    xLabels: '[data-x-labels]',
    crosshair: '[data-crosshair]',
    point: '[data-current-point]',
    ripple: '[data-current-ripple]',
  };
  let range = '1h';
  let timeoutId;
  let loading = false;
  let refreshRequested = false;
  let previousPoints = [];
  let currentSeries = null;

  function setStatus(message, isError = false) {
    status.textContent = message;
    status.classList.toggle('error', isError);
  }

  function drawPath(points) {
    if (!points.length) return '';
    if (points.length === 1) {
      return `M ${points[0].x - 1} ${points[0].y} L ${points[0].x} ${points[0].y}`;
    }

    let path = `M ${points[0].x} ${points[0].y}`;
    for (let index = 0; index < points.length - 1; index += 1) {
      const before = points[Math.max(0, index - 1)];
      const start = points[index];
      const end = points[index + 1];
      const after = points[Math.min(points.length - 1, index + 2)];
      const c1x = start.x + (end.x - before.x) / 6;
      const c1y = start.y + (end.y - before.y) / 6;
      const c2x = end.x - (after.x - start.x) / 6;
      const c2y = end.y - (after.y - start.y) / 6;
      path += ` C ${c1x} ${c1y}, ${c2x} ${c2y}, ${end.x} ${end.y}`;
    }
    return path;
  }

  function updatePaths(points) {
    const linePath = drawPath(points);
    const first = points[0];
    const last = points[points.length - 1];
    svg.querySelector(selectors.line).setAttribute('d', linePath);
    svg.querySelector(selectors.tracer).setAttribute('d', linePath);
    svg.querySelector(selectors.area).setAttribute(
      'd',
      `${linePath} L ${last.x} ${plot.bottom} L ${first.x} ${plot.bottom} Z`
    );
    svg.querySelector(selectors.point).setAttribute('cx', last.x);
    svg.querySelector(selectors.point).setAttribute('cy', last.y);
    svg.querySelector(selectors.ripple).setAttribute('cx', last.x);
    svg.querySelector(selectors.ripple).setAttribute('cy', last.y);
    const crosshair = svg.querySelector(selectors.crosshair);
    crosshair.setAttribute('x1', last.x);
    crosshair.setAttribute('x2', last.x);
    crosshair.setAttribute('y1', plot.top);
    crosshair.setAttribute('y2', plot.volumeBottom);
  }

  function drawYLabels(min, max) {
    const group = svg.querySelector(selectors.yLabels);
    group.replaceChildren();
    for (let index = 0; index < 5; index += 1) {
      const value = max - ((max - min) * index) / 4;
      const label = document.createElementNS('http://www.w3.org/2000/svg', 'text');
      label.setAttribute('x', '0');
      label.setAttribute('y', String(plot.top + ((plot.bottom - plot.top) * index) / 4 + 4));
      label.textContent = compact.format(value);
      group.append(label);
    }
  }

  function drawXLabels(labels, points) {
    const group = svg.querySelector(selectors.xLabels);
    group.replaceChildren();
    const count = Math.min(5, labels.length);
    for (let index = 0; index < count; index += 1) {
      const dataIndex = count === 1
        ? labels.length - 1
        : Math.round((labels.length - 1) * index / (count - 1));
      const label = document.createElementNS('http://www.w3.org/2000/svg', 'text');
      label.setAttribute('x', String(points[dataIndex].x));
      label.setAttribute('y', '320');
      label.textContent = labels[dataIndex];
      group.append(label);
    }
  }

  function drawVolumeBars(depletion, restock, points) {
    const group = svg.querySelector(selectors.bars);
    group.replaceChildren();
    const maxValue = Math.max(1, ...depletion, ...restock);
    const slot = (plot.right - plot.left) / Math.max(1, points.length);
    const width = Math.max(1, Math.min(5, slot * 0.3));
    points.forEach((point, index) => {
      [
        { value: depletion[index] || 0, className: 'depletion-bar', offset: -width / 2 },
        { value: restock[index] || 0, className: 'restock-bar', offset: width / 2 },
      ].forEach((item) => {
        if (item.value <= 0) return;
        const height = Math.max(1, (item.value / maxValue) * (plot.volumeBottom - plot.volumeTop));
        const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
        rect.setAttribute('class', item.className);
        rect.setAttribute('x', String(point.x + item.offset));
        rect.setAttribute('y', String(plot.volumeBottom - height));
        rect.setAttribute('width', String(width));
        rect.setAttribute('height', String(height));
        rect.setAttribute('rx', '1');
        group.append(rect);
      });
    });
  }

  function interpolateTo(targetPoints) {
    const startPoints = targetPoints.map((point, index) => {
      if (!previousPoints.length) return { x: point.x, y: plot.bottom };
      const oldIndex = Math.round(index * (previousPoints.length - 1) / Math.max(1, targetPoints.length - 1));
      return { x: point.x, y: previousPoints[oldIndex].y };
    });

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      updatePaths(targetPoints);
      previousPoints = targetPoints;
      return;
    }

    const start = performance.now();
    const duration = 950;
    function frame(now) {
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - (1 - progress) ** 3;
      const points = targetPoints.map((point, index) => ({
        x: point.x,
        y: startPoints[index].y + (point.y - startPoints[index].y) * eased,
      }));
      updatePaths(points);
      if (progress < 1) {
        requestAnimationFrame(frame);
      } else {
        previousPoints = targetPoints;
      }
    }
    requestAnimationFrame(frame);
  }

  function renderChart(data) {
    const values = data.stock.map(Number);
    if (!values.length) return;
    const rawMin = Math.min(...values);
    const rawMax = Math.max(...values);
    const padding = Math.max((rawMax - rawMin) * 0.18, Math.abs(rawMax) * 0.002, 2);
    const min = rawMin - padding;
    const max = rawMax + padding;
    const points = values.map((value, index) => ({
      x: values.length === 1
        ? plot.right
        : plot.left + ((plot.right - plot.left) * index) / (values.length - 1),
      y: plot.bottom - ((value - min) / (max - min)) * (plot.bottom - plot.top),
    }));

    drawYLabels(min, max);
    drawXLabels(data.labels, points);
    drawVolumeBars(data.depletion, data.restock, points);
    interpolateTo(points);
    currentSeries = { ...data, points };
  }

  function animateNumber(element, value) {
    const startValue = Number(element.textContent.replace(/[^\d.-]/g, '')) || 0;
    const targetValue = Number(value) || 0;
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const duration = reduceMotion ? 0 : 650;
    const start = performance.now();
    function frame(now) {
      const progress = duration ? Math.min(1, (now - start) / duration) : 1;
      const eased = 1 - (1 - progress) ** 3;
      const shown = Math.round(startValue + (targetValue - startValue) * eased);
      element.textContent = nf.format(shown);
      if (progress < 1) requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }

  function updateKpis(current) {
    Object.entries({
      stock: current.stock,
      value: current.value,
      low: current.low,
      empty: current.empty,
      products: current.products,
      racks: current.racks,
    }).forEach(([key, value]) => {
      const element = document.querySelector(`[data-live-kpi="${key}"]`);
      if (element) animateNumber(element, value);
    });
    Object.entries(current.by_status || {}).forEach(([name, value]) => {
      const element = document.querySelector(`[data-health-status="${CSS.escape(name)}"]`);
      if (element) animateNumber(element, value);
    });
  }

  function updateRackHealth(current) {
    const counts = current.by_status || {};
    const total = Object.values(counts).reduce((sum, count) => sum + Number(count), 0);
    const healthy = Number(counts.Normal || 0);
    const percent = total ? Math.round((healthy / total) * 100) : 0;
    const ring = document.querySelector('[data-health-ring]');

    if (ring) {
      ring.style.setProperty('--health-score', `${percent}%`);
      ring.setAttribute('aria-label', `${percent} percent of racks are healthy`);
    }

    const percentLabel = document.querySelector('[data-health-percent]');
    if (percentLabel) percentLabel.textContent = `${percent}%`;
    const healthyLabel = document.querySelector('[data-health-normal]');
    if (healthyLabel) animateNumber(healthyLabel, healthy);
    const totalLabel = document.querySelector('[data-health-total]');
    if (totalLabel) animateNumber(totalLabel, total);

    document.querySelectorAll('[data-health-bar]').forEach((bar) => {
      const count = Number(counts[bar.dataset.healthBar] || 0);
      bar.style.width = `${total ? (count / total) * 100 : 0}%`;
    });
    document.querySelectorAll('[data-health-share]').forEach((label) => {
      const count = Number(counts[label.dataset.healthShare] || 0);
      label.textContent = `${total ? Math.round((count / total) * 100) : 0}% of racks`;
    });
    document.querySelectorAll('[data-health-segment]').forEach((segment) => {
      const count = Number(counts[segment.dataset.healthSegment] || 0);
      segment.style.width = `${total ? (count / total) * 100 : 0}%`;
    });
  }

  function updateDistribution(categories, stock) {
    const total = categories.reduce((sum, item) => sum + Number(item.quantity), 0);
    const donut = panel.closest('.dashboard-grid').querySelector('[data-live-donut]');
    const stockLabel = panel.closest('.dashboard-grid').querySelector('[data-distribution-stock]');
    if (stockLabel) animateNumber(stockLabel, stock);

    let offset = 0;
    const segments = categories.map((item, index) => {
      const percent = total ? (Number(item.quantity) / total) * 100 : 0;
      const end = offset + percent;
      const segment = `${categoryColors[index % categoryColors.length]} ${offset}% ${end}%`;
      offset = end;
      const label = document.querySelector(`[data-category-name="${CSS.escape(item.name)}"]`);
      if (label) label.textContent = `${Math.round(percent)}%`;
      return segment;
    });
    donut.style.background = total
      ? `conic-gradient(${segments.join(',')})`
      : 'conic-gradient(#e9eef5 0 100%)';
  }

  function updateSummary(data) {
    const stock = Number(data.current.stock);
    const value = Number(data.current.value);
    animateNumber(panel.querySelector('[data-market-stock]'), stock);
    animateNumber(panel.querySelector('[data-market-value]'), value, true);
    const series = data.stock.map(Number);
    const first = series[0] || 0;
    const difference = stock - first;
    const percent = first ? (difference / first) * 100 : 0;
    const delta = panel.querySelector('[data-market-change]');
    delta.textContent = `${difference >= 0 ? '+' : ''}${nf.format(difference)} units · ${percent >= 0 ? '+' : ''}${percent.toFixed(2)}%`;
    delta.classList.toggle('positive', difference > 0);
    delta.classList.toggle('negative', difference < 0);
  }

  async function fetchChart() {
    const url = new URL(panel.dataset.marketEndpoint, window.location.origin);
    url.searchParams.set('range', range);
    const response = await fetch(url, { headers: { Accept: 'application/json' }, cache: 'no-store' });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || `Chart request failed (${response.status}).`);
    return data;
  }

  async function refresh() {
    if (loading) {
      refreshRequested = true;
      return;
    }
    loading = true;
    clearTimeout(timeoutId);
    panel.classList.add('is-updating');
    setStatus('Updating simulated feed…');
    try {
      const data = await fetchChart();
      renderChart(data);
      updateSummary(data);
      updateKpis(data.current);
      updateRackHealth(data.current);
      updateDistribution(data.current.categories, data.current.stock);
      const updateTime = new Date(data.updated_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      setStatus(`Updated ${updateTime} · refreshes every minute`);
    } catch (error) {
      setStatus(`Update failed: ${error.message}`, true);
      console.error('Dashboard market chart update failed.', error);
    } finally {
      loading = false;
      panel.classList.remove('is-updating');
      if (refreshRequested) {
        refreshRequested = false;
        refresh();
      } else {
        timeoutId = setTimeout(refresh, 60000);
      }
    }
  }

  panel.querySelectorAll('[data-market-range]').forEach((button) => {
    button.addEventListener('click', () => {
      range = button.dataset.marketRange;
      panel.querySelectorAll('[data-market-range]').forEach((item) => {
        const selected = item === button;
        item.classList.toggle('active', selected);
        item.setAttribute('aria-pressed', String(selected));
      });
      refresh();
    });
  });

  const refreshButton = document.querySelector('.heading-actions .primary');
  if (refreshButton && panel.dataset.readAll) {
    refreshButton.addEventListener('click', async (event) => {
      event.preventDefault();
      setStatus('Reading all sensors…');
      try {
        const response = await fetch(panel.dataset.readAll, { headers: { Accept: 'application/json' } });
        const result = await response.json();
        if (!response.ok || !result.ok) throw new Error(result.message || `Sensor read failed (${response.status}).`);
        await refresh();
      } catch (error) {
        setStatus(`Sensor read failed: ${error.message}`, true);
        console.error('Dashboard sensor refresh failed.', error);
      }
    });
  }

  svg.addEventListener('pointermove', (event) => {
    if (!currentSeries || !currentSeries.points.length) return;
    const bounds = svg.getBoundingClientRect();
    const shell = panel.querySelector('.market-chart-shell').getBoundingClientRect();
    const svgX = ((event.clientX - bounds.left) / bounds.width) * 1000;
    const index = currentSeries.points.reduce((closest, point, candidate) =>
      Math.abs(point.x - svgX) < Math.abs(currentSeries.points[closest].x - svgX) ? candidate : closest, 0);
    const point = currentSeries.points[index];
    const crosshair = svg.querySelector(selectors.crosshair);
    crosshair.setAttribute('x1', point.x);
    crosshair.setAttribute('x2', point.x);
    crosshair.setAttribute('y1', plot.top);
    crosshair.setAttribute('y2', plot.volumeBottom);
    crosshair.style.opacity = '1';
    tooltip.replaceChildren();
    const value = document.createElement('strong');
    value.textContent = `${nf.format(currentSeries.stock[index])} units`;
    const label = document.createElement('span');
    label.textContent = `${currentSeries.labels[index]} · ₹${nf.format(currentSeries.value[index])}`;
    tooltip.append(value, label);
    tooltip.style.left = `${Math.max(4, Math.min(shell.width - 150, event.clientX - shell.left + 12))}px`;
    tooltip.style.top = `${Math.max(4, event.clientY - shell.top - 24)}px`;
    tooltip.classList.add('visible');
    tooltip.setAttribute('aria-hidden', 'false');
  });

  svg.addEventListener('pointerleave', () => {
    svg.querySelector(selectors.crosshair).style.opacity = '0';
    tooltip.classList.remove('visible');
    tooltip.setAttribute('aria-hidden', 'true');
  });

  refresh();
})();
