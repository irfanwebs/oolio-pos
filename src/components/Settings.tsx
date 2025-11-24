import { useState, useEffect } from 'react';
import type { SettingsProps, SyncLog } from '../types';
import '../styles/Settings.css';

const Settings = ({ syncEngine, dataStore }: SettingsProps) => {
	const [syncHistory, setSyncHistory] = useState<SyncLog[]>([]);
	const [syncStatus, setSyncStatus] = useState(syncEngine.getSyncStatus());
	const [dbSize, setDbSize] = useState<{
		usage: string;
		quota: string;
		percent: number;
	} | null>(null);
	const [showClearConfirm, setShowClearConfirm] = useState(false);

	const loadSyncHistory = async (): Promise<void> => {
		try {
			const history = await dataStore.getSyncLog(20);
			setSyncHistory(history);
		} catch (error) {
			console.error('Failed to load sync history:', error);
		}
	};

	const estimateDbSize = async (): Promise<void> => {
		try {
			if (navigator.storage && navigator.storage.estimate) {
				const estimate = await navigator.storage.estimate();
				const usage = estimate.usage ?? 0;
				const quota = estimate.quota ?? 1;
				setDbSize({
					usage: (usage / 1024 / 1024).toFixed(2),
					quota: (quota / 1024 / 1024).toFixed(2),
					percent: Math.round((usage / quota) * 100),
				});
			}
		} catch (error) {
			console.error('Failed to estimate DB size:', error);
		}
	};

	useEffect(() => {
		const run = async () => {
			await loadSyncHistory();
			await estimateDbSize();
		};
		run();

		const unsubscribe = syncEngine.onSyncStatusChange(() => {
			setSyncStatus(syncEngine.getSyncStatus());
			loadSyncHistory();
		});

		return unsubscribe;
	}, []);

	const handleManualSync = async (): Promise<void> => {
		try {
			await syncEngine.manualSync();
			await loadSyncHistory();
		} catch (error) {
			alert(
				'Sync failed: ' +
					(error instanceof Error ? error.message : String(error))
			);
		}
	};

	const handleClearData = async (): Promise<void> => {
		try {
			await dataStore.pruneData();
			alert('Local data pruned (keep 30 days of completed orders)');
			await estimateDbSize();
			setShowClearConfirm(false);
		} catch (error) {
			alert(
				'Failed to clear data: ' +
					(error instanceof Error ? error.message : String(error))
			);
		}
	};

	const handleExportData = (): void => {
		const data = {
			exportDate: new Date().toISOString(),
			deviceId: localStorage.getItem('device_id'),
		};

		const json = JSON.stringify(data, null, 2);
		const blob = new Blob([json], { type: 'application/json' });
		const url = URL.createObjectURL(blob);
		const a = document.createElement('a');
		a.href = url;
		a.download = `oolio-pos-backup-${Date.now()}.json`;
		a.click();
		URL.revokeObjectURL(url);
	};

	return (
		<div className="settings">
			<h2>Settings</h2>

			{/* Sync Status */}
			<div className="settings-section">
				<h3>Sync Status</h3>
				<div className="setting-item">
					<span>Connection:</span>
					<span
						className={`status ${syncStatus.isOnline ? 'online' : 'offline'}`}
					>
						{syncStatus.isOnline ? '🟢 Online' : '🔴 Offline'}
					</span>
				</div>
				<div className="setting-item">
					<span>Last Sync:</span>
					<span>
						{syncStatus.lastSyncTime
							? new Date(syncStatus.lastSyncTime).toLocaleString()
							: 'Never'}
					</span>
				</div>

				{syncStatus.isOnline && (
					<button className="btn-sync" onClick={handleManualSync}>
						Sync Now
					</button>
				)}
			</div>

			{/* Storage Usage */}
			{dbSize && (
				<div className="settings-section">
					<h3>Storage Usage</h3>
					<div className="storage-bar">
						<div
							className="storage-used"
							style={{ width: `${dbSize.percent}%` }}
						/>
					</div>
					<p className="storage-text">
						{dbSize.usage}MB / {dbSize.quota}MB ({dbSize.percent}%)
					</p>
				</div>
			)}

			{/* Data Management */}
			<div className="settings-section">
				<h3>Data Management</h3>
				<p className="section-description">Keep your device running smoothly</p>

				<button
					className="btn-secondary"
					onClick={() => setShowClearConfirm(true)}
				>
					Prune Old Data
				</button>

				<button className="btn-secondary" onClick={handleExportData}>
					Export Backup
				</button>
			</div>

			{/* Sync History */}
			<div className="settings-section">
				<h3>Sync History</h3>
				<div className="sync-history">
					{syncHistory.length === 0 ? (
						<p>No sync history</p>
					) : (
						<table className="history-table">
							<thead>
								<tr>
									<th>Time</th>
									<th>Action</th>
									<th>Status</th>
									<th>Records</th>
								</tr>
							</thead>
							<tbody>
								{syncHistory.map((log, index) => (
									<tr key={index}>
										<td>{new Date(log.timestamp).toLocaleTimeString()}</td>
										<td>{log.action}</td>
										<td>
											<span className={`status-badge ${log.status}`}>
												{log.status === 'success' ? '✓' : '✗'}
											</span>
										</td>
										<td>{log.records_affected}</td>
									</tr>
								))}
							</tbody>
						</table>
					)}
				</div>
			</div>

			{/* Debug Info */}
			<div className="settings-section debug">
				<h3>Debug Info</h3>
				<div className="debug-info">
					<p>Device ID: {localStorage.getItem('device_id')}</p>
					<p>Browser: {navigator.userAgent.substring(0, 50)}...</p>
					<p>Storage Estimate: {dbSize ? 'Available' : 'Not available'}</p>
				</div>
			</div>

			{/* Clear Confirmation */}
			{showClearConfirm && (
				<div className="modal-overlay">
					<div className="modal">
						<h3>Prune Old Data</h3>
						<p>This will delete completed orders older than 30 days.</p>
						<p className="warning">This action cannot be undone.</p>

						<div className="modal-actions">
							<button
								className="btn-cancel"
								onClick={() => setShowClearConfirm(false)}
							>
								Cancel
							</button>
							<button className="btn-danger" onClick={handleClearData}>
								Prune Data
							</button>
						</div>
					</div>
				</div>
			)}
		</div>
	);
};

export default Settings;
