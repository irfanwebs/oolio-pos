import { useEffect, useState } from 'react';
import dataStore from './services/db';
import syncEngine from './services/syncEngine';
import printJobManager from './services/printJobManager';
import useOrder from './hooks/useOrder';
import useProducts from './hooks/useProducts';

import OrderEntry from './components/OrderEntry';
import OrderStatus from './components/OrderStatus';
import PrintQueue from './components/PrintQueue';
import Settings from './components/Settings';
import OfflineIndicator from './components/OfflineIndicator';

import './App.css';

type ViewType = 'order' | 'status' | 'print' | 'settings';

const App = () => {
	const [appReady, setAppReady] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [currentView, setCurrentView] = useState<ViewType>('order');
	const [deviceId] = useState<string>(() => {
		let id = localStorage.getItem('device_id');
		if (!id) {
			id = `device-${Date.now()}-${Math.random()
				.toString(36)
				.substring(2, 11)}`;
			localStorage.setItem('device_id', id);
		}
		return id;
	});

	// Initialize hooks
	const order = useOrder(deviceId);
	const products = useProducts();

	// Initialize app on mount
	useEffect(() => {
		initializeApp();
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, []);

	// Start print queue processing
	useEffect(() => {
		if (appReady) {
			const printInterval = setInterval(() => {
				printJobManager.processPrintQueue();
			}, 5000);

			return () => clearInterval(printInterval);
		}
	}, [appReady]);

	const initializeApp = async (): Promise<void> => {
		try {
			// Initialize database
			await dataStore.init();
			console.log('Database initialized');

			// Initialize sync engine
			syncEngine.init();
			console.log('Sync engine initialized');

			// Load products
			await products.loadProducts();
			const existingProducts = await dataStore.getAllProducts();

			if (existingProducts.length === 0) {
				console.log('No products found, creating sample products...');
				// sample products for demo
				const sampleProducts = [
					{
						name: 'Burger',
						category: 'Mains',
						price: 12.99,
						description: 'Classic burger with lettuce and tomato',
					},
					{
						name: 'Fries',
						category: 'Sides',
						price: 4.99,
						description: 'Crispy golden fries',
					},
					{
						name: 'Chicken Wings',
						category: 'Appetizers',
						price: 9.99,
						description: '6 piece chicken wings',
					},
					{
						name: 'Caesar Salad',
						category: 'Salads',
						price: 8.99,
						description: 'Fresh romaine with parmesan',
					},
					{
						name: 'Iced Tea',
						category: 'Beverages',
						price: 2.99,
						description: 'Cold refreshing iced tea',
					},
					{
						name: 'Cheesecake',
						category: 'Desserts',
						price: 5.99,
						description: 'New York style cheesecake',
					},
					{
						name: 'Fish & Chips',
						category: 'Mains',
						price: 14.99,
						description: 'Battered fish with fries',
					},
					{
						name: 'Pad Thai',
						category: 'Mains',
						price: 11.99,
						description: 'Thai noodles with shrimp',
					},
				];

				for (const product of sampleProducts) {
					await dataStore.createProduct(product);
				}
				console.log('Sample products created');

				// Reload products to show the new ones
				await products.loadProducts();
			}

			await order.loadOrders();

			setAppReady(true);
		} catch (err) {
			const errorMessage = err instanceof Error ? err.message : String(err);
			setError('Failed to initialize app: ' + errorMessage);
			console.error(err);
		}
	};

	if (error) {
		return (
			<div className="app-error">
				<h1>Error</h1>
				<p>{error}</p>
				<button onClick={() => window.location.reload()}>Reload App</button>
			</div>
		);
	}

	if (!appReady) {
		return (
			<div className="app-loading">
				<h1>Loading POS System...</h1>
				<p>Initializing database and services</p>
			</div>
		);
	}

	return (
		<div className="app">
			{/* Header */}
			<header className="app-header">
				<h1>OOLIO POS</h1>

				<div className="header-nav">
					<button
						className={`nav-btn ${currentView === 'order' ? 'active' : ''}`}
						onClick={() => setCurrentView('order')}
					>
						Order Entry
					</button>

					<button
						className={`nav-btn ${currentView === 'status' ? 'active' : ''}`}
						onClick={() => setCurrentView('status')}
					>
						Order Status ({order.orders.length})
					</button>

					<button
						className={`nav-btn ${currentView === 'print' ? 'active' : ''}`}
						onClick={() => setCurrentView('print')}
					>
						Print Queue
					</button>

					<button
						className={`nav-btn ${currentView === 'settings' ? 'active' : ''}`}
						onClick={() => setCurrentView('settings')}
					>
						Settings
					</button>
				</div>

				{/* Offline indicator */}
				<OfflineIndicator syncEngine={syncEngine} />
			</header>

			{/* Main content */}
			<main className="app-content">
				{currentView === 'order' && (
					<OrderEntry order={order} products={products} deviceId={deviceId} />
				)}

				{currentView === 'status' && <OrderStatus order={order} />}

				{currentView === 'print' && (
					<PrintQueue printJobManager={printJobManager} />
				)}

				{currentView === 'settings' && (
					<Settings syncEngine={syncEngine} dataStore={dataStore} />
				)}
			</main>

			{/* Error messages */}
			{order.error && (
				<div className="error-message">
					{order.error}
					<button onClick={() => order.setError(null)}>×</button>
				</div>
			)}
		</div>
	);
};

export default App;
