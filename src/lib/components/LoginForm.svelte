<script lang="ts">
	import { cubicOut } from 'svelte/easing';
	import { fade, fly } from 'svelte/transition';
	import AppearanceSelector from '$lib/components/AppearanceSelector.svelte';
	import {
		departmentCourses,
		maxYearLevelForCourse,
		type Department
	} from '$lib/academic-programs';

	let {
		mode,
		errorMessage = '',
		successMessage = '',
		initialMode = 'login'
	}: {
		mode: 'user' | 'staff';
		errorMessage?: string;
		successMessage?: string;
		initialMode?: 'login' | 'signup';
	} = $props();
	function getInitialMode(): 'login' | 'signup' {
		return mode === 'user' && initialMode === 'signup' ? 'signup' : 'login';
	}
	let activeMode = $state<'login' | 'signup'>(getInitialMode());
	$effect(() => {
		activeMode = getInitialMode();
	});
	let isSignUp = $derived(activeMode === 'signup');
	let showPassword = $state(false);
	let loginId = $state('');
	let signupId = $state('');
	let signupRole = $state<'student' | 'teacher'>('student');
	let signupDepartment = $state<Department | ''>('');
	let signupCourse = $state('');
	let signupYearLevel = $state('');
	let signupCourses = $derived(signupDepartment ? departmentCourses[signupDepartment] : []);
	let signupMaxYearLevel = $derived(maxYearLevelForCourse(signupCourse));

	function handleIdInput(event: Event, field: 'login' | 'signup') {
		const input = event.currentTarget as HTMLInputElement;
		const value = input.value;
		const digits = value.replace(/\D/g, '').slice(0, 6);
		const formatted = digits.length > 2 ? `${digits.slice(0, 2)}-${digits.slice(2)}` : digits;
		const caret = input.selectionStart ?? value.length;
		const digitsBeforeCaret = Math.min(
			value.slice(0, caret).replace(/\D/g, '').length,
			digits.length
		);
		const formattedCaret = digitsBeforeCaret + (digitsBeforeCaret > 2 ? 1 : 0);

		input.value = formatted;
		input.setSelectionRange(formattedCaret, formattedCaret);
		if (field === 'login') loginId = formatted;
		else {
			signupId = formatted;
			if (digits.startsWith('23')) signupRole = 'student';
			else if (digits.startsWith('10')) signupRole = 'teacher';
		}
	}

	function handleLoginIdInput(event: Event) {
		handleIdInput(event, 'login');
	}

	function handleSignupIdInput(event: Event) {
		handleIdInput(event, 'signup');
	}

	function handleSignupRoleChange() {
		signupId = '';
		signupDepartment = '';
		signupCourse = '';
		signupYearLevel = '';
	}
</script>

