import { useState, useEffect, memo } from 'react';
import type { PrintQueueProps, PrintJob, PrintJobStatus } from '../types';
import '../styles/PrintQueue.css';

const PrintQueue = ({ printJobManager }: PrintQueueProps) => {
	const [printJobs, setPrintJobs] = useState<PrintJob[]>([]);
	const [selectedStatus, setSelectedStatus] = useState<PrintJobStatus | 'all'>(
		'queued'
	);
	const [loading, setLoading] = useState(true);

	useEffect(() => {
		loadPrintJobs();

		const unsubscribe = printJobManager.onPrintJobChange((change) => {
			console.log('Print job change:', change);
			loadPrintJobs();
		});

		return unsubscribe;
	}, []);

	const loadPrintJobs = async (): Promise<void> => {
		try {
			const jobs = await printJobManager.getPrintJobs();
			setPrintJobs(jobs);
		} catch (error) {
			console.error('Failed to load print jobs:', error);
		} finally {
			setLoading(false);
		}
	};

	const filteredJobs = printJobs.filter(
		(job) => selectedStatus === 'all' || job.status === selectedStatus
	);

	const statusColors: Record<PrintJobStatus | 'all', string> = {
		queued: '#ff9800',
		printing: '#2196f3',
		retry_scheduled: '#ff5722',
		completed: '#4caf50',
		failed: '#f44336',
		all: '#666',
	};

	const handleRetry = async (jobId: string): Promise<void> => {
		try {
			await printJobManager.retryPrintJob(jobId);
			loadPrintJobs();
		} catch (error) {
			console.error('Failed to retry print job:', error);
		}
	};

	const handleClearCompleted = async (): Promise<void> => {
		try {
			const cleared = await printJobManager.clearCompletedJobs();
			alert(`Cleared ${cleared} completed jobs`);
			loadPrintJobs();
		} catch (error) {
			console.error('Failed to clear completed jobs:', error);
		}
	};

	return (
		<div className="print-queue">
			<h2>Print Queue</h2>

			{/* Status Tabs */}
			<div className="queue-tabs">
				{(['queued', 'printing', 'completed', 'failed', 'all'] as const).map(
					(status) => {
						const count = printJobs.filter(
							(j) => j.status === status || status === 'all'
						).length;
						return (
							<button
								key={status}
								className={`queue-tab ${
									selectedStatus === status ? 'active' : ''
								}`}
								onClick={() => setSelectedStatus(status)}
							>
								{status.charAt(0).toUpperCase() + status.slice(1)}
								<span className="count">{count}</span>
							</button>
						);
					}
				)}
			</div>

			{/* Print Jobs List */}
			{loading ? (
				<div className="queue-loading">Loading print jobs...</div>
			) : filteredJobs.length === 0 ? (
				<div className="queue-empty">
					<p>No {selectedStatus} print jobs</p>
				</div>
			) : (
				<div className="jobs-list">
					{filteredJobs.map((job) => (
						<PrintJobCard
							key={job.id}
							job={job}
							statusColors={statusColors}
							onRetry={handleRetry}
						/>
					))}
				</div>
			)}

			{/* Actions */}
			{printJobs.some((j) => j.status === 'completed') && (
				<div className="queue-actions">
					<button
						className="btn-clear-completed"
						onClick={handleClearCompleted}
					>
						Clear Completed Jobs
					</button>
				</div>
			)}
		</div>
	);
};

/**
 * PrintJobCard - Individual print job display
 */
interface PrintJobCardProps {
	job: PrintJob;
	statusColors: Record<PrintJobStatus | 'all', string>;
	onRetry: (jobId: string) => Promise<void>;
}

const PrintJobCard = memo(
	({ job, statusColors, onRetry }: PrintJobCardProps) => {
		const printerEmojis: Record<string, string> = {
			receipt: '🧾',
			kitchen: '👨‍🍳',
			bar: '🍹',
		};

		return (
			<div
				className="print-job-card"
				style={{ borderLeftColor: statusColors[job.status] }}
			>
				<div className="job-header">
					<span className="printer-type">
						{printerEmojis[job.printer_type] || '🖨️'} {job.printer_type}
					</span>
					<span
						className={`job-status ${job.status}`}
						style={{ backgroundColor: statusColors[job.status] }}
					>
						{job.status === 'retry_scheduled'
							? 'Retrying...'
							: job.status.charAt(0).toUpperCase() + job.status.slice(1)}
					</span>
				</div>

				<div className="job-details">
					<p>
						<strong>Order:</strong> #{job.order_id.substring(0, 8)}
					</p>
					<p>
						<strong>Time:</strong>{' '}
						{new Date(job.created_at).toLocaleTimeString()}
					</p>

					{job.retry_count > 0 && (
						<p>
							<strong>Retries:</strong> {job.retry_count}
						</p>
					)}

					{job.last_error && (
						<p className="job-error">
							<strong>Error:</strong> {job.last_error}
						</p>
					)}
				</div>

				{/* Actions */}
				{(job.status === 'failed' || job.status === 'retry_scheduled') && (
					<div className="job-actions">
						<button className="btn-retry" onClick={() => onRetry(job.id)}>
							Retry
						</button>
					</div>
				)}
			</div>
		);
	}
);

PrintJobCard.displayName = 'PrintJobCard';

export default PrintQueue;
