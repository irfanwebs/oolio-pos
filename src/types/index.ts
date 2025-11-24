// ============================================================================
// Core Types
// ============================================================================

/**
 * Product in the catalog
 */
export interface Product {
	id: string;
	name: string;
	category: string;
	price: number;
	description?: string;
	available: boolean;
	created_at: number;
	updated_at: number;
}

/**
 * Individual item in an order
 */
export interface OrderItem {
	id: string;
	order_id: string;
	product_id: string;
	product_name: string;
	product_price: number;
	quantity: number;
	selected_modifiers: string[];
	special_notes: string;
	item_total: number;
}

/**
 * Order status progression
 */
export type OrderStatus =
	| 'pending'
	| 'preparing'
	| 'ready'
	| 'completed'
	| 'voided';

/**
 * Complete order record
 */
export interface Order {
	id: string;
	device_id: string;
	status: OrderStatus;
	total_amount: number;
	created_at: number;
	updated_at: number;
	synced: boolean;
	sync_attempts: number;
}

/**
 * Print job status
 */
export type PrintJobStatus =
	| 'queued'
	| 'printing'
	| 'completed'
	| 'failed'
	| 'retry_scheduled';

/**
 * Type of printer
 */
export type PrinterType = 'receipt' | 'kitchen' | 'bar';

/**
 * Print job record
 */
export interface PrintJob {
	id: string;
	order_id: string;
	printer_type: PrinterType;
	status: PrintJobStatus;
	content: string; // ESC/POS commands
	created_at: number;
	retry_count: number;
	last_error?: string;
}

/**
 * Sync log entry
 */
export interface SyncLog {
	id?: number;
	timestamp: number;
	action: 'push' | 'pull' | 'sync';
	status: 'success' | 'failed';
	records_affected: number;
	error_message?: string;
}

// ============================================================================
// Cart and Order Entry Types
// ============================================================================

/**
 * Item in shopping cart (before checkout)
 */
export interface CartItem {
	id: string;
	product_id: string;
	product_name: string;
	product_price: number;
	quantity: number;
	modifiers: string[];
	notes: string;
}

/**
 * Result of order creation
 */
export interface CreateOrderResult {
	order: Order;
	items: OrderItem[];
}

// ============================================================================
// Sync Types
// ============================================================================

/**
 * Sync status snapshot
 */
export interface SyncStatus {
	status: 'idle' | 'syncing' | 'online' | 'offline';
	isSyncing: boolean;
	lastSyncTime: number | null;
	isOnline: boolean;
}

/**
 * Result of sync operation
 */
export interface SyncResult {
	count: number;
	success: boolean;
}

/**
 * Merge result from conflict resolution
 */
export interface MergeResult {
	merged: number;
	conflicts: number;
	skipped: number;
}

/**
 * Sync event data
 */
export interface SyncEvent {
	eventType: string;
	[key: string]: unknown;
}

// ============================================================================
// Print Queue Types
// ============================================================================

/**
 * Print job creation request
 */
export interface CreatePrintJobRequest {
	order_id: string;
	printer_type: PrinterType;
	content: string;
}

/**
 * Print job statistics
 */
export interface PrintJobStats {
	queued: number;
	printing: number;
	completed: number;
	failed: number;
}

// ============================================================================
// Hook Return Types
// ============================================================================

/**
 * Return type for useOrder hook
 */
export interface UseOrderReturn {
	// State
	cart: CartItem[];
	cartTotal: number;
	cartItemCount: number;
	currentOrder: Order | null;
	orders: Order[];
	loading: boolean;
	error: string | null;

	// Cart operations
	addToCart: (
		product: Product,
		quantity?: number,
		modifiers?: string[],
		notes?: string
	) => void;
	updateCartItem: (itemId: string, updates: Partial<CartItem>) => void;
	removeFromCart: (itemId: string) => void;
	clearCart: () => void;

	// Order operations
	checkoutOrder: () => Promise<Order | null>;
	updateOrderStatus: (
		orderId: string,
		status: OrderStatus
	) => Promise<Order | undefined>;
	loadOrders: () => Promise<void>;

	// Queries
	getPendingOrders: () => Order[];
	getPreparingOrders: () => Order[];
	getReadyOrders: () => Order[];
	getCompletedOrders: () => Order[];
	getOrdersByStatus: (status: OrderStatus) => Order[];

	// Utilities
	setError: (error: string | null) => void;
}

/**
 * Return type for useProducts hook
 */
export interface UseProductsReturn {
	// State
	products: Product[];
	allProducts: Product[];
	categories: string[];
	selectedCategory: string | null;
	searchQuery: string;
	loading: boolean;
	error: string | null;

	// Operations
	handleSearch: (query: string) => void;
	handleCategoryChange: (category: string) => void;
	clearFilters: () => void;
	loadProducts: () => Promise<void>;
	getProduct: (productId: string) => Product | undefined;
}

// ============================================================================
// API Request/Response Types
// ============================================================================

/**
 * Batch order sync request
 */
export interface BatchOrderSyncRequest {
	orders: Order[];
}

/**
 * Batch order sync response
 */
export interface BatchOrderSyncResponse {
	success: boolean;
	synced_count: number;
}

/**
 * API response for orders
 */
export interface OrdersApiResponse {
	orders: Order[];
}

/**
 * API response for products
 */
export interface ProductsApiResponse {
	products: Product[];
}

// ============================================================================
// Event Listener Types
// ============================================================================

/**
 * Generic data change event
 */
export interface DataChangeEvent<T> {
	action: 'created' | 'updated' | 'deleted';
	data: T;
}

/**
 * Print job change event
 */
