import { useState } from 'react';
import ProductCatalog from './ProductCatalog';
import Cart from './Cart';
import type { OrderEntryProps, Product } from '../types';
import '../styles/OrderEntry.css';

const OrderEntry = ({ order, products }: OrderEntryProps) => {
	const [showCheckoutConfirm, setShowCheckoutConfirm] =
		useState<boolean>(false);

	const handleAddToCart = (product: Product) => {
		order.addToCart(product, 1);
	};

	const handleCheckout = async () => {
		const createdOrder = await order.checkoutOrder();

		if (createdOrder) {
			setShowCheckoutConfirm(false);
			alert(`Order created: ${createdOrder.id}`);
		}
	};

	return (
		<div className="order-entry">
			<div className="order-entry-container">
				{/* Product Catalog */}
				<div className="catalog-section">
					<ProductCatalog
						products={products}
						onSelectProduct={handleAddToCart}
					/>
				</div>

				{/* Shopping Cart */}
				<div className="cart-section">
					<Cart
						cart={order.cart}
						cartTotal={order.cartTotal}
						cartItemCount={order.cartItemCount}
						onUpdateItem={order.updateCartItem}
						onRemoveItem={order.removeFromCart}
						onClearCart={order.clearCart}
						onCheckout={() => setShowCheckoutConfirm(true)}
						isProcessing={order.loading}
					/>
				</div>
			</div>

			{/* Checkout Confirmation Modal */}
			{showCheckoutConfirm && (
				<div className="modal-overlay">
					<div className="modal">
						<h3>Confirm Order</h3>
						<p>Items: {order.cartItemCount}</p>
						<p className="modal-total">Total: ${order.cartTotal.toFixed(2)}</p>

						<div className="modal-actions">
							<button
								className="btn-cancel"
								onClick={() => setShowCheckoutConfirm(false)}
							>
								Cancel
							</button>
							<button
								className="btn-confirm"
								onClick={handleCheckout}
								disabled={order.loading}
							>
								{order.loading ? 'Creating...' : 'Confirm'}
							</button>
						</div>
					</div>
				</div>
			)}
		</div>
	);
};

export default OrderEntry;
