import dataStore from './db';
import type {
	Order,
	OrderItem,
	PrintJob,
	PrintJobStatus,
	// PrinterType,
	PrintJobChangeEvent,
	PrintJobManagerInterface,
} from '../types';

class PrintJobManager implements PrintJobManagerInterface {
	private isProcessing: boolean = false;
	private listeners: Map<string, Array<(change: PrintJobChangeEvent) => void>> =
		new Map();
	private retryBackoff: number[] = [1000, 2000, 4000, 8000];

	/**
	 * Create print jobs for an order
	 */
	async createPrintJobsForOrder(
		order: Order,
		items: OrderItem[]
	): Promise<PrintJob[]> {
		const jobs: PrintJob[] = [];

		try {
			// Receipt print job
			const receiptJob = await dataStore.createPrintJob({
				order_id: order.id,
				printer_type: 'receipt',
				status: 'queued',
				content: this.generateReceiptESCPOS(order, items),
				retry_count: 0,
			});
			jobs.push(receiptJob);

			// Kitchen display job
			const kitchenJob = await dataStore.createPrintJob({
				order_id: order.id,
				printer_type: 'kitchen',
				status: 'queued',
				content: this.generateKitchenTicketESCPOS(order, items),
				retry_count: 0,
			});
			jobs.push(kitchenJob);

			// Bar job (simplified)
			if (items.some((item) => item.product_id.includes('beverage'))) {
				const barJob = await dataStore.createPrintJob({
					order_id: order.id,
					printer_type: 'bar',
					status: 'queued',
					content: this.generateBarTicketESCPOS(order, items),
					retry_count: 0,
				});
				jobs.push(barJob);
			}

			this._emit('print_jobs_created', { jobs });
			return jobs;
		} catch (error) {
			console.error('Error creating print jobs:', error);
			throw error;
		}
	}

	/**
	 * Start processing the print queue
	 */
	async processPrintQueue(): Promise<void> {
		if (this.isProcessing) return;

		this.isProcessing = true;

		try {
			while (true) {
				const queuedJobs = await dataStore.getPrintJobs('queued');

				if (queuedJobs.length === 0) {
					break;
				}

				const job = queuedJobs[0];

				try {
					await this.sendPrintJob(job);
					await dataStore.updatePrintJob(job.id, { status: 'completed' });
					this._emit('print_job_completed', { jobId: job.id });
				} catch (error) {
					const errorMessage =
						error instanceof Error ? error.message : String(error);
					await this.handlePrintFailure(job, errorMessage);
				}
			}
		} finally {
			this.isProcessing = false;
		}
	}

	/**
	 * Handle print job failure with retry logic
	 */
	private async handlePrintFailure(
		job: PrintJob,
		errorMessage: string
	): Promise<void> {
		const nextRetryCount = (job.retry_count || 0) + 1;
		const maxRetries = this.retryBackoff.length;

		if (nextRetryCount < maxRetries) {
			const delay = this.retryBackoff[nextRetryCount - 1];

			await dataStore.updatePrintJob(job.id, {
				status: 'retry_scheduled',
				retry_count: nextRetryCount,
				last_error: errorMessage,
			});

			setTimeout(() => {
				dataStore.updatePrintJob(job.id, { status: 'queued' });
				this.processPrintQueue();
			}, delay);

			this._emit('print_job_scheduled_retry', {
				jobId: job.id,
				retryCount: nextRetryCount,
				nextRetryIn: delay,
			});
		} else {
			await dataStore.updatePrintJob(job.id, {
				status: 'failed',
				retry_count: nextRetryCount,
				last_error: errorMessage,
			});

			this._emit('print_job_failed', {
				jobId: job.id,
				error: errorMessage,
			});
		}
	}

	/**
	 * Send print job to printer
	 */
	private async sendPrintJob(job: PrintJob): Promise<void> {
		return new Promise((resolve, reject) => {
			const delay = Math.random() * 500 + 500;

			setTimeout(() => {
				if (Math.random() < 0.1) {
					reject(new Error('Printer connection failed'));
				} else {
					// simulate sending using job info
					console.log(`Printed job ${job.id} to ${job.printer_type}`);
					resolve();
				}
			}, delay);
		});
	}