export interface PrintJobChangeEvent {
	eventType: string;
	[key: string]: unknown;
}

// ============================================================================
// Storage and Transaction Types
// ============================================================================

/**
 * Database store names
 */
export type StoreName =
	| 'products'
	| 'orders'
	| 'order_items'
	| 'print_jobs'
	| 'sync_log';

/**
 * Query function type for transactions
 */
export type QueryFunction<T> = (store: IDBObjectStore) => IDBRequest<T>;

// ============================================================================
// Component Props Types
// ============================================================================

/**
 * Props for OrderEntry component
 */
export interface OrderEntryProps {
	order: UseOrderReturn;
	products: UseProductsReturn;
	deviceId: string;
}

/**
 * Props for Cart component
 */
export interface CartProps {
	cart: CartItem[];
	cartTotal: number;
	cartItemCount: number;
	onUpdateItem: (itemId: string, updates: Partial<CartItem>) => void;
	onRemoveItem: (itemId: string) => void;
	onClearCart: () => void;
	onCheckout: () => void;
	isProcessing: boolean;
}

/**
 * Props for ProductCatalog component
 */
export interface ProductCatalogProps {
	products: UseProductsReturn;
	onSelectProduct: (product: Product) => void;
}

/**
 * Props for OrderStatus component
 */
export interface OrderStatusProps {
	order: UseOrderReturn;
}

/**
 * Props for PrintQueue component
 */
export interface PrintQueueProps {
	printJobManager: PrintJobManagerInterface;
}

/**
 * Props for Settings component
 */
export interface SettingsProps {
	syncEngine: SyncEngineInterface;
	dataStore: OfflineDataStoreInterface;
}

/**
 * Props for OfflineIndicator component
 */
export interface OfflineIndicatorProps {
	syncEngine: SyncEngineInterface;
}

// ============================================================================
// Service Interfaces
// ============================================================================

/**
 * Offline data store interface
 */
export interface OfflineDataStoreInterface {
	init(): Promise<void>;

	// Query operations
	getProduct(id: string): Promise<Product | undefined>;
	getAllProducts(): Promise<Product[]>;
	searchProducts(query: string): Promise<Product[]>;
	getProductsByCategory(category: string): Promise<Product[]>;

	getOrder(id: string): Promise<Order | undefined>;
	getAllOrders(): Promise<Order[]>;
	getOrdersByStatus(status: OrderStatus): Promise<Order[]>;
	getUnsyncedOrders(): Promise<Order[]>;
	getOrderItems(orderId: string): Promise<OrderItem[]>;

	getPrintJobs(status?: PrintJobStatus): Promise<PrintJob[]>;
	getPrintJobsByPrinter(printerType: PrinterType): Promise<PrintJob[]>;

	// Write operations
	createProduct(product: Partial<Product>): Promise<Product>;
	updateProduct(id: string, updates: Partial<Product>): Promise<Product>;

	createOrder(order: Partial<Order>, deviceId: string): Promise<Order>;
	updateOrder(id: string, updates: Partial<Order>): Promise<Order>;
	markOrderSynced(orderId: string): Promise<Order>;
	incrementSyncAttempts(orderId: string): Promise<Order>;

	createOrderItem(item: Partial<OrderItem>): Promise<OrderItem>;
	createPrintJob(job: Partial<PrintJob>): Promise<PrintJob>;
	updatePrintJob(id: string, updates: Partial<PrintJob>): Promise<PrintJob>;

	// Transactions
	createOrderWithItems(
		orderData: Partial<Order>,
		items: Partial<OrderItem>[],
		deviceId: string
	): Promise<CreateOrderResult>;

	// Sync and merge
	mergeServerData(
		storeName: StoreName,
		serverRecords: unknown[]
	): Promise<MergeResult>;
	logSync(
		action: string,
		status: 'success' | 'failed',
		recordsAffected?: number,
		errorMessage?: string
	): Promise<void>;
	getSyncLog(limit?: number): Promise<SyncLog[]>;

	// Data management
	pruneData(): Promise<{ deleted: number }>;

	// Event listeners
	onDataChange<T>(
		storeName: string,
		callback: (change: DataChangeEvent<T>) => void
	): () => void;
}

/**
 * Sync engine interface
 */
export interface SyncEngineInterface {
	init(): void;
	sync(): Promise<void>;
	manualSync(): Promise<void>;
	getSyncStatus(): SyncStatus;
	getSyncHistory(limit?: number): Promise<SyncLog[]>;
	onSyncStatusChange(callback: (data: SyncStatus) => void): () => void;
	onSyncEvent(callback: (data: SyncEvent) => void): () => void;
	destroy(): void;
}

/**
 * Print job manager interface
 */
export interface PrintJobManagerInterface {
	createPrintJobsForOrder(
		order: Order,
		items: OrderItem[]
	): Promise<PrintJob[]>;
	processPrintQueue(): Promise<void>;
	getPrintJobs(status?: PrintJobStatus): Promise<PrintJob[]>;
	getOrderPrintJobs(orderId: string): Promise<PrintJob[]>;
	retryPrintJob(jobId: string): Promise<void>;
	clearCompletedJobs(): Promise<number>;
	onPrintJobChange(callback: (change: PrintJobChangeEvent) => void): () => void;
}

/**
 * Order Item interface
 */
export interface OrderItem {
	id: string;
	product_name: string;
	quantity: number;
	item_total: number;
}

/**
 * OrderDetails - Shows full order information
 */
export interface OrderDetailsProps {
	order: Order;
	statusColors: Record<OrderStatus, string>;
	onStatusChange: (orderId: string, status: OrderStatus) => Promise<void>;
}
