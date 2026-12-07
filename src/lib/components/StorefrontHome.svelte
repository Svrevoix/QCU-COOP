<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { getContext } from 'svelte';
	import AppearanceSelector from '$lib/components/AppearanceSelector.svelte';
	import { addToCart, cartPieceCount, initializeProductStocks, productStocks } from '$lib/cart';
	import type { Product, ProductCategory } from '$lib/products';
	import { handleImageError } from '$lib/imageFallback';

	let { data } = $props();
	let showProfileMenu = $state(false);
	let profileMenuContainer = $state<HTMLDivElement>();
	let openFaq = $state<number | null>(null);
	let heroTiltX = $state(0);
	let heroTiltY = $state(0);
	let cartFeedback = $state('');
	const requestLogoutConfirmation = getContext<() => void>('requestLogoutConfirmation');
	const availableStock = (product: Product) => $productStocks[product.id] ?? product.stock;
	$effect(() => {
		initializeProductStocks(data.products as Product[]);
	});

	const categoryCatalog: { id: ProductCategory; label: string; icon: string }[] = [
		{ id: 'supplies', label: 'School & Office', icon: 'pencil' },
		{ id: 'uniforms', label: 'Uniforms', icon: 'shirt' },
		{ id: 'merchandise', label: 'QCU Merchandise', icon: 'sparkles' },
		{ id: 'food', label: 'Food & Snacks', icon: 'cup' },
		{ id: 'care', label: 'Personal Care', icon: 'heart' },
		{ id: 'bags', label: 'Bags & Accessories', icon: 'bag' },
		{ id: 'textbooks', label: 'Textbooks', icon: 'book' },
		{ id: 'operations', label: 'Co-op Services', icon: 'hand' }
	];
	const categories = categoryCatalog;

	let featuredProducts = $derived.by(() => {
		const products = data.products as Product[];
		return products.filter((product) => product.featured).slice(0, 4);
	});

	const isLoggedIn = $derived(Boolean(page.data.user));
	const homeHref = $derived(
		page.data.user?.role === 'student'
			? '/student'
			: page.data.user?.role === 'teacher'
				? '/professor'
				: '/guest'
	);
	const displayedId = $derived(page.data.user?.id ?? '');
	const faqs = [
		{
			question: 'Can guests place an order?',
			answer: 'Guests can browse the catalog. Sign in with a customer account to add products to your cart and submit an order request.'
		},
		{
			question: 'Where do I pick up my order?',
			answer: 'Customer orders are collected at the Coop Office in the Bautista Building Basement. Your order history shows the latest status and pickup QR when available.'
		},
		{
			question: 'Where can I check my order status?',
			answer: 'Open Purchase History while signed in to see order details and the current status recorded by the Coop.'
		}
	];
	const categoryHref = (category: ProductCategory) => `/shop?category=${category}`;
	const loginHref = '/login?redirect=%2Fshop';
	const productHref = (product: Product) =>
		`/products?category=${product.category}&query=${encodeURIComponent(product.name)}&preview=1`;
	const formatPrice = (price: number) =>
		new Intl.NumberFormat('en-PH', {
			style: 'currency',
			currency: 'PHP',
			minimumFractionDigits: 2
		}).format(price);

	function addFeaturedProduct(product: Product) {
		const stock = availableStock(product);
		if (stock !== undefined && stock <= 0) {
			cartFeedback = `${product.name} is currently out of stock.`;
			return;
		}
		if (product.variants?.length || product.price === undefined) {
			void goto(productHref(product));
			return;
		}

		try {
			const result = addToCart({
				productId: product.id,
				name: product.name,
				image: product.image,
				variant: product.size ?? 'One size',
				sku: product.sku,
				unitPrice: product.price,
				quantity: 1,
				category: product.category,
				stock
			});
			cartFeedback = result.message ?? `${result.added} item added to your cart.`;
		} catch (cause) {
			cartFeedback = cause instanceof Error ? cause.message : 'The product could not be added to your cart.';
		}
	}

	function handleHeroArtPointerMove(event: PointerEvent) {
		if (event.pointerType === 'touch') return;
		const bounds = (event.currentTarget as HTMLDivElement).getBoundingClientRect();
		if (!bounds.width || !bounds.height) return;
		heroTiltX = ((event.clientY - bounds.top) / bounds.height - 0.5) * -8;
		heroTiltY = ((event.clientX - bounds.left) / bounds.width - 0.5) * 8;
	}

	function resetHeroArtTilt() {
		heroTiltX = 0;
		heroTiltY = 0;
	}

	function revealCategoryCard(node: HTMLElement) {
		if (
			typeof IntersectionObserver === 'undefined' ||
			window.matchMedia('(prefers-reduced-motion: reduce)').matches
		) {
			return;
		}

		node.classList.add('category-card-reveal-pending');
		node.inert = true;
		let revealTimeout: number | undefined;
		const observer = new IntersectionObserver(
			(entries) => {
				if (!entries.some((entry) => entry.isIntersecting)) return;
				observer.unobserve(node);
				const delay = Number(node.dataset.revealDelay ?? 0);
				revealTimeout = window.setTimeout(() => {
					node.classList.remove('category-card-reveal-pending');
					node.inert = false;
				}, delay);
			},
			{ threshold: 0.14, rootMargin: '0px 0px -6% 0px' }
		);
		observer.observe(node);

		return {
			destroy() {
				observer.disconnect();
				if (revealTimeout !== undefined) window.clearTimeout(revealTimeout);
				node.classList.remove('category-card-reveal-pending');
				node.inert = false;
			}
		};
	}
</script>

<svelte:head>
	<title>QCU Coop Store | Your campus essentials</title>
	<meta
		name="description"
		content="Browse QCU Coop uniforms, school supplies, merchandise, and everyday essentials."
	/>
</svelte:head>

<svelte:window
	onclick={(event) => {
		const target = event.target;
		if (showProfileMenu && profileMenuContainer && target instanceof Node && !profileMenuContainer.contains(target)) {
			showProfileMenu = false;
		}
	}}
	onkeydown={(event) => {
		if (event.key === 'Escape') showProfileMenu = false;
	}}
/>

