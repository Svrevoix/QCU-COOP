<script lang="ts">
	import { onMount, setContext } from 'svelte';
	import { fade, fly } from 'svelte/transition';
	import { goto, onNavigate } from '$app/navigation';
	import './layout.css';
	import AppearanceSelector from '$lib/components/AppearanceSelector.svelte';
	import { cartPieceCount, setCartAccount } from '$lib/cart';
	import { avatarImage } from '$lib/profile';
	import { appearance } from '$lib/stores/theme';
	import favicon from '$lib/assets/favicon.svg';
	import { page } from '$app/state';

	let { children } = $props();
	// Fallback identity shown on the avatar badge before any session is authenticated.
	const placeholderStudentId = '23-1111';
	let cashierSidebarState = $state({ collapsed: true });
	setContext('cashierSidebar', cashierSidebarState);
	let displayedId = $derived(page.data.user?.id ?? placeholderStudentId);
	let isAuthenticated = $derived(!!page.data.user);
	let isAdmin = $derived(page.data.user?.role === 'admin');
	let isLandingPage = $derived(
		['/', '/guest', '/student', '/professor'].includes(page.url.pathname)
	);
	let homeHref = $derived(
		page.data.user?.role === 'student'
			? '/student'
			: page.data.user?.role === 'teacher'
				? '/professor'
				: '/guest'
	);
	let isStorefront = $derived(
		isLandingPage ||
			page.url.pathname.startsWith('/shop') ||
			page.url.pathname.startsWith('/products')
	);

	$effect(() => {
		const profileId = page.data.user?.profileId ?? null;
		avatarImage.setAccount(profileId);
		setCartAccount(profileId);
	});

	// Profile dropdown state + a reference to its wrapper so outside clicks can close it.
	let showProfileMenu = $state(false);
	let profileMenuContainer = $state<HTMLDivElement>();

	let showLogoutConfirmation = $state(false);

	let activeNav = $derived(
		isLandingPage
			? 'home'
			: page.url.pathname.startsWith('/shop') || page.url.pathname.startsWith('/products')
				? 'aisle'
				: ''
	);

	function toggleProfileMenu() {
		showProfileMenu = !showProfileMenu;
	}

	function closeProfileMenu() {
		showProfileMenu = false;
	}

	function handleLogout() {
		closeProfileMenu();
		showLogoutConfirmation = true;
	}

	setContext('requestLogoutConfirmation', handleLogout);

	function closeLogoutConfirmation() {
		showLogoutConfirmation = false;
	}

	async function confirmLogout() {
		showLogoutConfirmation = false;
		await fetch('/logout', { method: 'POST' });
		await goto('/login', { invalidateAll: true });
	}

	function handleWindowClick(event: MouseEvent) {
		const target = event.target as Node;
		if (showProfileMenu && profileMenuContainer && !profileMenuContainer.contains(target)) {
			showProfileMenu = false;
		}
	}

	onNavigate((navigation) => {
		const from = navigation.from?.url.pathname;
		const to = navigation.to?.url.pathname;
		const isCashierRoute = (pathname: string | undefined) =>
			pathname === '/staff/pos' || pathname?.startsWith('/staff/pos/') === true;
		if (!isCashierRoute(from) || !isCashierRoute(to) || !document.startViewTransition) return;

		return new Promise<void>((resolve) => {
			document.startViewTransition(async () => {
				resolve();
				await navigation.complete;
			});
		});
	});

	$effect(() => {
		if (!showLogoutConfirmation) return;

		const previousOverflow = document.body.style.overflow;
		document.body.style.overflow = 'hidden';

		return () => {
			document.body.style.overflow = previousOverflow;
		};
	});

	onMount(() => {
		appearance.initialize();
		cashierSidebarState.collapsed = true;

		window.addEventListener('click', handleWindowClick);
		return () => {
			window.removeEventListener('click', handleWindowClick);
		};
	});

</script>
<svelte:window onkeydown={(event) => {
	if (event.key === 'Escape') {
		if (showLogoutConfirmation) closeLogoutConfirmation();
		if (showProfileMenu) closeProfileMenu();
	}
}} />

<svelte:head>
	<link rel="icon" href={favicon} />
	<link rel="preconnect" href="https://fonts.googleapis.com" />
	<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin="anonymous" />
	<link
		href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap"
		rel="stylesheet"
	/>
