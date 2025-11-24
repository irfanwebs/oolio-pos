import type {
	Product,
	Order,
	OrderItem,
	PrintJob,
	SyncLog,
	OrderStatus,
	PrintJobStatus,
	StoreName,
	DataChangeEvent,
	CreateOrderResult,
	MergeResult,
	OfflineDataStoreInterface,
} from '../types';

type AnyRecord = Product | Order | OrderItem | PrintJob | SyncLog;
type QueryFunction<T = unknown> = (store: IDBObjectStore) => IDBRequest<T>;

class OfflineDataStore implements OfflineDataStoreInterface {
	private db: IDBDatabase | null = null;
	private listeners: Map<
		string,
		Array<(change: DataChangeEvent<AnyRecord>) => void>
	> = new Map();

	/**
	 * Initialize the database
	 * Creates stores and indexes if they don't exist
	 */
	async init(): Promise<void> {
		return new Promise((resolve, reject) => {
			const request = indexedDB.open('OOLIOpos', 1);

			request.onerror = () => reject(request.error);

			request.onsuccess = () => {
				this.db = request.result;
				console.log('IndexedDB initialized');
				resolve();
			};

			request.onupgradeneeded = (event: IDBVersionChangeEvent) => {
				const db = (event.target as IDBOpenDBRequest).result;

				// Products Store
				if (!db.objectStoreNames.contains('products')) {
					const productStore = db.createObjectStore('products', {
						keyPath: 'id',
					});
					productStore.createIndex('category', 'category', { unique: false });
					productStore.createIndex('name', 'name', { unique: false });
					productStore.createIndex('searchable', 'searchable', {
						unique: false,
					});
					productStore.createIndex('created_at', 'created_at', {
						unique: false,
					});
				}

				// Orders Store
				if (!db.objectStoreNames.contains('orders')) {
					const orderStore = db.createObjectStore('orders', { keyPath: 'id' });
					orderStore.createIndex('status', 'status', { unique: false });
					orderStore.createIndex('created_at', 'created_at', { unique: false });
					orderStore.createIndex('synced', 'synced', { unique: false });
					orderStore.createIndex('device_id', 'device_id', { unique: false });
					orderStore.createIndex('updated_at', 'updated_at', { unique: false });
				}

				// Order Items Store
				if (!db.objectStoreNames.contains('order_items')) {
					const itemStore = db.createObjectStore('order_items', {
						keyPath: 'id',
					});
					itemStore.createIndex('order_id', 'order_id', { unique: false });
					itemStore.createIndex('product_id', 'product_id', { unique: false });
				}

				// Print Jobs Store
				if (!db.objectStoreNames.contains('print_jobs')) {
					const printStore = db.createObjectStore('print_jobs', {
						keyPath: 'id',
					});
					printStore.createIndex('order_id', 'order_id', { unique: false });
					printStore.createIndex('status', 'status', { unique: false });
					printStore.createIndex('printer_type', 'printer_type', {
						unique: false,
					});
					printStore.createIndex('created_at', 'created_at', { unique: false });
				}

				// Sync Log Store
				if (!db.objectStoreNames.contains('sync_log')) {
					const syncStore = db.createObjectStore('sync_log', {
						keyPath: 'id',
						autoIncrement: true,
					});
					syncStore.createIndex('timestamp', 'timestamp', { unique: false });
					syncStore.createIndex('action', 'action', { unique: false });
				}
			};
		});
	}

	// ========================================================================
	// Query Operations
	// ========================================================================

	async getProduct(id: string): Promise<Product | undefined> {
		return this._query<Product>((store) => store.get(id), 'products');
	}

	async getAllProducts(): Promise<Product[]> {
		return this._queryAll<Product>('products');
	}

	async searchProducts(query: string): Promise<Product[]> {
		const allProducts = await this.getAllProducts();
		const lowerQuery = query.toLowerCase();
		return allProducts.filter(
			(p) =>
				p.name.toLowerCase().includes(lowerQuery) ||
				p.category.toLowerCase().includes(lowerQuery)
		);
	}

	async getProductsByCategory(category: string): Promise<Product[]> {
		return this._queryIndex<Product>('products', 'category', category);
	}

	async getOrder(id: string): Promise<Order | undefined> {
		return this._query<Order>((store) => store.get(id), 'orders');
	}

	async getAllOrders(): Promise<Order[]> {
		return this._queryAll<Order>('orders');
	}

	async getOrdersByStatus(status: OrderStatus): Promise<Order[]> {
		return this._queryIndex<Order>('orders', 'status', status);
	}

