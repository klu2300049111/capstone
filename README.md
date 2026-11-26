# SmartStock Intelligence

SmartStock Intelligence is a real-time retail inventory and smart-rack management platform built for operational visibility across a supermarket floor. It combines live stock simulation, load-cell sensor workflows, rack health monitoring, restocking operations, analytics, alerts, CSV reporting, and moving-average demand forecasting.

The project is implemented as a Django server-rendered application backed by SQLite. The included demo data and simulator create realistic, continuously changing store operations without requiring physical hardware.

![Status](https://img.shields.io/badge/status-active%20prototype-2563eb)
![Python](https://img.shields.io/badge/Python-3.12%2B-3776ab)
![Django](https://img.shields.io/badge/Django-6.1.3-092e20)
![Database](https://img.shields.io/badge/database-SQLite-003b57)
![License](https://img.shields.io/badge/license-Academic%20prototype-lightgrey)

---

## Table of Contents

- [Product Overview](#product-overview)
- [Implemented Features](#implemented-features)
- [Architecture](#architecture)
- [Technology Stack](#technology-stack)
- [Data Model](#data-model)
- [Request and Data Flow](#request-and-data-flow)
- [Sensor and Simulation Engine](#sensor-and-simulation-engine)
- [Forecasting and Analytics](#forecasting-and-analytics)
- [Project Structure](#project-structure)
- [Getting Started](#getting-started)
- [Demo Setup](#demo-setup)
- [Running the Application](#running-the-application)
- [Application Routes](#application-routes)
- [Configuration](#configuration)
- [Testing](#testing)
- [Reports and Exports](#reports-and-exports)
- [Security](#security)
- [Production Deployment](#production-deployment)
- [Hardware Roadmap](#hardware-roadmap)
- [Limitations](#limitations)
- [Troubleshooting](#troubleshooting)

---

## Product Overview

SmartStock provides a centralized control panel for inventory operations. A single store view shows total units, inventory value, low and empty racks, sensor connectivity, category distribution, recent stock movements, open alerts, and historical trends.

The application is designed around these operational personas:

| Persona | Primary workflow |
|---|---|
| Store manager | Review stock health, inventory value, trends, and replenishment priorities |
| Floor supervisor | Monitor racks, acknowledge alerts, and restock shelf locations |
| Inventory analyst | Analyze movement, category demand, sales signals, and demand forecasts |
| Operations administrator | Configure thresholds, simulation behavior, store details, and sensors |
| Field technician | Check sensor battery, signal quality, packet failures, and offline devices |

---

## Implemented Features

### Dashboard

- Total units and estimated inventory value
- Healthy, low, critical, empty, and offline rack counts
- 1-hour, 3-hour, 24-hour, 7-day, and 90-day chart ranges
- Category stock distribution
- Current rack health
- Recent sensor readings and stock movements
- Live refresh with a 60-second browser polling interval
- Manual “read all sensors” action

### Live Monitoring

- Rack-level status filtering
- Product category filtering
- Rack and product search
- Sensor online/offline state
- Battery and signal information
- Individual sensor read and toggle actions
- Last-updated and measured quantity details

### Rack and Inventory Management

- Rack creation and management
- Product catalog with categories, SKU, unit weight, price, and reorder minimum
- Supplier lead-time metadata
- Rack capacity and empty-weight calibration
- Quantity derived from measured load-cell weight
- Stock status derived from configured thresholds

### Alerts

- Automatic low-stock, critical-stock, empty, sensor-offline, and abnormal-weight alerts
- Open, acknowledged, and resolved alert states
- Automatic alert de-duplication and lifecycle synchronization
- Rack and product context for each alert

### Restocking

- Restock recommendations for low and empty racks
- Supplier and estimated-cost details
- Pending, ordered, shipped, received, and manually restocked workflows
- One-click rack restock action
- Stock movement ledger entry after restocking

### Analytics

- Hourly, daily, weekly, monthly, and valuation series
- Inventory stock delta and valuation delta
- Category and product movement summaries
- Automated empty-point completion for sparse demo datasets
- Live pulse metrics for depletion and restock activity

### Demand Forecasting

- 7-day and 30-day estimated depletion
- Rack stock-cover estimates
- Restock quantity recommendations
- Low, medium, and high risk bands
- 14-day demand projection
- Confidence scores
- 21-day historical movement and 14-day forecast visualization

Forecast outputs are descriptive estimates generated from movement history. They are not trained machine-learning predictions and must not be presented as guaranteed demand forecasts.

### Reporting

- CSV export for inventory summaries
- Browser-ready report selection
- Seeded historical sensor readings and stock movements
- Django Admin-compatible model structure

---

## Architecture

### Current System Architecture

#### System Activity Diagram

This diagram shows the complete operational workflow of the SmartStock system, including user actions, simulator activity, sensor validation, inventory updates, alert handling, analytics, and reporting.

```mermaid
flowchart TD
    Start(["Start"])

    subgraph UserLane["Store User / Administrator"]
        Login["Open SmartStock in a Web Browser"]
        Choose["Choose an Operation"]
        Dashboard["View Dashboard"]
        Monitor["Monitor Racks and Sensors"]
        RestockAction["Request or Perform Restock"]
        AlertAction["Acknowledge or Resolve Alert"]
        Settings["Change Store Settings"]
        Report["Generate Inventory CSV Report"]
        UserEnd(["End User Session"])
    end

    subgraph ServerLane["Django Application"]
        Route["Receive HTTP Request"]
        LoadContext["Load Store, Rack, Product, and Alert Context"]
        ParseAction["Identify the Requested Operation"]
        UpdateSettings["Validate and Save Settings"]
        ProcessRestock["Update Rack Quantity and Create Restock Movement"]
        UpdateAlert["Update Alert Status"]
        BuildPage["Build Page Context"]
        Export["Build CSV Response"]
    end

    subgraph SensorLane["Sensor and Simulation System"]
        Simulator["Background Simulator Starts"]
        Tick["Wait for the Next Simulation Tick"]
        TickReady{"Tick due<br/>or paused?"}
        Generate["Generate a Weight Reading"]
        Reading{"Sensor<br/>online?"}
        Offline["Create an Offline Sensor Event"]
        Gateway["Mock Sensor Gateway Adds<br/>Normal Noise or an Abnormal Packet"]
    end

    subgraph DomainLane["Inventory Domain Services"]
        Validate["Validate Weight"]
        WeightValid{"Weight within<br/>calibrated limits?"}
        Reject["Reject Abnormal Reading"]
        Convert["Convert Weight into Unit Quantity"]
        QuantityChanged{"Quantity<br/>changed?"}
        CreateMovement["Create a Stock Movement"]
        UpdateRack["Update Rack Weight and Status"]
        CheckThreshold{"Stock below<br/>configured threshold?"}
        SyncAlert["Create or Update Alert"]
        ResolveAlert["Resolve Previously Active Alert"]
    end

    subgraph DataLane["Database and Analytics"]
        SaveReading["Save Sensor Reading"]
        SaveRack["Save Rack State"]
        SaveMovement["Save Stock Movement"]
        SaveAlert["Save Alert"]
        SavePulse["Create Stock Pulse"]
        SaveSnapshot["Update Hourly Snapshot"]
        UpdateState["Update Simulator State"]
        Aggregate["Aggregate Totals and Categories"]
        Chart["Prepare Chart and KPI Data"]
        Forecast["Calculate Moving-Average Forecast"]
    end

    subgraph OutputLane["System Output"]
        Render["Render Dashboard or Operation Page"]
        Notify["Display Alerts and Status Messages"]
        LiveUpdate["Refresh Live Chart"]
        Download["Download CSV File"]
        End(["End"])
    end

    Start --> Login
    Login --> Choose

    Choose -->|"View dashboard"| Dashboard
    Choose -->|"View or toggle sensors"| Monitor
    Choose -->|"Restock rack"| RestockAction
    Choose -->|"Acknowledge / resolve"| AlertAction
    Choose -->|"Change configuration"| Settings
    Choose -->|"Export data"| Report

    Dashboard --> Route
    Monitor --> Route
    RestockAction --> Route
    AlertAction --> Route
    Settings --> Route
    Report --> Route

    Route --> LoadContext
    LoadContext --> ParseAction

    ParseAction -->|"Dashboard or monitoring"| BuildPage
    ParseAction -->|"Restock"| ProcessRestock
    ParseAction -->|"Alert action"| UpdateAlert
    ParseAction -->|"Settings"| UpdateSettings
    ParseAction -->|"CSV report"| Export

    ProcessRestock --> UpdateRack
    ProcessRestock --> CreateMovement
    UpdateAlert --> SaveAlert
    UpdateSettings --> SaveRack
    Export --> Download

    Simulator --> Tick
    Tick --> TickReady
    TickReady -->|"Not due or simulator paused"| Tick
    TickReady -->|"Due"| Reading

    Reading -->|"No"| Offline
    Offline --> SaveReading
    Offline --> SyncAlert

    Reading -->|"Yes"| Generate
    Generate --> Gateway
    Gateway --> Validate

    Validate --> WeightValid
    WeightValid -->|"No"| Reject
    Reject --> SaveReading
    Reject --> SyncAlert

    WeightValid -->|"Yes"| Convert
    Convert --> QuantityChanged
    QuantityChanged -->|"No"| SaveReading
    QuantityChanged -->|"Yes"| CreateMovement
    CreateMovement --> SaveMovement
    SaveMovement --> UpdateRack
    SaveReading --> UpdateRack

    UpdateRack --> SaveRack
    SaveRack --> CheckThreshold
    CheckThreshold -->|"No"| ResolveAlert
    CheckThreshold -->|"Yes"| SyncAlert
    ResolveAlert --> SaveAlert
    SyncAlert --> SaveAlert

    SaveAlert --> SavePulse
    SavePulse --> SaveSnapshot
    SaveSnapshot --> UpdateState
    UpdateState --> Aggregate
    Aggregate --> Chart
    Aggregate --> Forecast
    Chart --> LiveUpdate
    Forecast --> BuildPage

    BuildPage --> Render
    Render --> Notify
    Notify --> LiveUpdate
    LiveUpdate --> Choose
    Download --> Choose

    Choose -->|"Exit application"| UserEnd
    UserEnd --> End

    classDef startEnd fill:#111827,stroke:#111827,color:#ffffff,stroke-width:2px
    classDef activity fill:#eff6ff,stroke:#2563eb,color:#111827,stroke-width:1.5px
    classDef decision fill:#fff7ed,stroke:#ea580c,color:#111827,stroke-width:2px
    classDef storage fill:#ecfdf5,stroke:#059669,color:#111827,stroke-width:2px
    classDef output fill:#faf5ff,stroke:#7c3aed,color:#111827,stroke-width:1.5px

    class Start,UserEnd,End startEnd
    class Login,Choose,Dashboard,Monitor,RestockAction,AlertAction,Settings,Report,Route,LoadContext,ParseAction,UpdateSettings,ProcessRestock,UpdateAlert,BuildPage,Export,Simulator,Tick,Generate,Offline,Gateway,Validate,Reject,Convert,CreateMovement,UpdateRack,SyncAlert,ResolveAlert activity
    class TickReady,Reading,WeightValid,QuantityChanged,CheckThreshold decision
    class SaveReading,SaveRack,SaveMovement,SaveAlert,SavePulse,SaveSnapshot,UpdateState,Aggregate,Chart,Forecast storage
    class Render,Notify,LiveUpdate,Download output
```

#### Component Architecture

```mermaid
flowchart LR
    Browser["Browser UI\nHTML + CSS + JavaScript"]
    Django["Django 6 Application\nServer-rendered views"]
    Services["Domain Services"]
    ORM["Django ORM"]
    SQLite[("SQLite Database")]
    Simulator["Background Demo Simulator"]
    Gateway["Mock Sensor Gateway"]
    Charts["Chart and Data Endpoints"]

    Browser -->|"HTTP/GET/POST"| Django
    Browser <-->|"JSON polling"| Charts
    Django --> Services
    Charts --> Services
    Simulator --> Gateway
    Gateway --> Services
    Services --> ORM
    ORM --> SQLite
    Django -->|"Templates"| Browser
```

### Logical Architecture

```mermaid
flowchart TB
    subgraph Presentation["Presentation Layer"]
        Templates["Django Templates"]
        CSS["Static CSS"]
        JS["Vanilla JavaScript"]
        Icons["Lucide Icons"]
    end

    subgraph Application["Application and Domain Layer"]
        Views["core/views.py"]
        Inventory["Inventory and Ledger Service"]
        Analytics["Analytics Service"]
        Forecast["Forecast Service"]
        Simulator["Simulation Service"]
        Gateway["Sensor Gateway"]
    end

    subgraph Data["Persistence and Seed Layer"]
        Models["Django Models"]
        Seed["seed_data Management Command"]
        SQLite[("db.sqlite3")]
    end

    Templates --> Views
    CSS --> Templates
    JS --> Views
    Views --> Inventory
    Views --> Analytics
    Views --> Forecast
    Simulator --> Gateway
    Gateway --> Inventory
    Inventory --> Models
    Analytics --> Models
    Forecast --> Models
    Models --> SQLite
    Seed --> Models
```

### Layer Responsibilities

| Layer | Responsibility |
|---|---|
| Presentation | Render store pages, navigation, charts, status cards, and action controls |
| URL routing | Map browser and JSON endpoints to Django views |
| Application views | Assemble page context and handle rack, sensor, alert, restock, and settings actions |
| Domain services | Validate weight readings, calculate stock, synchronize alerts, build analytics, forecast demand, and run simulation |
| Persistence | Store catalog, rack, supplier, sensor, movement, snapshot, alert, and restock records |
| Simulator | Produce realistic rack movement and sensor packets for the demo |

The application is intentionally implemented as a modular Django monolith. This keeps setup simple for a capstone or small deployment while preserving service boundaries that can later be split into APIs or microservices.

### Targeted Production Evolution

```mermaid
flowchart LR
    Device["Smart Rack Controllers\nESP32 / STM32 + HX711"]
    Broker["MQTT Broker"]
    Ingest["Ingestion API"]
    Queue["Message Queue"]
    Worker["Sensor Processing Workers"]
    PostgreSQL[("PostgreSQL")]
    Redis[("Redis Cache")]
    Django["Django Application"]
    CDN["Static Asset CDN"]
    Browser["Store Operations Portal"]

    Device -->|"MQTT/TLS"| Broker
    Broker --> Ingest
    Ingest --> Queue
    Queue --> Worker
    Worker --> PostgreSQL
    Django --> PostgreSQL
    Django --> Redis
    CDN --> Browser
    Browser -->|"HTTPS"| Django
```

This deployment diagram represents the recommended real-world direction. It is not currently implemented in the repository.

---

## Technology Stack

| Component | Technology |
|---|---|
| Backend | Python, Django 6.1.3 |
| Database | SQLite 3 for local/demo use |
| Frontend | Django templates, HTML5, CSS3, JavaScript |
| Icons | Lucide |
| Charts | Custom SVG and JavaScript |
| Sensor simulation | Python daemon thread and mock gateway |
| Weight conversion | Decimal-based unit conversion |
| Data export | Python CSV module |
| Test framework | Django TestCase |

No separate frontend build system or JavaScript package installation is required.

---

## Data Model

```mermaid
erDiagram
    SUPPLIER ||--o{ PRODUCT : supplies
    PRODUCT ||--o{ RACK : displayed_on
    RACK ||--o{ SENSOR_READING : generates
    RACK ||--o{ STOCK_MOVEMENT : records
    RACK ||--o{ RESTOCK_REQUEST : receives
    RACK ||--o{ ALERT : raises
    PRODUCT ||--o{ RESTOCK_REQUEST : orders
    SUPPLIER ||--o{ RESTOCK_REQUEST : fulfills

    SUPPLIER {
        int id PK
        string name
        string contact
        int lead_days
    }

    PRODUCT {
        int id PK
        string product_id UK
        string name
        string category
        string sku UK
        decimal unit_price
        decimal unit_weight
        int minimum_stock
        int supplier_id FK
    }

    RACK {
        int id PK
        string rack_id UK
        string name
        string section
        int product_id FK
        string sensor_id UK
        int capacity
        decimal empty_weight
        decimal measured_weight
        string status
        bool sensor_online
        int battery
        int signal
        datetime last_updated
    }

    SENSOR_READING {
        int id PK
        int rack_id FK
        decimal measured_weight
        int quantity
        datetime timestamp
        bool successful
        bool simulated
        string note
    }

    STOCK_MOVEMENT {
        int id PK
        int rack_id FK
        int quantity_change
        int quantity_after
        string movement_type
        datetime timestamp
        bool simulated
    }

    RESTOCK_REQUEST {
        int id PK
        int product_id FK
        int rack_id FK
        int quantity
        string status
        int supplier_id FK
        decimal estimated_cost
    }

    ALERT {
        int id PK
        int rack_id FK
        string alert_type
        string severity
        string description
        string status
        datetime created_at
    }

    HOURLY_SNAPSHOT {
        int id PK
        datetime timestamp UK
        int total_stock
        int depletion
        int restock
        decimal inventory_value
        int low_count
        int empty_count
    }

    STOCK_PULSE {
        int id PK
        datetime timestamp
        int total_stock
        int depletion
        int restock
        decimal inventory_value
    }
```

### State Models

`StoreSetting` holds the store name, location, currency, thresholds, and simulation timing.

`SimulatorState` tracks the last and next tick, total cycles, successful packets, failed packets, and pause state.

### Quantity Calculation

For a rack equipped with a load cell:

```text
raw quantity = (measured weight - empty rack weight) / product unit weight
quantity     = rounded whole units, clamped between 0 and rack capacity
```

The quantity property is based on decimal arithmetic to avoid floating-point rounding inconsistencies.

---

## Request and Data Flow

### Page Request

```mermaid
sequenceDiagram
    participant User
    participant Browser
    participant Django
    participant Service
    participant SQLite

    User->>Browser: Open dashboard
    Browser->>Django: GET /
    Django->>SQLite: Load racks, products, alerts, movements
    SQLite-->>Django: Records
    Django->>Service: Calculate totals and category distribution
    Service-->>Django: Aggregated context
    Django-->>Browser: Rendered HTML
    Browser-->>User: Dashboard UI
```

### Live Chart Update

```mermaid
sequenceDiagram
    participant Browser
    participant JSONEndpoint
    participant Analytics
    participant SQLite

    Browser->>JSONEndpoint: GET /api/dashboard/market/?range=1h
    JSONEndpoint->>SQLite: Read pulses and store totals
    SQLite-->>Analytics: Snapshot records
    Analytics-->>JSONEndpoint: Series and current KPI payload
    JSONEndpoint-->>Browser: JSON
    Browser->>Browser: Refresh SVG chart and summary cards
```

The dashboard refreshes once per minute. Range switches immediately request the selected series.

### Sensor Reading

```mermaid
sequenceDiagram
    participant Action
    participant Gateway
    participant InventoryService
    participant Rack
    participant Ledger
    participant Alerts

    Action->>Gateway: Request simulated or physical weight
    Gateway-->>InventoryService: Measured weight
    InventoryService->>InventoryService: Validate weight and range
    InventoryService->>Rack: Update measured weight and status
    InventoryService->>Ledger: Store sensor reading
    InventoryService->>Ledger: Store stock movement if quantity changed
    InventoryService->>Alerts: Resolve or create stock alerts
    InventoryService-->>Action: Quantity and status
```

---

## Sensor and Simulation Engine

### Mock Sensor Gateway

`MockSensorGateway` emulates the behavior of a rack load-cell gateway:

- Converts a target quantity into a measured weight
- Adds small noise to mimic shelf vibration
- Produces a deliberately abnormal weight packet for failed-read testing
- Marks readings as simulated

### Background Simulator

The app starts a daemon simulation thread for `runserver` when the autoreload process is ready. The cycle interval is configured by `StoreSetting.poll_interval`.

Every cycle:

1. Checks whether the simulator is paused.
2. Updates a bounded number of online racks.
3. Applies randomized depletion.
4. Creates heartbeats for untouched racks.
5. Occasionally injects an abnormal sensor packet.
6. Occasionally replenishes a low-stock rack.
7. Records offline-rack misses.
8. Creates a `StockPulse`.
9. Updates or creates the hourly snapshot.
10. Advances `SimulatorState`.

The simulator uses a lock to prevent overlapping ticks and closes stale database connections at the end of a cycle.

### Inventory Write Path

`commit_weight()` is the central inventory write function. It:

- Rejects readings below the calibrated empty weight
- Rejects readings above 108 percent of calculated capacity
- Records both successful and failed packets
- Updates battery and signal telemetry when supplied
- Derives the quantity
- Creates a stock movement only when quantity changes
- Synchronizes low, critical, empty, offline, and abnormal-weight alerts

This service boundary is also suitable for a future `/api/sensors/ingest/` endpoint.

---

## Forecasting and Analytics

### Demand Estimation

The forecasting service reads outbound `StockMovement` records from the last 30 days. It calculates:

- Date-level depletion by rack
- Weekday and weekend movement
- 7-day average demand
- Weekend demand factor
- Estimated stock-cover days
- 14-day replenishment target
- Confidence from sample variability

Example:

```text
daily demand = mean of the last 7 available daily depletion values
cover days   = current quantity / daily demand
recommended  = target stock minus current quantity
```

### Confidence Score

The confidence score is not a statistical probability of a trained model. It is a transparent heuristic based on sample count and coefficient-of-variation:

- Fewer than four samples: base score 58
- Stable history: higher score
- Highly variable history: lower score
- Final range: 55 to 92

This limitation is visible in the UI and should be stated in presentations.

---

## Project Structure

```text
Capstone/
├── core/
│   ├── management/
│   │   └── commands/
│   │       └── seed_data.py       # Rebuilds demo data and 90-day history
│   ├── migrations/                # Database schema migrations
│   ├── services/
│   │   ├── analytics.py           # KPI and chart aggregation
│   │   ├── forecast.py            # Moving-average demand estimates
│   │   ├── gateway.py             # Mock sensor gateway
│   │   ├── inventory.py           # Weight validation and stock ledger
│   │   └── simulation.py          # Background live-demo engine
│   ├── static/core/               # CSS and JavaScript assets
│   ├── templates/core/            # Server-rendered application pages
│   ├── admin.py
│   ├── apps.py                    # Simulator startup hook
│   ├── context_processors.py
│   ├── models.py                  # Data models
│   ├── navigation.py
│   ├── tests.py
│   └── views.py                   # HTTP views and actions
├── smartstock/
│   ├── settings.py
│   ├── urls.py
│   ├── asgi.py
│   └── wsgi.py
├── db.sqlite3
├── manage.py
└── README.md
```

---

## Getting Started

### Prerequisites

- Windows 10/11, macOS, or Linux
- Python 3.12 or later
- Git
- Recommended: Visual Studio Code

### Clone and Create a Virtual Environment

```powershell
git clone <repository-url>
cd Capstone
py -3.12 -m venv .venv
.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
python -m pip install django==6.1.3
```

For Command Prompt:

```bat
.venv\Scripts\activate.bat
```

For macOS or Linux:

```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install django==6.1.3
```

### Apply Database Migrations

```powershell
python manage.py migrate
```

If `.venv` is already available, it can be used directly:

```powershell
.venv\Scripts\python.exe manage.py migrate
```

---

## Demo Setup

The seed command recreates a consistent FreshMart Central demo store. It removes all existing application demo data before seeding:

- 36 products
- Multiple suppliers
- 28 representative racks
- 90 days of hourly store snapshots
- 30 days of sensor-reading history
- Stock movements
- Alerts
- Restock requests
- Simulator state

Run:

```powershell
.venv\Scripts\python.exe manage.py seed_data
```

This command is destructive only to application records. Back up `db.sqlite3` before running it if you changed demo data.

### Optional Django Admin

Create an administrator:

```powershell
.venv\Scripts\python.exe manage.py createsuperuser
```

Open `http://127.0.0.1:8000/admin/`.

The admin site is available, although the domain models are not yet individually registered in `core/admin.py`.

---

## Running the Application

Start the Django development server:

```powershell
.venv\Scripts\python.exe manage.py runserver
```

Open:

```text
http://127.0.0.1:8000/
```

The first server process starts the background simulator. Django’s reload process ensures the simulator starts only in the reloader worker.

To stop the simulator and server, press `Ctrl+C` in the terminal.

---

## Application Routes

| Route | Name | Description |
|---|---|---|
| `/` | dashboard | Store overview and live charts |
| `/monitoring/` | monitoring | Rack and sensor monitoring |
| `/racks/` | racks | Rack management |
| `/inventory/` | inventory | Product catalog |
| `/analytics/` | analytics | Stock and sales analytics |
| `/sales/` | sales | Sales and movement view |
| `/forecasting/` | forecasting | Demand forecasting |
| `/alerts/` | alerts | Alert operations |
| `/restocking/` | restocking | Replenishment operations |
| `/sensors/` | sensors | Sensor health |
| `/reports/` | reports | Report selection |
| `/settings/` | settings | Store configuration |
| `/admin/` | admin | Django administration |

### JSON Endpoints

| Route | Description |
|---|---|
| `/api/dashboard/market/?range=1h` | Dashboard chart data and current totals |
| `/api/analytics/live/` | Live analytics pulse |
| `/action/reading/<rack_id>/` | Generate one rack reading |
| `/action/reading-all/` | Generate readings for all online racks |

Other action routes handle sensor toggling, restocking, and alert lifecycle changes.

---

## Configuration

The primary settings are in `smartstock/settings.py`.

Set `DJANGO_SECRET_KEY` in the environment for deployments. Without it, the application uses a local-development-only fallback.

```python
DEBUG = True
ALLOWED_HOSTS = ['localhost', '127.0.0.1']
TIME_ZONE = 'UTC'
```

Production settings should include:

- A strong random `SECRET_KEY` from an environment variable
- `DEBUG = False`
- An explicit production `ALLOWED_HOSTS`
- HTTPS-only cookies and security headers
- PostgreSQL or another production database
- Environment-controlled static and media storage
- A production WSGI or ASGI server

Store-level settings are maintained through the `/settings/` page:

- Store name
- Store location
- Currency
- Simulation speed
- Poll interval
- Low-stock threshold
- Critical-stock threshold

---

## Testing

Run all tests:

```powershell
.venv\Scripts\python.exe manage.py test
```

Run the core application tests only:

```powershell
.venv\Scripts\python.exe manage.py test core
```

Current tests cover:

- 1-hour dashboard range
- Unsupported dashboard range validation
- Sparse analytics history completion
- Live analytics endpoint payload

### Recommended Test Expansion

For a real-world release, add tests for:

1. Empty and capacity-bound weight readings
2. Abnormal packet rejection
3. Stock movement ledger integrity
4. Alert lifecycle synchronization
5. Restock quantity and cost calculations
6. Simulator pause and tick throttling
7. Simultaneous stock updates
8. Forecast calculations with sparse history
9. CSV exports
10. Settings validation

---

## Reports and Exports

The export route writes an inventory CSV containing:

- Rack ID
- Product name
- Category
- Derived quantity
- Rack status
- Sensor ID

Example:

```text
/reports/csv/Inventory-Summary/
```

The report module can be extended with dedicated movement, rack-performance, low-stock, sensor-health, and restocking exports.

---

## Security

The current release is a local academic/demo application. Before public deployment:

- Replace the checked-in Django secret key
- Turn off debug mode
- Configure allowed hosts
- Add authentication and role-based authorization
- Protect inventory and sensor actions with CSRF and permission checks
- Add rate limiting
- Store secrets in environment variables or a secret manager
- Add sensor-device authentication
- Sign or encrypt sensor payloads
- Use HTTPS everywhere
- Add audit logging for every stock mutation
- Use database transactions for restock and sensor commits
- Add monitoring and alerting for application failures

The active Django middleware already provides standard CSRF, session, and security protections, but the demo routes do not currently enforce per-user roles.

---

## Production Deployment

For a production-like deployment:

1. Use PostgreSQL instead of SQLite.
2. Serve Django through Gunicorn or Uvicorn behind a reverse proxy.
3. Use Nginx or Caddy for TLS and static assets.
4. Run Celery/Redis for scheduled and asynchronous sensor jobs.
5. Replace SQLite with a managed database and automated backups.
6. Use Redis or PostgreSQL for cache, locks, and job coordination.
7. Run migrations before deploying application instances.
8. Run the seed command only in a demo environment.
9. Collect static files and serve them through a CDN.
10. Export application metrics and structured logs.
11. Add application, database, and sensor-health health checks.

Example environment variables:

```text
DJANGO_SECRET_KEY=<strong-random-secret>
DJANGO_DEBUG=false
DJANGO_ALLOWED_HOSTS=inventory.example.com
DATABASE_URL=postgresql://user:password@host:5432/smartstock
REDIS_URL=redis://host:6379/0
```

The repository does not currently include Docker or environment-variable configuration. These are recommended infrastructure additions rather than implemented features.

---

## Hardware Roadmap

The repository already contains a domain-level gateway abstraction and a mock implementation. A physical rack can be integrated by preserving the existing inventory write path.

Recommended device architecture:

```text
ESP32 or STM32
  -> HX711 load cell
  -> Local sampling and timestamp
  -> Signed MQTT/HTTPS packet
  -> Device-authenticated ingest API
  -> Server-side validation
  -> commit_weight()
  -> stock movement and alerts
```

Suggested ingest payload:

```json
{
  "sensor_id": "SNS-001",
  "device_timestamp": "2026-11-24T16:30:26Z",
  "measured_weight": 21.320,
  "battery": 88,
  "signal": 92,
  "sequence": 18421
}
```

A physical-device implementation must add:

- Device registration
- API or MQTT authentication
- Sequence and replay protection
- Idempotency
- NTP/clock validation
- Weight calibration APIs
- Firmware-over-the-air updates
- Offline buffering
- Hardware heartbeat monitoring

No device ingest endpoint is implemented yet. The `MockSensorGateway` is the active sensor source.

---

## Limitations

The following items are real limitations of the current codebase:

- SQLite is used for persistence
- Demo data is fictional and not linked to real store transactions
- Physical sensors are not connected
- The simulator uses in-process Python threads
- Forecasting uses moving averages and heuristics
- Sales values are derived from rack movement and stock data rather than a POS transaction system
- Authentication and role management are not application-specific
- Django Admin model registration is incomplete
- Report export is limited to CSV
- Live updates use browser polling instead of WebSockets
- The settings page does not expose every internal configuration field
- Deployment files and production environment templates are not included

These limitations should be disclosed in demos, reports, and academic presentations.

---

## Troubleshooting

### Database Locked

Stop additional Django processes and make sure no migration or seed command is running. Restart with:

```powershell
.venv\Scripts\python.exe manage.py runserver
```

### Migrations Do Not Apply

```powershell
.venv\Scripts\python.exe manage.py makemigrations core
.venv\Scripts\python.exe manage.py migrate
```

### Pages Are Empty

Run:

```powershell
.venv\Scripts\python.exe manage.py seed_data
```

Then restart the server.

### Simulator Is Not Updating

1. Confirm the server was started with `runserver`.
2. Check that `SimulatorState.paused` is false.
3. Confirm `poll_interval` is at least 10 seconds.
4. Confirm at least one rack has `sensor_online=True`.
5. Restart Django after changing app startup state.

### Static Files or Icons Do Not Load

Check browser network access to Lucide from the external CDN. If internet access is unavailable, self-host the Lucide bundle and update `core/templates/core/base.html`.

### Forecast Has No History

Run `seed_data` or create `StockMovement` records with negative `quantity_change` values and a valid rack.

---

## License

This repository is intended for academic demonstration and prototyping. Add the appropriate license before distributing the application as open source or a production commercial product.