<div class="auth-overlay">
	<div class="appearance-control"><AppearanceSelector /></div>
	<div
		class="auth-modal w-full max-w-5xl"
		role="dialog"
		aria-modal="true"
		aria-label={activeMode === 'login' ? 'Log in' : 'Sign up'}
	>
		<div class="panels-track" class:signup={isSignUp}>
			{#snippet passwordField()}
				<label class="field">
					<span class="field-label">Password</span>
					<div class="password-field">
						<input
							class="h-9 text-sm"
							name="password"
							type={showPassword ? 'text' : 'password'}
							placeholder="Password"
							autocomplete={activeMode === 'signup' ? 'new-password' : 'current-password'}
							minlength={activeMode === 'signup' ? 8 : undefined}
							required
						/>
						<button
							type="button"
							class="reveal-toggle"
							onclick={() => (showPassword = !showPassword)}
							aria-label={showPassword ? 'Hide password' : 'Show password'}
						>
							{showPassword ? 'Hide' : 'Show'}
						</button>
					</div>
				</label>
			{/snippet}
			<div
				class="image-panel transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
				aria-hidden="true"
			>
				{#key isSignUp}
					<img
						class="branding-photo h-full w-full object-cover"
						src="/images/logo/coop-cover-signup-login-sided.jpg"
						alt=""
						in:fade={{ duration: 400, delay: 120 }}
						out:fade={{ duration: 220 }}
					/>
				{/key}
			</div>

			<div
				class="form-panel flex h-full w-full flex-col items-center justify-center px-8 sm:px-12 [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-slate-300/60 dark:[&::-webkit-scrollbar-thumb]:bg-slate-700"
			>
				<div class="auth-form">
					{#if !isSignUp}
						<form
							method="POST"
							class="auth-view login-view"
							in:fly={{ x: isSignUp ? -28 : 28, duration: 380, delay: 120, easing: cubicOut }}
							out:fade={{ duration: 140 }}
						>
							<input type="hidden" name="mode" value="login" />
							<div class="form-header">
								<img
									class="auth-logo auth-logo-light"
									src="/images/logo/qcu_cooplogo-light-mode_bg.png"
									alt="QCU Consumers Cooperative"
								/>
								<img
									class="auth-logo auth-logo-dark"
									src="/images/logo/qcu_cooplogo-dark-mode_bg.jpeg"
									alt="QCU Consumers Cooperative"
								/>
								<h1>Welcome back</h1>
								<p class="form-subtitle">Sign in with your QCU account</p>
							</div>
							<div class="login-fields">
								<label class="field"
									><span class="field-label">ID Number</span><input
										class="h-9 text-sm"
										name="loginId"
										type="text"
										placeholder="e.g. 23-2111"
										value={loginId}
										oninput={handleLoginIdInput}
										autocomplete="username"
										required
									/></label
								>
								{@render passwordField()}
							</div>
							{#if successMessage}<p class="auth-success" role="status">{successMessage}</p>{/if}
							{#if errorMessage}<p class="auth-error" role="alert">{errorMessage}</p>{/if}
							<div
								class="action-panel grid w-full grid-cols-2 gap-3"
								class:staff={mode === 'staff'}
							>
								{#if mode === 'user'}
									<button
										type="button"
										class="pill-button auth-secondary"
										onclick={() => (activeMode = 'signup')}>Sign Up</button
									>
								{/if}
								<button type="submit" class="pill-button auth-submit">Login</button>
							</div>
							<a href="/guest" class="back-to-store">Back to Guest Store →</a>
							{#if mode === 'user'}
								<p class="forgot-note">Forgot your password? Ask at the Coop Office.</p>
							{/if}
						</form>
					{:else}
						<form
							method="POST"
							class="auth-view signup-view"
							in:fly={{ x: isSignUp ? -28 : 28, duration: 380, delay: 120, easing: cubicOut }}
							out:fade={{ duration: 140 }}
						>
							<input type="hidden" name="mode" value="signup" />
							<div class="form-header">
								<img
									class="auth-logo auth-logo-light"
									src="/images/logo/qcu_cooplogo-light-mode_bg.png"
									alt="QCU Consumers Cooperative"
								/>
								<img
									class="auth-logo auth-logo-dark"
									src="/images/logo/qcu_cooplogo-dark-mode_bg.jpeg"
									alt="QCU Consumers Cooperative"
								/>
								<h1>Create your account</h1>
								<p class="form-subtitle">Register with your email address</p>
							</div>
							<div class="signup-fields">
								<div class="signup-grid-row signup-role-row">
									<label class="field">
										<span class="field-label">Account type</span>
										<select
											class="h-9 w-full min-w-0 truncate pr-8 text-sm"
											name="role"
											bind:value={signupRole}
											onchange={handleSignupRoleChange}
										>
											<option value="student">Student</option>
											<option value="teacher">Teacher / Employee</option>
										</select>
									</label>
									<label class="field">
										<span class="field-label">
											{signupRole === 'student' ? 'ID Number' : 'Employee No.'}
										</span>
										<input
											class="h-9 text-sm"
											name={signupRole === 'student' ? 'schoolId' : 'employeeNo'}
											type="text"
											inputmode="numeric"
											placeholder={signupRole === 'student' ? '23-2111' : '10-1234'}
											value={signupId}
											oninput={handleSignupIdInput}
											required
										/>
									</label>
								</div>
								<div class="signup-grid-row grid grid-cols-1 gap-3.5 sm:grid-cols-2">
									<label class="field">
										<span class="field-label">First name</span>
										<input
											class="h-9 text-sm"
											name="firstName"
											autocomplete="given-name"
											required
										/>
									</label>
									<label class="field">
										<span class="field-label">Last name</span>
										<input
											class="h-9 text-sm"
											name="lastName"
											autocomplete="family-name"
											required
										/>
									</label>
								</div>
								<label class="field">
									<span class="field-label">Email address</span>
									<input
										class="h-9 text-sm"
										name="email"
										type="email"
										autocomplete="email"
										placeholder="name@qcu.edu.ph"
										required
									/>
								</label>
								{#if signupRole === 'student'}
									<div class="signup-grid-row signup-academic-row">
										<label class="field">
											<span class="field-label">Department</span>
											<select
												class="h-9 w-full min-w-0 truncate pr-8 text-sm"
												name="department"
												bind:value={signupDepartment}
												onchange={() => {
													signupCourse = '';
													signupYearLevel = '';
												}}
												required
											>
												<option value="" disabled>Select college</option>
												{#each Object.keys(departmentCourses) as department}
													<option value={department}>{department}</option>
												{/each}
											</select>
										</label>
										<label class="field">
											<span class="field-label">Course / Program</span>
											<select
												class="h-9 w-full min-w-0 truncate pr-8 text-sm"
												name="course"
												bind:value={signupCourse}
												onchange={() => (signupYearLevel = '')}
												required
												disabled={!signupDepartment}
											>
												<option value="" disabled>Select college first</option>
												{#each signupCourses as course}
													<option value={course}>{course}</option>
												{/each}
											</select>
										</label>
										<label class="field">
											<span class="field-label">Year level</span>
											<select
												class="h-9 w-full min-w-0 truncate pr-8 text-sm"
												name="yearLevel"
												bind:value={signupYearLevel}
												required
												disabled={!signupCourse}
											>
												<option value="" disabled>Year</option>
												{#each Array.from(
													{ length: signupMaxYearLevel },
													(_, index) => index + 1
												) as year}
													<option value={year}>
														{year}{year === 1
															? 'st'
															: year === 2
																? 'nd'
																: year === 3
																	? 'rd'
																	: 'th'} year
													</option>
												{/each}
											</select>
										</label>
									</div>
								{:else}
									<div class="signup-grid-row signup-employee-row">
										<label class="field">
											<span class="field-label">Department</span>
											<select
												class="h-9 w-full min-w-0 truncate pr-8 text-sm"
												name="department"
												bind:value={signupDepartment}
												onchange={() => {
													signupCourse = '';
													signupYearLevel = '';
												}}
												required
											>
												<option value="" disabled>Select department</option>
												{#each Object.keys(departmentCourses) as department}
													<option value={department}>{department}</option>
												{/each}
											</select>
										</label>
									</div>
								{/if}
								{@render passwordField()}
							</div>
							{#if successMessage}<p class="auth-success" role="status">{successMessage}</p>{/if}
							{#if errorMessage}<p class="auth-error" role="alert">{errorMessage}</p>{/if}
							<div class="action-panel grid w-full grid-cols-2 gap-3">
								<button type="submit" class="pill-button auth-submit">Sign Up</button>
								<button
									type="button"
									class="pill-button auth-secondary"
									onclick={() => (activeMode = 'login')}>Login</button
								>
							</div>
							<a href="/guest" class="back-to-store">Back to Guest Store →</a>
							<p class="forgot-note">Forgot your password? Ask at the Coop Office.</p>
						</form>
					{/if}
				</div>
			</div>
		</div>
	</div>
</div>

<style>
	.appearance-control {
		position: fixed;
		top: 1rem;
		right: 1rem;
		z-index: 101;
	}

	.auth-overlay {
		position: fixed;
		inset: 0;
		z-index: 100;
		display: grid;
		box-sizing: border-box;
		width: 100%;
		height: 100vh;
		height: 100dvh;
		min-height: 100vh;
		place-items: center;
		overflow: hidden;
		background: #07152d;
		padding: 1rem;
	}
	.auth-modal {
		--form-bg: #f6f8fc;
		--form-text: #0c1937;
		--form-muted: #52617b;
		--field-bg: #fff;
		--field-border: #d7dfeb;
		--auth-accent: #1d4e89;
		--auth-accent-ink: #fff;
		font-family: 'Plus Jakarta Sans', sans-serif;
		position: relative;
		width: 100%;
		max-width: 70rem;
		height: calc(100vh - 2rem);
		height: calc(100dvh - 2rem);
		min-height: 0;
		margin: 0;
		overflow: hidden;
		border: 1px solid rgba(255, 255, 255, 0.18);
		border-radius: 1.5rem;
		background: var(--form-bg);
		box-shadow: 0 32px 90px rgba(2, 8, 24, 0.5);
	}
	.panels-track {
		position: relative;
		width: 100%;
		height: 100%;
		min-height: 0;
	}
	.image-panel {
		position: absolute;
		inset: 0 auto 0 0;
		display: none;
		width: 50%;
		height: 100%;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 0.85rem;
		overflow: hidden;
		background: linear-gradient(160deg, #162e5c, #09132e);
		color: #eaf1ff;
		transform: translateX(0);
	}
	.image-panel::after {
		position: absolute;
		inset: 0;
		z-index: 1;
		background:
			linear-gradient(to top, rgba(7, 14, 33, 0.6), transparent 58%, rgba(10, 20, 45, 0.18)),
			linear-gradient(to left, var(--form-bg), transparent 30%);
		content: '';
	}
	.panels-track.signup .image-panel::after {
		background:
			linear-gradient(to top, rgba(7, 14, 33, 0.6), transparent 58%, rgba(10, 20, 45, 0.18)),
			linear-gradient(to right, var(--form-bg), transparent 30%);
	}
	.panels-track.signup .image-panel {
		transform: translateX(100%);
	}
	.branding-photo {
		position: absolute;
		inset: 0;
		z-index: 0;
		width: 100%;
		height: 100%;
		object-fit: cover;
		animation: cover-photo-settle 700ms cubic-bezier(0.22, 1, 0.36, 1) both;
	}
	@keyframes cover-photo-settle {
		from {
			transform: scale(1.035);
		}
		to {
			transform: scale(1);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.branding-photo {
			animation: none;
		}
	}
	.form-panel {
		position: absolute;
		top: 0;
		left: 50%;
		display: flex;
		box-sizing: border-box;
		width: 50%;
		height: 100%;
		min-width: 0;
		min-height: 0;
		flex-direction: column;
		justify-content: center;
		align-items: center;
		overflow-y: auto;
		overscroll-behavior: contain;
		scrollbar-width: none;
		-ms-overflow-style: none;
		background: var(--form-bg);
		color: var(--form-text);
		transition: left 500ms cubic-bezier(0.22, 1, 0.36, 1);
	}
	.form-panel::-webkit-scrollbar {
		display: none;
	}
	.panels-track.signup .form-panel {
		left: 0;
	}
	.form-header {
		width: 100%;
		margin-bottom: 0.75rem;
		text-align: center;
	}
	.auth-logo {
		display: block;
		width: 5.5rem;
		height: 3.5rem;
		object-fit: contain;
		margin: 0 auto 0.35rem;
	}
	.auth-logo-dark {
		display: none;
	}
	:global(html[data-theme='dark']) .auth-logo-light {
		display: none;
	}
	:global(html[data-theme='dark']) .auth-logo-dark {
		display: block;
	}
	.panels-track.signup .form-header {
		margin-bottom: 0.5rem;
	}
	.form-header h1 {
		margin: 0;
		overflow-wrap: break-word;
		font-size: 1.625rem;
		font-weight: 800;
	}
	.form-subtitle {
		margin: 0.35rem 0 0;
		color: var(--form-muted);
		overflow-wrap: break-word;
		font-size: 0.875rem;
		font-weight: 600;
	}
	.auth-form {
		display: grid;
		width: 100%;
		min-height: 0;
		flex: 0 1 auto;
		grid-template-areas: 'auth';
	}
	.auth-view {
		display: flex;
		width: 100%;
		min-width: 0;
		flex-direction: column;
		grid-area: auth;
		align-self: center;
	}
	.login-fields {
		display: flex;
		flex-direction: column;
		gap: 0.625rem;
	}
	.field {
		display: flex;
		min-width: 0;
		flex-direction: column;
		gap: 0.25rem;
		color: var(--form-muted);
		font-size: 0.75rem;
		font-weight: 700;
	}
	.field input {
		box-sizing: border-box;
		width: 100%;
		min-width: 0;
		border: 1px solid var(--field-border);
		border-radius: 0.7rem;
		background: var(--field-bg);
		padding: 0.45rem 0.75rem;
		color: var(--form-text);
		outline: none;
		font-size: 0.875rem;
		font-weight: 600;
		transition: border-color 150ms ease;
	}
	.field input:focus {
		border-color: #2563eb;
	}
	.password-field {
		display: flex;
		min-width: 0;
		align-items: center;
		gap: 0.5rem;
	}
	.password-field input {
		flex: 1;
	}
	.reveal-toggle {
		display: inline-flex;
		min-width: 3.75rem;
		height: 2.25rem;
		flex-shrink: 0;
		align-items: center;
		justify-content: center;
		border: 1px solid var(--field-border);
		border-radius: 9999px;
		background: transparent;
		color: var(--form-muted);
		padding: 0 0.75rem;
		font-size: 0.75rem;
		font-weight: 700;
		cursor: pointer;
	}
	.reveal-toggle:hover {
		border-color: var(--auth-accent);
	}
	.action-panel {
		display: grid;
		grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
		gap: 0.625rem;
		margin-top: 0.625rem;
	}
	.action-panel.staff {
		grid-template-columns: 1fr;
	}
	.pill-button {
		display: flex;
		box-sizing: border-box;
		min-width: 0;
		height: 2.5rem;
		align-items: center;
		justify-content: center;
		border-radius: 0.75rem;
		padding: 0 1rem;
		font-size: 0.875rem;
		font-weight: 800;
		cursor: pointer;
		transition:
			transform 160ms ease,
			box-shadow 160ms ease,
			background 160ms ease;
	}
	.pill-button:hover {
		transform: translateY(-2px);
	}
	.auth-submit {
		border: 1px solid transparent;
		background: var(--auth-accent);
		color: var(--auth-accent-ink);
		box-shadow: 0 8px 18px rgba(23, 58, 105, 0.2);
	}
	.auth-submit:hover {
		filter: brightness(1.08);
		box-shadow: 0 12px 24px rgba(23, 58, 105, 0.3);
	}
	.auth-secondary {
		border: 1px solid rgba(24, 49, 91, 0.16);
		background: #eaf0f8;
		color: #18315b;
	}
	.auth-secondary:hover {
		border-color: #b99229;
		background: #fff5d6;
	}
	.auth-error {
		margin: -0.25rem 0 0;
		color: #dc2626;
		font-size: 0.72rem;
		font-weight: 700;
	}
	.auth-success {
		margin: -0.25rem 0 0;
		color: #15803d;
		font-size: 0.72rem;
		font-weight: 700;
		line-height: 1.5;
	}
	.field select {
		box-sizing: border-box;
		width: 100%;
		min-width: 0;
		height: 2.25rem;
		border: 1px solid var(--field-border);
		border-radius: 0.7rem;
		background: var(--field-bg);
		padding: 0.45rem 1.5rem 0.45rem 0.75rem;
		color: var(--form-text);
		font: inherit;
		font-size: 0.8125rem;
	}
	.signup-fields {
		display: flex;
		flex-direction: column;
		gap: 0.55rem;
	}
	.signup-grid-row {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 0.75rem;
	}
	.signup-academic-row {
		grid-template-columns: 1.2fr 1.2fr 0.8fr;
	}
	.signup-employee-row {
		grid-template-columns: minmax(0, 1fr);
	}
	.back-to-store {
		display: inline-flex;
		min-height: 2.25rem;
		align-self: center;
		align-items: center;
		justify-content: center;
		margin-top: 0.1rem;
		border: 1px solid transparent;
		border-radius: 999px;
		padding: 0 0.75rem;
		color: var(--form-muted);
		font-size: 0.75rem;
		font-weight: 750;
		text-decoration: none;
		transition: border-color 150ms ease, color 150ms ease, background 150ms ease;
	}
	.back-to-store:hover {
		border-color: var(--field-border);
		background: var(--field-bg);
		color: var(--form-text);
	}
	.forgot-note {
		margin: 0;
		color: var(--form-muted);
		font-size: 0.7rem;
		line-height: 1.5;
		text-align: center;
	}
	:global(html[data-appearance='qcu-navy-gold'] .auth-modal) {
		--form-bg: #f6f8fc;
		--form-text: #0c1937;
		--form-muted: #52617b;
		--field-bg: #fff;
		--field-border: #d7dfeb;
		--auth-accent: linear-gradient(110deg, #eab934, #ffe27d, #efb331);
		--auth-accent-ink: #17203f;
	}
	:global(html[data-appearance='midnight-royal'] .auth-modal) {
		--form-bg: #121d35;
		--form-text: #f1f5f9;
		--form-muted: #aab8d2;
		--field-bg: #0e172b;
		--field-border: #3d506d;
		--auth-accent: linear-gradient(110deg, #5149c8, #47b8eb);
		--auth-accent-ink: #080c24;
	}
	:global(html[data-appearance='campus-sky-mist'] .auth-modal) {
		--form-bg: #f1f8ff;
		--form-text: #102a4b;
		--form-muted: #526b87;
		--field-bg: #fff;
		--field-border: #c5d8ed;
		--auth-accent: linear-gradient(110deg, #173f74, #3283bb);
		--auth-accent-ink: #fff;
	}
	:global(html[data-appearance='midnight-royal'] .auth-secondary) {
		border-color: rgba(255, 255, 255, 0.15);
		background: #1d2b45;
		color: #e2e8f0;
	}
	:global(html[data-appearance='midnight-royal'] .auth-secondary:hover) {
		border-color: #8bdcff;
		background: #273858;
	}
	:global(html[data-appearance='qcu-navy-gold'] .auth-secondary:hover) {
		border-color: #d4a72d;
		background: #fff5d6;
	}
	:global(html[data-appearance='campus-sky-mist'] .auth-secondary:hover) {
		border-color: #3283bb;
		background: #e2f1ff;
	}
	@media (min-width: 761px) {
		.image-panel {
			display: flex;
		}
	}
	@media (max-width: 760px) {
		.image-panel {
			display: none;
		}
		.form-panel {
			position: relative;
			left: 0;
			width: 100%;
			overflow-y: auto;
		}
		.panels-track.signup .image-panel {
			transform: translateX(0);
		}
		.signup-academic-row {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
		.signup-academic-row .field:last-child {
			grid-column: 1 / -1;
		}
	}
	@media (max-width: 540px) {
		.auth-modal {
			border-radius: 1rem;
		}
		.form-panel {
			padding-right: 1.25rem;
			padding-left: 1.25rem;
		}
		.signup-grid-row,
		.signup-academic-row {
			grid-template-columns: minmax(0, 1fr);
		}
		.signup-academic-row .field:last-child {
			grid-column: auto;
		}
	}
	@media (max-height: 640px) {
		.form-panel {
			overflow-y: auto;
			justify-content: flex-start;
			padding-top: 1.25rem;
			padding-bottom: 1.25rem;
		}
	}
	@media (max-height: 540px) {
		.auth-modal {
			border-radius: 1rem;
		}
		.form-panel {
			padding-top: 1rem;
			padding-bottom: 1rem;
		}
		.form-header {
			margin-bottom: 0.5rem;
		}
	}
</style>
