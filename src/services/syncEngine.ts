import dataStore from './db';
import type {
	Order,
	Product,
	SyncStatus,
	SyncLog,
	SyncEvent,
	SyncEngineInterface,
} from '../types';

class SyncEngine implements SyncEngineInterface {
	private apiBaseUrl: string;
	private isSyncing: boolean = false;
	private listeners: Map<
		string,
		Array<((data: SyncStatus) => void) | ((data: SyncEvent) => void)>
	> = new Map();
	private syncInterval: ReturnType<typeof setInterval> | null = null;
	private syncStatus: SyncStatus['status'] = 'idle';
	private lastSyncTime: number | null = null;

	constructor(apiBaseUrl: string = 'http://localhost:3000/api') {
		this.apiBaseUrl = apiBaseUrl;
	}

	/**
	 * Initialize sync engine
	 * Start listening for connectivity changes and periodic syncs
	 */
	init(): void {
		// Listen for online/offline events
		window.addEventListener('online', () => this.onOnline());
		window.addEventListener('offline', () => this.onOffline());

		// Set initial status but DON'T sync yet - let app initialize first
		if (navigator.onLine) {
			this.setSyncStatus('online');
			// Don't call this.sync() here - wait for explicit call
		} else {
			this.setSyncStatus('offline');
		}

		// Start periodic sync every 30 seconds if online
		this.startPeriodicSync();
	}

	/**
	 * Main sync operation
	 */
	async sync(): Promise<void> {
		if (this.isSyncing) {
			console.log('Sync already in progress, skipping');
			return;
		}

		if (!navigator.onLine) {
			console.log('Offline, cannot sync');
			this.setSyncStatus('offline');
			return;
		}

		this.isSyncing = true;
		this.setSyncStatus('syncing');

		try {
			// PHASE 1: Push local changes to server
			const pushResult = await this.pushLocalChanges();

			// PHASE 2: Pull updates from server
			const pullResult = await this.pullServerUpdates();

			// PHASE 3: Log successful sync
			await dataStore.logSync(
				'sync',
				'success',
				pushResult.count + pullResult.count
			);

			this.lastSyncTime = Date.now();
			this.setSyncStatus('online');
			this._emit('sync_complete', {
				pushed: pushResult.count,
				pulled: pullResult.count,
			});

			console.log('Sync complete', {
				pushed: pushResult.count,
				pulled: pullResult.count,
			});
		} catch (error) {
			console.error('Sync failed:', error);
			const errorMessage =
				error instanceof Error ? error.message : String(error);
			await dataStore.logSync('sync', 'failed', 0, errorMessage);
			this._emit('sync_failed', { error: errorMessage });
			this.setSyncStatus('online');
		} finally {
			this.isSyncing = false;
		}
	}

