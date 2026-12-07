import { browser } from '$app/environment';
import { derived, get, writable } from 'svelte/store';

export type CartItem = {
	productId: string;
	name: string;
	image?: string;
	variant: string;
	sku: string;
	unitPrice: number;
	quantity: number;
	category: string;
	stock?: number;
};

type CartProduct = Omit<CartItem, 'quantity'> & { quantity?: number };

const STORAGE_KEY = 'qcu-coop-cart';
const STOCK_STORAGE_KEY = 'qcu-coop-product-stock';
let activeProfileId: string | null = null;

function readProductStocks(): Record<string, number> {
	if (!browser) return {};

	try {
		const savedStocks = localStorage.getItem(STOCK_STORAGE_KEY);
		const parsed: unknown = savedStocks ? JSON.parse(savedStocks) : {};
		if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
		return Object.fromEntries(
			Object.entries(parsed).filter(
				([, value]) => typeof value === 'number' && Number.isFinite(value) && value >= 0
			)
		);
	} catch (cause) {
		console.error('Unable to read locally cached product stock.', cause);
		return {};
	}
}

function readCart(profileId: string): CartItem[] {
	if (!browser) return [];

	try {
		const savedCart = localStorage.getItem(`${STORAGE_KEY}:${profileId}`);
		return savedCart ? JSON.parse(savedCart) : [];
	} catch {
		return [];
	}
}

export const cartItems = writable<CartItem[]>([]);
export const productStocks = writable<Record<string, number>>(readProductStocks());

productStocks.subscribe((stocks) => {
	if (!browser) return;
	try {
		localStorage.setItem(STOCK_STORAGE_KEY, JSON.stringify(stocks));
	} catch (cause) {
		console.error('Unable to persist locally cached product stock.', cause);
	}
});

cartItems.subscribe((items) => {
	if (browser && activeProfileId) {
		localStorage.setItem(`${STORAGE_KEY}:${activeProfileId}`, JSON.stringify(items));
	}
});

export const cartItemCount = derived(cartItems, (items) => items.length);
export const cartPieceCount = derived(cartItems, (items) => items.reduce((sum, item) => sum + item.quantity, 0));
export const cartTotal = derived(cartItems, (items) => items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0));

export function setCartAccount(profileId: string | null) {
	if (!browser || activeProfileId === profileId) return;
	activeProfileId = profileId;
	cartItems.set(profileId ? readCart(profileId) : []);
}

export function initializeProductStocks(products: Array<{ id: string; stock?: number }>) {
	productStocks.update((stocks) => {
		let changed = false;
		const next = { ...stocks };
		for (const product of products) {
			if (product.stock !== undefined && Number.isFinite(product.stock)) {
				const authoritativeStock = Math.max(0, product.stock);
				if (next[product.id] === authoritativeStock) continue;
				next[product.id] = authoritativeStock;
				changed = true;
			}
		}
		return changed ? next : stocks;
	});
}

export function getProductStock(productId: string, fallback?: number) {
	return get(productStocks)[productId] ?? fallback;
}

type StockLine = Pick<CartItem, 'productId' | 'quantity' | 'stock' | 'name'>;

export function getStockIssue(items: StockLine[]) {
	const quantities = new Map<string, { quantity: number; stock?: number; name: string }>();
	for (const item of items) {
		const current = quantities.get(item.productId);
		quantities.set(item.productId, {
			quantity: (current?.quantity ?? 0) + item.quantity,
			stock: getProductStock(item.productId, current?.stock ?? item.stock),
			name: current?.name ?? item.name
		});
	}

	for (const { quantity, stock, name } of quantities.values()) {
		if (stock !== undefined && quantity > stock) {
			return `${name}: only ${stock} left in stock. Update the quantity in your cart and try again.`;
		}
	}
	return null;
}

export function consumeProductStock(items: StockLine[]) {
	productStocks.update((stocks) => {
		const next = { ...stocks };
		for (const item of items) {
			const available = next[item.productId] ?? item.stock;
			if (available !== undefined) next[item.productId] = Math.max(0, available - item.quantity);
		}
		return next;
	});
}

export function restoreProductStock(items: StockLine[]) {
	productStocks.update((stocks) => {
		const next = { ...stocks };
		for (const item of items) {
			const available = next[item.productId] ?? item.stock;
			if (available !== undefined) next[item.productId] = available + item.quantity;
		}
		return next;
	});
}

export type AddToCartResult = { added: number; message?: string };

export function addToCart(product: CartProduct): AddToCartResult {
	if (!activeProfileId) throw new Error('Sign in before adding items to your cart.');
	const items = get(cartItems);
	const requested = product.quantity ?? 1;
	const available = getProductStock(product.productId, product.stock);
	const quantityInCart = items
		.filter((item) => item.productId === product.productId)
		.reduce((sum, item) => sum + item.quantity, 0);
	const added =
		available === undefined ? requested : Math.min(requested, Math.max(0, available - quantityInCart));
	if (added === 0) {
		return { added: 0, message: `${product.name}: no additional stock is available.` };
	}
	const existingIndex = items.findIndex(
		(item) => item.productId === product.productId && item.sku === product.sku
	);
	cartItems.update((currentItems) => {
		if (existingIndex === -1) return [...currentItems, { ...product, quantity: added }];

		return currentItems.map((item, index) => index === existingIndex
			? { ...item, quantity: item.quantity + added }
			: item
		);
	});
	return {
		added,
		message:
			added < requested
				? `Only ${added} more ${product.name} could be added because of available stock.`
				: undefined
	};
}

export function updateCartQuantity(productId: string, sku: string, amount: number) {
	cartItems.update((items) =>
		items.map((item) => {
			if (item.productId !== productId || item.sku !== sku) return item;
			const stock = getProductStock(productId, item.stock);
			const productQuantity = items
				.filter((candidate) => candidate.productId === productId)
				.reduce((sum, candidate) => sum + candidate.quantity, 0);
			const nextQuantity = Math.max(1, item.quantity + amount);
			return {
				...item,
				quantity:
					stock === undefined
						? nextQuantity
						: Math.min(nextQuantity, Math.max(1, stock - productQuantity + item.quantity))
			};
		})
	);
}

export function removeFromCart(productId: string, sku: string) {
	cartItems.update((items) => items.filter((item) => item.productId !== productId || item.sku !== sku));
}