import type { CartProps } from '../types';
import '../styles/Cart.css';

const Cart = ({
	cart,
	cartTotal,
	cartItemCount,
	onUpdateItem,
	onRemoveItem,
	onClearCart,
	onCheckout,
	isProcessing,
}: CartProps) => {
	return (
		<div className="cart">
			<h3>Shopping Cart</h3>

			{cart.length === 0 ? (
				<div className="cart-empty">
					<p>Cart is empty</p>
				</div>
			) : (
				<>
					{/* Cart Items */}
					<div className="cart-items">
						{cart.map((item) => (
							<div key={item.id} className="cart-item">
								<div className="cart-item-info">
									<h5 className="cart-item-name">{item.product_name}</h5>
									{item.notes && (
										<p className="cart-item-notes">{item.notes}</p>
									)}
									{item.modifiers.length > 0 && (
										<p className="cart-item-modifiers">
											{item.modifiers.join(', ')}
										</p>
									)}
								</div>

								<div className="cart-item-controls">
									{/* Quantity Control */}
									<div className="quantity-control">
										<button
											className="qty-btn"
											onClick={() =>
												onUpdateItem(item.id, {
													quantity: Math.max(1, item.quantity - 1),
												})
											}
										>
											−
										</button>
										<span className="qty-display">{item.quantity}</span>
										<button
											className="qty-btn"
											onClick={() =>
												onUpdateItem(item.id, {
													quantity: item.quantity + 1,
												})
											}
										>
											+
										</button>
									</div>

									{/* Price */}
									<span className="cart-item-price">
										${(item.product_price * item.quantity).toFixed(2)}
									</span>

									{/* Remove */}
									<button
										className="btn-remove"
										onClick={() => onRemoveItem(item.id)}
										aria-label="Remove item"
									>
										×
									</button>
								</div>
							</div>
						))}
					</div>

					{/* Cart Summary */}
					<div className="cart-summary">
						<div className="summary-row">
							<span>Items:</span>
							<span>{cartItemCount}</span>
						</div>
						<div className="summary-row total">
							<span>Total:</span>
							<span>${cartTotal.toFixed(2)}</span>
						</div>
					</div>

					{/* Actions */}
					<div className="cart-actions">
						<button
							className="btn-clear"
							onClick={onClearCart}
							disabled={isProcessing}
						>
							Clear
						</button>
						<button
							className="btn-checkout"
							onClick={onCheckout}
							disabled={isProcessing || cart.length === 0}
						>
							{isProcessing ? 'Processing...' : 'Checkout'}
						</button>
					</div>
				</>
			)}
		</div>
	);
};

export default Cart;