	/**
	 * PHASE 1: Push local unsynced changes to server
	 */
	private async pushLocalChanges(): Promise<{
		count: number;
		success: boolean;
	}> {
		try {
			const unsyncedOrders = await dataStore.getUnsyncedOrders();

			if (unsyncedOrders.length === 0) {
				return { count: 0, success: true };
			}

			console.log(`Pushing ${unsyncedOrders.length} unsynced orders`);

			const response = await fetch(`${this.apiBaseUrl}/orders/batch`, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ orders: unsyncedOrders }),
			});

			if (!response.ok) {
				// Network error or server down - graceful degradation
				console.warn(
					`Push failed with status ${response.status} - likely no backend server running`
				);
				return { count: 0, success: true }; // Treating as success - data is still local
			}

			// Mark orders as synced
			for (const order of unsyncedOrders) {
				await dataStore.markOrderSynced(order.id);
			}

			this._emit('orders_pushed', { count: unsyncedOrders.length });
			return { count: unsyncedOrders.length, success: true };
		} catch (error) {
			// Network error - gracefully degrade
			console.warn('Push failed (likely network error or no backend):', error);
			return { count: 0, success: true }; // Treating as success - data persists locally
		}
	}

	/**
	 * PHASE 2: Pull updates from server
	 */
	private async pullServerUpdates(): Promise<{
		count: number;
		success: boolean;
	}> {
		try {
			const params = new URLSearchParams({
				since: String(this.lastSyncTime ? this.lastSyncTime : 0),
				limit: '100',
			});

			const response = await fetch(`${this.apiBaseUrl}/orders?${params}`, {
				method: 'GET',
				headers: { 'Content-Type': 'application/json' },
			});

			if (!response.ok) {
				throw new Error(`Server error: ${response.status}`);
			}

			let data: { orders: Order[] };
			try {
				data = (await response.json()) as { orders: Order[] };
			} catch {
				// Server returned HTML instead of JSON (likely a 404 or error page)
				console.warn(
					'Server did not return valid JSON - likely no backend running'
				);
				return { count: 0, success: true };
			}

			const serverOrders = data.orders || [];

			if (serverOrders.length === 0) {
				return { count: 0, success: true };
			}

			console.log(`Pulling ${serverOrders.length} updates from server`);

			// Merge server data using Last-Write-Wins
			const mergeResult = await dataStore.mergeServerData(
				'orders',
				serverOrders
			);

			// Also pull product catalog
			await this.pullProductCatalog();

			this._emit('orders_pulled', {
				count: serverOrders.length,
				merged: mergeResult.merged,
			});
			return { count: serverOrders.length, success: true };
		} catch (error) {
			console.error('Pull failed:', error);
			throw error;
		}
	}

	/**
	 * Pull product catalog from server
	 */
	private async pullProductCatalog(): Promise<void> {
		try {
			const response = await fetch(`${this.apiBaseUrl}/products`, {
				method: 'GET',
				headers: { 'Content-Type': 'application/json' },
			});

			if (!response.ok) {
				console.warn(
					`Product catalog fetch failed with status ${response.status}`
				);
				return; // Graceful degradation - use local products
			}

			let data: { products: Partial<Product>[] };
			try {
				data = (await response.json()) as {
					products: Partial<Product>[];
				};
			} catch {
				console.warn('Failed to parse product catalog response as JSON');
				return; // Graceful degradation - use local products
			}

			const serverProducts = data.products || [];

			for (const product of serverProducts) {
				if (!product.id) continue;

				const local = await dataStore.getProduct(product.id);

				if (!local) {
					await dataStore.createProduct(product);
				} else if (
					product.updated_at &&
					product.updated_at > local.updated_at
				) {
					await dataStore.updateProduct(product.id, product);
				}
			}

			this._emit('products_updated', { count: serverProducts.length });
		} catch (error) {
			console.warn('Failed to pull products:', error);
		}
	}

	/**
	 * Handle online event
	 */
	private onOnline(): void {
		console.log('Device came online');
		this.setSyncStatus('online');
		this.sync();
	}

	/**
	 * Handle offline event
	 */
	private onOffline(): void {
		console.log('Device went offline');
		this.setSyncStatus('offline');
		this._emit('offline', { timestamp: Date.now() });
	}

	/**
	 * Periodic sync
	 */
	private startPeriodicSync(): void {
		this.syncInterval = setInterval(() => {
			if (navigator.onLine && !this.isSyncing) {
				this.sync();
			}
		}, 30000);
	}

	/**
	 * Manual sync trigger
	 */
	async manualSync(): Promise<void> {
		if (!navigator.onLine) {
			throw new Error('Device is offline');
		}

		return this.sync();
	}

	/**
	 * Get sync status
	 */
	getSyncStatus(): SyncStatus {
		return {
			status: this.syncStatus,
			isSyncing: this.isSyncing,
			lastSyncTime: this.lastSyncTime,
			isOnline: navigator.onLine,
		};
	}

	/**
	 * Get sync history
	 */
	async getSyncHistory(limit: number = 20): Promise<SyncLog[]> {
		return dataStore.getSyncLog(limit);
	}

	/**
	 * Set sync status and notify listeners
	 */
	private setSyncStatus(status: SyncStatus['status']): void {
		this.syncStatus = status;
		this._emit('status_changed', this.getSyncStatus());
	}

	/**
	 * Event emitters
	 */

	onSyncStatusChange(callback: (data: SyncStatus) => void): () => void {
		if (!this.listeners.has('status')) {
			this.listeners.set('status', []);
		}
		this.listeners.get('status')!.push(callback);

		return () => {
			const callbacks = this.listeners.get('status');
			if (callbacks) {
				const index = callbacks.indexOf(callback);
				if (index > -1) callbacks.splice(index, 1);
			}
		};
	}

	onSyncEvent(callback: (data: SyncEvent) => void): () => void {
		if (!this.listeners.has('events')) {
			this.listeners.set('events', []);
		}
		this.listeners.get('events')!.push(callback);

		return () => {
			const callbacks = this.listeners.get('events');
			if (callbacks) {
				const index = callbacks.indexOf(callback);
				if (index > -1) callbacks.splice(index, 1);
			}
		};
	}

	private _emit(
		eventType: string,
		data: SyncStatus | Record<string, unknown>
	): void {
		// Status listeners
		if (eventType === 'status_changed' && this.listeners.has('status')) {
			this.listeners.get('status')!.forEach((cb) => {
				try {
					(cb as (data: SyncStatus) => void)(data as SyncStatus);
				} catch (error) {
					console.error('Error in status listener:', error);
				}
			});
		}

		// General event listeners
		if (this.listeners.has('events')) {
			this.listeners.get('events')!.forEach((cb) => {
				try {
					(cb as (data: SyncEvent) => void)({
						eventType,
						...(data as Record<string, unknown>),
					});
				} catch (error) {
					console.error('Error in event listener:', error);
				}
			});
		}
	}

	/**
	 * Cleanup
	 */
	destroy(): void {
		if (this.syncInterval) {
			clearInterval(this.syncInterval);
		}

		window.removeEventListener('online', () => this.onOnline());
		window.removeEventListener('offline', () => this.onOffline());
	}
}

// Create singleton instance
const syncEngine = new SyncEngine();

export default syncEngine;
