import { useState, useEffect, useRef, memo } from 'react';
import type { ProductCatalogProps, Product } from '../types';
import '../styles/ProductCatalog.css';

const ProductCatalog = ({ products, onSelectProduct }: ProductCatalogProps) => {
	const [virtualizationStart, setVirtualizationStart] = useState<number>(0);
	const containerRef = useRef<HTMLDivElement>(null);

	const ITEM_HEIGHT = 80; // px per product card
	const VISIBLE_ITEMS = 6; // ~480px visible
	const BUFFER_ITEMS = 2; // render 2 items before/after visible

	// Handle scroll for virtualization
	useEffect(() => {
		const container = containerRef.current;
		if (!container) return;

		const handleScroll = (): void => {
			const scrollTop = container.scrollTop;
			const start = Math.max(
				0,
				Math.floor(scrollTop / ITEM_HEIGHT) - BUFFER_ITEMS
			);
			setVirtualizationStart(start);
		};

		container.addEventListener('scroll', handleScroll);
		return () => container.removeEventListener('scroll', handleScroll);
	}, []);

	// Calculate visible items
	const visibleEnd = virtualizationStart + VISIBLE_ITEMS + BUFFER_ITEMS * 2;
	const visibleItems = products.products.slice(virtualizationStart, visibleEnd);
	const offsetY = virtualizationStart * ITEM_HEIGHT;

	if (products.loading) {
		return <div className="catalog-loading">Loading products...</div>;
	}

	if (products.error) {
		return <div className="catalog-error">Error: {products.error}</div>;
	}

	return (
		<div className="product-catalog">
			{/* Header */}
			<div className="catalog-header">
				<h2>Menu</h2>
				<p className="product-count">{products.products.length} items</p>
			</div>

			{/* Search Bar */}
			<div className="catalog-search">
				<input
					type="text"
					placeholder="Search products..."
					value={products.searchQuery}
					onChange={(e) => products.handleSearch(e.target.value)}
					className="search-input"
				/>
				{products.searchQuery && (
					<button
						className="search-clear"
						onClick={() => products.handleSearch('')}
					>
						×
					</button>
				)}
			</div>

			{/* Category Filter */}
			<div className="catalog-categories">
				{products.categories.map((category) => (
					<button
						key={category}
						className={`category-btn ${
							products.selectedCategory === category ? 'active' : ''
						}`}
						onClick={() => products.handleCategoryChange(category)}
					>
						{category}
					</button>
				))}
				{(products.selectedCategory || products.searchQuery) && (
					<button
						className="category-btn clear-btn"
						onClick={() => products.clearFilters()}
					>
						Clear
					</button>
				)}
			</div>

			{/* Product List with Virtualization */}
			<div
				ref={containerRef}
				className="catalog-list"
				style={{ height: '400px', overflow: 'auto' }}
			>
				<div style={{ height: products.products.length * ITEM_HEIGHT }}>
					<div style={{ transform: `translateY(${offsetY}px)` }}>
						{visibleItems.map((product) => (
							<ProductCard
								key={product.id}
								product={product}
								onSelect={onSelectProduct}
							/>
						))}
					</div>
				</div>
			</div>

			{/* Empty State */}
			{products.products.length === 0 && (
				<div className="catalog-empty">
					<p>No products found</p>
					{products.searchQuery && (
						<button onClick={() => products.handleSearch('')}>
							Clear search
						</button>
					)}
				</div>
			)}
		</div>
	);
};

/**
 * ProductCard - Memoized to prevent unnecessary re-renders
 */
interface ProductCardProps {
	product: Product;
	onSelect: (product: Product) => void;
}

const ProductCard = memo(({ product, onSelect }: ProductCardProps) => {
	return (
		<div className="product-card">
			<div className="product-info">
				<h4 className="product-name">{product.name}</h4>
				{product.description && (
					<p className="product-description">{product.description}</p>
				)}
				<p className="product-category">{product.category}</p>
			</div>

			<div className="product-footer">
				<span className="product-price">${product.price.toFixed(2)}</span>
				<button
					className="btn-add"
					onClick={() => onSelect(product)}
					aria-label={`Add ${product.name} to cart`}
				>
					Add
				</button>
			</div>
		</div>
	);
});

ProductCard.displayName = 'ProductCard';

export default ProductCatalog;
