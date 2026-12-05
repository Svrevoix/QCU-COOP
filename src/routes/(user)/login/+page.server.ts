import { fail, redirect } from '@sveltejs/kit';
import {
	isCourseForDepartment,
	isDepartment,
	maxYearLevelForCourse
} from '$lib/academic-programs';
import { setSupabaseSession, signInWithSupabase } from '$lib/server/auth';
import { registerApplicant } from '$lib/server/registration';
import type { Actions } from './$types';

export const actions: Actions = {
	default: async ({ request, cookies, url }) => {
		const data = await request.formData();
		const mode = String(data.get('mode') ?? 'login');
		const password = String(data.get('password') ?? '');

		if (mode === 'signup') {
			const role = String(data.get('role') ?? '');
			const schoolId = String(data.get('schoolId') ?? '').trim();
			const employeeNo = String(data.get('employeeNo') ?? '').trim();
			const firstName = String(data.get('firstName') ?? '').trim();
			const lastName = String(data.get('lastName') ?? '').trim();
			const email = String(data.get('email') ?? '').trim().toLowerCase();
			const department = String(data.get('department') ?? '').trim();
			const course = String(data.get('course') ?? '').trim();
			const yearLevelRaw = String(data.get('yearLevel') ?? '').trim();
			const yearLevel = yearLevelRaw ? Number(yearLevelRaw) : undefined;

			if (role !== 'student' && role !== 'teacher') {
				return fail(400, { mode: 'signup' as const, message: 'Choose Student or Teacher as the account type.' });
			}
			if (!firstName || !lastName || !email || !password) {
				return fail(400, { mode: 'signup' as const, message: 'Complete all required profile fields.' });
			}
			if (!isDepartment(department)) {
				return fail(400, { mode: 'signup' as const, message: 'Choose a valid college.' });
			}
			const idNumber = role === 'student' ? schoolId : employeeNo;
			if (!/^\d{2}-\d{4}$/.test(idNumber)) {
				return fail(400, { mode: 'signup' as const, message: 'Enter an ID number with 2 digits, a dash, then 4 digits (for example, 23-2111).' });
			}
			const idRole = idNumber.startsWith('23')
				? 'student'
				: idNumber.startsWith('10')
					? 'teacher'
					: null;
			if (idRole !== role) {
				return fail(400, {
					mode: 'signup' as const,
					message: 'Student IDs must start with 23 and teacher IDs must start with 10.'
				});
			}
			if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
				return fail(400, { mode: 'signup' as const, message: 'Enter a valid email address.' });
			}
			if (password.length < 8) {
				return fail(400, { mode: 'signup' as const, message: 'Password must be at least 8 characters.' });
			}
			if (
				role === 'student' &&
				(!schoolId ||
					!course ||
					!yearLevel ||
					!Number.isInteger(yearLevel) ||
					yearLevel < 1 ||
					yearLevel > maxYearLevelForCourse(course))
			) {
				return fail(400, {
					mode: 'signup' as const,
					message:
						course === 'Entrepreneurship'
							? 'Entrepreneurship students may select year levels 1 through 3.'
							: 'Choose a valid year level from 1 through 4.'
				});
			}
			if (role === 'student' && !isCourseForDepartment(department, course)) {
				return fail(400, { mode: 'signup' as const, message: 'Choose a course offered by your selected college.' });
			}
			if (role === 'teacher' && !employeeNo) {
				return fail(400, { mode: 'signup' as const, message: 'Enter your employee number.' });
			}

			let result: Awaited<ReturnType<typeof registerApplicant>>;
			try {
				result = await registerApplicant({
					role,
					schoolId,
					employeeNo,
					firstName,
					lastName,
					email,
					password,
					department,
					course,
					yearLevel
				});
			} catch (cause) {
				return fail(502, {
					mode: 'signup' as const,
					message:
						cause instanceof Error
							? cause.message
							: 'Unable to submit your registration. Please try again.'
				});
			}
			if ('error' in result) return fail(400, { mode: 'signup' as const, message: result.error });
			return {
				mode: 'login' as const,
				success: 'Registration submitted. An administrator must approve your account before you can log in.'
			};
		}

		if (mode !== 'login') {
			return fail(400, { mode: 'login' as const, message: 'Invalid login request.' });
		}

		const id = String(data.get('loginId') ?? data.get('studentId') ?? '').trim();
		if (!/^\d{2}-\d{4}$/.test(id)) {
			return fail(400, { mode: 'login' as const, message: 'Enter an ID number with 2 digits, a dash, then 4 digits (for example, 23-2111).' });
		}
		const result = await signInWithSupabase(id, password);
		if ('error' in result) return fail(400, { mode: 'login' as const, message: result.error });

		setSupabaseSession(cookies, result.session);
		throw redirect(
			303,
			result.user.role === 'admin'
				? '/staff/admin'
				: result.user.role === 'cashier'
					? '/staff/pos/register'
					: url.searchParams.get('redirect') === '/shop'
						? '/shop'
						: result.user.role === 'student'
							? '/student'
							: '/professor'
		);
	}
};
