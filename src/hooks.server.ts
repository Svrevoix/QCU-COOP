import { error, redirect, type Handle } from '@sveltejs/kit';
import { readSession, type AuthenticatedUser } from '$lib/server/auth';

const customerAccountRoutes = ['/products', '/cart', '/orders', '/history', '/account'];
const roleHome = (role: AuthenticatedUser['role']) =>
	role === 'student'
		? '/student'
		: role === 'teacher'
			? '/professor'
			: role === 'admin'
				? '/staff/admin'
				: '/staff/pos';

export const handle: Handle = async ({ event, resolve }) => {
	event.locals.user = await readSession(event.cookies);
	const pathname = event.url.pathname.replace(/\/+$/, '') || '/';
	const user = event.locals.user;

	if (pathname === '/guest' && user) throw redirect(303, roleHome(user.role));
	if (pathname === '/login' && user) throw redirect(303, roleHome(user.role));

	if (pathname === '/student' || pathname === '/professor') {
		if (!user) throw redirect(303, '/login');
		if (user.role !== (pathname === '/student' ? 'student' : 'teacher')) {
			throw redirect(303, roleHome(user.role));
		}
	}

	if (pathname === '/account' || pathname === '/cart' || pathname === '/orders') {
		if (!user) throw redirect(303, '/login');
		if (user.role !== 'student' && user.role !== 'teacher') {
			throw redirect(303, roleHome(user.role));
		}
	}

	if (pathname === '/staff/login') {
		if (!user) throw redirect(303, '/login');
		if (user.role === 'student' || user.role === 'teacher') throw redirect(303, roleHome(user.role));
		throw redirect(303, roleHome(user.role));
	}

	if (pathname.startsWith('/staff')) {
		if (!user) throw redirect(303, `/login?next=${encodeURIComponent(pathname)}`);
		if (user.role === 'student' || user.role === 'teacher') throw error(403, 'Customer accounts cannot access staff tools.');
		if (user.role === 'cashier' && pathname !== '/staff/pos' && !pathname.startsWith('/staff/pos/')) {
			throw redirect(303, '/staff/pos');
		}
		if (user.role === 'admin' && (pathname === '/staff/pos' || pathname.startsWith('/staff/pos/'))) {
			throw redirect(303, '/staff/admin');
		}
	}

	const requiresCustomerAccount = customerAccountRoutes.some(
		(route) => pathname === route || pathname.startsWith(`${route}/`)
	);
	if (requiresCustomerAccount && !user) {
		throw redirect(303, `/login?next=${encodeURIComponent(`${pathname}${event.url.search}`)}`);
	}

	return resolve(event);
};