	async getUnsyncedOrders(): Promise<Order[]> {
		return new Promise((resolve, reject) => {
			if (!this.db) {
				reject(new Error('Database not initialized'));
				return;
			}

			const tx = this.db.transaction('orders', 'readonly');
			const store = tx.objectStore('orders');
			// Query main store, not the index - iterate all and filter
			const request = store.getAll();

			request.onsuccess = () => {
				const allOrders = request.result as Order[];
				// Filter for synced === false
				const unsyncedOrders = allOrders.filter(
					(order) => order.synced === false
				);
				resolve(unsyncedOrders);
			};

			request.onerror = () => reject(request.error);
		});
	}

	async getOrderItems(orderId: string): Promise<OrderItem[]> {
		return this._queryIndex<OrderItem>('order_items', 'order_id', orderId);
	}

	async getPrintJobs(status?: PrintJobStatus): Promise<PrintJob[]> {
		if (status) {
			return this._queryIndex<PrintJob>('print_jobs', 'status', status);
		}
		return this._queryAll<PrintJob>('print_jobs');
	}

	async getPrintJobsByPrinter(printerType: string): Promise<PrintJob[]> {
		return this._queryIndex<PrintJob>(
			'print_jobs',
			'printer_type',
			printerType
		);
	}

	// ========================================================================
	// Write Operations
	// ========================================================================

	async createProduct(product: Partial<Product>): Promise<Product> {
		const now = Date.now();
		const data: Product = {
			id: product.id || this._generateId(),
			name: product.name || '',
			category: product.category || '',
			price: product.price || 0,
			description: product.description,
			available: product.available !== false,
			created_at: now,
			updated_at: now,
		};
		await this._write((store) => store.add(data), 'products');
		this._emit('products_changed', { action: 'created', data });
		return data;
	}

	async updateProduct(id: string, updates: Partial<Product>): Promise<Product> {
		const product = await this.getProduct(id);
		if (!product) throw new Error(`Product ${id} not found`);

		const updated: Product = {
			...product,
			...updates,
			updated_at: Date.now(),
		};
		await this._write((store) => store.put(updated), 'products');
		this._emit('products_changed', { action: 'updated', data: updated });
		return updated;
	}

	async createOrder(order: Partial<Order>, deviceId: string): Promise<Order> {
		const now = Date.now();
		const data: Order = {
			id: order.id || this._generateId(),
			device_id: deviceId,
			status: order.status || 'pending',
			total_amount: order.total_amount || 0,
			created_at: now,
			updated_at: now,
			synced: false,
			sync_attempts: 0,
		};
		await this._write((store) => store.add(data), 'orders');
		this._emit('orders_changed', { action: 'created', data });
		return data;
	}

	async updateOrder(id: string, updates: Partial<Order>): Promise<Order> {
		const order = await this.getOrder(id);
		if (!order) throw new Error(`Order ${id} not found`);

		const updated: Order = {
			...order,
			...updates,
			updated_at: Date.now(),
		};
		await this._write((store) => store.put(updated), 'orders');
		this._emit('orders_changed', { action: 'updated', data: updated });
		return updated;
	}

	async markOrderSynced(orderId: string): Promise<Order> {
		return this.updateOrder(orderId, { synced: true, sync_attempts: 0 });
	}

	async incrementSyncAttempts(orderId: string): Promise<Order> {
		const order = await this.getOrder(orderId);
		if (!order) throw new Error(`Order ${orderId} not found`);
		return this.updateOrder(orderId, {
			sync_attempts: (order.sync_attempts || 0) + 1,
		});
	}

	async createOrderItem(item: Partial<OrderItem>): Promise<OrderItem> {
		const data: OrderItem = {
			id: item.id || this._generateId(),
			order_id: item.order_id || '',
			product_id: item.product_id || '',
			product_name: item.product_name || '',
			product_price: item.product_price || 0,
			quantity: item.quantity || 1,
			selected_modifiers: item.selected_modifiers || [],
			special_notes: item.special_notes || '',
			item_total: item.item_total || 0,
		};
		await this._write((store) => store.add(data), 'order_items');
		return data;
	}

	async createPrintJob(job: Partial<PrintJob>): Promise<PrintJob> {
		const now = Date.now();
		const data: PrintJob = {
			id: job.id || this._generateId(),
			order_id: job.order_id || '',
			printer_type: job.printer_type || 'receipt',
			status: 'queued',
			content: job.content || '',
			created_at: now,
			retry_count: 0,
		};
		await this._write((store) => store.add(data), 'print_jobs');
		this._emit('print_jobs_changed', { action: 'created', data });
		return data;
	}

	async updatePrintJob(
		id: string,
		updates: Partial<PrintJob>
	): Promise<PrintJob> {
		const job = await this._query<PrintJob>(
			(store) => store.get(id),
			'print_jobs'
		);
		if (!job) throw new Error(`Print job ${id} not found`);

		const updated: PrintJob = { ...job, ...updates };
		await this._write((store) => store.put(updated), 'print_jobs');
		this._emit('print_jobs_changed', { action: 'updated', data: updated });
		return updated;
	}

