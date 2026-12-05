<script lang="ts">
	import { onMount, setContext } from 'svelte';
	import { fade, fly } from 'svelte/transition';
	import { afterNavigate, goto, onNavigate } from '$app/navigation';
	import './layout.css';
	import AppearanceSelector from '$lib/components/AppearanceSelector.svelte';
	import { cartItemCount, cartPieceCount, setCartAccount } from '$lib/cart';
	import { avatarImage } from '$lib/profile';
	import { productCatalog, type Product, type ProductCategory } from '$lib/products';
	import { appearance } from '$lib/stores/theme';
	import favicon from '$lib/assets/favicon.svg';
	import { page } from '$app/state';

	let { children } = $props();
	let showMobileMenu = $state(false);
	let searchQuery = $state('');
	let searchInput = $state<HTMLInputElement>();
	let desktopSearchContainer = $state<HTMLFormElement>();
	let mobileSearchContainer = $state<HTMLFormElement>();
	let showSearchSuggestions = $state(false);
	const searchCategoryLabels: Record<ProductCategory, string> = {
		supplies: 'School & Office',
		uniforms: 'Uniforms',
		merchandise: 'QCU Merchandise',
		food: 'Food & Snacks',
		care: 'Personal Care',
		bags: 'Bags & Accessories',
		textbooks: 'Textbooks',
		operations: 'Co-op Services'
	};
	const apparelSizes = new Set(['XS', 'S', 'M', 'L', 'XL', '2XL', '3XL', '4XL', '5XL']);
	let searchResults = $derived.by(() => {
		const query = searchQuery.trim().toLowerCase();
		if (!query) return [];

		return productCatalog.filter((product) => {
			const codes = [product.sku, ...(product.variants ?? []).map((variant) => variant.sku)].join(' ');
			const searchableText = `${product.name} ${product.category} ${searchCategoryLabels[product.category]} ${codes}`;
			return searchableText.toLowerCase().includes(query);
		}).slice(0, 6);
	});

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
	let isPublicLanding = $derived(
		(page.url.pathname === '/' || page.url.pathname === '/guest') && !isAuthenticated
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
		page.url.pathname === '/' ? 'home' : page.url.pathname.startsWith('/shop') ? 'aisle' : page.url.pathname.startsWith('/products') ? 'product' : 'product'
	);

	function submitSearch() {
		const query = searchQuery.trim();
		if (!query) return;
		showSearchSuggestions = false;
		showMobileMenu = false;
		goto(`/products?query=${encodeURIComponent(query)}`);
	}

	function cleanProductTitle(name: string) {
		const sizeList = name.match(/\(([^()]*)\)$/)?.[1]?.split(',').map((size) => size.trim());
		return sizeList?.length && sizeList.every((size) => apparelSizes.has(size))
			? name.slice(0, name.lastIndexOf('(')).trim()
			: name;
	}

	function formatProductPrice(product: Product) {
		const prices = [product.price, ...(product.variants ?? []).map((variant) => variant.price)]
			.filter((price): price is number => typeof price === 'number' && Number.isFinite(price));
		return prices.length ? `₱${Math.min(...prices).toFixed(2)}` : 'Price unavailable';
	}

	function openSearchResult(product: Product) {
		showSearchSuggestions = false;
		searchQuery = '';
		showMobileMenu = false;
		goto(`/products?category=${encodeURIComponent(product.category)}&query=${encodeURIComponent(product.name)}&preview=1`);
	}

	function toggleProfileMenu() {
		showProfileMenu = !showProfileMenu;
	}

	function closeProfileMenu() {
		showProfileMenu = false;
	}

	function handleLogout() {
		closeProfileMenu();
		showMobileMenu = false;
		showLogoutConfirmation = true;
	}

	setContext('requestLogoutConfirmation', handleLogout);

	function closeLogoutConfirmation() {
		showLogoutConfirmation = false;
	}

	async function confirmLogout() {
		searchQuery = '';
		showLogoutConfirmation = false;
		await fetch('/logout', { method: 'POST' });
		await goto('/login', { invalidateAll: true });
	}

	function handleWindowClick(event: MouseEvent) {
		const target = event.target as Node;
		if (showProfileMenu && profileMenuContainer && !profileMenuContainer.contains(target)) {
			showProfileMenu = false;
		}
		if (
			showSearchSuggestions &&
			!desktopSearchContainer?.contains(target) &&
			!mobileSearchContainer?.contains(target)
		) {
			showSearchSuggestions = false;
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

	afterNavigate(() => {
		showMobileMenu = false;
	});

	$effect(() => {
		if (!showLogoutConfirmation) return;

		const previousOverflow = document.body.style.overflow;
		document.body.style.overflow = 'hidden';

		return () => {
			document.body.style.overflow = previousOverflow;
		};
	});

	$effect(() => {
		if (!showMobileMenu) return;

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

{#snippet searchSuggestions(id: string)}
	{#if showSearchSuggestions && searchQuery.trim().length > 0}
		<div
			id={id}
			role="listbox"
			aria-label="Product search suggestions"
			class="absolute left-0 right-0 top-full z-50 mt-2 max-h-96 overflow-y-auto rounded-2xl border border-sky-200/80 bg-[#F4F9FF] shadow-xl dark:border-white/10 dark:bg-[#162038]"
		>
			{#if searchResults.length > 0}
				{#each searchResults as product (product.id)}
					{@const image = product.image ?? product.images?.[0]}
					{@const variantSummary = product.variants?.length
						? product.variants.length > 1
							? `${product.variants.length} variants`
							: product.variants[0]?.sku
						: product.sku}
					<button
						type="button"
						role="option"
						aria-label={`View ${cleanProductTitle(product.name)}`}
						aria-selected="false"
						onclick={() => openSearchResult(product)}
						class="flex w-full items-center gap-3 border-b border-sky-100/80 px-3 py-2.5 text-left transition-colors last:border-b-0 hover:bg-sky-100/80 focus-visible:bg-sky-100/80 focus-visible:outline-none dark:border-white/5 dark:hover:bg-slate-800/80 dark:focus-visible:bg-slate-800/80"
					>
						<span class="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-sky-200/60 bg-sky-100/80 dark:border-white/10 dark:bg-slate-800/85">
							{#if image}
								<img
									src={image.startsWith('/') ? image : `/${image}`}
									alt=""
									aria-hidden="true"
									loading="lazy"
									class="h-full w-full object-contain p-1"
								/>
							{:else}
								<svg class="h-5 w-5 text-sky-700 dark:text-sky-300" fill="none" stroke="currentColor" stroke-width="1.8" viewBox="0 0 24 24" aria-hidden="true">
									<path stroke-linecap="round" stroke-linejoin="round" d="M4 7.5 12 3l8 4.5v9L12 21l-8-4.5v-9Z" />
									<path stroke-linecap="round" stroke-linejoin="round" d="m4.5 7.8 7.5 4.3 7.5-4.3M12 12v8.5" />
								</svg>
							{/if}
						</span>
						<span class="min-w-0 flex-1">
							<span class="block truncate text-sm font-semibold text-[#0C2340] dark:text-slate-100">{cleanProductTitle(product.name)}</span>
							<span class="mt-0.5 block truncate text-xs text-[#3B5578] dark:text-slate-400">{searchCategoryLabels[product.category]}{variantSummary ? ` · ${variantSummary}` : ''}</span>
						</span>
						<span class="shrink-0 text-sm font-bold text-blue-700 dark:text-sky-300">{formatProductPrice(product)}</span>
					</button>
				{/each}
			{:else}
				<p class="px-4 py-4 text-sm text-[#3B5578] dark:text-slate-400">No matching products found</p>
			{/if}
		</div>
	{/if}
{/snippet}

<svelte:window onkeydown={(event) => {
	if (event.key === 'Escape') {
		if (showLogoutConfirmation) closeLogoutConfirmation();
		if (showProfileMenu) closeProfileMenu();
		showSearchSuggestions = false;
		showMobileMenu = false;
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
{#if page.url.pathname === '/cart'}
	<header class="cart-shell-header">
		<div class="cart-header-inner">
			<a href={homeHref} class="cart-back-button" aria-label="Return to home">
				<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.25" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" d="M15 18l-6-6 6-6" /></svg>
			</a>
			<div>
				<p class="cart-header-title">Your cart</p>
				<p class="cart-header-meta">{$cartItemCount} item{$cartItemCount === 1 ? '' : 's'} &nbsp;&bull;&nbsp; {$cartPieceCount} pcs</p>
			</div>
		</div>
	</header>
{:else if !page.url.pathname.startsWith('/staff') && !isLandingPage && page.url.pathname !== '/login' && page.url.pathname !== '/orders' && page.url.pathname !== '/history'}
<header class="site-header {page.url.pathname === '/' ? 'landing-header text-[#0C2340] dark:text-slate-100' : page.url.pathname.startsWith('/shop') ? 'shop-header text-[#0C2340] dark:text-slate-100' : page.url.pathname.startsWith('/products') ? 'catalog-header text-[#0C2340] dark:text-slate-100' : 'bg-[#090D16] text-white shadow-md'} relative z-50">
	<div class="{isStorefront ? 'w-full max-w-7xl mx-auto px-6 sm:px-10' : 'max-w-6xl mx-auto px-4'} h-16 flex items-center justify-between gap-4">
		
		{#if isAuthenticated}
			<a href={homeHref} class="site-brand inline-flex items-center gap-2 text-xl font-black tracking-wider transition hover:text-blue-300">
				<img class="h-9 w-9 rounded-lg object-contain dark:hidden" src="/images/logo/qcu_cooplogo-light-mode_bg.png" alt="" aria-hidden="true" />
				<img class="hidden h-9 w-9 rounded-lg object-contain dark:block" src="/images/logo/qcu_cooplogo-dark-mode_bg.jpeg" alt="" aria-hidden="true" />
				<span>QCU COOP STORE</span>
			</a>
		{:else}
			<span class="site-brand inline-flex items-center gap-2 text-xl font-black tracking-wider">
				<img class="h-9 w-9 rounded-lg object-contain dark:hidden" src="/images/logo/qcu_cooplogo-light-mode_bg.png" alt="" aria-hidden="true" />
				<img class="hidden h-9 w-9 rounded-lg object-contain dark:block" src="/images/logo/qcu_cooplogo-dark-mode_bg.jpeg" alt="" aria-hidden="true" />
				<span>QCU COOP STORE</span>
			</span>
		{/if}
		{#if !isAdmin && isAuthenticated && !isPublicLanding}
			<form
				bind:this={desktopSearchContainer}
				class="relative mx-4 hidden max-w-md flex-1 sm:block"
				onsubmit={(event) => { event.preventDefault(); submitSearch(); }}
			>
				<input 
					bind:this={searchInput}
					type="text" 
					bind:value={searchQuery}
					onfocus={() => showSearchSuggestions = true}
					oninput={() => showSearchSuggestions = true}
					placeholder="Search essentials, uniforms..." 
					role="combobox"
					aria-label="Search products"
					aria-haspopup="listbox"
					aria-autocomplete="list"
					aria-expanded={showSearchSuggestions && searchQuery.trim().length > 0}
					aria-controls="header-search-results"
					class="header-search-input w-full rounded-xl border border-sky-200/80 bg-[#F4F9FF] px-4 py-2 pr-10 text-xs text-[#0C2340] outline-none transition placeholder:text-slate-500 focus:ring-2 focus:ring-blue-500/40 dark:border-white/10 dark:bg-[#162038] dark:text-slate-100 dark:placeholder:text-slate-400"
				/>
				<div class="pointer-events-none absolute right-3 top-3 text-slate-500 dark:text-slate-400">
					<svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24">
						<path stroke-linecap="round" stroke-linejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
					</svg>
				</div>
				{@render searchSuggestions('header-search-results')}
			</form>
		{/if}

		<div class="flex items-center gap-3 sm:gap-3.5 font-medium text-sm shrink-0 ml-auto">
			{#if !isAdmin && !isPublicLanding}
				<nav class="storefront-nav relative hidden w-44 {isAuthenticated ? 'grid-cols-2' : 'grid-cols-1'} items-center gap-1 rounded-full border border-blue-400/30 bg-blue-900/40 p-1 shadow-inner shadow-black/20 md:grid">
					<span
						aria-hidden="true"
						class="nav-active-indicator"
						class:shop-active={activeNav === 'aisle'}
						class:single={!isAuthenticated}
						class:nav-active={activeNav === 'home' || activeNav === 'aisle'}
					></span>
					<a href={homeHref} class="relative z-10 rounded-full px-4 py-2 text-center text-xs transition-colors {activeNav === 'home' ? 'text-blue-900' : 'text-blue-200 hover:text-white'}">
						Home
					</a>
					{#if isAuthenticated}
						<a href="/shop" class="relative z-10 rounded-full px-4 py-2 text-center text-xs transition-colors {activeNav === 'aisle' ? 'text-blue-900' : 'text-blue-200 hover:text-white'}">
							Shop
						</a>
					{/if}
				</nav>
			{/if}

			<AppearanceSelector />

			<!-- Profile trigger: student ID pill sits left of the avatar, which opens the Account/Logout dropdown. -->
			<!-- Keyed on role+id so the avatar visual force-resets/remounts on every identity change. -->
			{#if isAuthenticated && !isPublicLanding}
			{#key `${page.data.user?.role}:${page.data.user?.id}`}
				<div class="profile-menu-container" bind:this={profileMenuContainer}>
					<div class="profile-trigger">
						<span class="student-id-badge" aria-hidden="true">{displayedId}</span>
						<button
							type="button"
							class="profile-avatar-button border border-sky-300/70 bg-sky-100 text-[#0C2340] transition-colors hover:bg-sky-200/90 dark:border-white/10 dark:bg-[#1E293B] dark:text-sky-100 dark:hover:bg-slate-700"
							onclick={toggleProfileMenu}
							aria-haspopup="menu"
							aria-expanded={showProfileMenu}
							aria-label={`Open profile menu. Student ID: ${displayedId}`}
						>
							{#if isAdmin}
								<span class="profile-avatar" aria-hidden="true">
									<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 3l8 4v5c0 5-3.5 8-8 9-4.5-1-8-4-8-9V7l8-4Z" stroke-linejoin="round"/></svg>
								</span>
							{:else if $avatarImage}
								<img src={$avatarImage} alt="" class="profile-avatar-image" />
							{:else if !page.url.pathname.startsWith('/staff')}
								<span class="profile-avatar" aria-hidden="true">
									<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="8" r="3.5"/><path stroke-linecap="round" d="M5 20c1.2-3.6 4.2-5.5 7-5.5s5.8 1.9 7 5.5"/></svg>
								</span>
							{/if}
						</button>
					</div>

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
			{/if}

			{#if isAuthenticated && !isPublicLanding && !isAdmin}
				<a
					href="/cart"
					class="cart-icon-button relative flex h-10 w-10 items-center justify-center rounded-full border border-sky-200/70 bg-sky-100/80 text-[#0C2340] transition-colors hover:bg-sky-200/80 dark:border-white/10 dark:bg-slate-800/80 dark:text-slate-200 dark:hover:bg-slate-700/80"
					aria-label="View Shopping Cart"
				>
					<svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
						<path stroke-linecap="round" stroke-linejoin="round" d="M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z" />
					</svg>
					<span class="cart-count-badge absolute -top-1 -right-1 bg-blue-600 text-white font-black text-[9px] w-4 h-4 rounded-full flex items-center justify-center shadow-sm border border-[#090D16]">
						{$cartPieceCount}
					</span>
				</a>
				<a href="/orders" data-sveltekit-reload class="flex h-10 w-10 items-center justify-center rounded-full border border-sky-200/70 bg-sky-100/80 text-[#0C2340] transition-colors hover:bg-sky-200/80 dark:border-white/10 dark:bg-slate-800/80 dark:text-slate-200 dark:hover:bg-slate-700/80" aria-label="Purchase History" title="Purchase History">
					<svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24" aria-hidden="true"><path stroke-linecap="round" d="M6 3h12v18l-6-3-6 3V3Z"/><path stroke-linecap="round" d="M9 8h6M9 12h6"/></svg>
				</a>
			{/if}

			{#if !isPublicLanding}
			<button
				class="mobile-menu-toggle block md:hidden p-2 focus:outline-none hover:bg-zinc-800 rounded-md transition"
				onclick={() => showMobileMenu = !showMobileMenu}
				aria-label={showMobileMenu ? 'Close menu' : 'Open menu'}
				aria-expanded={showMobileMenu}
				aria-controls="mobile-navigation"
			>
				<svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
					{#if showMobileMenu}
						<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/>
					{:else}
						<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 6h16M4 12h16M4 18h16"/>
					{/if}
				</svg>
			</button>{/if}
		</div>

	</div>

	{#if showMobileMenu && !isPublicLanding}
		<div class="mobile-menu-layer md:hidden">
			<button
				class="mobile-menu-backdrop"
				type="button"
				aria-label="Close navigation"
				onclick={() => (showMobileMenu = false)}
			></button>
			<nav id="mobile-navigation" class="mobile-menu-panel" aria-label="Mobile navigation">
			<form
				bind:this={mobileSearchContainer}
				class="mobile-menu-search relative"
				onsubmit={(event) => { event.preventDefault(); submitSearch(); }}
			>
				<input 
					type="text" 
					bind:value={searchQuery}
					onfocus={() => showSearchSuggestions = true}
					oninput={() => showSearchSuggestions = true}
					placeholder="Search essentials, uniforms..." 
					role="combobox"
					aria-label="Search products"
					aria-haspopup="listbox"
					aria-autocomplete="list"
					aria-expanded={showSearchSuggestions && searchQuery.trim().length > 0}
					aria-controls="mobile-search-results"
					class="mobile-menu-search-input"
				/>
				{@render searchSuggestions('mobile-search-results')}
			</form>

			{#if isAuthenticated}
				<a href={homeHref} class="mobile-menu-link" onclick={() => showMobileMenu = false}>Home</a>
				<a href="/shop" class="mobile-menu-link" onclick={() => showMobileMenu = false}>Shop</a>
			{/if}
			{#if isAuthenticated}
				<a href="/orders" data-sveltekit-reload class="mobile-menu-link" onclick={() => showMobileMenu = false}>Purchase history</a>
			{:else}
				<a href="/login" class="mobile-menu-link" onclick={() => showMobileMenu = false}>Login</a>
			{/if}
			<a href="/about" class="mobile-menu-link" onclick={() => showMobileMenu = false}>About</a>
			
			</nav>
		</div>
	{/if}
</header>
{/if}

<style>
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
	main.cart-layout-main { display: flex; box-sizing: border-box; height: calc(100dvh - 5rem); min-height: 0; flex-direction: column; overflow: hidden; background: #e6f0fa; }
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
	.student-id-badge { background: #2563eb; color: #ffffff; font-size: 0.68rem; font-weight: 800; letter-spacing: 0.02em; line-height: 1; padding: 0.35rem 0.7rem; border-radius: 9999px; white-space: nowrap; box-shadow: 0 1px 3px rgba(0, 0, 0, 0.25); }
	.profile-avatar-button { position: relative; display: grid; flex: 0 0 2.75rem; aspect-ratio: 1; place-items: center; width: 2.75rem; height: 2.75rem; padding: 0; border-radius: 50%; cursor: pointer; overflow: hidden; }
	.profile-avatar { display: grid; flex: 0 0 auto; aspect-ratio: 1; width: 1.3rem; height: 1.3rem; place-items: center; }
	.profile-avatar-image { display: block; flex: 0 0 auto; aspect-ratio: 1; width: 100%; height: 100%; object-fit: cover; border-radius: 50%; }

	/* Dropdown panel: minimalist light theme with subtle border + smooth transitions */
	.profile-dropdown { position: absolute; top: calc(100% + 0.85rem); right: 0; width: 12rem; background: #ffffff; color: #1f2937; border: 1px solid #e5e9f0; border-radius: 0.85rem; box-shadow: 0 14px 32px rgba(15, 23, 42, 0.16); padding: 0.4rem; z-index: 60; }
	.profile-dropdown-item { display: flex; align-items: center; gap: 0.5rem; width: 100%; padding: 0.55rem 0.65rem; border: 0; border-radius: 0.6rem; background: transparent; color: #1f2937; font-size: 0.8rem; font-weight: 700; text-align: left; text-decoration: none; cursor: pointer; transition: background 120ms ease, color 120ms ease; }
	.profile-dropdown-item svg { width: 1.05rem; height: 1.05rem; flex-shrink: 0; }
	.profile-dropdown-item:hover { background: #f1f5f9; }
	.logout-item { color: #dc2626; }
	.logout-item:hover { background: #fef2f2; color: #b91c1c; }

	:global(html[data-theme='dark'] .profile-dropdown) { background: #172640; border-color: #334866; box-shadow: 0 14px 32px rgba(0, 0, 0, 0.4); }
	:global(html[data-theme='dark'] .profile-dropdown-item) { color: #edf4ff; }
	:global(html[data-theme='dark'] .profile-dropdown-item:hover) { background: #223957; }
	:global(html[data-theme='dark'] .logout-item) { color: #fca5a5; }
	:global(html[data-theme='dark'] .logout-item:hover) { background: #3b1f24; color: #fecaca; }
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
	:global(html[data-theme='light'] .site-header) { background: #ffffff !important; color: #07152d !important; border-bottom: 1px solid #d9e2ec; box-shadow: 0 2px 10px rgba(7, 21, 45, 0.08); }
	:global(html[data-theme='light'] .site-header.landing-header) { background: rgba(234, 242, 252, 0.8) !important; color: #0c2340 !important; border-bottom: 1px solid rgba(125, 161, 205, 0.3) !important; box-shadow: 0 4px 16px rgba(12, 35, 64, 0.04) !important; backdrop-filter: blur(14px); }
	:global(html[data-theme='light'] .site-header.shop-header) { background: rgba(234, 242, 252, 0.8) !important; color: #0c2340 !important; border-bottom: 1px solid rgba(125, 161, 205, 0.3) !important; box-shadow: 0 4px 16px rgba(12, 35, 64, 0.04) !important; backdrop-filter: blur(14px); }
	:global(html[data-theme='light'] .site-header.catalog-header) { background: rgba(234, 242, 252, 0.8) !important; color: #0c2340 !important; border-bottom: 1px solid rgba(125, 161, 205, 0.3) !important; box-shadow: 0 4px 16px rgba(12, 35, 64, 0.04) !important; backdrop-filter: blur(14px); }
	:global(html[data-theme='light'] .site-header > div > a) { color: #07152d !important; }
	:global(html[data-theme='light'] .site-header nav:not(.mobile-menu-panel)) { background: #dbeafe !important; border-color: #93c5fd !important; box-shadow: none; }
	:global(html[data-theme='light'] .site-header nav a), :global(html[data-theme='light'] .site-header nav button) { color: #1d4ed8 !important; }
	:global(html[data-theme='dark'] .site-header) { background: #090d16 !important; }
	:global(html[data-theme='dark'] .site-header.landing-header) { background: rgba(11, 17, 32, 0.8) !important; color: #f1f5f9 !important; border-bottom: 1px solid rgba(148, 163, 184, 0.12) !important; box-shadow: 0 4px 16px rgba(2, 6, 23, 0.12) !important; backdrop-filter: blur(14px); }
	:global(html[data-theme='dark'] .site-header.shop-header) { background: rgba(11, 17, 32, 0.8) !important; color: #f1f5f9 !important; border-bottom: 1px solid rgba(148, 163, 184, 0.12) !important; box-shadow: 0 4px 16px rgba(2, 6, 23, 0.12) !important; backdrop-filter: blur(14px); }
	:global(html[data-theme='dark'] .site-header.catalog-header) { background: rgba(11, 17, 32, 0.8) !important; color: #f1f5f9 !important; border-bottom: 1px solid rgba(148, 163, 184, 0.12) !important; box-shadow: 0 4px 16px rgba(2, 6, 23, 0.12) !important; backdrop-filter: blur(14px); }
	.nav-active-indicator { position: absolute; z-index: 0; top: .3125rem; bottom: .3125rem; left: .3125rem; width: calc(50% - .4375rem); border-radius: 9999px; background: #ffffff; box-shadow: 0 1px 3px rgba(15, 23, 42, .16); opacity: 0; pointer-events: none; transform: translateX(0); transition: transform 300ms cubic-bezier(.22, 1, .36, 1), opacity 180ms ease; }
	.nav-active-indicator.nav-active { opacity: 1; }
	.nav-active-indicator.shop-active { transform: translateX(calc(100% + .25rem)); }
	.nav-active-indicator.single { width: calc(100% - .625rem); }
	:global(.landing-header .cart-count-badge) { border-color: #e6f0fa !important; }
	:global(html[data-theme='dark'] .landing-header .cart-count-badge) { border-color: #0f172a !important; }
	:global(html[data-theme='dark'] .site-header nav:not(.mobile-menu-panel)) { background: rgba(30, 58, 138, 0.35) !important; border-color: rgba(96, 165, 250, 0.35) !important; }
	.mobile-menu-layer { position: fixed; z-index: 60; inset: 0; }
	.mobile-menu-backdrop { position: absolute; inset: 0; width: 100%; height: 100%; border: 0; background: rgba(2, 6, 23, 0.58); }
	.mobile-menu-panel { position: absolute; inset: 0 auto 0 0; display: flex; box-sizing: border-box; width: min(21rem, 88vw); height: 100vh; height: 100dvh; flex-direction: column; gap: .55rem; overflow-y: auto; overscroll-behavior: contain; border-right: 1px solid #26354d; background: #080f1f; padding: max(1rem, env(safe-area-inset-top)) 1rem max(1rem, env(safe-area-inset-bottom)); color: #f8fafc; box-shadow: 12px 0 32px rgba(0, 0, 0, .3); animation: mobile-drawer-enter 180ms ease-out both; }
	.mobile-menu-link { display: flex; min-height: 2.75rem; align-items: center; border-radius: .6rem; padding: .65rem .75rem; color: inherit; font-size: .9rem; font-weight: 650; text-decoration: none; transition: background 120ms ease, color 120ms ease; }
	.mobile-menu-link:hover { background: #172b4d; color: #bfdbfe; }
	.mobile-menu-link:active { background: #294574; color: #fff; }
	.mobile-menu-search { margin-bottom: .35rem; }
	.mobile-menu-search-input { box-sizing: border-box; width: 100%; min-height: 2.75rem; border: 1px solid #334155; border-radius: .65rem; background: #101d35; padding: .65rem .8rem; color: #f8fafc; font: inherit; font-size: .85rem; }
	.mobile-menu-search-input::placeholder { color: #94a3b8; }
	.mobile-menu-toggle { flex: 0 0 2.75rem; width: 2.75rem; height: 2.75rem; place-items: center; }
	.cart-icon-button { display: grid; flex: 0 0 2.5rem; width: 2.5rem; height: 2.5rem; aspect-ratio: 1; place-items: center; border-radius: 50%; }
	.cart-count-badge { flex: 0 0 1rem; width: 1rem; height: 1rem; aspect-ratio: 1; }
	:global(html[data-theme='light'] .mobile-menu-panel) { border-color: #cbd5e1; background: #f8fafc; color: #0f172a; box-shadow: 12px 0 32px rgba(15, 23, 42, .2); }
	:global(html[data-theme='light'] .mobile-menu-link) { color: #0f172a; }
	:global(html[data-theme='light'] .mobile-menu-link:hover) { background: #dbeafe; color: #1d4ed8; }
	:global(html[data-theme='light'] .mobile-menu-link:active) { background: #bfdbfe; color: #1d4ed8; }
	:global(html[data-theme='light'] .mobile-menu-search-input) { border-color: #cbd5e1; background: #fff; color: #0f172a; }
	:global(html[data-theme='light'] .mobile-menu-search-input::placeholder) { color: #64748b; }
	:global(html[data-theme='dark'] .mobile-menu-panel) { border-color: #334866; background: #080f1f; color: #edf4ff; }
	:global(html[data-theme='dark'] .mobile-menu-link) { color: #edf4ff; }
	:global(html[data-theme='dark'] .mobile-menu-link:hover) { background: #223957; color: #bfdbfe; }
	:global(html[data-theme='dark'] .mobile-menu-link:active) { background: #294574; color: #fff; }
	:global(html[data-theme='dark'] .mobile-menu-search-input) { border-color: #415878; background: #101d35; color: #edf4ff; }
	@keyframes mobile-drawer-enter { from { transform: translateX(-100%); } to { transform: translateX(0); } }
	@media (prefers-reduced-motion: reduce) { .mobile-menu-panel { animation: none; } }
	@media (max-width: 560px) {
		:global(.site-header > div) { gap: .35rem; padding-right: .625rem; padding-left: .625rem; }
		:global(.site-header.landing-header > div), :global(.site-header.shop-header > div) { padding-right: 1.5rem; padding-left: 1.5rem; }
		:global(.site-header > div > .ml-auto) { gap: .5rem; }
		:global(.site-header .student-id-badge) { display: none; }
		:global(.site-header .site-brand) { font-size: clamp(.8rem, 4vw, .95rem) !important; letter-spacing: .04em !important; }
	}
	@media (max-width: 767px) {
		:global(.site-header a[aria-label='Purchase history']) { display: none; }
	}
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
		class="{isStorefront ? 'bg-transparent' : 'bg-zinc-50'}"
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
