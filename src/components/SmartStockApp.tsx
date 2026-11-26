"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import {
  Activity,
  ArrowDownRight,
  ArrowUpRight,
  Bell,
  Boxes,
  CalendarDays,
  ChartColumn,
  Check,
  CircleAlert,
  ClipboardList,
  Cpu,
  Download,
  FileText,
  IndianRupee,
  LayoutDashboard,
  Menu,
  Package,
  PackageCheck,
  RadioTower,
  RefreshCw,
  Search,
  Settings,
  Sparkles,
  Store,
  Truck,
  Warehouse,
  Wifi,
  X,
  type LucideIcon,
} from "lucide-react";
import { api } from "@/lib/api";
import { categories, type Alert, type Rack, type RackStatus } from "@/lib/types";

const navigation: { label: string; href: string; icon: LucideIcon; group: string }[] = [
  { label: "Dashboard", href: "/", icon: LayoutDashboard, group: "Overview" },
  { label: "Live Monitoring", href: "/monitoring", icon: RadioTower, group: "Overview" },
  { label: "Rack Management", href: "/racks", icon: Warehouse, group: "Overview" },
  { label: "Inventory", href: "/inventory", icon: Package, group: "Overview" },
  { label: "Stock Analytics", href: "/analytics", icon: ChartColumn, group: "Analytics" },
  { label: "Sales Analytics", href: "/sales", icon: IndianRupee, group: "Analytics" },
  { label: "Demand Forecasting", href: "/forecasting", icon: Sparkles, group: "Analytics" },
  { label: "Alerts", href: "/alerts", icon: Bell, group: "Operations" },
  { label: "Restock Management", href: "/restocking", icon: Truck, group: "Operations" },
  { label: "Sensor Management", href: "/sensors", icon: Cpu, group: "Operations" },
  { label: "Reports", href: "/reports", icon: FileText, group: "System" },
  { label: "Settings", href: "/settings", icon: Settings, group: "System" },
];

const pageCopy: Record<string, { eyebrow: string; title: string; subtitle: string }> = {
  dashboard: { eyebrow: "OVERVIEW", title: "Inventory command center", subtitle: "Live store health, stock movement, and operational priorities." },
  monitoring: { eyebrow: "LIVE IOT", title: "Rack monitoring", subtitle: "Current load-cell state and stock across every rack." },
  racks: { eyebrow: "OPERATIONS", title: "Rack management", subtitle: "Configure inventory locations and review rack health." },
  inventory: { eyebrow: "CATALOG", title: "Product inventory", subtitle: "Catalog, supplier, and current on-shelf valuation." },
  analytics: { eyebrow: "INTELLIGENCE", title: "Stock analytics", subtitle: "Inventory patterns, movement, and category value." },
  sales: { eyebrow: "ESTIMATED DEMAND", title: "Sales & depletion analytics", subtitle: "Sensor-estimated movement, not verified point-of-sale data." },
  forecasting: { eyebrow: "PREDICTIVE ANALYTICS", title: "Demand forecasting", subtitle: "Moving-average estimates from recorded stock movements." },
  alerts: { eyebrow: "OPERATIONS", title: "Alerts & notifications", subtitle: "Review and resolve inventory and sensor exceptions." },
  restocking: { eyebrow: "OPERATIONS", title: "Restock management", subtitle: "Replenishment recommendations and request status." },
  sensors: { eyebrow: "IOT INFRASTRUCTURE", title: "Sensor management", subtitle: "Connection status, battery, signal, and latest readings." },
  reports: { eyebrow: "DOCUMENTATION", title: "Reports center", subtitle: "Export current inventory and operational data as CSV." },
  settings: { eyebrow: "SYSTEM", title: "Store & system settings", subtitle: "Manage store details, sensor cadence, and stock thresholds." },
};

const statusClass: Record<RackStatus | string, string> = {
  Normal: "normal",
  "Low Stock": "low-stock",
  Critical: "critical",
  Empty: "empty",
  "Sensor Offline": "offline",
  Open: "open",
  Acknowledged: "acknowledged",
  Resolved: "resolved",
  Warning: "warning",
};

function money(value: number, currency = "INR") {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
  }).format(value);
}

