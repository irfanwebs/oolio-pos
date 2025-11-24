import { useState, useCallback, useEffect } from 'react';
import dataStore from '../services/db';
import type {
	CartItem,
	Order,
	Product,
	OrderStatus,
	UseOrderReturn,
} from '../types';

const useOrder = (deviceId: string): UseOrderReturn => {
	const [cart, setCart] = useState<CartItem[]>([]);
	const [orders, setOrders] = useState<Order[]>([]);
	const [currentOrder, setCurrentOrder] = useState<Order | null>(null);
	const [loading, setLoading] = useState(false);
	const [error, setError] = useState<string | null>(null);

	// Don't load on mount - will be called from App after DB is initialized
	useEffect(() => {
		// Leave empty - loading is called explicitly from App component
	}, []);

	const loadOrders = useCallback(async () => {
		try {
			const allOrders = await dataStore.getAllOrders();
			setOrders(allOrders);
		} catch (err) {
			const errorMessage = err instanceof Error ? err.message : String(err);
			setError('Failed to load orders: ' + errorMessage);
		}
	}, []);

	/**
	 * Cart Management
	 */

	const addToCart = useCallback(
		(
			product: Product,
			quantity: number = 1,
			modifiers: string[] = [],
			notes: string = ''
		) => {
			setCart((prev) => {
				const existingItem = prev.find(
					(item) =>
						item.product_id === product.id &&
						JSON.stringify(item.modifiers) === JSON.stringify(modifiers)
				);

				if (existingItem) {
					return prev.map((item) =>
						item === existingItem
							? { ...item, quantity: item.quantity + quantity }
							: item
					);
				}

				return [
					...prev,
					{
						id: `cart-${Date.now()}-${Math.random()}`,
						product_id: product.id,
						product_name: product.name,
						product_price: product.price,
						quantity,
						modifiers,
						notes,
					},
				];
			});
		},
		[]
	);

	const updateCartItem = useCallback(
		(itemId: string, updates: Partial<CartItem>) => {
			setCart((prev) =>
				prev.map((item) =>
					item.id === itemId ? { ...item, ...updates } : item
				)
			);
		},
		[]
	);

	const removeFromCart = useCallback((itemId: string) => {
		setCart((prev) => prev.filter((item) => item.id !== itemId));
	}, []);

	const clearCart = useCallback(() => {
		setCart([]);
		setCurrentOrder(null);
	}, []);

	/**
	 * Cart calculations
	 */

	const cartTotal = cart.reduce(
		(sum, item) => sum + item.product_price * item.quantity,
		0
	);

	const cartItemCount = cart.reduce((sum, item) => sum + item.quantity, 0);

	/**
	 * Order Checkout
	 */

	const checkoutOrder = useCallback(async (): Promise<Order | null> => {
		if (cart.length === 0) {
			setError('Cart is empty');
			return null;
		}

		setLoading(true);
		setError(null);

		try {
			const { order } = await dataStore.createOrderWithItems(
				{
					status: 'pending',
					total_amount: cartTotal,
				},
				cart.map((item) => ({
					product_id: item.product_id,
					quantity: item.quantity,
					selected_modifiers: item.modifiers,
					special_notes: item.notes,
					item_total: item.product_price * item.quantity,
				})),
				deviceId
			);

			setCurrentOrder(order);
			setOrders((prev) => [...prev, order]);
			clearCart();

			return order;
		} catch (err) {
			const errorMessage = err instanceof Error ? err.message : String(err);
			setError('Failed to create order: ' + errorMessage);
			return null;
		} finally {
			setLoading(false);
		}
	}, [cart, cartTotal, deviceId]);

	/**
	 * Order Updates
	 */

	const updateOrderStatus = useCallback(
		async (
			orderId: string,
			status: OrderStatus
		): Promise<Order | undefined> => {
			try {
				const updated = await dataStore.updateOrder(orderId, { status });
				setOrders((prev) => prev.map((o) => (o.id === orderId ? updated : o)));
				if (currentOrder?.id === orderId) {
					setCurrentOrder(updated);
				}
				return updated;
			} catch (err) {
				const errorMessage = err instanceof Error ? err.message : String(err);
				setError('Failed to update order: ' + errorMessage);
			}
		},
		[currentOrder?.id]
	);

	/**
	 * Order Status Tracking
	 */

	const getOrdersByStatus = useCallback(
		(status: OrderStatus): Order[] => {
			return orders.filter((o) => o.status === status);
		},
		[orders]
	);

	const getPendingOrders = useCallback(() => {
		return getOrdersByStatus('pending');
	}, [getOrdersByStatus]);

	const getPreparingOrders = useCallback(() => {
		return getOrdersByStatus('preparing');
	}, [getOrdersByStatus]);

	const getReadyOrders = useCallback(() => {
		return getOrdersByStatus('ready');
	}, [getOrdersByStatus]);

	const getCompletedOrders = useCallback(() => {
		return getOrdersByStatus('completed');
	}, [getOrdersByStatus]);

	return {
		// Cart state
		cart,
		cartTotal,
		cartItemCount,
		currentOrder,
		orders,

		// Cart operations
		addToCart,
		updateCartItem,
		removeFromCart,
		clearCart,
		checkoutOrder,

		// Order operations
		updateOrderStatus,
		loadOrders,

		// Order queries
		getPendingOrders,
		getPreparingOrders,
		getReadyOrders,
		getCompletedOrders,
		getOrdersByStatus,

		// State
		loading,
		error,
		setError,
	};
};

export default useOrder;
