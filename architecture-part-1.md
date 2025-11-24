# OOLIO POS System - Architecture Design

## 1. Core Priciples

- **Local First**: Device is the source of truth while offline
- **Eventual Consistency**: Data syncs shen connectvity returns
- **Simplicity Over Perfection**: Choose solutions we can implement and maintain
- **Performance First**: Optimize for low-end devices (2GB RAM, older ARM processsors)

---

## 2. Data Model

### Core Entities

```
Product
├── id (UUID)
├── name
├── category
├── price
├── available (boolean)
└── modifiers (add-ons, sizes)


Order
├── id (UUID)
├── device_id (which device created it)
├── items (array of OrderItems)
├── status (pending, preparing, ready, completed)
├── total_amount
├── created_at (timestamp)
├── updated_at (timestamp)
├── synced (boolean - has this been sent to server?)
└── sync_attempts (number - for retry logic)

OrderItem
├── id (UUID)
├── product_id
├── quantity
├── selected_modifiers
├── special_notes
└── item_total

PrintJob
├── id (UUID)
├── order_id
├── printer_type (receipt, kitchen, bar)
├── status (queued, printing, completed, failed)
├── content (receipt data)
├── created_at (timestamp)
├── retry_count (for resilience)
└── last_error (for debugging)

SyncLog
├── id (UUID)
├── timestamp
├── action (push, pull)
├── status (success, failed)
├── records_affected
└── error_message (if failed)

```

---

## 3. Storage Strategy: IndexedDB

**Why IndexedDB?**

- Transactions (atomic writes prevent partial data)
- Indexes (fast queries on large product catalogs)
- Offline support (persists even if app crashes)
- ~60MB limit (enough for 1000+ products + order history)
- Works on low-end devices without performance penalty

**Database Structure:**

```
Store: products
├── Index: category
├── Index: name (for search)
└── Index: created_at

Store: orders
├── Index: status
├── Index: created_at
├── Index: synced (boolean - for finding unsync'd orders)
└── Index: device_id

Store: order_items
├── Index: order_id
└── Index: product_id

Store: print_jobs
├── Index: order_id
├── Index: status
├── Index: printer_type
└── Index: created_at

Store: sync_log
├── Index: timestamp
└── Index: action
```

---

## 4. Sync Strategy

### When Does Sync Happen?

1. **On app startup** - Check if online, attempt full sync
2. **On connectivity change** - Listen to `navigator.onLine` events
3. **Manual trigger** - User can manually sync from settings
4. **Periodic** - Every 30 seconds if online (can be adjusted)

### What Gets Synced?

**Push to Server (local → server):**

- Orders where `synced = false`
- Updated order statuses
- Print job confirmations

**Pull from Server (server → local):**

- Updated product catalog
- Order status changes from kitchen display
- Inventory updates

### Conflict Resolution: Last-Write-Wins (LWW)

**How it works:**

- Each record has `updated_at` timestamp (server time when last modified)
- When syncing, compare timestamps
- If local is newer → push to server
- If server is newer → local copy gets overwritten
- If timestamps match → server wins (deterministic tiebreaker)

**Example:**

```
Local Order: {id: '123', status: 'ready', updated_at: 1700000100}
Server Order: {id: '123', status: 'preparing', updated_at: 1700000050}
Result: Local version wins (newer timestamp) → pushed to server
```

**Why LWW?**

- Simple to implement
- No special sync logic needed
- Works well for orders
- Predictable behavior in edge cases

**Acknowledge Limitation:**

- If two devices edit simultaneously (both offline), one change might be lost
- Orders typically modified by one device
- For production, manual conflict resolution UI could be added

---

## 5. Component Architecture

### React Component Structure

```
<App>
├── <OfflineIndicator /> (shows sync status)
├── <Router>
│   ├── <OrderEntry>
│   │   ├── <ProductCatalog /> (searchable, filterable)
│   │   ├── <Cart />
│   │   └── <Checkout />
│   │
│   ├── <OrderStatus /> (view pending/preparing/ready orders)
│   │
│   ├── <PrintQueue /> (view queued print jobs)
│   │
│   └── <Settings>
│       ├── Sync status
│       ├── Manual sync button
│       └── Clear local data
│
├── <SyncEngine /> (background service)
└── <PrintJobProcessor /> (background service)
```

### Key Responsibilities

**OfflineIndicator**: Shows connectivity status and sync health

- Green: Online, synced
- Yellow: Online, syncing
- Red: Offline, unsync'd orders pending

**ProductCatalog**: Browse and search products

- Virtualized list for performance (If we have 1000+ items)
- Category filters
- Search debounced by 150ms
- Pre-load on app start

