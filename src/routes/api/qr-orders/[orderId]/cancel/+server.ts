import { error, json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { inventoryRequest } from '$lib/server/inventory';

export const POST: RequestHandler = async ({ params, locals }) => {
	if (!locals.user || !['student', 'teacher'].includes(locals.user.role)) {
		throw error(403, 'Sign in with a customer account to cancel an order.');
	}

	if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(params.orderId)) {
		throw error(400, 'The order reference is invalid.');
	}

	const query = new URLSearchParams({
		select: 'id',
		id: `eq.${params.orderId}`,
		customer_id: `eq.${locals.user.profileId}`,
		status: 'in.(pending,ready,ready_for_pickup)'
	});
	const response = await inventoryRequest(`qr_orders?${query}`, {
		method: 'PATCH',
		headers: { 'Content-Type': 'application/json', Prefer: 'return=representation' },
		body: JSON.stringify({ status: 'cancelled' })
	});

	if (!response.ok) {
		const detail = await response.text();
		console.error('Unable to cancel customer pickup order.', detail);
		throw error(502, 'The order could not be cancelled. Please try again.');
	}

	const updated = (await response.json()) as Array<{ id: string }>;
	if (!updated.length) throw error(409, 'Only your active pickup orders can be cancelled.');

	return json({ success: true });
};