function relativeTime(timestamp: number, now: number) {
  const minutes = Math.max(0, Math.floor((now - timestamp) / 60_000));
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

function chartCoordinates(values: number[], width = 900, height = 220) {
  const max = Math.max(1, ...values);
  const min = Math.min(0, ...values);
  const span = max - min || 1;
  return values.map((value, index) => ({
    x: 8 + (index / Math.max(1, values.length - 1)) * (width - 16),
    y: height - 12 - ((value - min) / span) * (height - 28),
  }));
}

function statusBadge(status: string) {
  return <span className={`badge ${statusClass[status] ?? ""}`}>{status}</span>;
}

function Chart({ values }: { values: number[] }) {
  const points = chartCoordinates(values);
  const path = points.map((point, index) => `${index ? "L" : "M"}${point.x},${point.y}`).join(" ");
  const area = `${path} L900,220 L8,220 Z`;
  return (
    <svg className="chart" viewBox="0 0 900 220" role="img" aria-label="Recent inventory movement chart">
      <defs>
        <linearGradient id="stock-gradient" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor="#536fe8" stopOpacity=".22" />
          <stop offset="100%" stopColor="#536fe8" stopOpacity="0" />
        </linearGradient>
      </defs>
      {[30, 75, 120, 165, 210].map((y) => <line key={y} className="chart-grid" x1="0" x2="900" y1={y} y2={y} />)}
      <path className="chart-area" d={area} />
      <path className="chart-line" d={path} />
    </svg>
  );
}

function Metric({ label, value, note, icon: Icon, tone = "" }: {
  label: string;
  value: string;
  note: string;
  icon: LucideIcon;
  tone?: string;
}) {
  return (
    <article className="metric-card">
      <div className="metric-top">
        <span>{label}</span>
        <span className={`metric-icon ${tone}`}><Icon size={16} /></span>
      </div>
      <strong className="metric-value">{value}</strong>
      <small className="metric-note">{note}</small>
    </article>
  );
}

function Panel({ title, subtitle, action, children }: {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <article className="panel">
      <div className="panel-head">
        <div><h2>{title}</h2>{subtitle && <p>{subtitle}</p>}</div>
        {action}
      </div>
      {children}
    </article>
  );
}

function RackTable({ racks, actions }: { racks: Rack[]; actions?: (rack: Rack) => React.ReactNode }) {
  if (!racks.length) return <div className="empty-state">No racks match this view.</div>;
  return (
    <div className="table-wrap">
      <table>
        <thead><tr><th>Rack / product</th><th>Section</th><th>Current stock</th><th>Load-cell weight</th><th>Sensor</th><th>Status</th>{actions && <th>Actions</th>}</tr></thead>
        <tbody>
          {racks.map((rack) => (
            <tr key={rack._id}>
              <td><strong>{rack.rackId} · {rack.name}</strong><small>{rack.productName} · {rack.category}</small></td>
              <td>{rack.section}</td>
              <td><strong>{rack.quantity} / {rack.capacity} units</strong><small>{rack.stockPercent}% capacity</small></td>
              <td>{rack.measuredWeight.toFixed(2)} kg</td>
              <td>{rack.sensorId}</td>
              <td>{statusBadge(rack.status)}</td>
              {actions && <td><div className="button-row">{actions(rack)}</div></td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function SmartStockApp({ section }: { section: string }) {
  const data = useQuery(api.workspace.get, {});
  const seed = useMutation(api.workspace.seed);
  const readAll = useMutation(api.workspace.readAll);
  const readSensor = useMutation(api.workspace.readSensor);
  const toggleSensor = useMutation(api.workspace.toggleSensor);
  const restockRack = useMutation(api.workspace.restockRack);
  const updateAlert = useMutation(api.workspace.updateAlert);
  const addRack = useMutation(api.workspace.addRack);
  const updateSettings = useMutation(api.workspace.updateSettings);
  const createRestock = useMutation(api.workspace.createRestock);
  const recordSale = useMutation(api.workspace.recordSale);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const seeded = useRef(false);
  const currentSection = section === "dashboard" ? "" : section;
  const copy = pageCopy[section] ?? pageCopy.dashboard;

  useEffect(() => {
    if (data && data.products.length === 0 && !seeded.current) {
      seeded.current = true;
      void seed({}).catch((error: unknown) => {
        setNotice(error instanceof Error ? `Demo setup failed: ${error.message}` : "Demo setup failed.");
      });
    }
  }, [data, seed]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(""), 3800);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const run = async (key: string, operation: () => Promise<unknown>, success: string): Promise<boolean> => {
    setBusy(key);
    try {
      await operation();
      setNotice(success);
      return true;
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "The operation failed.");
      return false;
    } finally {
      setBusy("");
    }
  };

  if (!data) {
    return <main className="loading-screen"><span><i className="loading-dot" /> Connecting to Convex…</span></main>;
  }
  if (!data.products.length) {
    return <main className="loading-screen"><span><i className="loading-dot" /> Creating the FreshMart demo store…</span></main>;
  }

  const racks = data.racks;
  const totalStock = racks.reduce((sum, rack) => sum + rack.quantity, 0);
  const workspaceNow = Math.max(0, ...racks.map((rack) => rack.lastUpdated));
  const inventoryValue = racks.reduce((sum, rack) => sum + rack.inventoryValue, 0);
  const openAlerts = data.alerts.filter((alert) => alert.status === "Open");
  const lowCount = racks.filter((rack) => ["Low Stock", "Critical"].includes(rack.status)).length;
  const emptyCount = racks.filter((rack) => rack.status === "Empty").length;
  const onlineCount = racks.filter((rack) => rack.sensorOnline).length;
  const avgSignal = onlineCount
    ? Math.round(racks.filter((rack) => rack.sensorOnline).reduce((sum, rack) => sum + rack.signal, 0) / onlineCount)
    : 0;
  const filteredRacks = racks.filter((rack) => {
    const matchesSearch = `${rack.rackId} ${rack.name} ${rack.productName} ${rack.sensorId}`.toLowerCase().includes(search.toLowerCase());
    return matchesSearch && (!statusFilter || rack.status === statusFilter) && (!categoryFilter || rack.category === categoryFilter);
  });
  const categoryTotals = categories.map((name) => {
    const quantity = racks.filter((rack) => rack.category === name).reduce((sum, rack) => sum + rack.quantity, 0);
    return { name, quantity, percent: totalStock ? Math.round(quantity / totalStock * 100) : 0 };
  });
  const movementValues = [...data.movements].reverse().slice(-28).reduce<number[]>((values, movement) => {
    const previous = values.length ? values[values.length - 1] : totalStock - data.movements.reduce((sum, item) => sum + item.quantityChange, 0);
    values.push(previous + movement.quantityChange);
    return values;
  }, []);
  const chartValues = movementValues.length > 1 ? movementValues : Array.from({ length: 16 }, (_, index) => totalStock + Math.sin(index / 2) * 5);
  const recentMovements = [...data.movements].sort((a, b) => b.timestamp - a.timestamp).slice(0, 7);
  const recentAlerts = [...openAlerts].sort((a, b) => b.createdAt - a.createdAt).slice(0, 5);
  const sevenDaysAgo = workspaceNow - 7 * 86_400_000;
  const depletion7d = data.movements.filter((movement) => movement.timestamp > sevenDaysAgo && movement.quantityChange < 0)
    .reduce((sum, movement) => sum - movement.quantityChange, 0);
  const restock7d = data.movements.filter((movement) => movement.timestamp > sevenDaysAgo && movement.quantityChange > 0)
    .reduce((sum, movement) => sum + movement.quantityChange, 0);
  const topProducts = data.products.map((product) => {
    const productRacks = racks.filter((rack) => rack.productId === product._id);
    const moved = data.movements.filter((movement) => productRacks.some((rack) => rack._id === movement.rackId) && movement.quantityChange < 0)
      .reduce((sum, movement) => sum - movement.quantityChange, 0);
    return { product, productRacks, moved };
  }).sort((a, b) => b.moved - a.moved);

  const handleRead = (rack: Rack) => run(`read-${rack._id}`, () => readSensor({ rackId: rack._id }), `${rack.sensorId} reading recorded.`)
    .then((success) => {
      if (success && !rack.sensorOnline) setNotice(`${rack.sensorId} is offline; a failed reading was logged.`);
      return success;
    });
  const handleToggle = (rack: Rack) => run(`toggle-${rack._id}`, () => toggleSensor({ rackId: rack._id }), `${rack.sensorId} ${rack.sensorOnline ? "disconnected" : "reconnected"}.`);
  const handleRestock = (rack: Rack) => run(`restock-${rack._id}`, () => restockRack({ rackId: rack._id }), `${rack.rackId} restocked to capacity.`);
  const handleCreateRestock = (rack: Rack) => run(`request-${rack._id}`, () => createRestock({ rackId: rack._id }), `Restock request created for ${rack.rackId}.`);
  const rackActionButtons = (rack: Rack, includeRestock = true) => (
    <>
      <button className="button small" disabled={busy !== ""} title="Read sensor" onClick={() => void handleRead(rack)}><RefreshCw size={13} /></button>
      <button className="button small" disabled={busy !== ""} onClick={() => void handleToggle(rack)}>{rack.sensorOnline ? "Disconnect" : "Reconnect"}</button>
      {includeRestock && <button className="button small" disabled={busy !== ""} onClick={() => void handleRestock(rack)}>Restock</button>}
    </>
  );

  const exportCsv = (name: string, rows: (string | number | boolean)[][]) => {
    const csv = rows.map((row) => row.map((field) => `"${String(field).replaceAll('"', '""')}"`).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${name}.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
    setNotice(`${name} report downloaded.`);
  };

  const renderDashboard = () => (
    <>
      <section className="metric-grid">
        <Metric label="Total products" value={String(data.products.length)} note="Catalog items tracked" icon={Package} tone="blue" />
        <Metric label="Total racks" value={String(racks.length)} note="Inventory locations" icon={Warehouse} tone="violet" />
        <Metric label="Available stock" value={totalStock.toLocaleString("en-IN")} note="Units across racks" icon={Boxes} tone="cyan" />
        <Metric label="Low stock racks" value={String(lowCount)} note="Needs attention" icon={CircleAlert} tone="amber" />
        <Metric label="Out of stock" value={String(emptyCount)} note="Racks requiring restock" icon={PackageCheck} tone="red" />
        <Metric label="Inventory value" value={money(inventoryValue, data.settings.currency)} note="Estimated at current stock" icon={IndianRupee} tone="green" />
      </section>
      <section className="dashboard-grid">
        <Panel title="Inventory overview" subtitle="Recent simulated stock movement" action={<div className="button-row"><span className="live-chip"><i /> LIVE</span><button className="button small" disabled={busy !== ""} onClick={() => void run("read-all", () => readAll({}), "Sensor readings refreshed.")}><RefreshCw size={13} /> Read sensors</button></div>}>
          <div className="chart-summary"><div><span>Available stock</span><strong>{totalStock.toLocaleString("en-IN")}</strong></div><div><span>Inventory value</span><strong>{money(inventoryValue, data.settings.currency)}</strong></div></div>
          <Chart values={chartValues} />
        </Panel>
        <Panel title="Stock distribution" subtitle="Current units by category">
          <div className="category-list">
            {categoryTotals.map((item, index) => (
              <div className="category-item" key={item.name}>
                <span>{item.name}</span><strong>{item.quantity.toLocaleString("en-IN")} · {item.percent}%</strong>
                <div className="progress-track"><i style={{ width: `${item.percent}%`, opacity: 1 - index * 0.06 }} /></div>
              </div>
            ))}
          </div>
        </Panel>
      </section>
      <section className="bottom-grid">
        <Panel title="Rack health" subtitle={`${onlineCount} of ${racks.length} sensors connected`} action={<Link className="panel-link" href="/monitoring">View all <ArrowUpRight size={14} /></Link>}>
          <div className="status-list">
            {(["Normal", "Low Stock", "Critical", "Empty", "Sensor Offline"] as RackStatus[]).map((status) => (
              <div className="status-row" key={status}><span className="status-left"><i className={`status-dot ${statusClass[status]}`} />{status}</span><strong>{racks.filter((rack) => rack.status === status).length}</strong></div>
            ))}
          </div>
        </Panel>
        <Panel title="Recent activity" subtitle="Latest stock movements">
          <div className="activity-list">
            {recentMovements.length ? recentMovements.map((movement) => (
              <div className="activity-row" key={movement._id}>
                <span className="activity-icon">{movement.quantityChange > 0 ? <ArrowUpRight size={15} /> : <ArrowDownRight size={15} />}</span>
                <span className="activity-copy"><strong>{movement.productName}</strong><small>{movement.rackName} · {movement.movementType} ({movement.quantityChange > 0 ? "+" : ""}{movement.quantityChange})</small></span>
                <small className="activity-time">{relativeTime(movement.timestamp, workspaceNow)}</small>
              </div>
            )) : <div className="empty-state">No stock movements yet.</div>}
          </div>
        </Panel>
      </section>
      <section style={{ marginTop: 15 }}>
        <Panel title="Critical alerts" subtitle="Open items that may need attention" action={<Link className="panel-link" href="/alerts">All alerts <ArrowUpRight size={14} /></Link>}>
          {recentAlerts.length ? <div className="activity-list">{recentAlerts.map((alert) => <AlertRow key={alert._id} alert={alert} now={workspaceNow} busy={busy} onUpdate={(status) => void run(`alert-${alert._id}`, () => updateAlert({ alertId: alert._id, status }), `Alert marked ${status.toLowerCase()}.`)} />)}</div> : <div className="empty-state">No open alerts.</div>}
        </Panel>
      </section>
    </>
  );

  const renderMonitoring = () => (
    <>
      <div className="filter-bar">
        <input className="filter-input" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search rack, product, or sensor" />
        <select className="filter-select" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}><option value="">All statuses</option>{(["Normal", "Low Stock", "Critical", "Empty", "Sensor Offline"] as RackStatus[]).map((status) => <option key={status}>{status}</option>)}</select>
        <select className="filter-select" value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)}><option value="">All categories</option>{categories.map((category) => <option key={category}>{category}</option>)}</select>
        <button className="button primary" disabled={busy !== ""} onClick={() => void run("read-all", () => readAll({}), "All online sensors have been read.")}><RefreshCw size={14} /> Read all sensors</button>
      </div>
      <Panel title={`${filteredRacks.length} racks`} subtitle="Sensor state and weight-derived stock">
        <RackTable racks={filteredRacks} actions={(rack) => rackActionButtons(rack)} />
      </Panel>
    </>
  );

  const renderRacks = () => (
    <div className="two-column">
      <Panel title="Add a rack" subtitle="Connect an inventory location to a catalog product">
        <form className="form-grid" onSubmit={(event) => {
          event.preventDefault();
          const formElement = event.currentTarget;
          const form = new FormData(formElement);
          const quantity = Number(form.get("quantity"));
          const capacity = Number(form.get("capacity"));
          const product = data.products.find((item) => item._id === String(form.get("productId")));
          if (!product) {
            setNotice("Select a valid catalog product.");
            return;
          }
          void run("add-rack", () => addRack({
            rackId: String(form.get("rackId")),
            name: String(form.get("name")),
            section: String(form.get("section")),
            productId: product._id,
            sensorId: String(form.get("sensorId")),
            capacity,
            emptyWeight: Number(form.get("emptyWeight")),
            quantity,
          }), "Rack added successfully.").then((success) => {
            if (success) formElement.reset();
          });
        }}>
          <label className="form-field">Rack ID<input className="field" name="rackId" placeholder="RACK-029" required /></label>
          <label className="form-field">Rack name<input className="field" name="name" placeholder="Aisle A · Staples" required /></label>
          <label className="form-field">Section<input className="field" name="section" placeholder="Section A1" required /></label>
          <label className="form-field">Product<select className="field" name="productId" required>{data.products.map((product) => <option key={product._id} value={product._id}>{product.name}</option>)}</select></label>
          <label className="form-field">Sensor ID<input className="field" name="sensorId" placeholder="SNS-029" required /></label>
          <label className="form-field">Capacity<input className="field" name="capacity" type="number" defaultValue="50" min="1" required /></label>
          <label className="form-field">Empty weight (kg)<input className="field" name="emptyWeight" type="number" step="0.001" defaultValue="8" min="0" required /></label>
          <label className="form-field">Current stock (units)<input className="field" name="quantity" type="number" defaultValue="32" min="0" required /></label>
          <div className="form-field full"><button className="button primary" type="submit" disabled={busy !== ""}>Add rack</button></div>
        </form>
      </Panel>
      <Panel title="Rack status" subtitle="Current health distribution">
        <div className="summary-cards">
          {(["Normal", "Low Stock", "Critical", "Empty", "Sensor Offline"] as RackStatus[]).map((status) => (
            <div className="summary-box" key={status}><span>{status}</span><strong>{racks.filter((rack) => rack.status === status).length}</strong></div>
          ))}
        </div>
      </Panel>
      <div style={{ gridColumn: "1 / -1" }}><Panel title="All racks"><RackTable racks={racks} /></Panel></div>
    </div>
  );

  const renderInventory = () => {
    const products = data.products.filter((product) =>
      `${product.name} ${product.productId} ${product.sku}`.toLowerCase().includes(search.toLowerCase())
      && (!categoryFilter || product.category === categoryFilter),
    );
    return (
      <>
        <div className="filter-bar"><input className="filter-input" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search product, SKU, or ID" /><select className="filter-select" value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)}><option value="">All categories</option>{categories.map((category) => <option key={category}>{category}</option>)}</select></div>
        <Panel title={`${products.length} catalog products`} subtitle="Stock is totaled across associated racks">
          <div className="table-wrap"><table><thead><tr><th>Product</th><th>Category</th><th>SKU</th><th>Supplier</th><th>Unit price</th><th>On-shelf stock</th><th>Inventory value</th></tr></thead><tbody>
            {products.map((product) => {
              const productRacks = racks.filter((rack) => rack.productId === product._id);
              const quantity = productRacks.reduce((sum, rack) => sum + rack.quantity, 0);
              return <tr key={product._id}><td><strong>{product.name}</strong><small>{product.productId}</small></td><td>{product.category}</td><td>{product.sku}</td><td>{product.supplierName}</td><td>{money(product.unitPrice, data.settings.currency)}</td><td>{quantity} units</td><td><strong>{money(quantity * product.unitPrice, data.settings.currency)}</strong></td></tr>;
            })}
          </tbody></table></div>
        </Panel>
      </>
    );
  };

  const renderAnalytics = () => (
    <>
      <section className="metric-grid" style={{ gridTemplateColumns: "repeat(4, minmax(0, 1fr))" }}>
        <Metric label="Current stock" value={totalStock.toLocaleString("en-IN")} note="Units across racks" icon={Boxes} />
        <Metric label="Inventory value" value={money(inventoryValue, data.settings.currency)} note="Estimated value" icon={IndianRupee} tone="green" />
        <Metric label="Depleted · 7 days" value={depletion7d.toLocaleString("en-IN")} note="Sensor-estimated units" icon={ArrowDownRight} tone="red" />
        <Metric label="Restocked · 7 days" value={restock7d.toLocaleString("en-IN")} note="Recorded additions" icon={PackageCheck} tone="cyan" />
      </section>
      <section className="dashboard-grid">
        <Panel title="Stock trend & flow" subtitle="Recent recorded rack movements"><div className="chart-summary"><div><span>Depleted in 7 days</span><strong>{depletion7d}</strong></div><div><span>Restocked in 7 days</span><strong>{restock7d}</strong></div></div><Chart values={chartValues} /></Panel>
        <Panel title="Current category mix" subtitle="Units by product category"><div className="category-list">{categoryTotals.map((item) => <div className="category-item" key={item.name}><span>{item.name}</span><strong>{item.quantity} · {item.percent}%</strong><div className="progress-track"><i style={{ width: `${item.percent}%` }} /></div></div>)}</div></Panel>
      </section>
      <section style={{ marginTop: 15 }}><Panel title="Fastest moving products" subtitle="Estimated depleted units from recorded movements">
        <div className="table-wrap"><table><thead><tr><th>Product</th><th>Category</th><th>Racks</th><th>Estimated depletion</th><th>Current stock</th></tr></thead><tbody>{topProducts.slice(0, 10).map(({ product, productRacks, moved }) => <tr key={product._id}><td><strong>{product.name}</strong></td><td>{product.category}</td><td>{productRacks.length}</td><td>{moved} units</td><td>{productRacks.reduce((sum, rack) => sum + rack.quantity, 0)} units</td></tr>)}</tbody></table></div>
      </Panel></section>
    </>
  );

  const renderSales = () => (
    <>
      <section className="metric-grid" style={{ gridTemplateColumns: "repeat(3, minmax(0, 1fr))" }}>
        <Metric label="Estimated depleted" value={depletion7d.toLocaleString("en-IN")} note="Last 7 days · sensor estimates" icon={ArrowDownRight} tone="red" />
        <Metric label="Estimated revenue" value={money(data.movements.filter((movement) => movement.timestamp > sevenDaysAgo && movement.quantityChange < 0).reduce((sum, movement) => sum + -movement.quantityChange * (racks.find((rack) => rack._id === movement.rackId)?.unitPrice ?? 0), 0), data.settings.currency)} note="Based on estimated movement" icon={IndianRupee} tone="green" />
        <Metric label="Average rack depletion" value={`${racks.length ? (depletion7d / racks.length).toFixed(1) : 0}`} note="Units per rack · 7 days" icon={Activity} tone="violet" />
      </section>
      <Panel title="Top moving products" subtitle="Depletion estimates from sensor movements">
        <div className="table-wrap"><table><thead><tr><th>Product</th><th>Rack</th><th>Available stock</th><th>Est. depleted</th><th>Action</th></tr></thead><tbody>{topProducts.slice(0, 12).flatMap(({ product, productRacks, moved }) => productRacks.map((rack) => <tr key={rack._id}><td><strong>{product.name}</strong></td><td>{rack.rackId}</td><td>{rack.quantity} units</td><td>{moved} units</td><td><button className="button small" disabled={busy !== "" || rack.quantity === 0} onClick={() => void run(`sale-${rack._id}`, () => recordSale({ rackId: rack._id, quantity: 1 }), `Recorded a simulated sale for ${rack.productName}.`)}>Record 1-unit sale</button></td></tr>))}</tbody></table></div>
      </Panel>
    </>
  );

  const forecastRacks = racks.map((rack) => {
    const outbound = data.movements.filter((movement) => movement.rackId === rack._id && movement.quantityChange < 0 && movement.timestamp > sevenDaysAgo)
      .reduce((sum, movement) => sum - movement.quantityChange, 0);
    const daily = outbound ? outbound / 7 : rack.category === "Personal Care" || rack.category === "Household Products" ? 0.4 : 1;
    const cover = daily ? rack.quantity / daily : null;
    const recommend = Math.max(0, Math.min(rack.capacity - rack.quantity, Math.round(daily * 14) - rack.quantity));
    const confidence = Math.max(55, Math.min(92, 82 - Math.round(outbound / 3)));
    const risk = cover !== null && cover <= 2 ? "High" : cover !== null && cover <= 5 ? "Medium" : "Low";
    return { rack, daily, cover, recommend, confidence, risk };
  }).sort((a, b) => (a.cover ?? Infinity) - (b.cover ?? Infinity));

  const renderForecasting = () => (
    <>
      <div className="bottom-grid">
        {forecastRacks.filter((row) => row.risk !== "Low").slice(0, 4).map(({ rack, cover, risk }) => (
          <article className="panel" key={rack._id}><span className={`badge ${risk === "High" ? "critical" : "warning"}`}>{risk} risk</span><h2 style={{ margin: "12px 0 6px", font: "700 14px Manrope" }}>{rack.productName} · {rack.rackId}</h2><p style={{ margin: 0, color: "var(--muted)", fontSize: 11 }}>Estimated cover: {cover?.toFixed(1)} days. Review replenishment based on the latest movement history.</p></article>
        ))}
        {!forecastRacks.some((row) => row.risk !== "Low") && <Panel title="No high-risk racks" subtitle="Current moving-average estimates show comfortable stock cover."><div className="empty-state">No immediate stockout risk detected.</div></Panel>}
      </div>
      <section style={{ marginTop: 15 }}><Panel title="Rack-level 7-day forecast" subtitle="Moving-average estimates — not guaranteed predictions">
        <div className="table-wrap"><table><thead><tr><th>Product / rack</th><th>Current stock</th><th>Avg. daily depletion</th><th>Estimated cover</th><th>Recommended restock</th><th>Confidence</th><th>Risk</th></tr></thead><tbody>{forecastRacks.map(({ rack, daily, cover, recommend, confidence, risk }) => <tr key={rack._id}><td><strong>{rack.productName}</strong><small>{rack.rackId}</small></td><td>{rack.quantity} units</td><td>{daily.toFixed(1)} units/day</td><td>{cover === null ? "—" : `${cover.toFixed(1)} days`}</td><td>{recommend} units</td><td>{confidence}%</td><td>{statusBadge(risk)}</td></tr>)}</tbody></table></div>
      </Panel></section>
    </>
  );

  const renderAlerts = () => (
    <>
      <section className="metric-grid" style={{ gridTemplateColumns: "repeat(3, minmax(0, 1fr))" }}>
        <Metric label="Open alerts" value={String(openAlerts.length)} note="Awaiting review" icon={Bell} tone="red" />
        <Metric label="Low & critical racks" value={String(lowCount + emptyCount)} note="Stock needs attention" icon={CircleAlert} tone="amber" />
        <Metric label="Offline sensors" value={String(racks.length - onlineCount)} note="No current connection" icon={Wifi} tone="violet" />
      </section>
      <Panel title="Alert history" subtitle="Acknowledge active alerts or resolve completed issues">
        <div className="table-wrap"><table><thead><tr><th>Alert</th><th>Product / rack</th><th>Severity</th><th>Description</th><th>Status</th><th>Actions</th></tr></thead><tbody>
          {[...data.alerts].sort((a, b) => b.createdAt - a.createdAt).map((alert) => <tr key={alert._id}><td>ALT-{alert._id.slice(-5).toUpperCase()}</td><td><strong>{alert.productName}</strong><small>{alert.rackName}</small></td><td>{statusBadge(alert.severity)}</td><td>{alert.description}</td><td>{statusBadge(alert.status)}</td><td><div className="button-row">{alert.status !== "Acknowledged" && alert.status !== "Resolved" && <button className="button small" disabled={busy !== ""} onClick={() => void run(`alert-${alert._id}`, () => updateAlert({ alertId: alert._id, status: "Acknowledged" }), "Alert acknowledged.")}>Acknowledge</button>}{alert.status !== "Resolved" && <button className="button small" disabled={busy !== ""} onClick={() => void run(`alert-${alert._id}`, () => updateAlert({ alertId: alert._id, status: "Resolved" }), "Alert resolved.")}>Resolve</button>}</div></td></tr>)}
          {!data.alerts.length && <tr><td colSpan={6}><div className="empty-state">No alerts found.</div></td></tr>}
        </tbody></table></div>
      </Panel>
    </>
  );

  const needsRestock = racks.filter((rack) => ["Low Stock", "Critical", "Empty"].includes(rack.status));
  const renderRestocking = () => (
    <>
      <Panel title="Replenishment queue" subtitle="Racks currently below their configured stock threshold">
        <div className="table-wrap"><table><thead><tr><th>Product / rack</th><th>On shelf</th><th>Suggested quantity</th><th>Supplier</th><th>Request</th><th>Action</th></tr></thead><tbody>
          {needsRestock.map((rack) => {
            const existing = data.restocks.find((restock) => restock.rackId === rack._id && restock.status !== "Received");
            return <tr key={rack._id}><td><strong>{rack.productName}</strong><small>{rack.rackId}</small></td><td>{rack.quantity} / {rack.capacity}</td><td>{rack.capacity - rack.quantity} units</td><td>{rack.supplierName}</td><td>{existing ? statusBadge(existing.status) : "Not requested"}</td><td><div className="button-row">{!existing && <button className="button small" disabled={busy !== ""} onClick={() => void handleCreateRestock(rack)}>Create request</button>}<button className="button small primary" disabled={busy !== ""} onClick={() => void handleRestock(rack)}>Receive stock</button></div></td></tr>;
          })}
          {!needsRestock.length && <tr><td colSpan={6}><div className="empty-state">All racks are above their restock thresholds.</div></td></tr>}
        </tbody></table></div>
      </Panel>
      <section style={{ marginTop: 15 }}><Panel title="Restock request history" subtitle="Created requests and supplier estimates">
        <div className="table-wrap"><table><thead><tr><th>Product / rack</th><th>Quantity</th><th>Supplier</th><th>Estimated cost</th><th>Status</th><th>Created</th></tr></thead><tbody>{data.restocks.map((restock) => <tr key={restock._id}><td><strong>{restock.productName}</strong><small>{restock.rackName}</small></td><td>{restock.quantity} units</td><td>{restock.supplierName}</td><td>{money(restock.estimatedCost, data.settings.currency)}</td><td>{statusBadge(restock.status)}</td><td>{relativeTime(restock.createdAt, workspaceNow)}</td></tr>)}</tbody></table></div>
      </Panel></section>
    </>
  );

  const renderSensors = () => (
    <>
      <section className="metric-grid" style={{ gridTemplateColumns: "repeat(4, minmax(0, 1fr))" }}>
        <Metric label="Connected sensors" value={`${onlineCount} / ${racks.length}`} note="Current rack connections" icon={RadioTower} tone="green" />
        <Metric label="Successful readings" value={data.successfulReadings.toLocaleString("en-IN")} note="Since demo setup" icon={Check} />
        <Metric label="Failed readings" value={data.failedReadings.toLocaleString("en-IN")} note="Offline or rejected packets" icon={X} tone="red" />
        <Metric label="Average signal" value={`${avgSignal}%`} note="Connected racks" icon={Wifi} tone="violet" />
      </section>
      <div className="filter-bar"><button className="button primary" disabled={busy !== ""} onClick={() => void run("read-all", () => readAll({}), "Tested all sensors.")}><Activity size={14} /> Test all sensors</button></div>
      <Panel title="Sensor registry" subtitle="Load cell status, battery, signal, and last packet">
        <div className="table-wrap"><table><thead><tr><th>Sensor</th><th>Rack</th><th>Connection</th><th>Last reading</th><th>Battery</th><th>Signal</th><th>Last communication</th><th>Actions</th></tr></thead><tbody>{racks.map((rack) => {
          const reading = data.readings.find((item) => item.rackId === rack._id);
          return <tr key={rack._id}><td><strong>{rack.sensorId}</strong><small>{rack.sensorType}</small></td><td>{rack.name}</td><td>{statusBadge(rack.sensorOnline ? "Normal" : "Sensor Offline")}</td><td>{reading ? `${reading.quantity} units` : `${rack.measuredWeight.toFixed(2)} kg`}</td><td>{rack.battery}%</td><td>{rack.signal}%</td><td>{relativeTime(rack.lastUpdated, workspaceNow)}</td><td><div className="button-row"><button className="button small" disabled={busy !== ""} onClick={() => void handleRead(rack)}>Read</button><button className="button small" disabled={busy !== ""} onClick={() => void handleToggle(rack)}>{rack.sensorOnline ? "Disconnect" : "Reconnect"}</button></div></td></tr>;
        })}</tbody></table></div>
      </Panel>
    </>
  );

  const renderReports = () => {
    const reportOptions = [
      { name: "Inventory Summary", icon: Boxes, rows: [["Rack ID", "Product", "Category", "Quantity", "Status", "Sensor"], ...racks.map((rack) => [rack.rackId, rack.productName, rack.category, rack.quantity, rack.status, rack.sensorId])] },
      { name: "Stock Movement", icon: Activity, rows: [["Timestamp", "Rack", "Product", "Change", "After", "Type"], ...data.movements.map((item) => [new Date(item.timestamp).toISOString(), item.rackName, item.productName, item.quantityChange, item.quantityAfter, item.movementType])] },
      { name: "Rack Performance", icon: Warehouse, rows: [["Rack", "Product", "Section", "Stock", "Capacity", "Status"], ...racks.map((rack) => [rack.rackId, rack.productName, rack.section, rack.quantity, rack.capacity, rack.status])] },
      { name: "Low Stock", icon: CircleAlert, rows: [["Rack", "Product", "Stock", "Capacity", "Status", "Supplier"], ...racks.filter((rack) => ["Low Stock", "Critical", "Empty"].includes(rack.status)).map((rack) => [rack.rackId, rack.productName, rack.quantity, rack.capacity, rack.status, rack.supplierName])] },
      { name: "Sensor Health", icon: Cpu, rows: [["Sensor", "Rack", "Online", "Battery", "Signal", "Last Updated"], ...racks.map((rack) => [rack.sensorId, rack.rackId, rack.sensorOnline, rack.battery, rack.signal, new Date(rack.lastUpdated).toISOString()])] },
      { name: "Restocking", icon: Truck, rows: [["Rack", "Product", "Quantity", "Supplier", "Status", "Cost"], ...data.restocks.map((item) => [item.rackName, item.productName, item.quantity, item.supplierName, item.status, item.estimatedCost])] },
    ];
    return <>
      <div className="report-grid">{reportOptions.map(({ name, icon: Icon, rows }) => <Panel key={name} title={name} subtitle="Generated from current Convex inventory state"><div className="activity-row" style={{ margin: "22px 0" }}><span className="activity-icon"><Icon size={16} /></span><span className="activity-copy"><strong>{rows.length - 1} records</strong><small>CSV export</small></span></div><button className="button" onClick={() => exportCsv(name.toLowerCase().replaceAll(" ", "-"), rows)}><Download size={14} /> Export CSV</button></Panel>)}</div>
      <section style={{ marginTop: 15 }}><Panel title="Store summary" subtitle="Current inventory totals"><div className="summary-cards"><div className="summary-box"><span>Inventory value</span><strong>{money(inventoryValue, data.settings.currency)}</strong></div><div className="summary-box"><span>Available stock</span><strong>{totalStock.toLocaleString("en-IN")}</strong></div><div className="summary-box"><span>Active racks</span><strong>{racks.length}</strong></div><div className="summary-box"><span>Open alerts</span><strong>{openAlerts.length}</strong></div></div></Panel></section>
    </>;
  };

  const renderSettings = () => (
    <Panel title="Store configuration" subtitle="Changes are saved to the Convex settings table">
      <form className="form-grid" onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        const settings = {
          storeName: String(form.get("storeName")).trim(),
          location: String(form.get("location")).trim(),
          currency: String(form.get("currency")),
          simulationSpeed: Number(form.get("simulationSpeed")),
          pollInterval: Number(form.get("pollInterval")),
          lowThreshold: Number(form.get("lowThreshold")),
          criticalThreshold: Number(form.get("criticalThreshold")),
          notifyAlerts: form.get("notifyAlerts") === "true",
          notifySensors: form.get("notifySensors") === "true",
        };
        void run("settings", () => updateSettings(settings), "Store settings saved.");
      }}>
        <label className="form-field">Store name<input className="field" name="storeName" defaultValue={data.settings.storeName} required /></label>
        <label className="form-field">Store location<input className="field" name="location" defaultValue={data.settings.location} required /></label>
        <label className="form-field">Currency<select className="field" name="currency" defaultValue={data.settings.currency}><option value="INR">INR · Indian Rupee</option><option value="USD">USD · US Dollar</option></select></label>
        <label className="form-field">Racks sampled per cycle<input className="field" type="number" name="simulationSpeed" min="1" max="20" defaultValue={data.settings.simulationSpeed} required /></label>
        <label className="form-field">Sensor polling interval (seconds, 60–300)<input className="field" type="number" name="pollInterval" min="60" max="300" step="60" defaultValue={data.settings.pollInterval} required /></label>
        <label className="form-field">Low stock threshold (%)<input className="field" type="number" name="lowThreshold" min="2" max="99" defaultValue={data.settings.lowThreshold} required /></label>
        <label className="form-field">Critical threshold (%)<input className="field" type="number" name="criticalThreshold" min="1" max="90" defaultValue={data.settings.criticalThreshold} required /></label>
        <label className="form-field">Alert notifications<select className="field" name="notifyAlerts" defaultValue={String(data.settings.notifyAlerts)}><option value="true">Enabled</option><option value="false">Disabled</option></select></label>
        <label className="form-field">Sensor notifications<select className="field" name="notifySensors" defaultValue={String(data.settings.notifySensors)}><option value="true">Enabled</option><option value="false">Disabled</option></select></label>
        <div className="form-field full"><button className="button primary" disabled={busy !== ""}>Save settings</button></div>
      </form>
    </Panel>
  );

  const screen = (() => {
    switch (section) {
      case "dashboard": return renderDashboard();
      case "monitoring": return renderMonitoring();
      case "racks": return renderRacks();
      case "inventory": return renderInventory();
      case "analytics": return renderAnalytics();
      case "sales": return renderSales();
      case "forecasting": return renderForecasting();
      case "alerts": return renderAlerts();
      case "restocking": return renderRestocking();
      case "sensors": return renderSensors();
      case "reports": return renderReports();
      case "settings": return renderSettings();
      default: return renderDashboard();
    }
  })();

  return (
    <div className="app-shell">
      <aside className={`sidebar ${sidebarOpen ? "open" : ""}`}>
        <div className="brand"><div className="brand-icon"><Boxes size={21} /></div><div><strong>SmartStock</strong><small>INTELLIGENCE</small></div></div>
        <nav>
          {["Overview", "Analytics", "Operations", "System"].map((group) => (
            <div key={group}>
              <div className="nav-label">{group}</div>
              {navigation.filter((item) => item.group === group).map(({ label, href, icon: Icon }) => (
                <Link key={href} href={href} className={`nav-link ${(href === "/" ? section === "dashboard" : currentSection === href.slice(1)) ? "active" : ""}`} onClick={() => setSidebarOpen(false)}>
                  <Icon size={17} /><span>{label}</span>{href === "/alerts" && openAlerts.length > 0 && <b className="nav-badge">{openAlerts.length}</b>}
                </Link>
              ))}
            </div>
          ))}
        </nav>
        <div className="sidebar-foot">Demo environment · simulated sensor data<br />Powered by Convex realtime sync</div>
      </aside>
      <main className="main">
        <header className="topbar">
          <div className="top-left">
            <button className="menu-button" aria-label="Open navigation" onClick={() => setSidebarOpen((open) => !open)}><Menu size={19} /></button>
            <label className="search-box"><Search size={16} /><input placeholder="Search products, racks, sensors…" value={search} onChange={(event) => setSearch(event.target.value)} /></label>
          </div>
          <div className="top-actions">
            <span className="store-chip"><Store size={16} /><span>{data.settings.storeName}</span></span>
            <Link href="/alerts" className="bell-button" aria-label="View alerts"><Bell size={16} />{openAlerts.length > 0 && <em />}</Link>
            <span className="live-chip"><i /> LIVE</span>
            <div className="avatar">SS</div>
          </div>
        </header>
        <div className="content">
          <div className="page-heading">
            <div><p>{copy.eyebrow}</p><h1>{copy.title}</h1><span>{copy.subtitle}</span></div>
            {section === "dashboard" && <div className="heading-actions"><span className="button"><CalendarDays size={14} /> Live demo</span><button className="button primary" disabled={busy !== ""} onClick={() => void run("read-all", () => readAll({}), "Sensor readings refreshed.")}><RefreshCw size={14} /> Refresh sensors</button></div>}
            {section === "reports" && <button className="button" onClick={() => window.print()}><ClipboardList size={14} /> Print summary</button>}
          </div>
          {screen}
        </div>
      </main>
      {notice && <div className="notice" role="status">{notice}</div>}
    </div>
  );
}

function AlertRow({ alert, now, busy, onUpdate }: { alert: Alert; now: number; busy: string; onUpdate: (status: "Acknowledged" | "Resolved") => void }) {
  return (
    <div className="activity-row">
      <span className="activity-icon"><CircleAlert size={15} /></span>
      <span className="activity-copy"><strong>{alert.productName} · {alert.rackName}</strong><small>{alert.description}</small></span>
      <span className="activity-time">{relativeTime(alert.createdAt, now)}</span>
      {alert.status === "Open" && <div className="button-row"><button className="button small" disabled={busy !== ""} onClick={() => onUpdate("Acknowledged")}>Acknowledge</button><button className="button small" disabled={busy !== ""} onClick={() => onUpdate("Resolved")}>Resolve</button></div>}
    </div>
  );
}