	// ========================================================================
	// Conflict Resolution: Last-Write-Wins (LWW)
	// ========================================================================

	async mergeServerData(
		storeName: StoreName,
		serverRecords: Array<Partial<AnyRecord>>
	): Promise<MergeResult> {
		const results: MergeResult = { merged: 0, conflicts: 0, skipped: 0 };

		for (const serverRecord of serverRecords) {
			if (!serverRecord.id) continue;

			const local = await this._query<AnyRecord | undefined>(
				(store) => store.get(serverRecord.id as string),
				storeName
			);

			if (!local) {
				// New record from server
				await this._write(
					(store) => store.add(serverRecord as AnyRecord),
					storeName
				);
				results.merged++;
			} else if (
				'updated_at' in serverRecord &&
				'updated_at' in local &&
				typeof serverRecord.updated_at === 'number' &&
				typeof local.updated_at === 'number'
			) {
				if (serverRecord.updated_at > local.updated_at) {
					// Server is newer - take server version
					await this._write(
						(store) => store.put(serverRecord as AnyRecord),
						storeName
					);
					results.merged++;
				} else if (serverRecord.updated_at === local.updated_at) {
					// Same timestamp - server wins (deterministic tiebreaker)
					await this._write(
						(store) => store.put(serverRecord as AnyRecord),
						storeName
					);
					results.conflicts++;
				} else {
					// Local is newer - keep local, mark for re-sync
					results.skipped++;
				}
			} else {
				// No updated_at timestamp - use server version
				await this._write(
					(store) => store.put(serverRecord as AnyRecord),
					storeName
				);
				results.merged++;
			}
		}

		return results;
	}

	// ========================================================================
	// Transactions
	// ========================================================================

	async createOrderWithItems(
		orderData: Partial<Order>,
		items: Partial<OrderItem>[],
		deviceId: string
	): Promise<CreateOrderResult> {
		return new Promise((resolve, reject) => {
			if (!this.db) {
				reject(new Error('Database not initialized'));
				return;
			}

			const tx = this.db.transaction(['orders', 'order_items'], 'readwrite');
			const orderStore = tx.objectStore('orders');
			const itemStore = tx.objectStore('order_items');

			try {
				const now = Date.now();
				const order: Order = {
					id: orderData.id || this._generateId(),
					device_id: deviceId,
					status: orderData.status || 'pending',
					total_amount: orderData.total_amount || 0,
					created_at: now,
					updated_at: now,
					synced: false,
					sync_attempts: 0,
				};

				const orderRequest = orderStore.add(order);

				orderRequest.onsuccess = () => {
					items.forEach((item) => {
						const itemData: OrderItem = {
							id: item.id || this._generateId(),
							order_id: order.id,
							product_id: item.product_id || '',
							product_name: item.product_name || '',
							product_price: item.product_price || 0,
							quantity: item.quantity || 1,
							selected_modifiers: item.selected_modifiers || [],
							special_notes: item.special_notes || '',
							item_total: item.item_total || 0,
						};
						itemStore.add(itemData);
					});

					tx.oncomplete = () => {
						this._emit('orders_changed', { action: 'created', data: order });
						resolve({
							order,
							items: items.map(
								(i) => ({ ...i, order_id: order.id } as OrderItem)
							),
						});
					};

					tx.onerror = () => reject(tx.error);
				};

				orderRequest.onerror = () => reject(orderRequest.error);
			} catch (error) {
				reject(error);
			}
		});
	}

	// ========================================================================
	// Data Management
	// ========================================================================

	async pruneData(): Promise<{ deleted: number }> {
		const results = { deleted: 0 };
		const now = Date.now();
		const thirtyDaysAgo = now - 30 * 24 * 60 * 60 * 1000;
		const sevenDaysAgo = now - 7 * 24 * 60 * 60 * 1000;

		const oldOrders = await this._queryAll<Order>('orders');
		for (const order of oldOrders) {
			if (order.status === 'completed' && order.created_at < thirtyDaysAgo) {
				await this._write((store) => store.delete(order.id), 'orders');
				results.deleted++;
			} else if (order.status === 'voided' && order.created_at < sevenDaysAgo) {
				await this._write((store) => store.delete(order.id), 'orders');
				results.deleted++;
			}
		}

		const syncLogs = await this._queryAll<SyncLog>('sync_log');
		for (const log of syncLogs) {
			if (log.id !== undefined && log.timestamp < sevenDaysAgo) {
				await this._write((store) => store.delete(log.id!), 'sync_log');
				results.deleted++;
			}
		}

		return results;
	}

