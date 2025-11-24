import { useState, useEffect } from 'react';
import type {
	OrderStatusProps,
	OrderStatus as OrderStatusType,
	OrderItem,
	OrderDetailsProps,
} from '../types';
import '../styles/OrderStatus.css';

const OrderStatus = ({ order }: OrderStatusProps) => {
	const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
	const [statusFilter, setStatusFilter] = useState<OrderStatusType>('pending');

	const filteredOrders = order.getOrdersByStatus(statusFilter);
	const selectedOrder = selectedOrderId
		? order.orders.find((o) => o.id === selectedOrderId)
		: null;

	const statusColors: Record<OrderStatusType, string> = {
		pending: '#ff9800',
		preparing: '#2196f3',
		ready: '#4caf50',
		completed: '#9e9e9e',
		voided: '#f44336',
	};

	const handleStatusChange = async (
		orderId: string,
		newStatus: OrderStatusType
	): Promise<void> => {
		await order.updateOrderStatus(orderId, newStatus);
		if (selectedOrder?.id === orderId) {
			setSelectedOrderId(null);
		}
	};

	return (
		<div className="order-status">
			<div className="order-status-container">
				{/* Status Tabs */}
				<div className="status-tabs">
					{(['pending', 'preparing', 'ready', 'completed'] as const).map(
						(status) => (
							<button
								key={status}
								className={`status-tab ${
									statusFilter === status ? 'active' : ''
								}`}
								onClick={() => {
									setStatusFilter(status);
									setSelectedOrderId(null);
								}}
								style={{
									borderLeftColor: statusColors[status],
								}}
							>
								{status.charAt(0).toUpperCase() + status.slice(1)}
								<span className="count">
									{order.getOrdersByStatus(status).length}
								</span>
							</button>
						)
					)}
				</div>

				{/* Orders List */}
				<div className="orders-list-section">
					<div className="orders-list">
						{filteredOrders.length === 0 ? (
							<div className="empty-state">
								<p>No {statusFilter} orders</p>
							</div>
						) : (
							filteredOrders.map((o) => (
								<div
									key={o.id}
									className={`order-list-item ${
										selectedOrder?.id === o.id ? 'selected' : ''
									}`}
									onClick={() => setSelectedOrderId(o.id)}
									style={{ borderLeftColor: statusColors[o.status] }}
								>
									<div className="order-list-header">
										<h5>Order #{o.id.substring(0, 8)}</h5>
										<span className="order-time">
											{new Date(o.created_at).toLocaleTimeString()}
										</span>
									</div>
									<p className="order-total">${o.total_amount.toFixed(2)}</p>
									<div className="order-meta">
										<span className="order-sync-status">
											{o.synced ? '✓ Synced' : '⚠ Pending Sync'}
										</span>
									</div>
								</div>
							))
						)}
					</div>
				</div>

				{/* Order Details */}
				{selectedOrder && (
					<div className="order-details-section">
						<OrderDetails
							order={selectedOrder}
							statusColors={statusColors}
							onStatusChange={handleStatusChange}
						/>
					</div>
				)}
			</div>
		</div>
	);
};

const OrderDetails = ({ order, onStatusChange }: OrderDetailsProps) => {
	const [orderItems, setOrderItems] = useState<OrderItem[]>([]);
	const [loading, setLoading] = useState(true);

	const loadOrderItems = async (): Promise<void> => {
		try {
			// In production, would fetch from dataStore
			setOrderItems([
				{
					id: '1',
					order_id: order.id,
					product_id: 'burger-1',
					product_name: 'Burger',
					quantity: 1,
					product_price: 12.99,
					item_total: 12.99,
					selected_modifiers: [],
					special_notes: '',
				},
				{
					id: '2',
					order_id: order.id,
					product_id: 'fries-1',
					product_name: 'Fries',
					quantity: 2,
					product_price: 4.0,
					item_total: 8.0,
					selected_modifiers: [],
					special_notes: '',
				},
			]);
		} finally {
			setLoading(false);
		}
	};

	useEffect(() => {
		loadOrderItems();
	}, [order.id]);

	const nextStatuses: Record<OrderStatusType, OrderStatusType | null> = {
		pending: 'preparing',
		preparing: 'ready',
		ready: 'completed',
		completed: null,
		voided: null,
	};

	const statusList: OrderStatusType[] = [
		'pending',
		'preparing',
		'ready',
		'completed',
	];

	return (
		<div className="order-details">
			<div className="details-header">
				<h3>Order #{order.id.substring(0, 8)}</h3>
				<p className="order-id-full">{order.id}</p>
			</div>

			{/* Timeline */}
			<div className="order-timeline">
				{statusList.map((status, index) => {
					const isActive = order.status === status;
					const isCompleted = statusList.indexOf(order.status) >= index;

					return (
						<div key={status} className="timeline-item">
							<div
								className={`timeline-dot ${isActive ? 'active' : ''} ${
									isCompleted ? 'completed' : ''
								}`}
							/>
							<span className="timeline-label">
								{status.charAt(0).toUpperCase() + status.slice(1)}
							</span>
							{index < 3 && <div className="timeline-line" />}
						</div>
					);
				})}
			</div>

			{/* Items */}
			<div className="order-items-detail">
				<h4>Items</h4>
				{loading ? (
					<p>Loading items...</p>
				) : (
					<div>
						{orderItems.map((item) => (
							<div key={item.id} className="detail-item">
								<span>
									{item.quantity}x {item.product_name}
								</span>
								<span>${item.item_total.toFixed(2)}</span>
							</div>
						))}
					</div>
				)}
			</div>

			{/* Totals */}
			<div className="order-totals">
				<div className="total-row">
					<span>Total:</span>
					<span className="total-amount">${order.total_amount.toFixed(2)}</span>
				</div>
			</div>

			{/* Metadata */}
			<div className="order-meta-info">
				<p>
					<strong>Created:</strong>{' '}
					{new Date(order.created_at).toLocaleString()}
				</p>
				<p>
					<strong>Sync Status:</strong>{' '}
					{order.synced ? (
						<span className="badge-synced">✓ Synced</span>
					) : (
						<span className="badge-pending">⚠ Pending Sync</span>
					)}
				</p>
				{order.sync_attempts > 0 && (
					<p>
						<strong>Sync Attempts:</strong> {order.sync_attempts}
					</p>
				)}
			</div>

			{/* Actions */}
			{nextStatuses[order.status] && (
				<div className="order-actions">
					<button
						className="btn-status-update"
						onClick={() =>
							onStatusChange(order.id, nextStatuses[order.status]!)
						}
					>
						Mark as {nextStatuses[order.status]}
					</button>
				</div>
			)}
		</div>
	);
};

export default OrderStatus;
