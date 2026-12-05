import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals }) => {
	if (!locals.user) throw redirect(303, '/guest');
	if (locals.user.role === 'student') throw redirect(303, '/student');
	if (locals.user.role === 'teacher') throw redirect(303, '/professor');
	if (locals.user.role === 'admin') throw redirect(303, '/staff/admin');
	throw redirect(303, '/staff/pos');
};