	// ========================================================================
	// Sync Logging
	// ========================================================================

	async logSync(
		action: string,
		status: 'success' | 'failed',
		recordsAffected: number = 0,
		errorMessage?: string
	): Promise<void> {
		const log: Omit<SyncLog, 'id'> = {
			timestamp: Date.now(),
			action: action as 'push' | 'pull' | 'sync',
			status,
			records_affected: recordsAffected,
			error_message: errorMessage,
		};

		await this._write((store) => store.add(log), 'sync_log');
	}

	async getSyncLog(limit: number = 50): Promise<SyncLog[]> {
		return new Promise((resolve, reject) => {
			if (!this.db) {
				reject(new Error('Database not initialized'));
				return;
			}

			const tx = this.db.transaction('sync_log', 'readonly');
			const store = tx.objectStore('sync_log');
			const index = store.index('timestamp');
			const request = index.getAll(IDBKeyRange.lowerBound(-Infinity), limit);

			request.onsuccess = () => {
				const results = (request.result as SyncLog[]).reverse();
				resolve(results);
			};
			request.onerror = () => reject(request.error);
		});
	}

	// ========================================================================
	// Event Emitters
	// ========================================================================

	onDataChange<T>(
		storeName: string,
		callback: (change: DataChangeEvent<T>) => void
	): () => void {
		if (!this.listeners.has(storeName)) {
			this.listeners.set(storeName, []);
		}
		this.listeners
			.get(storeName)!
			.push(callback as (change: DataChangeEvent<AnyRecord>) => void);

		// Return unsubscribe function
		return () => {
			const callbacks = this.listeners.get(storeName);
			if (callbacks) {
				const index = callbacks.indexOf(
					callback as (change: DataChangeEvent<AnyRecord>) => void
				);
				if (index > -1) callbacks.splice(index, 1);
			}
		};
	}

	private _emit(storeName: string, data: DataChangeEvent<AnyRecord>): void {
		const callbacks = this.listeners.get(storeName);
		if (callbacks) {
			callbacks.forEach((cb) => {
				try {
					cb(data);
				} catch (error) {
					console.error(`Error in listener for ${storeName}:`, error);
				}
			});
		}
	}

	// ========================================================================
	// Private Helpers
	// ========================================================================

	private _query<T>(
		queryFn: QueryFunction<T>,
		storeName: StoreName
	): Promise<T> {
		return new Promise((resolve, reject) => {
			if (!this.db) {
				reject(new Error('Database not initialized'));
				return;
			}

			const tx = this.db.transaction(storeName, 'readonly');
			const store = tx.objectStore(storeName);
			const request = queryFn(store);

			request.onsuccess = () => resolve(request.result as T);
			request.onerror = () => reject(request.error);
		});
	}

	private _queryAll<T>(storeName: StoreName): Promise<T[]> {
		return new Promise((resolve, reject) => {
			if (!this.db) {
				reject(new Error('Database not initialized'));
				return;
			}

			const tx = this.db.transaction(storeName, 'readonly');
			const store = tx.objectStore(storeName);
			const request = store.getAll();

			request.onsuccess = () => resolve(request.result as T[]);
			request.onerror = () => reject(request.error);
		});
	}

	private _queryIndex<T>(
		storeName: StoreName,
		indexName: string,
		value: unknown
	): Promise<T[]> {
		return new Promise((resolve, reject) => {
			if (!this.db) {
				reject(new Error('Database not initialized'));
				return;
			}

			const tx = this.db.transaction(storeName, 'readonly');
			const store = tx.objectStore(storeName);

			// For problematic values (booleans, etc), query main store and filter
			// This is more compatible than trying to use indexes with certain value types
			const request = store.getAll();

			request.onsuccess = () => {
				const allRecords = request.result as T[];
				// Filter records where the indexed field matches the value
				const filtered = allRecords.filter((record) => {
					return (record as Record<string, unknown>)[indexName] === value;
				});
				resolve(filtered);
			};

			request.onerror = () => reject(request.error);
		});
	}

	private _write<T = unknown>(
		queryFn: QueryFunction<T>,
		storeName: StoreName
	): Promise<T> {
		return new Promise((resolve, reject) => {
			if (!this.db) {
				reject(new Error('Database not initialized'));
				return;
			}

			const tx = this.db.transaction(storeName, 'readwrite');
			const store = tx.objectStore(storeName);
			const request = queryFn(store);

			request.onsuccess = () => resolve(request.result);
			request.onerror = () => reject(request.error);

			tx.onerror = () => reject(tx.error);
		});
	}

	private _generateId(): string {
		return `${Date.now()}-${Math.random().toString(36).substring(2, 11)}`;
	}
}

// Create singleton instance
const dataStore = new OfflineDataStore();

export default dataStore;