	/**
	 * ESC/POS Receipt Generation
	 */
	private generateReceiptESCPOS(order: Order, items: OrderItem[]): string {
		const lines = [
			'\x1B\x40', // Initialize printer
			'\x1B\x45\x01', // Bold on
			'OOLIO POS'.padEnd(32).substring(0, 32),
			'\x1B\x45\x00', // Bold off
			'--------------------------------',
			`Order ID: ${order.id}`,
			`Date: ${new Date(order.created_at).toLocaleString()}`,
			'--------------------------------',
			'ITEMS',
			...items.map((item) => {
				const itemName = item.product_name || 'Unknown';
				const qty = item.quantity;
				const price = (item.product_price * item.quantity).toFixed(2);

				const line = `${itemName.substring(0, 20).padEnd(20)} ${qty} $${price}`;
				return line.substring(0, 32);
			}),
			'--------------------------------',
			`Total: $${order.total_amount.toFixed(2)}`.padEnd(32),
			'',
			'Thank you!',
			'\x1B\x64\x03', // Cut paper
		];

		return lines.join('\n');
	}

	/**
	 * Kitchen Ticket Generation
	 */
	private generateKitchenTicketESCPOS(
		order: Order,
		items: OrderItem[]
	): string {
		const lines = [
			'\x1B\x40',
			'\x1B\x45\x01',
			`ORDER #${order.id.substring(0, 8)}`,
			'\x1B\x45\x00',
			new Date(order.created_at).toLocaleTimeString(),
			'================================',
			...items.map((item) => {
				const mods = item.selected_modifiers.length
					? ` (${item.selected_modifiers.join(', ')})`
					: '';
				const notes = item.special_notes ? `\nNote: ${item.special_notes}` : '';
				return `${item.quantity}x ${item.product_name}${mods}${notes}`;
			}),
			'',
			'\x1B\x64\x03',
		];

		return lines.join('\n');
	}

	/**
	 * Bar Ticket Generation
	 */
	private generateBarTicketESCPOS(order: Order, items: OrderItem[]): string {
		const beverages = items.filter((i) => i.product_id.includes('beverage'));

		const lines = [
			'\x1B\x40',
			'\x1B\x45\x01',
			`BAR ORDER #${order.id.substring(0, 8)}`,
			'\x1B\x45\x00',
			new Date(order.created_at).toLocaleTimeString(),
			'================================',
			...beverages.map((item) => {
				const mods = item.selected_modifiers.length
					? ` (${item.selected_modifiers.join(', ')})`
					: '';
				return `${item.quantity}x ${item.product_name}${mods}`;
			}),
			'',
			'\x1B\x64\x03',
		];

		return lines.join('\n');
	}

	/**
	 * Get print jobs by status
	 */
	async getPrintJobs(status?: PrintJobStatus): Promise<PrintJob[]> {
		return dataStore.getPrintJobs(status);
	}

	/**
	 * Get print jobs for a specific order
	 */
	async getOrderPrintJobs(orderId: string): Promise<PrintJob[]> {
		const allJobs = await dataStore.getPrintJobs();
		return allJobs.filter((j) => j.order_id === orderId);
	}

	/**
	 * Manually retry a failed print job
	 */
	async retryPrintJob(jobId: string): Promise<void> {
		await dataStore.updatePrintJob(jobId, {
			status: 'queued',
			retry_count: 0,
		});

		this._emit('print_job_retry_requested', { jobId });
		this.processPrintQueue();
	}

	/**
	 * Clear all completed print jobs
	 */
	async clearCompletedJobs(): Promise<number> {
		const completed = await dataStore.getPrintJobs('completed');
		return completed.length;
	}

	/**
	 * Event emitters
	 */

	onPrintJobChange(
		callback: (change: PrintJobChangeEvent) => void
	): () => void {
		if (!this.listeners.has('print_jobs')) {
			this.listeners.set('print_jobs', []);
		}
		this.listeners.get('print_jobs')!.push(callback);

		return () => {
			const callbacks = this.listeners.get('print_jobs');
			if (callbacks) {
				const index = callbacks.indexOf(callback);
				if (index > -1) callbacks.splice(index, 1);
			}
		};
	}

	private _emit(eventType: string, data: Record<string, unknown>): void {
		const callbacks = this.listeners.get('print_jobs');
		if (callbacks) {
			callbacks.forEach((cb) => {
				try {
					cb({ eventType, ...data });
				} catch (error) {
					console.error('Error in print job listener:', error);
				}
			});
		}
	}
}

// Create singleton instance
const printJobManager = new PrintJobManager();

export default printJobManager;
