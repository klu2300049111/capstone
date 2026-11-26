(() => {
  const dataNode = document.getElementById('analytics-series-data');
  if (!dataNode) return;

  const series = JSON.parse(dataNode.textContent);
  const numberFormat = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });
  const compactFormat = new Intl.NumberFormat('en-IN', { notation: 'compact', maximumFractionDigits: 1 });
  const currencyFormat = new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  });
  const colors = ['#4f70f5', '#28a9c0', '#8a72dc', '#f0ad43', '#2cab7c', '#e06e7a'];
  const liveStatus = document.querySelector('[data-analytics-live-status]');
  const liveEndpoint = document.querySelector('[data-live-endpoint]').dataset.liveEndpoint;
  const config = {
    movement: { left: 62, right: 984, top: 24, bottom: 240, volumeTop: 263, volumeBottom: 320, labelY: 348 },
    value: { left: 58, right: 624, top: 22, bottom: 230, labelY: 263 },
    weekly: { left: 54, right: 666, top: 22, bottom: 246, labelY: 278 },
  };
  const svgNs = 'http://www.w3.org/2000/svg';
  let selectedRange = 'hourly';
  let liveTimer;
  let liveLoading = false;
  let liveInitialized = false;
  let lastPulseTimestamp = null;

  function svgElement(tag, attributes = {}) {
    const element = document.createElementNS(svgNs, tag);
    Object.entries(attributes).forEach(([name, value]) => element.setAttribute(name, value));
    return element;
  }

  function formatAxis(value, kind) {
    return kind === 'currency' ? currencyFormat.format(value).replace(/\s/g, '') : compactFormat.format(value);
  }

  function addAxisLabels(svg, groupSelector, values, min, max, bounds, kind, isY) {
    const group = svg.querySelector(groupSelector);
    group.replaceChildren();
    const tickCount = 5;
    for (let index = 0; index < tickCount; index += 1) {
      const ratio = index / (tickCount - 1);
      const label = svgElement('text');
      if (isY) {
        label.setAttribute('x', '2');
        label.setAttribute('y', String(bounds.top + ratio * (bounds.bottom - bounds.top) + 4));
        label.textContent = formatAxis(max - ratio * (max - min), kind);
      } else {
        const dataIndex = values.length < 2
          ? values.length - 1
          : Math.round(ratio * (values.length - 1));
        if (dataIndex < 0) continue;
        const x = bounds.left + ratio * (bounds.right - bounds.left);
        label.setAttribute('x', String(x));
        label.setAttribute('y', String(bounds.labelY));
        label.textContent = values[dataIndex];
      }
      group.append(label);
    }
  }

  function linePath(points) {
    if (!points.length) return '';
    if (points.length === 1) return `M ${points[0].x - 1} ${points[0].y} L ${points[0].x} ${points[0].y}`;
    let path = `M ${points[0].x} ${points[0].y}`;
    for (let index = 0; index < points.length - 1; index += 1) {
      const before = points[Math.max(0, index - 1)];
      const start = points[index];
      const end = points[index + 1];
      const after = points[Math.min(points.length - 1, index + 2)];
      path += ` C ${start.x + (end.x - before.x) / 6} ${start.y + (end.y - before.y) / 6},`;
      path += ` ${end.x - (after.x - start.x) / 6} ${end.y - (after.y - start.y) / 6}, ${end.x} ${end.y}`;
    }
    return path;
  }

  function animateLine(line) {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const length = line.getTotalLength();
    line.style.transition = 'none';
    line.style.strokeDasharray = String(length);
    line.style.strokeDashoffset = reduced ? '0' : String(length);
    if (!reduced) {
      line.getBoundingClientRect();
      requestAnimationFrame(() => {
        line.style.transition = 'stroke-dashoffset 1200ms cubic-bezier(.2,.75,.25,1)';
        line.style.strokeDashoffset = '0';
      });
    }
  }

  function drawLineChart(svg, labels, values, bounds, kind, volume) {
    const numeric = values.map(Number).filter(Number.isFinite);
    if (!numeric.length) return;
    const rawMin = Math.min(...numeric);
    const rawMax = Math.max(...numeric);
    const padding = Math.max((rawMax - rawMin) * .14, Math.abs(rawMax) * .015, 1);
    const min = rawMin - padding;
    const max = rawMax + padding;
    const points = numeric.map((value, index) => ({
      x: numeric.length === 1
        ? bounds.right
        : bounds.left + ((bounds.right - bounds.left) * index) / (numeric.length - 1),
      y: bounds.bottom - ((value - min) / (max - min)) * (bounds.bottom - bounds.top),
    }));
    const path = linePath(points);
    const line = svg.querySelector('[data-chart-line]');
    const tracer = svg.querySelector('[data-chart-tracer]');
    const area = svg.querySelector('[data-chart-area]');
    line.setAttribute('d', path);
    tracer.setAttribute('d', path);
    area.setAttribute('d', `${path} L ${points[points.length - 1].x} ${bounds.bottom} L ${points[0].x} ${bounds.bottom} Z`);
    animateLine(line);

    const marker = svg.querySelector('[data-chart-point]');
    const pulse = svg.querySelector('[data-chart-pulse]');
    const last = points[points.length - 1];
    marker.setAttribute('cx', last.x);
    marker.setAttribute('cy', last.y);
    pulse.setAttribute('cx', last.x);
    pulse.setAttribute('cy', last.y);

    addAxisLabels(svg, '[data-y-labels]', [], min, max, bounds, kind, true);
    addAxisLabels(svg, '[data-x-labels]', labels, 0, 0, bounds, kind, false);
    if (volume) drawVolumeBars(svg, points, volume, bounds);
  }

  function drawVolumeBars(svg, points, volume, bounds) {
    const group = svg.querySelector('[data-volume-bars]');
    group.replaceChildren();
    group.classList.add('analytics-bars');
    const depletion = volume.depletion.map(Number);
    const restock = volume.restock.map(Number);
    const maxVolume = Math.max(1, ...depletion, ...restock);
    const slot = (bounds.right - bounds.left) / Math.max(points.length, 1);
    const barWidth = Math.max(1.5, Math.min(7, slot * .24));

    points.forEach((point, index) => {
      [
        { amount: depletion[index] || 0, name: 'depletion', shift: -barWidth / 2 },
        { amount: restock[index] || 0, name: 'restock', shift: barWidth / 2 },
      ].forEach((item) => {
        if (item.amount <= 0) return;
        const height = Math.max(1, (item.amount / maxVolume) * (bounds.volumeBottom - bounds.volumeTop));
        const bar = svgElement('rect', {
          class: item.name,
          x: point.x + item.shift,
          y: bounds.volumeBottom - height,
          width: barWidth,
          height,
          rx: 1.5,
        });
        bar.style.setProperty('--bar-order', String(index % 18));
        group.append(bar);
      });
    });
  }

  function drawWeeklyChart() {
    const svg = document.querySelector('[data-analytics-chart="weekly"]');
    const group = svg.querySelector('[data-week-bars]');
    const weekly = series.weekly;
    const depletion = weekly.depletion.map(Number);
    const restock = weekly.restock.map(Number);
    const maxValue = Math.max(1, ...depletion, ...restock);
    const bounds = config.weekly;
    const slot = (bounds.right - bounds.left) / Math.max(weekly.labels.length, 1);
    const barWidth = Math.max(3, Math.min(12, slot * .27));
    group.replaceChildren();
    group.classList.add('analytics-bars', 'weekly-bars');
    svg.querySelector('[data-y-labels]').replaceChildren();
    svg.querySelector('[data-x-labels]').replaceChildren();

    for (let tick = 0; tick < 5; tick += 1) {
      const label = svgElement('text', { x: 2, y: bounds.top + tick * (bounds.bottom - bounds.top) / 4 + 4 });
      label.textContent = compactFormat.format(maxValue * (1 - tick / 4));
      svg.querySelector('[data-y-labels]').append(label);
    }

    weekly.labels.forEach((name, index) => {
      const center = bounds.left + (slot * (index + .5));
      [
        { amount: depletion[index] || 0, name: 'depletion', shift: -barWidth - 1 },
        { amount: restock[index] || 0, name: 'restock', shift: 1 },
      ].forEach((item) => {
        const height = Math.max(1, (item.amount / maxValue) * (bounds.bottom - bounds.top));
        const bar = svgElement('rect', {
          class: item.name,
          x: center + item.shift,
          y: bounds.bottom - height,
          width: barWidth,
          height,
          rx: 2,
        });
        bar.style.setProperty('--bar-order', String(index));
        group.append(bar);
      });

      if (index % Math.max(1, Math.ceil(weekly.labels.length / 6)) === 0 || index === weekly.labels.length - 1) {
        const label = svgElement('text', { x: center, y: bounds.labelY });
        label.textContent = name;
        label.setAttribute('text-anchor', 'middle');
        svg.querySelector('[data-x-labels]').append(label);
      }
    });
  }

  function renderCategoryMix(categories = series.categories, currentStock = null) {
    const donut = document.querySelector('[data-analytics-donut]');
    categories = categories || [];
    let offset = 0;
    const total = categories.reduce((sum, item) => sum + Number(item.quantity), 0);
    const slices = categories.map((item, index) => {
      const percent = total ? Number(item.quantity) / total * 100 : 0;
      const end = offset + percent;
      const slice = `${colors[index % colors.length]} ${offset}% ${end}%`;
      offset = end;
      const quantity = document.querySelector(`[data-category-quantity="${CSS.escape(item.name)}"]`);
      const percentage = document.querySelector(`[data-category-percent="${CSS.escape(item.name)}"]`);
      if (quantity) quantity.textContent = numberFormat.format(item.quantity);
      if (percentage) percentage.textContent = `${Math.round(percent)}%`;
      return slice;
    });
    donut.style.background = total
      ? `conic-gradient(${slices.join(',')})`
      : 'conic-gradient(#e9eef5 0 100%)';
    const totalLabel = document.querySelector('[data-live-category-total]');
    if (totalLabel && currentStock !== null) totalLabel.textContent = numberFormat.format(currentStock);
  }

  function renderMainChart(range) {
    const data = series[range];
    const svg = document.querySelector('[data-analytics-chart="movement"]');
    drawLineChart(svg, data.labels, data.stock, config.movement, 'units', {
      depletion: data.depletion,
      restock: data.restock,
    });
    const depleted = data.depletion.reduce((sum, value) => sum + Number(value), 0);
    const restocked = data.restock.reduce((sum, value) => sum + Number(value), 0);
    document.querySelector('[data-selected-depletion]').textContent = numberFormat.format(depleted);
    document.querySelector('[data-selected-restock]').textContent = numberFormat.format(restocked);

    const captions = {
      hourly: 'Mock history + live simulator · last 60 min',
      daily: 'Mock history + recorded snapshots · 30 days',
      weekly: 'Mock history + recorded snapshots · 12 weeks',
      monthly: 'Mock history + recorded snapshots · 12 months',
    };
    document.querySelector('[data-chart-caption]').textContent = captions[range];
  }

  function render() {
    renderMainChart('hourly');
    drawLineChart(
      document.querySelector('[data-analytics-chart="value"]'),
      series.valuation.labels,
      series.valuation.value,
      config.value,
      'currency'
    );
    drawWeeklyChart();
    renderCategoryMix();

    document.querySelectorAll('.mover-row').forEach((row, index) => {
      row.style.setProperty('--bar-order', String(index));
    });
  }

  document.querySelectorAll('[data-chart-range]').forEach((button) => {
    button.addEventListener('click', () => {
      selectedRange = button.dataset.chartRange;
      document.querySelectorAll('[data-chart-range]').forEach((item) => {
        const selected = item === button;
        item.classList.toggle('active', selected);
        item.setAttribute('aria-pressed', String(selected));
      });
      renderMainChart(selectedRange);
    });
  });

  function animateValue(element, value) {
    const startValue = Number(element.textContent.replace(/[^\d.-]/g, '')) || 0;
    const targetValue = Number(value) || 0;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const start = performance.now();
    const duration = reduced ? 0 : 650;
    function frame(now) {
      const progress = duration ? Math.min(1, (now - start) / duration) : 1;
      const eased = 1 - (1 - progress) ** 3;
      element.textContent = numberFormat.format(Math.round(startValue + (targetValue - startValue) * eased));
      if (progress < 1) requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }

  function updateLiveSeries(data, addPoint) {
    const hourly = series.hourly;
    if (addPoint) {
      hourly.labels.push(data.label);
      hourly.stock.push(data.stock);
      hourly.depletion.push(data.depletion);
      hourly.restock.push(data.restock);
      hourly.value.push(data.value);
      while (hourly.labels.length > 60) {
        ['labels', 'stock', 'depletion', 'restock', 'value'].forEach((key) => hourly[key].shift());
      }
    } else {
      const last = hourly.stock.length - 1;
      if (last >= 0) {
        hourly.labels[last] = data.label;
        hourly.stock[last] = data.stock;
        hourly.depletion[last] = 0;
        hourly.restock[last] = 0;
        hourly.value[last] = data.value;
      }
    }

    ['daily', 'weekly', 'monthly'].forEach((range) => {
      const points = series[range];
      const last = points.stock.length - 1;
      if (last >= 0) {
        points.stock[last] = data.stock;
        if (points.value) points.value[last] = data.value;
        if (addPoint) {
          points.depletion[last] += data.depletion;
          points.restock[last] += data.restock;
        }
      }
    });

    const valuationLast = series.valuation.value.length - 1;
    if (valuationLast >= 0) series.valuation.value[valuationLast] = data.value;
    series.categories = data.categories || series.categories;
  }

  function updateLiveNumbers(data) {
    document.querySelectorAll('[data-live-stock]').forEach((element) => animateValue(element, data.stock));
    document.querySelectorAll('[data-live-value]').forEach((element) => animateValue(element, data.value));
    if (data.categories) renderCategoryMix(data.categories, data.stock);
  }

  async function pollLive() {
    if (liveLoading) return;
    liveLoading = true;
    clearTimeout(liveTimer);
    try {
      const response = await fetch(liveEndpoint, { headers: { Accept: 'application/json' }, cache: 'no-store' });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || `Live update failed (${response.status}).`);

      const hasNewPulse = Boolean(
        liveInitialized && data.pulse_timestamp && data.pulse_timestamp !== lastPulseTimestamp
      );
      updateLiveSeries(data, hasNewPulse);
      lastPulseTimestamp = data.pulse_timestamp;
      liveInitialized = true;
      updateLiveNumbers(data);
      if (hasNewPulse) {
        const depleted = document.querySelector('[data-live-week-depletion]');
        const restocked = document.querySelector('[data-live-week-restock]');
        if (depleted) animateValue(depleted, Number(depleted.textContent.replace(/[^\d.-]/g, '')) + data.depletion);
        if (restocked) animateValue(restocked, Number(restocked.textContent.replace(/[^\d.-]/g, '')) + data.restock);
      }
      renderMainChart(selectedRange);
      drawLineChart(
        document.querySelector('[data-analytics-chart="value"]'),
        series.valuation.labels,
        series.valuation.value,
        config.value,
        'currency'
      );
      drawWeeklyChart();
      liveStatus.textContent = `MOCK HISTORY · LIVE · ${new Date(data.updated_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
      liveStatus.parentElement.classList.remove('error');
    } catch (error) {
      liveStatus.textContent = `LIVE UPDATE FAILED · ${error.message}`;
      liveStatus.parentElement.classList.add('error');
      console.error('Analytics live update failed.', error);
    } finally {
      liveLoading = false;
      liveTimer = setTimeout(pollLive, 60000);
    }
  }

  render();
  pollLive();
})();