</svelte:head>

<div class={isStorefront ? 'storefront-shell min-h-screen flex flex-col justify-between bg-[#EAF2FC] text-[#0C2340] transition-colors duration-300 dark:bg-[#0B1120] dark:text-slate-100' : ''}>
{#if !page.url.pathname.startsWith('/staff') && !isLandingPage}
	<header class="floating-navigation" aria-label="Primary navigation">
		<a href={homeHref} class="floating-nav-brand" aria-label="QCU Coop Store home">
			<img class="floating-logo-light" src="/images/logo/qcu_cooplogo-light-mode_bg.png" alt="" aria-hidden="true" />
			<img class="floating-logo-dark" src="/images/logo/qcu_cooplogo-dark-mode_bg.jpeg" alt="" aria-hidden="true" />
			<span>COOP STORE</span>
		</a>
		<nav class="floating-nav-links" aria-label="Main navigation">
			<a href={homeHref} class:active={activeNav === 'home'} aria-current={activeNav === 'home' ? 'page' : undefined}>Home</a>
			<a href="/shop" class:active={activeNav === 'aisle'} aria-current={activeNav === 'aisle' ? 'page' : undefined}>Shop</a>
		</nav>
		<div class="floating-nav-actions">
			{#if isAuthenticated}
				{#key `${page.data.user?.role}:${page.data.user?.id}`}
					{#if displayedId}<span class="floating-nav-id">{displayedId}</span>{/if}
					<div class="profile-menu-container" bind:this={profileMenuContainer}>
						<button
							type="button"
							class="profile-avatar-button floating-nav-icon"
							onclick={toggleProfileMenu}
							aria-haspopup="menu"
							aria-expanded={showProfileMenu}
							aria-label={`Open profile menu. Student ID: ${displayedId}`}
						>
							<span class="profile-avatar" aria-hidden="true">
								<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
									<circle cx="12" cy="8" r="4" />
									<path d="M4 21c0-4 4-6 8-6s8 2 8 6" />
								</svg>
							</span>
						</button>
						{#if showProfileMenu}
							<div class="profile-dropdown" role="menu" transition:fly={{ y: -6, duration: 150 }}>
								<a href="/account" role="menuitem" class="profile-dropdown-item" onclick={closeProfileMenu}>
									<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="8" r="3.5"/><path stroke-linecap="round" d="M5 20c1.2-3.6 4.2-5.5 7-5.5s5.8 1.9 7 5.5"/></svg>
									<span>Settings</span>
								</a>
								<button type="button" role="menuitem" class="profile-dropdown-item logout-item" onclick={handleLogout}>
									<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path stroke-linecap="round" stroke-linejoin="round" d="M16 17l5-5-5-5"/><path stroke-linecap="round" d="M21 12H9"/></svg>
									<span>Log out</span>
								</button>
							</div>
						{/if}
					</div>
				{/key}
				{#if !isAdmin}
					<a href="/cart" data-cart-target class="cart-icon-button floating-nav-icon" aria-label="View shopping cart">
						<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
							<path d="M3 4h2l2.2 11.2a2 2 0 0 0 2 1.6h8.2a2 2 0 0 0 2-1.6L21 8H6" />
							<circle cx="10" cy="20" r="1" />
							<circle cx="18" cy="20" r="1" />
						</svg>
						<span data-cart-badge class="cart-count-badge">{$cartPieceCount}</span>
					</a>
					<a href="/orders" data-sveltekit-reload class="floating-nav-icon" aria-label="Purchase history" title="Purchase history">
						<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
							<path stroke-linecap="round" d="M6 3h12v18l-6-3-6 3V3Z" />
							<path stroke-linecap="round" d="M9 8h6M9 12h6" />
						</svg>
					</a>
				{/if}
			{:else}
				<a class="floating-nav-login" href="/login">Log in</a>
			{/if}
			<AppearanceSelector />
		</div>
	</header>
{/if}

<style>
	.floating-navigation {
		--floating-nav-bg: #0a1126;
		--floating-nav-ink: #f3f6ff;
		--floating-nav-line: rgba(255, 255, 255, 0.15);
		--floating-nav-surface: #17213f;
		--floating-nav-accent: #f4ce62;
		--floating-nav-button: linear-gradient(110deg, #f2b824, #ffe27d, #f2a824);
		--floating-nav-button-ink: #101d38;
		position: sticky;
		top: 0.75rem;
		z-index: 50;
		display: flex;
		box-sizing: border-box;
		width: max-content;
		max-width: calc(100% - 1rem);
		min-height: 3.75rem;
		align-items: center;
		gap: 0.4rem;
		margin: 0.75rem auto;
		border: 1px solid var(--floating-nav-line);
		border-radius: 999px;
		background: color-mix(in srgb, var(--floating-nav-bg) 86%, transparent);
		padding: 0 0.65rem;
		color: var(--floating-nav-ink);
		box-shadow: 0 12px 34px rgba(0, 0, 0, 0.25);
		backdrop-filter: blur(14px);
		-webkit-backdrop-filter: blur(14px);
		font-family: 'Plus Jakarta Sans', sans-serif;
	}

	:global(html[data-appearance='qcu-navy-gold']) .floating-navigation {
		--floating-nav-bg: #07152d;
	}

	:global(html[data-appearance='midnight-royal']) .floating-navigation {
		--floating-nav-bg: #080a20;
		--floating-nav-ink: #f4f4ff;
		--floating-nav-line: rgba(190, 196, 255, 0.17);
		--floating-nav-surface: #11245c;
		--floating-nav-accent: #8bdcff;
		--floating-nav-button: linear-gradient(110deg, #635bda, #8bdbff);
		--floating-nav-button-ink: #090c25;
	}

	:global(html[data-appearance='campus-sky-mist']) .floating-navigation {
		--floating-nav-bg: #eff7ff;
		--floating-nav-ink: #11264d;
		--floating-nav-line: rgba(59, 106, 159, 0.18);
		--floating-nav-surface: #ffffff;
		--floating-nav-accent: #1d5b9e;
		--floating-nav-button: linear-gradient(110deg, #153d73, #2869a8);
		--floating-nav-button-ink: #ffffff;
	}

	.floating-nav-brand {
		display: flex;
		flex: 0 0 auto;
		align-items: center;
		gap: 0.5rem;
		padding-right: 0.35rem;
		color: inherit;
		font-size: 0.73rem;
		font-weight: 850;
		letter-spacing: 0.08em;
		text-decoration: none;
		white-space: nowrap;
	}

	.floating-nav-brand img {
		width: 3.2rem;
		height: 2rem;
		border-radius: 999px;
		background: var(--floating-nav-surface);
		object-fit: contain;
	}

	.floating-logo-dark {
		display: none;
	}

	:global(html[data-theme='dark']) .floating-logo-light {
		display: none;
	}

	:global(html[data-theme='dark']) .floating-logo-dark {
		display: block;
	}

	.floating-nav-links,
	.floating-nav-actions {
		display: flex;
		align-items: center;
		gap: 0.25rem;
	}

	.floating-nav-id {
		border-radius: 999px;
		background: var(--floating-nav-button);
		padding: 0.45rem 0.7rem;
		color: var(--floating-nav-button-ink);
		font-size: 0.7rem;
		font-weight: 800;
		white-space: nowrap;
	}

	.floating-nav-links a,
	.floating-nav-login {
		display: inline-flex;
		min-height: 2.5rem;
		align-items: center;
		justify-content: center;
		border-radius: 999px;
		padding: 0 0.85rem;
		color: inherit;
		font-size: 0.75rem;
		font-weight: 750;
		text-decoration: none;
		white-space: nowrap;
		transition: color 150ms ease, background 150ms ease;
	}

	.floating-nav-links a:hover,
	.floating-nav-links a.active,
	.floating-nav-login {
		background: var(--floating-nav-button);
		color: var(--floating-nav-button-ink);
	}

	.floating-nav-actions {
		gap: 0.4rem;
	}

	.floating-nav-icon {
		position: relative;
		display: grid;
		width: 2.5rem;
		height: 2.5rem;
		flex: 0 0 2.5rem;
		place-items: center;
		border: 1px solid var(--card-border, rgba(255, 255, 255, 0.15));
		border-radius: 50%;
		background: transparent;
		color: inherit;
		text-decoration: none;
		transition: border-color 150ms ease, color 150ms ease, transform 150ms ease;
	}

	.floating-nav-icon:hover {
		transform: translateY(-1px);
		border-color: var(--floating-nav-accent);
		color: var(--floating-nav-accent);
	}

	.floating-nav-icon svg {
		width: 1.15rem;
		height: 1.15rem;
	}

	.floating-navigation .profile-avatar-button {
		width: 2.5rem;
		height: 2.5rem;
		flex-basis: 2.5rem;
		overflow: visible;
		color: inherit;
	}

	.floating-navigation .profile-avatar svg {
		width: 1.15rem;
		height: 1.15rem;
	}

	.floating-navigation .cart-count-badge {
		position: absolute;
		top: -0.25rem;
		right: -0.25rem;
		display: grid;
		min-width: 1.15rem;
		height: 1.15rem;
		place-items: center;
		border: 1px solid var(--floating-nav-bg);
		border-radius: 999px;
		background: var(--floating-nav-button);
		padding: 0 0.15rem;
		color: var(--floating-nav-button-ink);
		font-size: 0.58rem;
		font-weight: 850;
	}

	.floating-nav-login {
		min-height: 2.5rem;
	}

	@media (max-width: 600px) {
		.floating-navigation {
			gap: 0.1rem;
			padding: 0 0.35rem;
		}

		.floating-nav-brand {
			gap: 0.3rem;
			font-size: 0.62rem;
		}

		.floating-nav-brand img {
			width: 2.5rem;
		}

		.floating-nav-links a,
		.floating-nav-login {
			padding: 0 0.55rem;
			font-size: 0.68rem;
		}

		.floating-nav-actions {
			gap: 0.2rem;
		}
	}

	@media (max-width: 380px) {
		.floating-nav-brand span,
		.floating-nav-history {
			display: none;
		}
	}

	.cart-shell-header {
		background: #061d42;
		color: white;
		font-family: 'Montserrat', sans-serif;
	}

	.cart-header-inner {
		display: flex;
		align-items: center;
		gap: 1rem;
		max-width: 64rem;
		height: 5rem;
		margin: 0 auto;
		padding: 0 1.125rem;
	}

	.cart-back-button {
		display: grid;
		place-items: center;
		width: 2.75rem;
		height: 2.75rem;
		border: 1px solid rgba(125, 161, 205, 0.35);
		border-radius: 0.75rem;
		background: rgba(224, 242, 254, 0.9);
		color: #0c2340;
		transition: background 160ms ease;
	}

	.cart-back-button:hover { background: rgba(186, 230, 253, 0.9); }
	.cart-back-button svg { width: 1.25rem; height: 1.25rem; }
	:global(html[data-theme='dark'] .cart-back-button) { border-color: rgba(255, 255, 255, 0.1); background: rgba(30, 41, 59, 0.8); color: #f1f5f9; }
	:global(html[data-theme='dark'] .cart-back-button:hover) { background: rgba(51, 65, 85, 0.9); }
	.cart-header-title { margin: 0; font-size: 1.05rem; font-weight: 800; line-height: 1.2; }
	.cart-header-meta { margin: 0.25rem 0 0; color: #a8bddf; font-size: 0.625rem; font-weight: 700; letter-spacing: 0.12em; text-transform: uppercase; }
	main.cart-layout-main { display: flex; box-sizing: border-box; height: calc(100dvh - 5.25rem); min-height: 0; flex-direction: column; overflow: hidden; background: #e6f0fa; }
	:global(html[data-theme='dark'] main.cart-layout-main) { background: #0f172a; }
	@media (min-width: 1024px) and (min-height: 700px) {
		main.landing-viewport {
			display: flex;
			flex-direction: column;
			height: auto;
			min-height: calc(100dvh - 4rem);
			overflow: visible;
		}

		:global(main.landing-viewport > .hero-section) {
			display: flex;
			flex: 1 0 auto;
			min-height: min-content;
			align-items: center;
			padding-top: clamp(1rem, 3vh, 2.5rem);
			padding-bottom: clamp(1rem, 3vh, 2.5rem);
		}

		:global(main.landing-viewport > footer) {
			flex: 0 0 auto;
		}
	}
	@media (min-width: 1024px) and (max-height: 800px) {
		:global(main.landing-viewport > .hero-section) {
			padding-top: 1.25rem;
			padding-bottom: 1.25rem;
		}
	}

	/* Profile trigger: student ID pill placed left of the avatar button */
	.profile-menu-container { position: relative; display: inline-flex; }
	.site-brand { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.profile-trigger { display: flex; align-items: center; gap: 0.5rem; }
	.student-id-badge { background: var(--floating-nav-button); color: var(--floating-nav-button-ink); font-size: 0.68rem; font-weight: 800; letter-spacing: 0.02em; line-height: 1; padding: 0.35rem 0.7rem; border-radius: 9999px; white-space: nowrap; box-shadow: 0 1px 3px rgba(0, 0, 0, 0.25); }
	.profile-avatar-button { position: relative; display: grid; flex: 0 0 2.75rem; aspect-ratio: 1; place-items: center; width: 2.75rem; height: 2.75rem; padding: 0; border-radius: 50%; cursor: pointer; overflow: hidden; }
	.profile-avatar { display: grid; flex: 0 0 auto; aspect-ratio: 1; width: 1.3rem; height: 1.3rem; place-items: center; }
	.profile-avatar-image { display: block; flex: 0 0 auto; aspect-ratio: 1; width: 100%; height: 100%; object-fit: cover; border-radius: 50%; }

	/* Dropdown panel: minimalist light theme with subtle border + smooth transitions */
	.profile-dropdown { position: absolute; top: calc(100% + 0.75rem); right: 0; width: 12rem; background: var(--card-surface, #172640); color: var(--text-primary, #edf4ff); border: 1px solid var(--card-border, #334866); border-radius: 0.85rem; box-shadow: 0 14px 32px rgba(15, 23, 42, 0.24); padding: 0.4rem; z-index: 60; backdrop-filter: blur(16px); }
	.profile-dropdown-item { display: flex; align-items: center; gap: 0.5rem; width: 100%; padding: 0.55rem 0.65rem; border: 0; border-radius: 0.6rem; background: transparent; color: var(--text-primary, #edf4ff); font-size: 0.8rem; font-weight: 700; text-align: left; text-decoration: none; cursor: pointer; transition: background 120ms ease, color 120ms ease; }
	.profile-dropdown-item svg { width: 1.05rem; height: 1.05rem; flex-shrink: 0; }
	.profile-dropdown-item:hover { background: var(--accent-soft, rgba(255, 255, 255, 0.1)); }
	.logout-item { color: #dc2626; }
	.logout-item:hover { background: #fef2f2; color: #b91c1c; }

	:global(html[data-appearance]) .floating-navigation .profile-dropdown-item { color: var(--text-primary) !important; }
	:global(html[data-appearance]) .floating-navigation .profile-dropdown-item:hover { background: var(--accent-soft) !important; }
	:global(html[data-theme='dark']) .floating-navigation .logout-item { color: #fca5a5 !important; }
	:global(html[data-appearance='qcu-navy-gold']) .floating-navigation .logout-item { color: #fca5a5 !important; }
	:global(html[data-appearance='midnight-royal']) .floating-navigation .logout-item { color: #fca5a5 !important; }
	:global(html[data-appearance='campus-sky-mist']) .floating-navigation .logout-item { color: #dc2626 !important; }
	:global(html[data-theme='dark']) .floating-navigation .logout-item:hover { background: #3b1f24; color: #fecaca !important; }
	:global(html[data-theme='dark']) { color-scheme: dark; background: #07152d; }
	:global(html[data-theme='dark'] body) { background: #07152d; color: #edf4ff; }
	:global(html[data-theme='dark'] main.min-h-screen) { background: #101d35 !important; }
	:global(html[data-theme='dark'] main.landing-viewport) { background: transparent !important; }
	:global(main.shop-viewport) { background: transparent !important; flex: 1 0 auto; min-width: 0; }
	:global(html[data-theme='dark'] main.shop-viewport) { background: transparent !important; }
	:global(main.landing-viewport) { background: transparent !important; flex: 1 0 auto; }
	.storefront-shell { isolation: isolate; }
	:global(html[data-theme='dark'] .storefront-shell) { color: #f1f5f9; }
	:global(html[data-theme='dark'] .product-page), :global(html[data-theme='dark'] .aisle-page) { color: #edf4ff; }
	:global(html[data-theme='dark'] .cart-page) { background: #101d35 !important; }
	:global(html[data-theme='dark'] .aisle-page h1), :global(html[data-theme='dark'] .product-page h1), :global(html[data-theme='dark'] .product-page h2), :global(html[data-theme='dark'] .cart-heading h1), :global(html[data-theme='dark'] .item-details h2) { color: #edf4ff !important; }
	:global(html[data-theme='dark'] .aisle-page > div:first-child), :global(html[data-theme='dark'] .product-page > div:first-child) { border-color: #334866 !important; }
	:global(html[data-theme='dark'] .product-page > div:first-child p), :global(html[data-theme='dark'] .product-page a) { color: #b8c8dd !important; }
	:global(html[data-theme='dark'] .product-card), :global(html[data-theme='dark'] .aisle-card) { border-color: #3b61b5 !important; box-shadow: 0 12px 28px rgba(0, 0, 0, 0.24) !important; }
	:global(html[data-theme='dark'] .filter-panel) { background: #162038 !important; color: #edf4ff; }
	:global(html[data-theme='dark'] .modal-panel), :global(html[data-theme='dark'] .buy-now-modal), :global(html[data-theme='dark'] .checkout-modal) { border-color: var(--card-border) !important; background: var(--card-surface) !important; color: var(--text-primary) !important; }
	:global(html[data-theme='dark'] .hero-section) {
		background-color: transparent !important;
		background-image: radial-gradient(circle at 72% 48%, rgba(56, 189, 248, 0.28), transparent 65%), radial-gradient(circle at 12% 18%, rgba(245, 158, 11, 0.08), transparent 36%) !important;
		color: #f1f5f9 !important;
	}
	:global(html[data-theme='dark'] .hero-section::before) { background-image: radial-gradient(#94a3b8 1px, transparent 1px); }
	:global(html[data-theme='dark'] .hero-section h1) { color: #f1f5f9 !important; }
	:global(html[data-theme='dark'] .hero-section > .hero-inner > div:first-child > p) { color: #94a3b8 !important; }
	:global(html[data-theme='dark'] .hero-gradient-text) { background-image: linear-gradient(to right, #60a5fa, #7dd3fc, #fcd34d) !important; }
	:global(html[data-theme='dark'] .hero-eyebrow) { background: rgba(245, 158, 11, 0.15) !important; border-color: rgba(245, 158, 11, 0.3) !important; color: #fcd34d !important; }
	:global(html[data-theme='dark'] .featured-card.featured-center) { background: #162038 !important; border-color: rgba(56, 189, 248, 0.2) !important; color: #f1f5f9 !important; box-shadow: 0 24px 48px -12px rgba(2, 6, 23, 0.75) !important; }
	:global(html[data-theme='dark'] .featured-card:not(.featured-center)) { background: #11192e !important; border-color: rgba(125, 211, 252, 0.16) !important; color: #f1f5f9 !important; }
	:global(html[data-theme='dark'] .featured-card .featured-name), :global(html[data-theme='dark'] .featured-card .featured-price) { color: #f1f5f9 !important; }
	:global(html[data-theme='dark'] .featured-card .featured-desc), :global(html[data-theme='dark'] .featured-card .featured-sku) { color: #cbd5e1 !important; }
	:global(html[data-theme='dark'] .featured-image-fallback) { border-color: rgba(125, 211, 252, 0.2); background: rgba(15, 23, 42, 0.7); color: #7dd3fc; }
	:global(.landing-footer) { background: transparent !important; }
	:global(html[data-theme='dark'] .landing-footer) { background: transparent !important; }
	:global(html[data-theme='dark'] .landing-footer .footer-title) { color: #f1f5f9 !important; }
	:global(html[data-theme='dark'] .landing-footer .footer-copy), :global(html[data-theme='dark'] .landing-footer .footer-meta) { color: #94a3b8 !important; }
	:global(html[data-theme='dark'] .cart-summary) { background: rgba(16, 29, 53, 0.96) !important; border-color: #334866; }
	:global(html[data-theme='dark'] .cart-heading), :global(html[data-theme='dark'] .checkout-line), :global(html[data-theme='dark'] .checkout-total), :global(html[data-theme='dark'] .checkout-pickup-location) { border-color: var(--card-border) !important; }
	:global(html[data-theme='dark'] .empty-cart h2), :global(html[data-theme='dark'] .checkout-modal h2), :global(html[data-theme='dark'] .buy-now-modal h2) { color: var(--text-primary) !important; }
	:global(html[data-theme='dark'] .checkout-line strong), :global(html[data-theme='dark'] .checkout-line b), :global(html[data-theme='dark'] .checkout-total strong), :global(html[data-theme='dark'] .buy-now-item strong), :global(html[data-theme='dark'] .buy-now-item b) { color: var(--text-primary) !important; }
	:global(html[data-theme='dark'] .checkout-line span), :global(html[data-theme='dark'] .checkout-total span), :global(html[data-theme='dark'] .checkout-pickup-location span), :global(html[data-theme='dark'] .qr-copy), :global(html[data-theme='dark'] .order-reference), :global(html[data-theme='dark'] .buy-now-item span), :global(html[data-theme='dark'] .buy-now-reference), :global(html[data-theme='dark'] .buy-now-note) { color: var(--text-muted) !important; }
	:global(html[data-theme='dark'] .buy-now-item), :global(html[data-theme='dark'] .checkout-items), :global(html[data-theme='dark'] .checkout-total) { border-color: var(--card-border) !important; }
	:global(html[data-theme='dark'] .modal-close), :global(html[data-theme='dark'] .edit-cart-button) { background: #eaf2fc !important; color: #172640 !important; }
	:global(html[data-theme='dark'] .quantity-control), :global(html[data-theme='dark'] .quantity-control span) { border-color: #415878 !important; background: #101d35 !important; color: #edf4ff !important; }
	:global(html[data-theme='dark'] .quantity-control button) { background: #eaf2fc !important; }
	:global(html[data-theme='dark'] .product-icon) { background: #eaf2fc !important; }
	:global(html[data-theme='dark'] .modal-panel .text-\[\#07152d\]), :global(html[data-theme='dark'] .modal-panel .text-zinc-400) { color: #edf4ff !important; }
	:global(html[data-theme='dark'] .modal-panel .text-\[\#233f91\]) { color: #7ec8ff !important; }
	:global(html[data-theme='dark'] .modal-panel .bg-sky-50) { background: #223957 !important; }
	:global(html[data-theme='dark'] .modal-panel .bg-sky-50 .text-\[\#233f91\]) { color: #8bcbff !important; }
	:global(html[data-theme='dark'] .modal-panel .border-zinc-200) { border-color: #58718f !important; }
	:global(html[data-theme='dark'] .modal-panel .bg-zinc-100) { background: #eaf2fc !important; }
	:global(html[data-theme='dark'] .modal-panel .bg-white\/90) { background: #eaf2fc !important; }
	:global(html[data-theme='dark'] .modal-panel .modal-close), :global(html[data-theme='dark'] .modal-panel .modal-close.text-\[\#07152d\]) { color: #07152d !important; }
	:global(html[data-theme='dark'] .modal-panel button[aria-label='Close product details']) { background: #eaf2fc !important; color: #07152d !important; }
	:global(html[data-theme='dark'] .modal-panel button[aria-label='Decrease quantity']) { background: #eaf2fc !important; color: #07152d !important; }
	:global(html[data-theme='dark'] .modal-panel button.bg-white) { background: #223957 !important; border-color: #58718f !important; color: #edf4ff !important; }
	:global(html[data-theme='dark'] .modal-panel button.bg-\[\#233f91\]) { background: #294aa5 !important; border-color: #294aa5 !important; color: #ffffff !important; }
	:global(html[data-theme='dark'] .filter-panel .text-\[\#07152d\]), :global(html[data-theme='dark'] .filter-panel .text-zinc-400) { color: #edf4ff !important; }
	:global(html[data-theme='dark'] .filter-panel .bg-white), :global(html[data-theme='dark'] .filter-panel .bg-zinc-50) { background: #172640 !important; }
	:global(html[data-theme='dark'] .filter-panel .border-zinc-200), :global(html[data-theme='dark'] .filter-panel .border-zinc-100) { border-color: #415878 !important; }
	:global(html[data-theme='dark'] button[aria-label='Filter products']) { border-color: rgba(255, 255, 255, 0.1) !important; background: #162038 !important; color: #7ec8ff !important; }
	:global(html[data-theme='dark'] .logout-confirmation-modal) { background: #172640 !important; border-color: #334866 !important; }
	:global(html[data-theme='dark'] .logout-confirmation-icon) { background: #3b1f24 !important; color: #fecaca !important; box-shadow: 0 0 0 8px #261b2a; }
	:global(html[data-theme='dark'] .logout-confirmation-title) { color: #edf4ff !important; }
	:global(html[data-theme='dark'] .logout-confirmation-description) { color: #b8c8dd !important; }
	:global(html[data-theme='dark'] .logout-confirmation-cancel) { background: #2b3b56 !important; color: #edf4ff !important; }
	:global(html[data-theme='dark'] .logout-confirmation-cancel:hover) { background: #374b6b !important; }
	.cart-icon-button { display: grid; flex: 0 0 2.5rem; width: 2.5rem; height: 2.5rem; aspect-ratio: 1; place-items: center; border-radius: 50%; }
	.cart-count-badge { flex: 0 0 1rem; width: 1rem; height: 1rem; aspect-ratio: 1; }
	:global(::view-transition-group(cashier-nav-active)) {
		animation-duration: 260ms;
		animation-timing-function: cubic-bezier(0.22, 1, 0.36, 1);
	}
	:global(::view-transition-old(root)),
	:global(::view-transition-new(root)) {
		animation: none;
	}
	/* Fade + slide entrance replayed on reload (fresh mount) or right after a successful login (key bump) */
	@keyframes dashboard-enter {
		from { opacity: 0; transform: translateY(22px); }
		to { opacity: 1; transform: translateY(0); }
	}
	.dashboard-enter { animation: dashboard-enter 620ms cubic-bezier(0.22, 1, 0.36, 1) both; }
</style>

	<main
		class="bg-transparent"
		class:min-h-screen={!isStorefront && page.url.pathname !== '/cart'}
		class:cart-layout-main={page.url.pathname === '/cart'}
		class:dashboard-enter={page.data.user !== null && !isStorefront}
		class:landing-viewport={isLandingPage}
		class:shop-viewport={page.url.pathname.startsWith('/shop')}
		class:flex-1={isStorefront}
		in:fade={{ duration: 200 }}
	>
		{@render children()}
	</main>
</div>

{#if showLogoutConfirmation}
	<div class="fixed inset-0 z-50 flex items-center justify-center bg-[#050c1e]/70 p-4 backdrop-blur-md" role="presentation" onclick={(event) => event.target === event.currentTarget && closeLogoutConfirmation()}>
		<div class="logout-confirmation-modal w-full max-w-md rounded-2xl border border-white/10 bg-white p-6 shadow-2xl sm:p-8" role="alertdialog" aria-modal="true" aria-labelledby="logout-confirmation-title" aria-describedby="logout-confirmation-description">
			<div class="logout-confirmation-icon mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-red-100 text-red-600 ring-8 ring-red-50" aria-hidden="true">
				<svg class="h-6 w-6" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
					<path stroke-linecap="round" stroke-linejoin="round" d="M12 9v4m0 4h.01M10.3 4.8 2.9 18a2 2 0 0 0 1.74 3h14.72a2 2 0 0 0 1.74-3L13.7 4.8a2 2 0 0 0-3.4 0Z" />
				</svg>
			</div>
			<h2 id="logout-confirmation-title" class="logout-confirmation-title mt-5 text-xl font-black text-[#07152d]">Are you sure you want to log out?</h2>
			<p id="logout-confirmation-description" class="logout-confirmation-description mt-2 text-sm leading-6 text-zinc-500">You will need to sign in again to access your account.</p>
			<div class="mt-7 grid grid-cols-2 gap-3">
				<button type="button" onclick={closeLogoutConfirmation} class="logout-confirmation-cancel rounded-xl bg-zinc-200 px-4 py-3 text-sm font-bold text-zinc-700 transition hover:bg-zinc-300">Cancel</button>
				<button type="button" onclick={confirmLogout} class="logout-confirmation-submit rounded-xl bg-red-600 px-4 py-3 text-sm font-bold text-white transition hover:bg-red-700">Confirm Log Out</button>
			</div>
		</div>
	</div>
{/if}
