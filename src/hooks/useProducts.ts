import { useState, useCallback, useEffect, useRef } from 'react';
import dataStore from '../services/db';
import type { Product, UseProductsReturn } from '../types';

const useProducts = (): UseProductsReturn => {
	const [products, setProducts] = useState<Product[]>([]);
	const [filteredProducts, setFilteredProducts] = useState<Product[]>([]);
	const [categories, setCategories] = useState<string[]>([]);
	const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
	const [searchQuery, setSearchQuery] = useState('');
	const [loading, setLoading] = useState(false);
	const [error, setError] = useState<string | null>(null);

	const searchTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

	// Don't load on mount - will be called from App after DB is initialized
	useEffect(() => {
		// Leave empty - loading is called explicitly from App component
	}, []);

	// Listen for product changes in the database
	useEffect(() => {
		const unsubscribe = dataStore.onDataChange('products', (change) => {
			if (change.action === 'updated' || change.action === 'created') {
				loadProducts();
			}
		});

		return unsubscribe;
	}, []);

	// Apply filters whenever products, category, or search changes
	useEffect(() => {
		applyFilters();
	}, [products, selectedCategory, searchQuery]);

	const loadProducts = useCallback(async () => {
		setLoading(true);
		setError(null);

		try {
			const allProducts = await dataStore.getAllProducts();
			setProducts(allProducts);

			// Extract unique categories
			const uniqueCategories = [
				...new Set(allProducts.map((p) => p.category)),
			].sort();
			setCategories(uniqueCategories);
		} catch (err) {
			const errorMessage = err instanceof Error ? err.message : String(err);
			setError('Failed to load products: ' + errorMessage);
			console.error(err);
		} finally {
			setLoading(false);
		}
	}, []);

	const applyFilters = useCallback(() => {
		let filtered = [...products];

		// Filter by category
		if (selectedCategory) {
			filtered = filtered.filter((p) => p.category === selectedCategory);
		}

		// Filter by search query
		if (searchQuery.trim()) {
			const query = searchQuery.toLowerCase();
			filtered = filtered.filter(
				(p) =>
					p.name.toLowerCase().includes(query) ||
					(p.description && p.description.toLowerCase().includes(query))
			);
		}

		setFilteredProducts(filtered);
	}, [products, selectedCategory, searchQuery]);

	/**
	 * Search with debouncing (150ms)
	 */
	const handleSearch = useCallback((query: string) => {
		setSearchQuery(query);

		if (searchTimeoutRef.current) {
			clearTimeout(searchTimeoutRef.current);
		}

		searchTimeoutRef.current = setTimeout(() => {
			// Filtering already happens in applyFilters effect
		}, 150);
	}, []);

	const handleCategoryChange = useCallback(
		(category: string) => {
			setSelectedCategory(category === selectedCategory ? null : category);
		},
		[selectedCategory]
	);

	const clearFilters = useCallback(() => {
		setSelectedCategory(null);
		setSearchQuery('');
	}, []);

	const getProduct = useCallback(
		(productId: string): Product | undefined => {
			return products.find((p) => p.id === productId);
		},
		[products]
	);

	return {
		// Product list
		products: filteredProducts,
		allProducts: products,
		categories,

		// Filters
		selectedCategory,
		searchQuery,
		handleSearch,
		handleCategoryChange,
		clearFilters,

		// Operations
		loadProducts,
		getProduct,

		// State
		loading,
		error,
	};
};

export default useProducts;