**Cart**: Manage order items

- Add/remove items
- Modify quantities
- Apply customizations
- Real-time total calculation
- Optimistic UI updates

**SyncEngine** (background): Manages all sync logic

- Watches online/offline events
- Periodic sync attempts
- Retry with exponential backoff (1s, 2s, 4s, 8s, stop)
- Emits events when sync completes

**PrintJobProcessor** (background): Manages print queue

- Watches for new orders
- Creates print jobs for receipt, kitchen, bar
- Sends to thermal printer API
- Handles print failures with retry

---

## 6. Performance Optimizations

### Bundle Size (<200KB gzipped)

- React 18 + essential utilities: ~40KB
- IndexedDB wrapper: ~5KB
- Sync engine: ~8KB
- UI components: ~25KB
- Printing logic: ~10KB
- Other: ~20KB
- **Total: ~108KB** (leaves room for compression)

### Runtime Performance

- **Product catalog**: Virtualized scrolling (only render visible items)
- **Search**: Debounce 150ms + IndexedDB query index
- **Cart updates**: Optimistic UI (show immediately, verify with server)
- **Memory**: Clear order history after 30 days (configurable)
- **DOM**: Minimal re-renders with React.memo on list items

### Low-End Device Considerations

- No animations (smooth but resource-heavy)
- Batch DOM updates
- Pre-compute receipt templates
- Native browser APIs

---

## 7. Data Pruning Strategy

Keep storage lean on 2GB devices:

| Data Type         | Retention      | Action                                  |
| ----------------- | -------------- | --------------------------------------- |
| Completed orders  | 30 days        | Archive to server, delete locally       |
| Voided orders     | 7 days         | Delete                                  |
| Print job history | 14 days        | Delete (keep only active + recent)      |
| Sync logs         | 7 days         | Delete (keep only recent for debugging) |
| Products          | Always current | Update on every sync                    |

**Implementation**: Run cleanup on app start if last cleanup > 24 hours ago

---

## 8. Multi-Device Coordination

**Scenario**: Multiple devices (cashier + kitchen display) sharing order status

### How it works:

1. Cashier takes order on Tablet A → saved to local DB
2. During sync → order pushed to server
3. Kitchen Display (Tablet B) syncs → sees new order
4. Kitchen updates status to "preparing" on Tablet B
5. Tablet B syncs → update pushed to server
6. Tablet A syncs → sees status change, updates locally
7. Cashier sees "preparing" status update automatically

**Real-time Updates** (when online):

- Use polling
- For this implementation: Poll server every 5 seconds for status changes
- Alternatively we can use WebSocket or Server-Sent Events (more complex to implement)

### Shared Thermal Printer Queue

**Scenario**: Cashier A and Kitchen Display B both want to print

```
Order from Cashier A (Tablet A)
├── Receipt print job created
├── Queued on Tablet A's local queue
└── Sent to print service: GET /print/receipt?jobId=xxx

Order from Kitchen (Tablet B)
├── Kitchen ticket print job created
├── Queued on Tablet B's local queue
└── Sent to print service: GET /print/kitchen?jobId=xxx

Print Service (shared printer)
├── Receives receipt request → queues
├── Receives kitchen ticket → queues
└── Prints in order (FIFO)
```

**How we prevent duplicate prints:**

- Each job has unique `jobId`
- Printer service tracks completed jobs
- If job already printed, return success (idempotent)
- Tablets can retry without fear of double-printing

---

## 9. Error Handling & Resilience

### Sync Failures

- Automatic retry: exponential backoff (1s → 2s → 4s → 8s → stop)
- Max 4 retry attempts, then show user notification
- Manual "retry sync" button always available
- Don't block local work (order entry works offline)

### Print Failures

- Retry up to 3 times
- Show error in UI: "Receipt failed to print - tap to retry"
- Fallback: Manual print from print queue view
- Log all failures for debugging

### Data Corruption

- IndexedDB transactions prevent partial writes
- Sync log tracks every operation
- If sync partially fails, next sync will retry

---

## 10. Technical Stack

| Layer         | Technology            | Why                                   |
| ------------- | --------------------- | ------------------------------------- |
| Framework     | React 18 + Vite       | Fast builds, small bundle, familiar   |
| State         | Zustand               | Lightweight alternative to Redux      |
| Persistence   | IndexedDB             | Transactions, indexes, offline        |
| Sync          | Custom engine         | Small, understandable, no black boxes |
| Printing      | ESC/POS via Superbase | Standard thermal printer protocol     |
| Styling       | Modular CSS           | Control the minimalist styling.       |
| Local Network | HTTP polling          | Simple, reliable, works everywhere    |

---
