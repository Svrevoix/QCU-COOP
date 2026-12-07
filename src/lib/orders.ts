import { browser } from '$app/environment';

export type OrderStatus =
	'Pending confirmation' | 'Delivered' | 'Claimed' | 'Ready for pickup' | 'Cancelled';

export type PurchaseHistoryItem = {
	productId: string;
	sku: string;
	quantity: number;
	unitPrice: number;
	name: string;
	variant: string;
	image?: string;
	category: string;
};

export type LocalPurchaseOrder = {
	id: string;
	dbId: string;
	qrReference: string;
	date: string;
	status: OrderStatus;
	total: number;
	items: PurchaseHistoryItem[];
	stockReserved?: boolean;
};

const PURCHASES_STORAGE_KEY = 'qcu-coop-local-purchases';

export function getLocalPurchaseOrders(profileId: string | undefined) {
	if (!browser || !profileId) return [];
	try {
		const saved = localStorage.getItem(`${PURCHASES_STORAGE_KEY}:${profileId}`);
		const parsed: unknown = saved ? JSON.parse(saved) : [];
		return Array.isArray(parsed) ? (parsed as LocalPurchaseOrder[]) : [];
	} catch (cause) {
		console.error('Unable to read locally cached purchase history.', cause);
		return [];
	}
}

export function saveLocalPurchaseOrder(profileId: string, order: LocalPurchaseOrder) {
	if (!browser) return;
	const orders = getLocalPurchaseOrders(profileId);
	const nextOrders = [order, ...orders.filter((saved) => saved.dbId !== order.dbId)].slice(0, 200);
	try {
		localStorage.setItem(`${PURCHASES_STORAGE_KEY}:${profileId}`, JSON.stringify(nextOrders));
	} catch (cause) {
		console.error('Unable to persist locally cached purchase history.', cause);
	}
}