<div class="storefront-landing">
	<div class="landing-nav-wrap">
		<nav class="landing-nav" aria-label="Main navigation">
			<a href={homeHref} class="landing-brand" aria-label="QCU Coop Store home">
				<img class="landing-logo-light" src="/images/logo/qcu_cooplogo-light-mode_bg.png" alt="" aria-hidden="true" />
				<img class="landing-logo-dark" src="/images/logo/qcu_cooplogo-dark-mode_bg.jpeg" alt="" aria-hidden="true" />
				<span>COOP STORE</span>
			</a>
			<div class="landing-nav-links">
				<a href={homeHref} aria-current="page">Home</a>
				<a href="/shop">Shop</a>
			</div>
			{#if isLoggedIn}
				{#if displayedId}<span class="landing-id">{displayedId}</span>{/if}
				<div class="landing-profile-menu-container" bind:this={profileMenuContainer}>
					<button
						type="button"
						class="landing-icon-link"
						aria-haspopup="menu"
						aria-expanded={showProfileMenu}
						aria-label="Open profile menu"
						onclick={() => (showProfileMenu = !showProfileMenu)}
					>
						<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
							<circle cx="12" cy="8" r="4" />
							<path d="M4 21c0-4 4-6 8-6s8 2 8 6" />
						</svg>
					</button>
					{#if showProfileMenu}
						<div class="landing-profile-dropdown" role="menu">
							<a href="/account" role="menuitem" class="landing-profile-dropdown-item" onclick={() => (showProfileMenu = false)}>
								<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="8" r="3.5"/><path stroke-linecap="round" d="M5 20c1.2-3.6 4.2-5.5 7-5.5s5.8 1.9 7 5.5"/></svg>
								<span>Settings</span>
							</a>
							<button
								type="button"
								role="menuitem"
								class="landing-profile-dropdown-item landing-profile-dropdown-logout"
								onclick={() => {
									showProfileMenu = false;
									requestLogoutConfirmation();
								}}
							>
								<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path stroke-linecap="round" stroke-linejoin="round" d="M16 17l5-5-5-5"/><path stroke-linecap="round" d="M21 12H9"/></svg>
								<span>Log out</span>
							</button>
						</div>
					{/if}
				</div>
				<a class="landing-cart-link" href="/cart" aria-label={`Cart, ${$cartPieceCount} items`}>
					<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
						<path d="M3 4h2l2.2 11.2a2 2 0 0 0 2 1.6h8.2a2 2 0 0 0 2-1.6L21 8H6" />
						<circle cx="10" cy="20" r="1" />
						<circle cx="18" cy="20" r="1" />
					</svg>
					<span>{$cartPieceCount}</span>
				</a>
				<a class="landing-history-link" href="/orders" aria-label="Purchase History" title="Purchase History">
					<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
						<path stroke-linecap="round" stroke-linejoin="round" d="M6 3h12v18l-6-3-6 3V3Z" />
						<path stroke-linecap="round" d="M9 8h6M9 12h6" />
					</svg>
				</a>
			{:else}
				<a class="landing-login" href="/login">Log in</a>
			{/if}
			<AppearanceSelector />
		</nav>
	</div>

	<section class="hero">
		<div class="ambient-icons" aria-hidden="true">
			<svg class="ambient-icon ambient-icon-one" viewBox="0 0 48 48"><path d="m9 35 4-11L31 6l11 11-18 18-11 4 4-11M28 9l11 11M13 24l11 11" /></svg>
			<svg class="ambient-icon ambient-icon-two" viewBox="0 0 48 48"><path d="M7 10h34v31H7zM14 7h27M14 17h19M14 24h19M14 31h12" /></svg>
			<svg class="ambient-icon ambient-icon-three" viewBox="0 0 48 48"><path d="m24 4 5.2 13.8L44 24l-14.8 6.2L24 44l-5.2-13.8L4 24l14.8-6.2L24 4Z" /></svg>
		</div>
		<div class="hero-copy">
			<p class="eyebrow"><span></span> QCU CONSUMERS COOPERATIVE</p>
			<h1>Your campus store,<br /><span>at your fingertips.</span></h1>
			<p class="hero-description">
				Browse QCU uniforms, school supplies, and everyday essentials from your campus cooperative.
				Find what you need, then arrange your order through the store.
			</p>
			<div class="hero-actions">
				<a class="button button-gold" href={isLoggedIn ? '/shop' : loginHref}>
					{isLoggedIn ? 'Shop now' : 'Log in to shop'} <span aria-hidden="true">→</span>
				</a>
				<a class="button button-outline" href="/shop">Explore the catalog</a>
			</div>
			<div class="hero-note">
				<span class="note-mark" aria-hidden="true">✦</span>
				<span>Shop local. Support your QCU cooperative.</span>
			</div>
		</div>

		<div
			class="hero-art"
			role="group"
			aria-label="Featured products from the QCU Coop catalog"
			style={`--hero-tilt-x: ${heroTiltX}deg; --hero-tilt-y: ${heroTiltY}deg`}
			onpointermove={handleHeroArtPointerMove}
			onpointerleave={resetHeroArtTilt}
		>
			<div class="art-glow" aria-hidden="true"></div>
			<div class="orbit orbit-one" aria-hidden="true"></div>
			<div class="orbit orbit-two" aria-hidden="true"></div>
			{#if featuredProducts.length}
				{#each featuredProducts.slice(0, 3) as product, index (product.id)}
					<a
						class="art-card art-card-{index + 1}"
						href={isLoggedIn ? productHref(product) : loginHref}
						aria-label={`View ${product.name}`}
					>
						<div class="art-image">
							{#if product.image}
								<img
									src={product.image}
									alt={product.name}
									onerror={(event) => handleImageError(event, product.name)}
								/>
							{:else}
								<span class="no-image" aria-label={`No image available for ${product.name}`}
									>QCU</span
								>
							{/if}
						</div>
						<div class="art-caption">
							<span>{product.name}</span>
							{#if product.price !== undefined}
								<strong>{formatPrice(product.price)}</strong>
							{/if}
						</div>
					</a>
				{/each}
			{:else}
				<div class="art-empty">
					<img class="landing-logo-light" src="/images/logo/qcu_cooplogo-light-mode_bg.png" alt="QCU Coop Store" />
					<img class="landing-logo-dark" src="/images/logo/qcu_cooplogo-dark-mode_bg.jpeg" alt="QCU Coop Store" />
					<span>Campus essentials, all in one place.</span>
				</div>
			{/if}
			<div class="art-label"><span></span> SHOP QCU COOP</div>
		</div>
		<div class="hero-bottom">
			<span>QCU COOP STORE</span>
			<span class="hero-bottom-line"></span>
			<span>MADE FOR CAMPUS LIFE</span>
		</div>
	</section>

	<section class="catalog-section" aria-labelledby="categories-heading">
		<div class="section-heading">
			<div>
				<p class="section-kicker">FIND YOUR EVERYDAY ESSENTIALS</p>
				<h2 id="categories-heading">Browse by category</h2>
			</div>
			<a class="text-link" href="/shop">Explore all categories <span aria-hidden="true">↗</span></a>
		</div>
		<div class="category-grid">
			{#each categories as category, index (category.id)}
				{@const categoryCount = data.products.filter(
					(product: Product) => product.category === category.id
				).length}
				<a
					class="category-card"
					href={categoryHref(category.id)}
					use:revealCategoryCard
					data-reveal-delay={index * 70}
				>
					<span class="category-icon" aria-hidden="true">
						{#if category.icon === 'pencil'}
							<svg viewBox="0 0 24 24"><path d="m4 20 4-1L19 8l-3-3L5 16zM14 7l3 3" /></svg>
						{:else if category.icon === 'shirt'}
							<svg viewBox="0 0 24 24"><path d="m8 3 4 2 4-2 5 4-3 3-2-1v12H8V9l-2 1-3-3z" /></svg>
						{:else if category.icon === 'sparkles'}
							<svg viewBox="0 0 24 24"><path d="m12 3 2 6 6 2-6 2-2 6-2-6-6-2 6-2zM19 17v4M17 19h4" /></svg>
						{:else if category.icon === 'cup'}
							<svg viewBox="0 0 24 24"><path d="M5 8h14l-1 13H6L5 8zM7 8V5a2 2 0 0 1 2-2m3 5V3m3 5V5a2 2 0 0 0-2-2" /></svg>
						{:else if category.icon === 'heart'}
							<svg viewBox="0 0 24 24"><path d="M20.8 8.8c0 5-8.8 11-8.8 11s-8.8-6-8.8-11a4.8 4.8 0 0 1 8.8-2.6 4.8 4.8 0 0 1 8.8 2.6Z" /></svg>
						{:else if category.icon === 'bag'}
							<svg viewBox="0 0 24 24"><path d="M5 9h14v12H5zM8 9V7a4 4 0 0 1 8 0v2M9 14h6" /></svg>
						{:else if category.icon === 'book'}
							<svg viewBox="0 0 24 24"><path d="M12 6C9 4 6 4 3 5v14c3-1 6-1 9 1 3-2 6-2 9-1V5c-3-1-6-1-9 1zM12 6v14" /></svg>
						{:else}
							<svg viewBox="0 0 24 24"><path d="M3 17h4l4 2 9-4c0-2-2-2-3-2l-4 1h2M3 14v7M15 3a3 3 0 1 0 0 6 3 3 0 0 0 0-6z" /></svg>
						{/if}
					</span>
					<span class="category-name">{category.label}</span>
					<span class="category-count">
						{#if categoryCount === 0}
							Coming soon
						{:else}
							{categoryCount} {categoryCount === 1 ? 'item' : 'items'}
						{/if}
					</span>
					<span class="category-arrow" aria-hidden="true">↗</span>
				</a>
			{/each}
		</div>
	</section>

	<section class="featured-section" aria-labelledby="featured-heading">
		<div class="section-heading">
			<div>
				<p class="section-kicker">FROM THE LIVE STORE CATALOG</p>
				<h2 id="featured-heading">Featured at the Coop</h2>
				<p class="section-description">
					Products shown here come from the current store catalog. Availability and prices may
					change.
				</p>
			</div>
			<a class="button button-dark" href="/shop">View the store <span aria-hidden="true">→</span></a
			>
		</div>

		{#if featuredProducts.length}
			<div class="product-grid">
				{#each featuredProducts as product (product.id)}
					{@const stock = availableStock(product)}
					<article class="product-card">
						<a
							class="product-image"
							href={isLoggedIn ? productHref(product) : loginHref}
							aria-label={`View ${product.name}`}
						>
							{#if product.image}
								<img
									src={product.image}
									alt={product.name}
									loading="lazy"
									onerror={(event) => handleImageError(event, product.name)}
								/>
							{:else}
								<span class="no-image" aria-label={`No image available for ${product.name}`}
									>Image unavailable</span
								>
							{/if}
						</a>
						<div class="product-info">
							<div class="product-badges">
								<span class="product-category">
									{categories.find((category) => category.id === product.category)?.label ??
										'QCU Coop'}
								</span>
								{#if stock !== undefined}
									<span class:stock-out={stock <= 0} class="stock-indicator">
										{stock <= 0 ? 'Unavailable' : `${stock} in stock`}
									</span>
								{/if}
							</div>
							<div class="product-name-row">
								<h3>{product.name}</h3>
							</div>
							<p>{product.description?.trim() || 'Available through the QCU Coop Store.'}</p>
							<div class="product-card-bottom">
								<strong
									>{product.price !== undefined
										? formatPrice(product.price)
										: 'Price to be set'}</strong
								>
								{#if !isLoggedIn}
									<a class="product-cta" href={loginHref}>Log in to shop</a>
								{:else if stock !== undefined && stock <= 0}
									<button class="product-cta" type="button" disabled>Out of stock</button>
								{:else if product.variants?.length || product.price === undefined}
									<a class="product-cta" href={productHref(product)}>Choose options</a>
								{:else}
									<button
										class="product-cta"
										type="button"
										onclick={() => addFeaturedProduct(product)}
									>Add to cart</button>
								{/if}
							</div>
						</div>
					</article>
				{/each}
			</div>
			{#if cartFeedback}<p class="cart-feedback" role="status">{cartFeedback}</p>{/if}
		{:else}
			<div class="catalog-empty">
				<p>No featured items are available right now.</p>
				<a class="button button-dark" href="/shop">Visit the store</a>
			</div>
		{/if}
	</section>

	<section class="pickup-section" aria-labelledby="pickup-heading">
		<div class="pickup-copy">
			<p class="section-kicker">CLICK &amp; COLLECT · ORDER STATUS</p>
			<h2 id="pickup-heading">Reserve online.<br /><span>Pick up on campus.</span></h2>
			<p>
				Select the items you need and submit an order request. Once it is saved, your real order
				reference and pickup QR are available in your cart and purchase history.
			</p>
			<a class="text-link" href={isLoggedIn ? '/orders' : loginHref}>
				{isLoggedIn ? 'View purchase history' : 'Log in to start an order'}
				<span aria-hidden="true">↗</span>
			</a>
		</div>
		<div class="pickup-visual" aria-label="Decorative sample receipt and pickup pass">
			<div class="pickup-paper">
				<div class="paper-heading">
					<strong>QCU CONSUMERS COOPERATIVE</strong>
					<span>CAMPUS PICKUP</span>
				</div>
				<hr />
				<div class="paper-row"><span>01</span><strong>Browse the live catalog</strong></div>
				<div class="paper-row"><span>02</span><strong>Submit a real order request</strong></div>
				<div class="paper-row"><span>03</span><strong>Check your account for updates</strong></div>
				<hr />
				<div class="paper-total"><span>LOCATION</span><strong>Coop Office · Bautista Basement</strong></div>
				<div class="paper-stamp" aria-hidden="true">ON CAMPUS</div>
			</div>
			<div class="qr-pass">
				<strong class="qr-pass-title">PICKUP QR PASS</strong>
				<img
					src="/images/pickup-qr-sample.svg"
					alt="Static sample QR graphic for order QCU-2026"
					width="132"
					height="132"
				/>
				<strong class="qr-pass-order">ORDER #QCU-2026</strong>
				<p>Your coop, accessible — thank you for shopping with QCU Consumers Cooperative.</p>
			</div>
		</div>
	</section>

	<section class="store-banner" aria-label="Visit the QCU Coop Store">
		<img src="/images/logo/coop-cover-signup-login-sided.jpg" alt="QCU Coop Store" loading="lazy" />
		<div class="banner-shade"></div>
		<div class="banner-copy">
			<p class="section-kicker">ON CAMPUS, FOR CAMPUS</p>
			<h2>Shop local. Support QCU.</h2>
			<p>Visit the Coop Office at the Bautista Building Basement.</p>
		</div>
	</section>

	<section class="faq-section" aria-labelledby="faq-heading">
		<p class="section-kicker">GOOD TO KNOW BEFORE YOU SHOP</p>
		<h2 id="faq-heading">Frequently asked questions</h2>
		<div class="faq-list">
			{#each faqs as faq, index (faq.question)}
				<div class="faq-item">
					<button
						type="button"
						class="faq-trigger"
						aria-expanded={openFaq === index}
						onclick={() => (openFaq = openFaq === index ? null : index)}
					>
						<span>{faq.question}</span>
						<span class="faq-sign" aria-hidden="true">{openFaq === index ? '−' : '+'}</span>
					</button>
					{#if openFaq === index}
						<p class="faq-answer">{faq.answer}</p>
					{/if}
				</div>
			{/each}
		</div>
		<p class="store-note">
			Order details and availability are confirmed through the live store catalog and your account.
		</p>
	</section>

	<footer class="landing-footer">
		<div class="footer-brand">
			<img src="/images/logo/qcu_cooplogo-light-mode_bg.png" alt="QCU Consumers Cooperative" />
			<div>
				<strong>QCU COOP STORE</strong>
				<span>Your cooperative store at Quezon City University.</span>
			</div>
		</div>
		<div class="footer-links">
			<a href="/shop">Shop</a>
			<a href="https://qcu-mainhub.vercel.app/">About the Coop</a>
			{#if isLoggedIn}<a href="/orders">Purchase history</a>{/if}
			{#if isLoggedIn}
				<a href="/account">My account</a>
			{:else}
				<a href="/login">Log in / Sign up</a>
			{/if}
		</div>
		<p class="footer-copy">© {new Date().getFullYear()} QCU Consumers Cooperative</p>
	</footer>
</div>

<style>
	.landing-nav-wrap {
		position: sticky;
		top: 1rem;
		z-index: 50;
		display: flex;
		height: 0;
		justify-content: center;
	}

	.landing-nav {
		box-sizing: border-box;
		display: flex;
		width: max-content;
		max-width: calc(100% - 1.5rem);
		height: 3.75rem;
		align-items: center;
		gap: 0.4rem;
		border: 1px solid var(--landing-line);
		border-radius: 999px;
		background: color-mix(in srgb, var(--landing-bg) 86%, transparent);
		padding: 0 0.65rem;
		color: var(--landing-ink);
		box-shadow: 0 12px 34px rgba(0, 0, 0, 0.25);
		backdrop-filter: blur(14px);
		-webkit-backdrop-filter: blur(14px);
		animation: nav-drop 650ms cubic-bezier(0.2, 0.9, 0.3, 1.2) both;
	}

	.landing-brand {
		display: flex;
		flex: 0 0 auto;
		align-items: center;
		gap: 0.5rem;
		padding-right: 0.35rem;
		color: var(--landing-ink);
		font-size: 0.73rem;
		font-weight: 850;
		letter-spacing: 0.08em;
		text-decoration: none;
	}

	.landing-brand img {
		width: 3.2rem;
		height: 2rem;
		border-radius: 999px;
		background: var(--landing-surface);
		object-fit: contain;
	}

	.landing-brand .landing-logo-dark,
	.art-empty .landing-logo-dark {
		display: none;
	}

	:global(html[data-theme='dark']) .landing-brand .landing-logo-light,
	:global(html[data-theme='dark']) .art-empty .landing-logo-light {
		display: none;
	}

	:global(html[data-theme='dark']) .landing-brand .landing-logo-dark,
	:global(html[data-theme='dark']) .art-empty .landing-logo-dark {
		display: block;
	}

	.landing-nav-links {
		display: flex;
		align-items: center;
		gap: 0.25rem;
	}

	.landing-nav-links a,
	.landing-login {
		display: inline-flex;
		min-height: 2.5rem;
		align-items: center;
		justify-content: center;
		border-radius: 999px;
		padding: 0 0.85rem;
		color: var(--landing-ink);
		font-size: 0.75rem;
		font-weight: 750;
		text-decoration: none;
		white-space: nowrap;
	}

	.landing-nav-links a:hover,
	.landing-nav-links a[aria-current='page'] {
		background: var(--landing-button);
		color: var(--landing-button-ink);
	}

	.landing-login {
		min-height: 2.5rem;
		background: var(--landing-button);
		color: var(--landing-button-ink);
	}

	.landing-id {
		border-radius: 999px;
		background: var(--landing-button);
		padding: 0.45rem 0.7rem;
		color: var(--landing-button-ink);
		font-size: 0.7rem;
		font-weight: 800;
		white-space: nowrap;
	}

	.landing-icon-link,
	.landing-history-link,
	.landing-cart-link {
		position: relative;
		display: grid;
		width: 2.5rem;
		height: 2.5rem;
		flex: 0 0 auto;
		place-items: center;
		border: 1px solid var(--landing-line);
		border-radius: 50%;
		color: var(--landing-ink);
		text-decoration: none;
	}

	.landing-icon-link {
		cursor: pointer;
		background: transparent;
		padding: 0;
		font: inherit;
	}

	.landing-icon-link svg,
	.landing-history-link svg,
	.landing-cart-link svg {
		width: 1.15rem;
		height: 1.15rem;
	}

	.landing-icon-link:hover,
	.landing-history-link:hover,
	.landing-cart-link:hover {
		border-color: var(--landing-accent);
		color: var(--landing-accent);
	}

	.landing-profile-menu-container {
		position: relative;
		display: flex;
		flex: 0 0 auto;
	}

	.landing-profile-dropdown {
		position: absolute;
		top: calc(100% + 0.75rem);
		right: 0;
		z-index: 60;
		width: 12rem;
		border: 1px solid var(--card-border, var(--landing-line));
		border-radius: 0.85rem;
		background: var(--card-surface, var(--landing-surface));
		padding: 0.4rem;
		color: var(--text-primary, var(--landing-ink));
		box-shadow: 0 14px 32px rgba(15, 23, 42, 0.24);
		backdrop-filter: blur(16px);
	}

	.landing-profile-dropdown-item {
		display: flex;
		width: 100%;
		align-items: center;
		gap: 0.5rem;
		border: 0;
		border-radius: 0.6rem;
		background: transparent;
		padding: 0.6rem 0.65rem;
		color: var(--text-primary, var(--landing-ink));
		font: inherit;
		font-size: 0.8rem;
		font-weight: 700;
		text-align: left;
		text-decoration: none;
		cursor: pointer;
	}

	.landing-profile-dropdown-item:hover {
		background: var(--accent-soft, rgba(255, 255, 255, 0.1));
	}

	.landing-profile-dropdown-item svg {
		width: 1.05rem;
		height: 1.05rem;
		flex-shrink: 0;
	}

	.landing-profile-dropdown-logout {
		color: #dc2626;
	}

	.landing-cart-link span {
		position: absolute;
		top: -0.25rem;
		right: -0.25rem;
		display: grid;
		min-width: 1.15rem;
		height: 1.15rem;
		place-items: center;
		border-radius: 999px;
		background: var(--landing-button);
		padding: 0 0.15rem;
		color: var(--landing-button-ink);
		font-size: 0.58rem;
		font-weight: 850;
	}

	.storefront-landing {
		--landing-bg: #0a1126;
		--landing-ink: #f3f6ff;
		--landing-muted: #b7c5df;
		--landing-accent: #f4ce62;
		--landing-line: rgba(255, 255, 255, 0.15);
		--landing-surface: #17213f;
		--landing-surface-alt: #10203d;
		--landing-hero: radial-gradient(ellipse at 78% 45%, rgba(35, 83, 163, 0.32), transparent 46%), linear-gradient(125deg, #07152d 0%, #10203d 52%, #172746 100%);
		--landing-button: linear-gradient(110deg, #f2b824, #ffe27d, #f2a824);
		--landing-button-ink: #101d38;
		width: 100%;
		overflow: hidden;
		background: var(--landing-bg);
		color: var(--landing-ink);
	}

	:global(html[data-appearance='qcu-navy-gold']) .storefront-landing {
		--landing-bg: #07152d;
		--landing-ink: #f3f6ff;
		--landing-muted: #b7c5df;
		--landing-accent: #f4ce62;
		--landing-line: rgba(255, 255, 255, 0.15);
		--landing-surface: #17213f;
		--landing-surface-alt: #10203d;
		--landing-hero: radial-gradient(ellipse at 78% 45%, rgba(35, 83, 163, 0.32), transparent 46%), linear-gradient(125deg, #07152d 0%, #10203d 52%, #172746 100%);
		--landing-button: linear-gradient(110deg, #f2b824, #ffe27d, #f2a824);
		--landing-button-ink: #101d38;
	}

	:global(html[data-appearance='midnight-royal']) .storefront-landing {
		--landing-bg: #080a20;
		--landing-ink: #f4f4ff;
		--landing-muted: #b7b9d7;
		--landing-accent: #8bdcff;
		--landing-line: rgba(190, 196, 255, 0.17);
		--landing-surface: #11245c;
		--landing-surface-alt: #111329;
		--landing-hero: radial-gradient(ellipse at 78% 45%, rgba(81, 72, 196, 0.42), transparent 48%), linear-gradient(125deg, #080a20 0%, #161638 54%, #20204b 100%);
		--landing-button: linear-gradient(110deg, #635bda, #8bdbff);
		--landing-button-ink: #090c25;
	}

	:global(html[data-appearance='campus-sky-mist']) .storefront-landing {
		--landing-bg: #eff7ff;
		--landing-ink: #11264d;
		--landing-muted: #526785;
		--landing-accent: #1d5b9e;
		--landing-line: rgba(59, 106, 159, 0.18);
		--landing-surface: #ffffff;
		--landing-surface-alt: #e7f1fc;
		--landing-hero: radial-gradient(ellipse at 78% 42%, rgba(115, 178, 232, 0.4), transparent 48%), linear-gradient(125deg, #edf6ff 0%, #dcecff 54%, #f8fbff 100%);
		--landing-button: linear-gradient(110deg, #153d73, #2869a8);
		--landing-button-ink: #ffffff;
	}

	.hero {
		position: relative;
		isolation: isolate;
		display: grid;
		min-height: min(760px, 100svh);
		grid-template-columns: minmax(0, 0.92fr) minmax(0, 1.08fr);
		align-items: center;
		gap: clamp(2rem, 6vw, 6rem);
		overflow: hidden;
		padding: clamp(3.5rem, 8vw, 7rem) max(6vw, calc((100vw - 1200px) / 2)) 5rem;
		background: var(--landing-hero);
		color: var(--landing-ink);
	}

	.hero::before {
		position: absolute;
		inset: 0;
		background-image: radial-gradient(rgba(226, 236, 255, 0.34) 0.7px, transparent 0.7px);
		background-size: 24px 24px;
		mask-image: linear-gradient(90deg, transparent, #000 65%);
		opacity: 0.2;
		pointer-events: none;
		content: '';
	}

	.ambient-icons {
		position: absolute;
		inset: 0;
		z-index: 0;
		overflow: hidden;
		pointer-events: none;
	}

	.ambient-icon {
		position: absolute;
		width: clamp(2.5rem, 5vw, 4.5rem);
		fill: none;
		stroke: var(--landing-accent);
		stroke-width: 1.2;
		opacity: 0.16;
		animation: ambient-drift 8s ease-in-out infinite alternate;
	}

	.ambient-icon-one {
		top: 17%;
		left: 8%;
		animation-delay: -2s;
	}

	.ambient-icon-two {
		top: 22%;
		right: 9%;
		width: clamp(2.8rem, 6vw, 5rem);
		animation-delay: -5s;
	}

	.ambient-icon-three {
		right: 39%;
		bottom: 11%;
		width: clamp(2rem, 4vw, 3.2rem);
		animation-delay: -3.5s;
	}

	.hero-copy,
	.hero-art {
		position: relative;
		z-index: 1;
	}

	.hero-copy {
		max-width: 610px;
		animation: rise-in 650ms cubic-bezier(0.2, 0.8, 0.2, 1) both;
	}

	.eyebrow,
	.section-kicker {
		margin: 0;
		font-size: 0.68rem;
		font-weight: 850;
		letter-spacing: 0.19em;
	}

	.eyebrow {
		display: flex;
		align-items: center;
		gap: 0.7rem;
		color: var(--landing-accent);
	}

	.eyebrow span,
	.art-label span {
		width: 0.45rem;
		height: 0.45rem;
		border-radius: 50%;
		background: var(--landing-accent);
		box-shadow: 0 0 18px color-mix(in srgb, var(--landing-accent) 75%, transparent);
	}

	.hero h1 {
		margin: 1.5rem 0 1.25rem;
		font-size: clamp(2.5rem, 4.7vw, 4.8rem);
		font-weight: 850;
		letter-spacing: -0.065em;
		line-height: 1.02;
	}

	.hero h1 span,
	.pickup-copy h2 span {
		color: var(--landing-accent);
	}

	.hero-description {
		max-width: 34rem;
		margin: 0;
		color: var(--landing-muted);
		font-size: clamp(0.98rem, 1.35vw, 1.1rem);
		line-height: 1.8;
	}

	.hero-actions {
		display: flex;
		flex-wrap: wrap;
		gap: 0.8rem;
		margin-top: 2rem;
	}

	.button {
		display: inline-flex;
		min-height: 3rem;
		align-items: center;
		justify-content: center;
		gap: 0.65rem;
		border: 1px solid transparent;
		border-radius: 999px;
		padding: 0.75rem 1.25rem;
		font-size: 0.84rem;
		font-weight: 800;
		text-decoration: none;
		transition:
			transform 180ms ease,
			box-shadow 180ms ease,
			background 180ms ease;
	}

	.button:hover {
		transform: translateY(-2px);
	}

	.button-gold {
		background: var(--landing-button);
		box-shadow: 0 10px 24px rgba(227, 177, 42, 0.18);
		color: var(--landing-button-ink);
	}

	.button-gold:hover {
		box-shadow: 0 14px 30px rgba(227, 177, 42, 0.3);
		color: var(--landing-button-ink);
	}

	.button-outline {
		border-color: var(--landing-line);
		background: rgba(255, 255, 255, 0.04);
		color: var(--landing-ink);
	}

	.button-outline:hover {
		border-color: var(--landing-accent);
		color: var(--landing-accent);
	}

	.hero-note {
		display: flex;
		align-items: center;
		gap: 0.7rem;
		margin-top: 2.7rem;
		color: var(--landing-muted);
		font-size: 0.75rem;
		font-weight: 650;
	}

	.note-mark {
		color: var(--landing-accent);
		font-size: 1rem;
	}

	.hero-art {
		display: grid;
		min-height: 460px;
		place-items: center;
		perspective: 1000px;
		transform: rotateX(var(--hero-tilt-x, 0deg)) rotateY(var(--hero-tilt-y, 0deg));
		transform-style: preserve-3d;
		transition: transform 260ms ease-out;
		animation: hero-art-enter 800ms cubic-bezier(0.2, 0.8, 0.2, 1) 100ms both;
		will-change: transform;
	}

	.art-glow {
		position: absolute;
		width: min(75%, 440px);
		aspect-ratio: 1;
		border-radius: 50%;
		background: radial-gradient(
			circle,
			rgba(38, 94, 180, 0.44),
			rgba(17, 43, 91, 0.14) 60%,
			transparent 72%
		);
		filter: blur(6px);
	}

	.orbit {
		position: absolute;
		width: min(88%, 500px);
		aspect-ratio: 1;
		border: 1px solid rgba(183, 206, 245, 0.15);
		border-radius: 50%;
		transform: rotate(-20deg) scaleY(0.58);
	}

	.orbit-two {
		width: min(70%, 400px);
		border-color: color-mix(in srgb, var(--landing-accent) 24%, transparent);
		transform: rotate(38deg) scaleY(0.72);
	}

	.art-card {
		position: absolute;
		display: flex;
		width: clamp(150px, 17vw, 218px);
		flex-direction: column;
		gap: 0.65rem;
		border: 1px solid rgba(255, 255, 255, 0.7);
		border-radius: 1.25rem;
		background: linear-gradient(145deg, #fff, #edf4ff);
		padding: 0.8rem;
		box-shadow: 0 26px 56px rgba(0, 0, 0, 0.34);
		color: #102044;
		text-decoration: none;
		transition:
			transform 300ms cubic-bezier(0.2, 0.8, 0.2, 1),
			box-shadow 300ms ease;
	}

	.art-card:hover {
		z-index: 5;
		box-shadow: 0 32px 70px rgba(0, 0, 0, 0.45);
	}

	.art-card-1 {
		z-index: 3;
		transform: translate(-25%, -5%) rotate(-8deg);
		animation: float-left 6s ease-in-out infinite alternate;
	}

	.art-card-1:hover {
		transform: translate(-25%, -8%) rotate(-3deg) scale(1.04);
	}

	.art-card-2 {
		z-index: 2;
		transform: translate(47%, -22%) rotate(9deg) scale(0.88);
		animation: float-right 7s ease-in-out infinite alternate;
	}

	.art-card-2:hover {
		transform: translate(47%, -25%) rotate(4deg) scale(0.93);
	}

	.art-card-3 {
		z-index: 1;
		transform: translate(34%, 37%) rotate(-5deg) scale(0.78);
		animation: float-low 6.5s ease-in-out infinite alternate;
	}

	.art-card-3:hover {
		transform: translate(34%, 34%) rotate(0) scale(0.83);
	}

	.art-image {
		display: grid;
		grid-template-rows: minmax(0, 1fr);
		height: clamp(140px, 17vw, 210px);
		place-items: center;
		overflow: hidden;
		border-radius: 0.8rem;
		background:
			radial-gradient(circle at 50% 20%, #fff 0%, transparent 68%),
			linear-gradient(145deg, #eaf2ff, #dce8f8);
	}

	.art-image img,
	.product-image img {
		box-sizing: border-box;
		width: 100%;
		height: 100%;
		object-fit: contain;
		object-position: center;
		padding: 1rem;
	}

	.no-image {
		display: grid;
		width: 100%;
		height: 100%;
		place-items: center;
		color: #52617b;
		font-size: 0.75rem;
		font-weight: 750;
	}

	.art-caption {
		display: flex;
		min-width: 0;
		flex-direction: column;
		gap: 0.2rem;
		padding: 0 0.25rem 0.2rem;
	}

	.art-caption span {
		overflow: hidden;
		font-size: 0.75rem;
		font-weight: 800;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.art-caption strong {
		color: #52617b;
		font-size: 0.68rem;
	}

	.art-label {
		position: absolute;
		right: 2%;
		bottom: 3%;
		display: flex;
		align-items: center;
		gap: 0.55rem;
		color: #aab8d2;
		font-size: 0.62rem;
		font-weight: 800;
		letter-spacing: 0.17em;
	}

	.art-label span {
		width: 0.35rem;
		height: 0.35rem;
	}

	.art-empty {
		position: relative;
		z-index: 1;
		display: flex;
		width: min(75%, 350px);
		flex-direction: column;
		align-items: center;
		gap: 1rem;
		border: 1px solid rgba(255, 255, 255, 0.2);
		border-radius: 1.5rem;
		background: rgba(255, 255, 255, 0.08);
		padding: 2rem;
		color: #c3cee4;
		text-align: center;
	}

	.art-empty img {
		width: 190px;
		max-width: 100%;
		border-radius: 0.7rem;
	}

	.hero-bottom {
		position: absolute;
		right: max(6vw, calc((100vw - 1200px) / 2));
		bottom: 1.5rem;
		left: max(6vw, calc((100vw - 1200px) / 2));
		display: flex;
		align-items: center;
		gap: 1rem;
		color: #8091b0;
		font-size: 0.58rem;
		font-weight: 800;
		letter-spacing: 0.16em;
	}

	.hero-bottom-line {
		width: 3rem;
		height: 1px;
		background: #64799e;
	}

	.catalog-section,
	.featured-section,
	.pickup-section {
		width: min(1200px, calc(100% - 3rem));
		margin: 0 auto;
	}

	.catalog-section {
		padding: clamp(4rem, 8vw, 7rem) 0 2rem;
	}

	.section-heading {
		display: flex;
		align-items: end;
		justify-content: space-between;
		gap: 1.5rem;
		margin-bottom: 1.5rem;
	}

	.section-kicker {
		color: var(--landing-accent);
	}

	.section-heading h2,
	.pickup-copy h2 {
		margin: 0.55rem 0 0;
		color: var(--landing-ink);
		font-size: clamp(1.8rem, 3.2vw, 2.8rem);
		font-weight: 850;
		letter-spacing: -0.045em;
		line-height: 1.08;
	}

	.text-link {
		display: inline-flex;
		flex: 0 0 auto;
		align-items: center;
		gap: 0.5rem;
		color: var(--landing-accent);
		font-size: 0.8rem;
		font-weight: 800;
		text-decoration: none;
	}

	.text-link:hover {
		color: var(--landing-accent);
	}

	.category-grid {
		display: grid;
		grid-template-columns: repeat(4, minmax(0, 1fr));
		grid-auto-rows: 9.4rem;
		gap: 0.75rem;
	}

	.category-card {
		position: relative;
		display: flex;
		min-height: 0;
		flex-direction: column;
		align-items: flex-start;
		justify-content: space-between;
		overflow: hidden;
		border: 1px solid var(--landing-line);
		border-radius: 1.1rem;
		background: linear-gradient(145deg, var(--landing-surface), var(--landing-surface-alt));
		padding: 1.1rem;
		color: var(--landing-ink);
		text-decoration: none;
		transition:
			opacity 500ms ease,
			transform 400ms ease,
			border-color 200ms ease,
			box-shadow 200ms ease;
	}

	.category-card-reveal-pending {
		opacity: 0;
		transform: translateY(1.25rem) scale(0.98);
	}

	.category-card:hover {
		transform: translateY(-4px);
		border-color: var(--landing-accent);
		box-shadow: 0 16px 30px rgba(20, 42, 82, 0.1);
	}

	.category-icon {
		display: grid;
		width: 2.55rem;
		height: 2.55rem;
		place-items: center;
		border-radius: 0.85rem;
		background: color-mix(in srgb, var(--landing-accent) 15%, var(--landing-surface));
		color: var(--landing-accent);
		font-size: 1.15rem;
		font-weight: 900;
	}

	.category-icon svg {
		width: 1.45rem;
		height: 1.45rem;
		fill: none;
		stroke: currentColor;
		stroke-linecap: round;
		stroke-linejoin: round;
		stroke-width: 1.5;
	}

	.category-card:nth-child(1) {
		grid-column: span 2;
		grid-row: span 2;
	}

	.category-card:nth-child(1) .category-icon svg {
		width: 5.2rem;
		height: 5.2rem;
	}

	.category-card:nth-child(2) {
		grid-column: span 2;
	}

	.category-name {
		margin-top: 1rem;
		font-size: 0.92rem;
		font-weight: 850;
	}

	.category-count {
		margin-top: 0.3rem;
		color: var(--landing-muted);
		font-size: 0.68rem;
		font-weight: 650;
	}

	.category-arrow {
		position: absolute;
		right: 1rem;
		bottom: 1rem;
		color: var(--landing-accent);
		font-weight: 800;
	}

	.featured-section {
		padding: clamp(3rem, 6vw, 5rem) 0 clamp(4rem, 8vw, 7rem);
	}

	.section-description {
		margin: 0.7rem 0 0;
		color: var(--landing-muted);
		font-size: 0.84rem;
		line-height: 1.65;
	}

	.button-dark {
		background: var(--landing-button);
		color: var(--landing-button-ink);
	}

	.button-dark:hover {
		background: var(--landing-button);
		color: var(--landing-button-ink);
	}

	.product-grid {
		display: grid;
		grid-template-columns: repeat(4, minmax(0, 1fr));
		gap: 1rem;
	}

	.product-card {
		display: flex;
		min-width: 0;
		flex-direction: column;
		overflow: hidden;
		border: 1px solid var(--landing-line);
		border-radius: 1.1rem;
		background: var(--landing-surface);
		color: var(--landing-ink);
		box-shadow: 0 8px 26px rgba(23, 45, 83, 0.045);
		transition:
			transform 220ms ease,
			box-shadow 220ms ease;
	}

	.product-card:hover {
		transform: translateY(-4px);
		box-shadow: 0 18px 34px rgba(23, 45, 83, 0.13);
	}

	.product-image {
		position: relative;
		display: grid;
		grid-template-rows: minmax(0, 1fr);
		height: 180px;
		place-items: center;
		overflow: hidden;
		background: linear-gradient(145deg, var(--landing-surface-alt), var(--landing-surface));
	}

	.product-image img {
		transition: transform 250ms ease;
	}

	.product-card:hover .product-image img {
		transform: scale(1.04);
	}

	.product-category {
		display: inline-flex;
		max-width: calc(100% - 1.5rem);
		overflow: hidden;
		border: 1px solid rgba(23, 57, 110, 0.1);
		border-radius: 999px;
		background: color-mix(in srgb, var(--landing-accent) 10%, var(--landing-surface));
		padding: 0.35rem 0.6rem;
		color: var(--landing-accent);
		font-size: 0.58rem;
		font-weight: 800;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.product-badges {
		display: flex;
		min-width: 0;
		align-items: center;
		justify-content: space-between;
		gap: 0.5rem;
		margin-bottom: 0.7rem;
	}

	.product-info {
		display: flex;
		flex: 1;
		flex-direction: column;
		padding: 1rem;
	}

	.product-name-row {
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		gap: 0.5rem;
	}

	.product-name-row h3 {
		margin: 0;
		font-size: 0.9rem;
		font-weight: 850;
		line-height: 1.4;
	}

	.stock-indicator {
		flex: 0 0 auto;
		border-radius: 999px;
		background: rgba(36, 112, 68, 0.14);
		padding: 0.35rem 0.55rem;
		color: #58c58a;
		font-size: 0.58rem;
		font-weight: 800;
	}

	.stock-indicator.stock-out {
		background: rgba(180, 35, 24, 0.13);
		color: #ff7b82;
	}

	.product-info > p {
		display: -webkit-box;
		min-height: 3.2em;
		margin: 0.55rem 0 1rem;
		overflow: hidden;
		color: var(--landing-muted);
		font-size: 0.72rem;
		line-height: 1.6;
		line-clamp: 2;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
	}

	.product-card-bottom {
		display: grid;
		gap: 0.7rem;
		margin-top: auto;
		border-top: 1px solid var(--landing-line);
		padding-top: 0.85rem;
	}

	.product-card-bottom strong {
		color: var(--landing-ink);
		font-size: 0.9rem;
		font-weight: 850;
	}

	.product-cta {
		display: flex;
		width: 100%;
		min-height: 2.75rem;
		box-sizing: border-box;
		align-items: center;
		justify-content: center;
		border: 1px solid transparent;
		border-radius: 0.7rem;
		background: var(--landing-button);
		padding: 0.55rem 0.8rem;
		color: var(--landing-button-ink);
		font: inherit;
		font-size: 0.72rem;
		font-weight: 850;
		text-decoration: none;
		cursor: pointer;
		transition: filter 160ms ease, transform 160ms ease;
	}

	.product-cta:hover:not(:disabled) {
		transform: translateY(-2px);
		filter: brightness(1.08);
	}

	.product-cta:disabled {
		border-color: var(--landing-line);
		background: var(--landing-surface-alt);
		color: var(--landing-muted);
		cursor: not-allowed;
	}

	.cart-feedback {
		margin: 1rem 0 0;
		border: 1px solid var(--landing-line);
		border-radius: 0.75rem;
		background: var(--landing-surface);
		padding: 0.75rem 1rem;
		color: var(--landing-accent);
		font-size: 0.82rem;
		font-weight: 700;
	}

	.catalog-empty {
		display: grid;
		min-height: 190px;
		place-content: center;
		justify-items: center;
		gap: 1rem;
		border: 1px dashed var(--landing-line);
		border-radius: 1rem;
		color: var(--landing-muted);
	}

	.catalog-empty p {
		margin: 0;
	}

	.pickup-section {
		display: grid;
		grid-template-columns: 1fr 0.85fr;
		align-items: center;
		gap: clamp(2rem, 7vw, 7rem);
		padding: 0 0 clamp(4rem, 8vw, 7rem);
	}

	.pickup-copy h2 {
		margin-top: 0.75rem;
		font-size: clamp(2.2rem, 4.2vw, 3.8rem);
	}

	.pickup-copy h2 span {
		color: var(--landing-accent);
	}

	.pickup-copy > p:not(.section-kicker) {
		max-width: 34rem;
		margin: 1.1rem 0 1.25rem;
		color: var(--landing-muted);
		font-size: 0.9rem;
		line-height: 1.8;
	}

	.pickup-visual {
		position: relative;
		display: grid;
		min-height: 310px;
		place-items: center;
	}

	.pickup-paper {
		position: relative;
		width: min(100%, 340px);
		box-sizing: border-box;
		transform: rotate(2deg);
		background: #fffdf7;
		padding: 1.5rem 1.4rem;
		color: #1b2336;
		filter: drop-shadow(0 18px 30px rgba(0, 0, 0, 0.25));
		transition: transform 300ms cubic-bezier(0.2, 0.9, 0.3, 1.2);
	}

	.pickup-paper:hover {
		transform: rotate(0) scale(1.02);
	}

	.pickup-paper::after {
		position: absolute;
		right: 0;
		bottom: -0.7rem;
		left: 0;
		height: 0.75rem;
		background:
			linear-gradient(135deg, #fffdf7 25%, transparent 25%) -7px 0,
			linear-gradient(225deg, #fffdf7 25%, transparent 25%) -7px 0;
		background-size: 14px 14px;
		content: '';
	}

	.paper-heading {
		display: grid;
		gap: 0.35rem;
		color: #17213f;
		font-family: ui-monospace, 'Courier New', monospace;
		text-align: center;
	}

	.paper-heading strong {
		font-size: 0.72rem;
		letter-spacing: 0.1em;
	}

	.paper-heading span,
	.paper-total span {
		font-size: 0.61rem;
		font-weight: 800;
		letter-spacing: 0.1em;
	}

	.pickup-paper hr {
		border: 0;
		border-top: 2px dashed #c9ccd6;
		margin: 1rem 0;
	}

	.paper-row,
	.paper-total {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.8rem;
		padding: 0.45rem 0;
		font-family: ui-monospace, 'Courier New', monospace;
		font-size: 0.68rem;
	}

	.paper-row span {
		color: #9a7415;
		font-weight: 900;
	}

	.paper-row strong {
		text-align: right;
	}

	.paper-total {
		align-items: flex-start;
		font-size: 0.62rem;
	}

	.paper-total strong {
		max-width: 65%;
		text-align: right;
	}

	.paper-stamp {
		position: absolute;
		right: -0.3rem;
		bottom: 30%;
		transform: rotate(-13deg);
		border: 3px solid #c43333;
		border-radius: 0.35rem;
		padding: 0.35rem 0.5rem;
		color: #c43333;
		font-size: 0.8rem;
		font-weight: 900;
		letter-spacing: 0.13em;
		opacity: 0.72;
		pointer-events: none;
	}

	.qr-pass {
		position: absolute;
		z-index: 2;
		bottom: 0;
		left: -6px;
		display: grid;
		width: 200px;
		box-sizing: border-box;
		justify-items: center;
		transform: rotate(-7deg);
		border-radius: 18px;
		background: #fff;
		padding: 14px;
		color: #10214a;
		box-shadow: 0 24px 48px rgba(0, 0, 0, 0.4);
		animation: qr-float 6s ease-in-out infinite alternate;
	}

	.qr-pass:hover {
		transform: rotate(0) scale(1.05);
		animation-play-state: paused;
	}

	.qr-pass-title {
		font-size: 0.62rem;
		letter-spacing: 2px;
	}

	.qr-pass img {
		display: block;
		width: 132px;
		height: 132px;
		margin: 8px auto;
		image-rendering: pixelated;
	}

	.qr-pass-order {
		font-size: 0.82rem;
	}

	.qr-pass p {
		margin: 6px 0 0;
		border-top: 1px dashed #9aa3b8;
		padding-top: 6px;
		font-size: 0.56rem;
		line-height: 1.4;
		text-align: center;
	}

	@keyframes qr-float {
		from {
			translate: 0 -8px;
		}
		to {
			translate: 6px 10px;
		}
	}

	.store-banner {
		position: relative;
		width: min(1200px, calc(100% - 3rem));
		height: 300px;
		overflow: hidden;
		border-radius: 1.5rem;
		margin: 0 auto clamp(4rem, 8vw, 7rem);
	}

	.store-banner > img {
		width: 100%;
		height: 100%;
		object-fit: cover;
		object-position: center 32%;
		animation: slow-zoom 14s ease-in-out infinite alternate;
	}

	.banner-shade {
		position: absolute;
		inset: 0;
		background: linear-gradient(90deg, rgba(8, 14, 34, 0.88), rgba(8, 14, 34, 0.18));
	}

	.banner-copy {
		position: absolute;
		right: 1.5rem;
		bottom: 1.5rem;
		left: 1.5rem;
		color: #fff;
	}

	.banner-copy .section-kicker {
		color: var(--landing-accent);
	}

	.banner-copy h2 {
		margin: 0.55rem 0;
		font-size: clamp(1.5rem, 3vw, 2.2rem);
		font-weight: 850;
	}

	.banner-copy p:last-child {
		margin: 0;
		color: #e2e8f0;
		font-size: 0.8rem;
	}

	.faq-section {
		width: min(820px, calc(100% - 3rem));
		margin: 0 auto;
		padding-bottom: clamp(3rem, 6vw, 5rem);
	}

	.faq-section > h2 {
		margin: 0.55rem 0 1.1rem;
		color: var(--landing-ink);
		font-size: clamp(1.6rem, 3vw, 2.25rem);
		font-weight: 850;
		letter-spacing: -0.04em;
	}

	.faq-item {
		border-top: 1px solid var(--landing-line);
	}

	.faq-trigger {
		display: flex;
		width: 100%;
		min-height: 3.75rem;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
		border: 0;
		background: transparent;
		padding: 0.7rem 0.25rem;
		color: var(--landing-ink);
		font: inherit;
		font-size: 0.9rem;
		font-weight: 800;
		text-align: left;
		cursor: pointer;
	}

	.faq-sign {
		color: var(--landing-accent);
		font-size: 1.5rem;
	}

	.faq-answer {
		margin: 0;
		padding: 0 2.5rem 1.1rem 0.25rem;
		color: var(--landing-muted);
		font-size: 0.82rem;
		line-height: 1.75;
		animation: rise-in 300ms ease both;
	}

	.store-note {
		margin: 1.75rem 0 0;
		color: var(--landing-muted);
		font-size: 0.73rem;
		line-height: 1.7;
		text-align: center;
	}

	.landing-footer {
		display: flex;
		width: min(1200px, calc(100% - 3rem));
		align-items: center;
		justify-content: space-between;
		gap: 1.5rem;
		margin: 0 auto;
		border-top: 1px solid var(--landing-line);
		padding: 1.7rem 0 2rem;
	}

	.footer-brand {
		display: flex;
		align-items: center;
		gap: 0.75rem;
	}

	.footer-brand img {
		width: 3.6rem;
		height: 2.2rem;
		border-radius: 0.3rem;
		object-fit: contain;
	}

	.footer-brand div {
		display: flex;
		flex-direction: column;
		gap: 0.2rem;
	}

	.footer-brand strong {
		font-size: 0.73rem;
		letter-spacing: 0.08em;
	}

	.footer-brand span,
	.footer-copy {
		color: var(--landing-muted);
		font-size: 0.65rem;
	}

	.footer-links {
		display: flex;
		flex-wrap: wrap;
		gap: 1.1rem;
	}

	.footer-links a {
		color: var(--landing-muted);
		font-size: 0.7rem;
		font-weight: 750;
		text-decoration: none;
	}

	.footer-links a:hover {
		color: var(--landing-accent);
	}

	.footer-copy {
		margin: 0;
	}

	:global(html[data-appearance='campus-sky-mist']) .button-outline {
		background: rgba(255, 255, 255, 0.58);
	}

	:global(html[data-appearance='campus-sky-mist']) .hero-bottom {
		color: #526785;
	}

	:global(html[data-appearance='campus-sky-mist']) .hero-bottom-line {
		background: #7d9bbd;
	}

	:global(html[data-appearance='campus-sky-mist']) .product-category {
		border-color: rgba(23, 57, 110, 0.12);
		background: rgba(255, 255, 255, 0.94);
		color: #234571;
	}

	:global(html[data-appearance='campus-sky-mist']) .stock-indicator {
		color: #247044;
	}

	:global(html[data-appearance='campus-sky-mist']) .stock-indicator.stock-out {
		color: #b42318;
	}

	@keyframes rise-in {
		from {
			opacity: 0;
			transform: translateY(18px);
		}
		to {
			opacity: 1;
			transform: translateY(0);
		}
	}

	@keyframes float-left {
		from {
			margin-top: -0.5rem;
		}
		to {
			margin-top: 0.8rem;
		}
	}

	@keyframes float-right {
		from {
			margin-top: 0.3rem;
		}
		to {
			margin-top: -0.8rem;
		}
	}

	@keyframes float-low {
		from {
			margin-top: -0.4rem;
		}
		to {
			margin-top: 0.8rem;
		}
	}

	@keyframes nav-drop {
		from {
			opacity: 0;
			transform: translateY(-18px) scale(0.97);
		}
		to {
			opacity: 1;
			transform: translateY(0) scale(1);
		}
	}

	@keyframes hero-art-enter {
		from {
			opacity: 0;
		}
		to {
			opacity: 1;
		}
	}

	@keyframes ambient-drift {
		from {
			transform: translate3d(0, 0, 0) rotate(-8deg);
		}
		to {
			transform: translate3d(10px, -18px, 0) rotate(9deg);
		}
	}

	@keyframes slow-zoom {
		from {
			transform: scale(1);
		}
		to {
			transform: scale(1.05);
		}
	}

	@media (max-width: 900px) {
		.hero {
			grid-template-columns: 1fr 0.85fr;
			gap: 1.5rem;
			padding-right: 4vw;
			padding-left: 6vw;
		}

		.hero-art {
			min-height: 390px;
		}
		.art-card {
			width: clamp(138px, 21vw, 190px);
		}
		.art-image {
			height: clamp(130px, 19vw, 180px);
		}
		.category-grid,
		.product-grid {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
		.category-grid {
			grid-auto-rows: 9rem;
		}
	}

	@media (max-width: 650px) {
		.hero {
			min-height: auto;
			grid-template-columns: 1fr;
			gap: 0.5rem;
			padding: 3.5rem 1.25rem 4.5rem;
		}

		.hero h1 {
			font-size: clamp(2.6rem, 12vw, 4rem);
		}
		.hero-art {
			min-height: 350px;
			margin-top: 0.5rem;
		}
		.art-card {
			width: clamp(140px, 39vw, 190px);
		}
		.art-image {
			height: clamp(130px, 38vw, 170px);
		}
		.art-card-1 {
			transform: translate(-23%, -4%) rotate(-8deg);
		}
		.art-card-2 {
			transform: translate(38%, -20%) rotate(9deg) scale(0.86);
		}
		.art-card-3 {
			transform: translate(27%, 34%) rotate(-5deg) scale(0.76);
		}
		.art-label {
			right: 0;
			bottom: 1%;
		}
		.hero-bottom {
			right: 1.25rem;
			left: 1.25rem;
			font-size: 0.5rem;
		}
		.catalog-section,
		.featured-section,
		.pickup-section,
		.landing-footer {
			width: calc(100% - 2.5rem);
		}
		.section-heading {
			align-items: flex-start;
		}
		.section-heading > .text-link,
		.section-heading > .button {
			align-self: flex-end;
		}
		.section-heading h2 {
			font-size: 1.7rem;
		}
		.text-link {
			font-size: 0.7rem;
		}
		.category-grid {
			gap: 0.6rem;
		}
		.category-card {
			min-height: 0;
			padding: 0.85rem;
		}
		.category-card:nth-child(1) .category-icon svg {
			width: 3.8rem;
			height: 3.8rem;
		}
		.category-name {
			font-size: 0.8rem;
		}
		.product-grid {
			gap: 0.7rem;
		}
		.product-image {
			height: 155px;
		}
		.product-info {
			padding: 0.75rem;
		}
		.product-name-row {
			flex-direction: column;
		}
		.pickup-section {
			grid-template-columns: 1fr;
		}
		.pickup-visual {
			min-height: 290px;
			margin: 0 0.3rem;
		}
		.qr-pass {
			left: -0.2rem;
			width: 190px;
		}
		.store-banner {
			width: calc(100% - 2.5rem);
			height: 250px;
			border-radius: 1.1rem;
		}
		.faq-section {
			width: calc(100% - 2.5rem);
		}
		.banner-copy {
			right: 1rem;
			bottom: 1.1rem;
			left: 1rem;
		}
		.banner-shade {
			background: linear-gradient(0deg, rgba(8, 14, 34, 0.86), rgba(8, 14, 34, 0.12));
		}
		.faq-trigger {
			font-size: 0.82rem;
		}
		.landing-footer {
			align-items: flex-start;
			flex-wrap: wrap;
		}
		.footer-links {
			order: 3;
			width: 100%;
		}
		.footer-copy {
			align-self: center;
		}
	}

	@media (max-width: 540px) {
		.landing-nav {
			gap: 0.1rem;
			padding: 0 0.35rem;
		}
		.landing-brand {
			gap: 0.3rem;
			font-size: 0.62rem;
		}
		.landing-brand img {
			width: 2.5rem;
		}
		.landing-nav-links a,
		.landing-login {
			padding: 0 0.55rem;
			font-size: 0.68rem;
		}
		.hero-actions .button {
			width: 100%;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		:global(*),
		:global(*::before),
		:global(*::after) {
			scroll-behavior: auto !important;
			animation-duration: 0.01ms !important;
			animation-iteration-count: 1 !important;
			transition-duration: 0.01ms !important;
		}
		.category-card-reveal-pending {
			opacity: 1;
			transform: none;
		}
		.hero-art {
			animation: none;
			transform: none;
			transition: none;
		}
	}
</style>
