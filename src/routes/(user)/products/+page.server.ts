import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { loadCustomerCatalog } from '$lib/server/customer-catalog';

const categoryAliases: Record<string, string> = {
	stationeries: 'supplies',
	lanyards: 'merchandise',
	books: 'textbooks'
};
const categories = new Set([
	'supplies',
	'uniforms',
	'merchandise',
	'food',
	'care',
	'bags',
	'textbooks',
	'operations'
]);

export const load: PageServerLoad = ({ url }) => {
	if (url.searchParams.get('preview') !== '1') {
		const requestedCategory = url.searchParams.get('category') ?? '';
		const category = categoryAliases[requestedCategory] ?? requestedCategory;
		throw redirect(
			303,
			categories.has(category) ? `/shop?category=${encodeURIComponent(category)}` : '/shop'
		);
	}

	return { catalog: loadCustomerCatalog() };
};
