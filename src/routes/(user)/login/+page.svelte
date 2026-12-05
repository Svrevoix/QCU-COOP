<script lang="ts">
	import { page } from '$app/state';
	import LoginForm from '$lib/components/LoginForm.svelte';
	let { form } = $props();
</script>

<svelte:head>
	<title>Login | QCU Coop Store</title>
</svelte:head>

<main class="login-page">
	<LoginForm
		mode="user"
		initialMode={form?.mode ?? (page.url.searchParams.get('mode') === 'signup' ? 'signup' : 'login')}
		errorMessage={form?.message ?? ''}
		successMessage={form?.success ?? ''}
	/>
</main>

<style>
	.login-page { display: flex; width: 100%; height: 100vh; min-height: 100dvh; align-items: center; justify-content: center; overflow: hidden; padding: 0; background: linear-gradient(to bottom right, #eaf2fc, #e2eefa, #d8e7f8); }
	:global(html[data-theme='dark'] .login-page) { background: linear-gradient(to bottom right, #0b1120, #0f172a, #111c33); }
</style>
