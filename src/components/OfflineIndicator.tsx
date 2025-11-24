import { useState, useEffect } from 'react';
import type { OfflineIndicatorProps } from '../types';
import '../styles/OfflineIndicator.css';

const OfflineIndicator = ({ syncEngine }: OfflineIndicatorProps) => {
	const [syncStatus, setSyncStatus] = useState(syncEngine.getSyncStatus());
	const [isSyncing, setIsSyncing] = useState(false);
	const [showDetails, setShowDetails] = useState(false);

	useEffect(() => {
		const unsubscribe = syncEngine.onSyncStatusChange(() => {
			setSyncStatus(syncEngine.getSyncStatus());
		});

		return unsubscribe;
	}, [syncEngine]);

	useEffect(() => {
		const unsubscribe = syncEngine.onSyncEvent((data) => {
			if (data.eventType === 'sync_complete') {
				setIsSyncing(false);
			} else if (data.eventType === 'sync_failed') {
				setIsSyncing(false);
			}
		});

		return unsubscribe;
	}, [syncEngine]);

	const handleManualSync = async (): Promise<void> => {
		if (isSyncing) return;

		setIsSyncing(true);
		try {
			await syncEngine.manualSync();
		} catch (error) {
			console.error('Manual sync failed:', error);
		} finally {
			setIsSyncing(false);
		}
	};

	const getStatusIcon = (): string => {
		if (!syncStatus.isOnline) return '📡';
		if (isSyncing) return '🔄';
		if (syncStatus.status === 'online') return '✓';
		return '!';
	};

	const getStatusColor = (): string => {
		if (!syncStatus.isOnline) return '#f44336';
		if (isSyncing) return '#ff9800';
		if (syncStatus.status === 'online') return '#4caf50';
		return '#ff9800';
	};

	const getStatusText = (): string => {
		if (!syncStatus.isOnline) return 'Offline';
		if (isSyncing) return 'Syncing...';
		return 'Online';
	};

	return (
		<div className="offline-indicator">
			<button
				className="indicator-btn"
				onClick={() => setShowDetails(!showDetails)}
				style={{ borderColor: getStatusColor() }}
				title={getStatusText()}
			>
				<span className="indicator-icon">{getStatusIcon()}</span>
				<span className="indicator-text">{getStatusText()}</span>
			</button>

			{showDetails && (
				<div className="indicator-details">
					<div className="details-item">
						<strong>Status:</strong>{' '}
						{syncStatus.isOnline ? 'Online' : 'Offline'}
					</div>
					<div className="details-item">
						<strong>Sync:</strong>{' '}
						{isSyncing
							? 'In progress...'
							: syncStatus.lastSyncTime
							? new Date(syncStatus.lastSyncTime).toLocaleTimeString()
							: 'Never'}
					</div>

					{syncStatus.isOnline && (
						<button
							className="btn-manual-sync"
							onClick={handleManualSync}
							disabled={isSyncing}
						>
							{isSyncing ? 'Syncing...' : 'Sync Now'}
						</button>
					)}

					{!syncStatus.isOnline && (
						<p className="offline-message">
							You're offline. Changes will sync when you're back online.
						</p>
					)}
				</div>
			)}
		</div>
	);
};

export default OfflineIndicator;
