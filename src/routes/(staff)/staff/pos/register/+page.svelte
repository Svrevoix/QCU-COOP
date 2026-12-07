<script lang="ts">
	import { enhance } from '$app/forms';
	import { getContext, tick } from 'svelte';
	import type { PageData } from './$types';
	import { appearance, appearanceOptions } from '$lib/stores/theme';

	type Product = { id: number; sku: string; name: string; categoryId: number | null; price: number | null; size: string; stock: number; image: string | null };
	type CartLine = { product: Product; quantity: number };
	type Member = { id: string; displayId: string; name: string; role: string };
	type PickupOrder = { id: string; reference: string; customerId: string; customerName: string; total: number; stockReserved: boolean; createdAt: string; items: Array<{ productId: number; name: string; quantity: number; price: number }> };
	let { data, form }: { data: PageData; form?: { success?: boolean; message?: string } } = $props();
	const cashierSidebar = getContext<{
		collapsed: boolean;
		mobileOpen: boolean;
		toggleMobile: () => void;
		closeMobile: () => void;
	}>('cashierSidebar');
	let activeCategory = $state('all');
	let showFilters = $state(false);
	let search = $state('');
	let cart = $state<CartLine[]>([]);
	let customer = $state<Member | null>(null);
	let selectedPickupOrder = $state<PickupOrder | null>(null);
	let customerDialog = $state<HTMLDialogElement>();
	let paymentDialog = $state<HTMLDialogElement>();
	let searchInput = $state<HTMLInputElement>();
	let cashReceived = $state('');
	let notificationOpen = $state(false);
	let toast = $state('');
	let heldOrders = $state<CartLine[][]>([]);
	let lastHeldOrder = $state<CartLine[] | null>(null);
	let failedProductImageIds = $state<number[]>([]);
	const products = $derived(data.products as Product[]);
	const members = $derived(data.customers as Member[]);
	const pickupOrders = $derived(data.pickupOrders as PickupOrder[]);
	const activeAppearanceLabel = $derived(
		appearanceOptions.find((option) => option.value === $appearance)?.label ?? 'Midnight Royal'
	);
	const categories = $derived([{ id: 'all', label: 'All products' }, ...data.categories.map((category) => ({ id: String(category.id), label: category.category_name }))]);
	const categoryLabels = $derived(new Map(data.categories.map((category) => [category.id, category.category_name])));
	const filteredProducts = $derived(products.filter((product) => {
		const matchesCategory = activeCategory === 'all' || String(product.categoryId) === activeCategory;
		const matchesSearch = `${product.name} ${product.sku} ${categoryLabels.get(product.categoryId ?? -1) ?? 'Uncategorized'}`.toLowerCase().includes(search.trim().toLowerCase());
		return matchesCategory && matchesSearch;
	}));
	const itemCount = $derived(cart.reduce((sum, line) => sum + line.quantity, 0));
	const subtotal = $derived(cart.reduce((sum, line) => sum + (line.product.price ?? 0) * line.quantity, 0));
	const discount = $derived(customer ? Math.round(subtotal * 0.05 * 100) / 100 : 0);
	const total = $derived(Math.round((subtotal - discount) * 100) / 100);
	const chargeTotal = $derived(selectedPickupOrder?.total ?? total);
	const includedVat = $derived(total > 0 ? Math.round((total * 12 / 112) * 100) / 100 : 0);
	const cashChange = $derived(Math.max(0, Number(cashReceived || 0) - chargeTotal));
	const monthLabel = new Intl.DateTimeFormat('en', { month: 'long', year: 'numeric' }).format(new Date());
	const formatCurrency = (amount: number) => new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP' }).format(amount);

	function quantityFor(product: Product) {
		return cart.find((line) => line.product.id === product.id)?.quantity ?? 0;
	}

	function cycleAppearance() {
		const currentIndex = appearanceOptions.findIndex((option) => option.value === $appearance);
		const nextAppearance = appearanceOptions[(currentIndex + 1) % appearanceOptions.length];
		if (nextAppearance) appearance.set(nextAppearance.value);
	}

	function addToOrder(product: Product) {
		if (product.stock < 1 || product.price === null) return;
		const line = cart.find((item) => item.product.id === product.id);
		if (line) {
			if (line.quantity >= product.stock) return;
			cart = cart.map((item) => item.product.id === product.id ? { ...item, quantity: item.quantity + 1 } : item);
		} else {
			cart = [...cart, { product, quantity: 1 }];
		}
	}

	function updateQuantity(productId: number, change: number) {
		cart = cart.map((line) => line.product.id === productId ? { ...line, quantity: Math.min(line.product.stock, line.quantity + change) } : line).filter((line) => line.quantity > 0);
	}

	function removeFromOrder(productId: number) {
		cart = cart.filter((line) => line.product.id !== productId);
	}

	function holdOrder() {
		if (!cart.length) return;
		lastHeldOrder = cart.map((line) => ({ ...line }));
		heldOrders = [...heldOrders, lastHeldOrder];
		cart = [];
		toast = `Order held locally · ${heldOrders.length} held`;
	}

	function beginPickupCheckout(order: PickupOrder) {
		if (cart.length > 0) return;
		selectedPickupOrder = order;
		customer = members.find((member) => member.id === order.customerId) ?? null;
		cashReceived = '';
		paymentDialog?.showModal();
	}

	function restoreHeldOrder() {
		if (!lastHeldOrder) return;
		cart = lastHeldOrder;
		heldOrders = heldOrders.slice(0, -1);
		lastHeldOrder = heldOrders.at(-1) ?? null;
		toast = 'Held order restored.';
	}

	async function focusSearch() {
		await tick();
		searchInput?.focus();
	}
</script>

<svelte:window onkeydown={(event) => {
	if (event.key === 'Escape') {
		showFilters = false;
		cashierSidebar.closeMobile();
	}
}} />

<svelte:head>
	<title>Register | QCU Coop Cashier</title>
	<meta name="description" content="Cashier point-of-sale register connected to live store inventory." />
</svelte:head>

<main
	class="register-shell"
	class:collapsed={cashierSidebar.collapsed}
>
	<section class="register-main">
		<header class="register-topbar">
			<div class="topbar-title">
				<button
					class="mobile-menu-button"
					type="button"
					aria-label={cashierSidebar.mobileOpen ? 'Close navigation' : 'Open navigation'}
					aria-expanded={cashierSidebar.mobileOpen}
					aria-controls="cashier-sidebar"
					onclick={cashierSidebar.toggleMobile}
				>
					<svg viewBox="0 0 24 24" aria-hidden="true"
						><path
							d={cashierSidebar.mobileOpen ? 'm6 6 12 12M18 6 6 18' : 'M4 7h16M4 12h16M4 17h16'}
						/></svg
					>
				</button>
				<h1>Register</h1>
				<p><a href="/staff/pos">Cashier Workspace</a> / Point of Sale</p>
			</div>
			<div class="topbar-actions">
				<span class="register-state"><strong>Register 01</strong><span><i></i> Open</span></span>
				<span class="topbar-divider"></span>
				<button
					class="header-icon appearance-button"
					type="button"
					aria-label={`Change appearance. Current appearance: ${activeAppearanceLabel}`}
					title={`Change appearance: ${activeAppearanceLabel}`}
					onclick={cycleAppearance}
				>
					<svg viewBox="0 0 24 24" aria-hidden="true">
						<path d="M12 3a9 9 0 1 0 0 18h1.2a2.3 2.3 0 0 0 1.6-3.9 1.6 1.6 0 0 1 1.1-2.8H18a3 3 0 0 0 3-3c0-4.6-4-8.3-9-8.3Z" />
						<circle cx="7.5" cy="12" r="1" />
						<circle cx="10" cy="7.5" r="1" />
						<circle cx="15" cy="8" r="1" />
					</svg>
				</button>
				<div class="notification-wrap">
					<button
						class="header-icon"
						type="button"
						aria-label="Notifications"
						aria-expanded={notificationOpen}
						onclick={() => (notificationOpen = !notificationOpen)}
					>
						<svg viewBox="0 0 24 24" aria-hidden="true"
							><path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" /></svg
						>
					</button>
					{#if notificationOpen}<div class="notification-popover" role="status">
							No new register alerts.
						</div>{/if}
				</div>
				<span class="cashier-avatar">{data.cashierName.split(' ').map((part) => part[0]).join('').slice(0, 2).toUpperCase()}</span>
				<strong class="cashier-name">{data.cashierName}</strong>
			</div>
		</header>
		{#if form?.message}<div class:pos-error={!form.success} class:pos-success={form.success} role={form.success ? 'status' : 'alert'}>{form.message}</div>{/if}

		<div class="register-workspace">
			<section class="products-area" aria-labelledby="products-title">
				<header class="products-heading">
					<h2 id="products-title">Register Products</h2>
					<p>Tap items below to add to the current order</p>
				</header>
				{#if pickupOrders.length}
					<details class="pickup-orders">
						<summary><span>Customer pickup orders</span><strong>{pickupOrders.length} waiting</strong></summary>
						<div class="pickup-order-list">
							{#each pickupOrders as order (order.id)}
								<article class="pickup-order">
									<div class="pickup-order-copy">
										<strong>{order.reference} <span>· {order.customerName}</span>{#if !order.stockReserved}<em>Not reserved</em>{/if}</strong>
										<p>{order.items.map((item) => `${item.quantity}× ${item.name}`).join(', ')}</p>
									</div>
									<div class="pickup-order-actions">
										<strong>{formatCurrency(order.total)}</strong>
										<button type="button" class="pickup-charge" disabled={cart.length > 0} onclick={() => beginPickupCheckout(order)}>Complete pickup</button>
										<form
											method="POST"
											action="?/cancelPickupOrder"
											use:enhance
											onsubmit={(event) => {
												if (!confirm(`Cancel pickup ${order.reference}? Any reserved stock will be returned to the store.`)) {
													event.preventDefault();
												}
											}}
										>
											<input type="hidden" name="orderId" value={order.id} />
											<button type="submit" class="pickup-cancel">Cancel order</button>
										</form>
									</div>
								</article>
							{/each}
						</div>
					</details>
				{/if}
				<label class="product-search">
					<svg viewBox="0 0 24 24" aria-hidden="true"
						><circle cx="10.8" cy="10.8" r="6.3" /><path d="m16 16 4 4" /></svg
					>
					<input
						bind:this={searchInput}
						bind:value={search}
						placeholder="Search name or SKU..."
						aria-label="Search products by name or SKU"
					/>
					<button type="button" onclick={focusSearch}
						><svg viewBox="0 0 24 24" aria-hidden="true"
							><path d="M4 9V5h4m8 0h4v4M4 15v4h4m8 0h4v-4M8 12h8m-4-4v8" /></svg
						>Scan</button
					>
				</label>

				<div class="filter-toolbar">
					<button
						type="button"
						class="filter-trigger"
						onclick={() => (showFilters = true)}
						aria-expanded={showFilters}
						aria-haspopup="dialog"
					>
						<svg viewBox="0 0 24 24" aria-hidden="true">
							<path d="M4 6h16M7 12h10m-7 6h4" />
						</svg>
						Filter products
					</button>
					<span class="filter-summary">
						{activeCategory === 'all' ? 'All categories' : categoryLabels.get(Number(activeCategory)) ?? 'Category'}
					</span>
				</div>

				<div class="product-count">
					<strong
						>{activeCategory === 'all' ? 'All products' : categoryLabels.get(Number(activeCategory)) ?? 'Category'} · {filteredProducts.length}
						items</strong
					>
					<span>Live store stock · {products.length} active products</span>
				</div>

				<div class="product-grid">
					{#each filteredProducts as product (product.id)}
						<article class="product-card">
							<div class="product-image">
								<span
									class="stock-badge"
									class:in-stock={product.stock > 10}
									class:low-stock={product.stock > 0 && product.stock <= 10}
									class:out-of-stock={product.stock === 0}
									>{product.stock} left</span
								>
								{#if product.image && !failedProductImageIds.includes(product.id)}
									<img
										src={product.image}
										alt=""
										loading="lazy"
										class="h-full w-full object-contain"
										onerror={() => {
											if (!failedProductImageIds.includes(product.id)) {
												failedProductImageIds = [...failedProductImageIds, product.id];
											}
										}}
									/>
								{:else}<div class="image-placeholder" aria-hidden="true">
									<svg viewBox="0 0 24 24"
										><path d="m12 3 8 4.5v9L12 21l-8-4.5v-9L12 3Z" /><path
											d="m4.5 7.5 7.5 4 7.5-4M12 12v9"
										/></svg
									>
								</div>{/if}
								<span class="product-variant">{product.size}<small>{product.sku}</small></span>
							</div>
							<h3>{product.name}</h3>
							<p class="product-category">{categoryLabels.get(product.categoryId ?? -1) ?? 'Uncategorized'}</p>
							<strong class="product-price"
								>{product.price === null ? 'Price to be set' : formatCurrency(product.price)}</strong
							>
							<button
								class="add-to-order"
								type="button"
								disabled={product.stock === 0 || product.price === null || quantityFor(product) >= product.stock}
								onclick={() => addToOrder(product)}
							>
								<span
									>{product.stock === 0
										? 'Out of stock'
										: product.price === null
											? 'Price to be set'
										: quantityFor(product) > 0
											? 'Add to order'
											: 'Add to order'}</span
								>
								{#if quantityFor(product)}<small>{quantityFor(product)} in order</small>{/if}
								<b aria-hidden="true">+</b>
							</button>
						</article>
					{:else}
						<p class="empty-products">No products match your search or category.</p>
					{/each}
				</div>
				<p class="product-footer">
					Showing {filteredProducts.length} of {products.length} products
				</p>
			</section>

			<aside class="order-panel" aria-labelledby="order-title">
				<div class="order-heading">
					<h2 id="order-title">Current Order</h2>
					<button
						class="clear-order"
						type="button"
						disabled={cart.length === 0}
						onclick={() => (cart = [])}
					>
						<svg viewBox="0 0 24 24" aria-hidden="true"
							><path d="M4 7h16M10 11v6m4-6v6M5 7l1 14h12l1-14M9 7V4h6v3" /></svg
						>
						Clear All
					</button>
				</div>

				<div class="customer-section">
					<label for="customer-name">Customer / Member Name</label>
					<div class="customer-control">
						<button
							id="customer-name"
							type="button"
							class="customer-button"
							onclick={() => customerDialog?.showModal()}
						>
							{#if customer}{customer.name} ({customer.displayId}){:else}Walk-in customer{/if}
						</button>
						<button
							class="member-button"
							type="button"
							aria-label="Choose customer or member"
							onclick={() => customerDialog?.showModal()}
						>
							<svg viewBox="0 0 24 24" aria-hidden="true">
								<path d="m6 9 6 6 6-6" />
							</svg>
						</button>
					</div>
					<p class="discount-note">
						{#if customer}Patronage Discount (5%) applied{:else}No member discount applied{/if}
					</p>
				</div>

				<div class="cart-heading">
					<strong>Cart Items</strong><span>{itemCount} {itemCount === 1 ? 'item' : 'items'}</span>
				</div>
				<div class="cart-list">
					{#each cart as line (line.product.id)}
						<article class="cart-item">
							<div class="cart-item-top">
								<div>
									<h3>{line.product.name}</h3>
									<p>{formatCurrency(line.product.price ?? 0)} ea · {line.product.size}</p>
								</div>
								<strong>{formatCurrency((line.product.price ?? 0) * line.quantity)}</strong>
							</div>
							<div class="cart-item-bottom">
								<div class="quantity-control">
									<button
										type="button"
										aria-label={`Remove one ${line.product.name}`}
									onclick={() => updateQuantity(line.product.id, -1)}>−</button
									>
									<strong>{line.quantity}</strong>
									<button
										type="button"
										aria-label={`Add one ${line.product.name}`}
									disabled={line.quantity >= line.product.stock}
									onclick={() => updateQuantity(line.product.id, 1)}>+</button
									>
								</div>
								<button
									class="remove-item"
									type="button"
									onclick={() => removeFromOrder(line.product.id)}>Remove</button
								>
							</div>
						</article>
					{:else}
						<div class="empty-cart">
							<strong>Your order is empty</strong><span>Select products to start a sale.</span>
						</div>
					{/each}
				</div>

				{#if heldOrders.length > 0}
					<button
						class="restore-order"
						type="button"
						disabled={cart.length > 0}
						onclick={restoreHeldOrder}
					>
						{#if cart.length > 0}Clear current order to restore held order{:else}Restore held order
							({heldOrders.length}){/if}
					</button>
				{/if}

				<div class="totals">
					<div><span>Subtotal</span><strong>{formatCurrency(subtotal)}</strong></div>
					<div>
						<span>Patronage Discount (5%)</span><strong class="discount-value"
							>−{formatCurrency(discount)}</strong
						>
					</div>
					<div><span>VAT (12% Included)</span><strong>{formatCurrency(includedVat)}</strong></div>
					<div class="grand-total">
						<span>Total to Pay</span><strong>{formatCurrency(total)}</strong>
					</div>
				</div>
				<div class="order-actions">
					<button class="hold-button" type="button" disabled={cart.length === 0} onclick={holdOrder}
						>Hold Order</button
					>
					<button
						class="charge-button"
						type="button"
						disabled={cart.length === 0}
						onclick={() => paymentDialog?.showModal()}
						>Charge {formatCurrency(total)} <span aria-hidden="true">›</span></button
					>
				</div>
			</aside>
		</div>

		{#if toast}
			<div class="toast" role="status">
				{toast}<button type="button" aria-label="Dismiss message" onclick={() => (toast = '')}
					>×</button
				>
			</div>
		{/if}

		<footer class="register-footer">
			<span>© {new Date().getFullYear()} QCU Coop Store · Cashier Portal</span>
			<span>Member pricing and patronage benefits are subject to cooperative policy.</span>
			<span><a href="/about">Privacy</a><a href="/about">Support</a></span>
		</footer>
	</section>
</main>

{#if showFilters}
	<div
		class="filter-backdrop"
		role="presentation"
		onclick={(event) => {
			if (event.target === event.currentTarget) showFilters = false;
		}}
	>
		<div
			class="register-filter-panel"
			role="dialog"
			aria-modal="true"
			aria-labelledby="register-filter-title"
		>
			<header class="filter-panel-heading">
				<div>
					<span>{activeCategory === 'all' ? 'All products' : categoryLabels.get(Number(activeCategory)) ?? 'Category'}</span>
					<h2 id="register-filter-title">Filter products</h2>
				</div>
				<button type="button" aria-label="Close filters" onclick={() => (showFilters = false)}
					>×</button
				>
			</header>
			<div class="filter-panel-content">
				<div class="filter-category-section">
					<h3>Categories</h3>
					<div class="filter-options">
						{#each categories as category (category.id)}
							<button
								type="button"
								class:active={activeCategory === category.id}
								aria-pressed={activeCategory === category.id}
								onclick={() => activeCategory = category.id}
							>
								{category.id === 'all' ? 'All products' : category.label}
							</button>
						{/each}
					</div>
				</div>
			</div>
			<footer class="filter-panel-footer">
				<span>Product filters</span>
				{#if activeCategory !== 'all'}
					<button
						type="button"
						onclick={() => {
							activeCategory = 'all';
						}}>Clear filters</button
					>
				{/if}
			</footer>
		</div>
	</div>
{/if}

<dialog bind:this={customerDialog} class="register-dialog">
	<div class="dialog-heading">
		<div>
			<span>Current sale</span>
			<h2>Select customer</h2>
		</div>
		<button type="button" aria-label="Close" onclick={() => customerDialog?.close()}>×</button>
	</div>
	<p>
		Choose a cooperative member to apply the 5% patronage discount, or continue as a walk-in
		customer.
	</p>
	<div class="member-list">
		<button
			type="button"
			onclick={() => {
				customer = null;
				customerDialog?.close();
			}}><strong>Walk-in customer</strong><span>No member discount</span></button
		>
		{#each members as member (member.id)}
			<button
				type="button"
				onclick={() => {
					customer = member;
					customerDialog?.close();
				}}><strong>{member.name}</strong><span>{member.role} · {member.displayId}</span></button
			>
		{/each}
		{#if members.length === 0}<p class="empty-products">No active student or teacher profiles are available.</p>{/if}
	</div>
</dialog>

<dialog bind:this={paymentDialog} class="register-dialog payment-dialog">
	<form method="POST" action="?/completeSale" use:enhance={() => async ({ result, update }) => {
		await update();
		if (result.type === 'success' && result.data?.success) {
			const completedPickup = selectedPickupOrder !== null;
			paymentDialog?.close();
			cart = [];
			customer = null;
			selectedPickupOrder = null;
			cashReceived = '';
			toast = completedPickup
				? `Pickup ${result.data.receiptNumber} completed successfully.`
				: `Sale ${result.data.receiptNumber} completed successfully.`;
		}
	}}>
		<input type="hidden" name="items" value={JSON.stringify(cart.map((line) => ({ productId: line.product.id, quantity: line.quantity })))} />
		{#if selectedPickupOrder}<input type="hidden" name="qrOrderId" value={selectedPickupOrder.id} />{/if}
		{#if customer}<input type="hidden" name="customerId" value={customer.id} />{/if}
		<div class="dialog-heading">
			<div>
				<span>{selectedPickupOrder ? `Pickup ${selectedPickupOrder.reference}` : 'Checkout'}</span>
				<h2>Charge {formatCurrency(chargeTotal)}</h2>
			</div>
			<button type="button" aria-label="Close" onclick={() => { selectedPickupOrder = null; customer = null; paymentDialog?.close(); }}>×</button>
		</div>
		<p>{selectedPickupOrder
			? selectedPickupOrder.stockReserved
				? 'This order has already reserved store stock. Completing pickup will save the receipt without deducting inventory again.'
				: 'This older pickup request did not reserve stock when submitted. Stock will be checked and deducted as part of this sale.'
			: 'Cash only. Completing this sale saves the receipt and updates store inventory.'}</p>
		<label class="payment-label"
				>Cash received
				<input
					name="cashReceived"
					type="number"
					min={chargeTotal}
					step="0.01"
					required
					bind:value={cashReceived}
					placeholder="Enter amount received"
				/>
			</label>
		<div class="change-due">
				<span>Change due</span><strong>{formatCurrency(cashChange)}</strong>
			</div>
		<div class="dialog-actions">
			<button class="hold-button" type="button" onclick={() => { selectedPickupOrder = null; customer = null; paymentDialog?.close(); }}
				>Back</button
			>
			<button class="charge-button" type="submit">{selectedPickupOrder ? 'Complete pickup' : 'Complete sale'}</button>
		</div>
	</form>
</dialog>

<style>
	.register-shell {
		--ink: #172033;
		--muted: #70809a;
		display: flex;
		height: 100dvh;
		overflow: hidden;
		background: #f7f9fb;
		color: var(--ink);
		font-family: 'Plus Jakarta Sans', sans-serif;
	}
	.register-sidebar {
		position: sticky;
		z-index: 20;
		top: 0;
		display: flex;
		box-sizing: border-box;
		width: 17rem;
		height: 100vh;
		flex: 0 0 17rem;
		flex-direction: column;
		background: #07152d;
		color: #dbe7fb;
		padding: 1.5rem 1rem 1rem;
		transition:
			width 180ms ease,
			flex-basis 180ms ease,
			padding 180ms ease;
	}
	.sidebar-label {
		margin: 0;
		padding: 0 0.65rem 0.5rem;
		color: #6e82a5;
		font-size: 0.52rem;
		font-weight: 800;
		letter-spacing: 0.14em;
		text-transform: uppercase;
	}
	.sidebar-footer {
		display: flex;
		align-items: center;
		gap: 0.55rem;
		margin-top: auto;
		border-top: 1px solid #1c3153;
		padding: 0.8rem 0.55rem;
	}
	.online-dot {
		width: 0.42rem;
		height: 0.42rem;
		flex: 0 0 auto;
		border-radius: 50%;
		background: #42d392;
		box-shadow: 0 0 0 0.16rem #42d3921f;
	}
	.sidebar-footer-copy {
		overflow: hidden;
	}
	.sidebar-footer-copy strong,
	.sidebar-footer-copy small {
		display: block;
		white-space: nowrap;
	}
	.sidebar-footer-copy strong {
		color: #dbe7fb;
		font-size: 0.56rem;
	}
	.sidebar-footer-copy small {
		margin-top: 0.12rem;
		color: #8296b6;
		font-size: 0.5rem;
	}
	.register-sidebar :global(.staff-logout) {
		margin-top: 0.25rem;
	}
	.register-main {
		display: flex;
		box-sizing: border-box;
		width: 100%;
		max-width: 100rem;
		min-width: 0;
		min-height: 0;
		flex: 1;
		flex-direction: column;
		overflow: hidden;
		margin-inline: auto;
	}
	.register-shell.collapsed .sidebar-footer {
		justify-content: center;
		padding-right: 0;
		padding-left: 0;
	}
	.sidebar-backdrop,
	.mobile-menu-button {
		display: none;
	}
	.register-topbar {
		display: flex;
		min-height: 3.1rem;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
		border-bottom: 1px solid #e5e9ef;
		background: white;
		padding: 0.4rem 1.1rem;
	}
	.topbar-title h1 {
		margin: 0;
		color: #172033;
		font-size: 0.82rem;
		font-weight: 900;
	}
	.topbar-title {
		display: flex;
		min-width: 0;
		align-items: center;
		gap: 0.55rem;
	}
	.mobile-menu-button {
		width: 1.8rem;
		height: 1.8rem;
		place-items: center;
		border: 1px solid #e2e7ee;
		border-radius: 0.4rem;
		background: white;
		color: #54657d;
		cursor: pointer;
	}
	.mobile-menu-button svg {
		width: 0.9rem;
		height: 0.9rem;
		fill: none;
		stroke: currentColor;
		stroke-linecap: round;
		stroke-width: 2;
	}
	.topbar-title p {
		margin: 0.1rem 0 0;
		color: #7c899c;
		font-size: 0.54rem;
	}
	.topbar-title p a {
		color: inherit;
		text-decoration: none;
	}
	.topbar-title p a:hover {
		color: #2563eb;
	}
	.topbar-actions {
		display: flex;
		align-items: center;
		gap: 0.55rem;
	}
	.register-state {
		display: flex;
		align-items: center;
		gap: 0.45rem;
		color: #172033;
		font-size: 0.55rem;
	}
	.register-state > strong {
		font-weight: 700;
	}
	.register-state > span {
		display: inline-flex;
		align-items: center;
		gap: 0.25rem;
		border-radius: 1rem;
		background: #e5f8ef;
		color: #0b9251;
		padding: 0.24rem 0.48rem;
		font-weight: 800;
	}
	.register-state i {
		width: 0.3rem;
		height: 0.3rem;
		border-radius: 50%;
		background: #10a861;
	}
	.topbar-divider {
		height: 1.15rem;
		border-left: 1px solid #e6ebf1;
		margin: 0 0.25rem;
	}
	.header-icon {
		display: grid;
		width: 1.65rem;
		height: 1.65rem;
		place-items: center;
		border: 0;
		border-radius: 0.4rem;
		background: transparent;
		color: #75839a;
		cursor: pointer;
	}
	.appearance-button {
		width: 1.9rem;
		height: 1.9rem;
		border: 1px solid #dfe7ef;
		border-radius: 50%;
		background: white;
		color: #53647a;
		transition: background-color 150ms ease, border-color 150ms ease, color 150ms ease;
	}
	.appearance-button:hover {
		border-color: #93c5fd;
		background: #eff6ff;
		color: #2563eb;
	}
	.header-icon svg {
		width: 0.82rem;
		height: 0.82rem;
		fill: none;
		stroke: currentColor;
		stroke-linecap: round;
		stroke-linejoin: round;
		stroke-width: 1.7;
	}
	.cashier-avatar {
		display: grid;
		width: 1.85rem;
		height: 1.85rem;
		place-items: center;
		border-radius: 50%;
		background: #1250df;
		color: white;
		font-size: 0.57rem;
		font-weight: 900;
	}
	.cashier-name {
		color: #172033;
		font-size: 0.58rem;
	}
	.notification-wrap {
		position: relative;
	}
	.notification-popover {
		position: absolute;
		z-index: 5;
		top: calc(100% + 0.4rem);
		right: 0;
		width: 11rem;
		border: 1px solid #e2e8f0;
		border-radius: 0.5rem;
		background: white;
		box-shadow: 0 12px 24px #182b471c;
		padding: 0.7rem;
		color: #65738a;
		font-size: 0.56rem;
	}
	.register-workspace {
		display: grid;
		flex: 1;
		grid-template-columns: minmax(0, 1fr) clamp(24rem, 29vw, 26.25rem);
		min-height: 0;
		overflow: hidden;
	}
	.products-area {
		display: flex;
		min-width: 0;
		min-height: 0;
		flex-direction: column;
		overflow: hidden;
		padding: 1.5rem;
	}
	.products-heading h2,
	.order-heading h2 {
		margin: 0;
		color: #172033;
		font-size: 0.88rem;
		font-weight: 900;
	}
	.products-heading p {
		margin: 0.18rem 0 0.65rem;
		color: #7d8ba0;
		font-size: 0.58rem;
	}
	.pickup-orders {
		flex: 0 0 auto;
		margin: 0 0 0.55rem;
		border: 1px solid #dfe7f1;
		border-radius: 0.55rem;
		background: white;
	}
	.pickup-orders summary {
		display: flex;
		min-height: 2rem;
		align-items: center;
		justify-content: space-between;
		gap: 0.6rem;
		padding: 0 0.65rem;
		color: #24334b;
		font-size: 0.58rem;
		font-weight: 800;
		cursor: pointer;
		list-style: none;
	}
	.pickup-orders summary::-webkit-details-marker { display: none; }
	.pickup-orders summary strong {
		border-radius: 1rem;
		background: #eaf2ff;
		color: #2563eb;
		padding: 0.2rem 0.45rem;
		font-size: 0.51rem;
	}
	.pickup-order-list {
		max-height: 8rem;
		overflow-y: auto;
		border-top: 1px solid #e8edf4;
	}
	.pickup-order {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.7rem;
		border-bottom: 1px solid #edf1f6;
		padding: 0.45rem 0.65rem;
	}
	.pickup-order:last-child { border-bottom: 0; }
	.pickup-order-copy { min-width: 0; }
	.pickup-order-copy > strong {
		display: block;
		overflow: hidden;
		color: #24334b;
		font-size: 0.55rem;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.pickup-order-copy > strong span { color: #78869a; font-weight: 600; }
	.pickup-order-copy > strong em {
		margin-left: 0.3rem;
		border-radius: 0.25rem;
		background: #fff3d9;
		color: #8a5a00;
		padding: 0.1rem 0.25rem;
		font-size: 0.43rem;
		font-style: normal;
	}
	.pickup-order-copy p {
		margin: 0.15rem 0 0;
		overflow: hidden;
		color: #738198;
		font-size: 0.49rem;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.pickup-order-actions {
		display: flex;
		flex: 0 0 auto;
		align-items: center;
		gap: 0.35rem;
	}
	.pickup-order-actions > strong { color: #24334b; font-size: 0.55rem; }
	.pickup-order-actions form { margin: 0; }
	.pickup-charge,
	.pickup-cancel {
		min-height: 1.55rem;
		border: 1px solid transparent;
		border-radius: 0.35rem;
		padding: 0.25rem 0.4rem;
		font: inherit;
		font-size: 0.49rem;
		font-weight: 800;
		cursor: pointer;
	}
	.pickup-charge { background: #eaf2ff; color: #1d5fdb; }
	.pickup-charge:disabled { opacity: 0.45; cursor: not-allowed; }
	.pickup-cancel { border-color: #f0d7d7; background: white; color: #a32e35; }
	.product-search {
		display: flex;
		min-height: 2.05rem;
		align-items: center;
		gap: 0.45rem;
		border: 1px solid #e0e7f0;
		border-radius: 0.5rem;
		background: white;
		padding: 0 0.6rem;
	}
	.product-search > svg {
		width: 0.82rem;
		height: 0.82rem;
		flex: 0 0 auto;
		fill: none;
		stroke: #71819a;
		stroke-linecap: round;
		stroke-width: 1.8;
	}
	.product-search input {
		width: 100%;
		min-width: 0;
		border: 0;
		outline: 0;
		background: transparent;
		color: #24334b;
		font: inherit;
		font-size: 0.59rem;
	}
	.product-search input::placeholder {
		color: #8997ab;
	}
	.product-search button {
		display: inline-flex;
		flex: 0 0 auto;
		align-items: center;
		gap: 0.25rem;
		border: 0;
		background: transparent;
		color: #2563eb;
		font: inherit;
		font-size: 0.54rem;
		font-weight: 800;
		cursor: pointer;
	}
	.product-search button svg {
		width: 0.75rem;
		height: 0.75rem;
		fill: none;
		stroke: currentColor;
		stroke-linecap: round;
		stroke-linejoin: round;
		stroke-width: 1.8;
	}
	.filter-toolbar {
		display: flex;
		align-items: center;
		gap: 0.65rem;
		padding: 0.55rem 0 0.35rem;
	}
	.filter-trigger {
		display: inline-flex;
		min-height: 1.9rem;
		align-items: center;
		gap: 0.4rem;
		border: 1px solid #233f91;
		border-radius: 9999px;
		background: white;
		color: #233f91;
		padding: 0.35rem 0.7rem;
		font: inherit;
		font-size: 0.54rem;
		font-weight: 800;
		cursor: pointer;
		transition: background 150ms ease, color 150ms ease;
	}
	.filter-trigger:hover {
		background: #233f91;
		color: white;
	}
	.filter-trigger svg {
		width: 0.85rem;
		height: 0.85rem;
		fill: none;
		stroke: currentColor;
		stroke-linecap: round;
		stroke-linejoin: round;
		stroke-width: 1.8;
	}
	.filter-summary {
		overflow: hidden;
		color: #71809a;
		font-size: 0.52rem;
		font-weight: 700;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.filter-backdrop {
		position: fixed;
		z-index: 90;
		inset: 0;
		display: flex;
		justify-content: flex-end;
		overflow-y: auto;
		background: #07152d59;
		backdrop-filter: blur(4px);
		padding: 1rem;
	}
	.register-filter-panel {
		display: flex;
		width: min(100%, 28rem);
		height: min(70vh, 35rem);
		flex-direction: column;
		border: 1px solid #e2e8f0;
		border-radius: 1.25rem;
		background: white;
		padding: 1.25rem;
		box-shadow: 0 24px 70px #07152d40;
	}
	.filter-panel-heading {
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		gap: 0.8rem;
		border-bottom: 1px solid #edf1f5;
		padding-bottom: 0.9rem;
	}
	.filter-panel-heading span,
	.filter-panel-footer > span {
		color: #0284c7;
		font-size: 0.52rem;
		font-weight: 800;
		letter-spacing: 0.12em;
		text-transform: uppercase;
	}
	.filter-panel-heading h2 {
		margin: 0.2rem 0 0;
		color: #07152d;
		font-size: 1rem;
		font-weight: 900;
	}
	.filter-panel-heading > button {
		display: grid;
		width: 2rem;
		height: 2rem;
		flex: 0 0 auto;
		place-items: center;
		border: 1px solid #e2e8f0;
		border-radius: 50%;
		background: white;
		color: #07152d;
		font-size: 1.2rem;
		cursor: pointer;
	}
	.filter-panel-content {
		min-height: 0;
		flex: 1;
		overflow-y: auto;
		padding-right: 0.25rem;
	}
	.filter-category-section,
	.filter-subcategory {
		border-bottom: 1px solid #edf1f5;
		padding: 0.9rem 0;
	}
	.filter-category-section h3,
	.filter-subcategory h3 {
		margin: 0;
		color: #172b4d;
		font-size: 0.68rem;
		font-weight: 900;
	}
	.filter-options {
		display: flex;
		flex-wrap: wrap;
		gap: 0.4rem;
		margin-top: 0.6rem;
	}
	.filter-options button {
		border: 1px solid #dce3ed;
		border-radius: 9999px;
		background: #f8fafc;
		color: #172b4d;
		padding: 0.38rem 0.65rem;
		font: inherit;
		font-size: 0.54rem;
		font-weight: 700;
		cursor: pointer;
		transition: border-color 150ms ease, color 150ms ease, background 150ms ease;
	}
	.filter-options button:hover {
		border-color: #233f91;
		color: #233f91;
	}
	.filter-options button.active {
		border-color: #233f91;
		background: #233f91;
		color: white;
	}
	.filter-panel-footer {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.75rem;
		border-top: 1px solid #edf1f5;
		padding-top: 0.85rem;
	}
	.filter-panel-footer > span {
		color: #8793a4;
	}
	.filter-panel-footer button {
		border: 0;
		background: transparent;
		color: #233f91;
		font: inherit;
		font-size: 0.58rem;
		font-weight: 800;
		text-decoration: underline;
		text-underline-offset: 2px;
		cursor: pointer;
	}
	.product-count {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.5rem;
		margin: 0.15rem 0 0.45rem;
		color: #7a8aa2;
		font-size: 0.52rem;
	}
	.product-count strong {
		color: #70809a;
		font-weight: 800;
	}
	.product-grid {
		display: grid;
		min-height: 0;
		flex: 1;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		grid-auto-rows: max-content;
		align-content: start;
		gap: 1rem;
		overflow-y: auto;
		overscroll-behavior: contain;
		padding-right: 0.2rem;
	}
	.product-card {
		min-width: 0;
		overflow: hidden;
		border: 1px solid #dce5ef;
		border-radius: 0.58rem;
		background: white;
		padding: 1.25rem;
	}
	.product-image {
		position: relative;
		display: flex;
		height: 7.5rem;
		align-items: center;
		justify-content: center;
		overflow: hidden;
		border: 1px solid #e2e7ed;
		border-radius: 0.75rem;
		background: rgba(11, 21, 40, 0.7);
		padding: 0.625rem;
	}
	.image-placeholder {
		display: grid;
		width: 3rem;
		height: 3rem;
		place-items: center;
		border: 1px solid rgba(148, 163, 184, 0.2);
		border-radius: 0.75rem;
		background: rgba(255, 255, 255, 0.08);
		color: #94a3b8;
	}
	.product-image > img {
		display: block;
		min-width: 0;
		flex: 1;
		object-fit: contain;
	}
	.image-placeholder svg {
		width: 1.5rem;
		height: 1.5rem;
		fill: none;
		stroke: currentColor;
		stroke-linecap: round;
		stroke-linejoin: round;
		stroke-width: 1.5;
	}
	.stock-badge {
		position: absolute;
		z-index: 1;
		top: 0.28rem;
		right: 0.28rem;
		border: 1px solid transparent;
		border-radius: 9999px;
		padding: 0.18rem 0.35rem;
		font-size: 0.48rem;
		font-weight: 800;
	}
	.stock-badge.in-stock {
		border-color: rgba(52, 211, 153, 0.3);
		background: rgba(16, 185, 129, 0.15);
		color: #6ee7b7;
	}
	.stock-badge.low-stock {
		border-color: rgba(251, 191, 36, 0.3);
		background: rgba(245, 158, 11, 0.15);
		color: #fcd34d;
	}
	.stock-badge.out-of-stock {
		border-color: rgba(251, 113, 133, 0.3);
		background: rgba(244, 63, 94, 0.15);
		color: #fda4af;
	}
	.product-variant {
		position: absolute;
		z-index: 1;
		right: 0.35rem;
		bottom: 0.35rem;
		display: grid;
		gap: 0.12rem;
		padding: 0 0.25rem 0.25rem 0;
		color: #cbd5e1;
		font-size: 0.49rem;
		text-align: right;
	}
	.product-variant small {
		color: #94a3b8;
		font-size: 0.46rem;
	}
	.product-card h3 {
		overflow: hidden;
		margin: 0.35rem 0 0.12rem;
		color: #1b2639;
		font-size: 1rem;
		font-weight: 900;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.product-category {
		overflow: hidden;
		margin: 0 0 0.2rem;
		color: #7a8799;
		font-size: 0.43rem;
		font-weight: 700;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.product-price {
		display: block;
		margin-bottom: 0.35rem;
		color: #2563eb;
		font-size: 1.125rem;
		font-weight: 900;
	}
	.add-to-order {
		display: flex;
		width: 100%;
		min-height: 2.75rem;
		align-items: center;
		gap: 0.25rem;
		border: 0;
		border-radius: 0.38rem;
		background: #eef5ff;
		color: #2563eb;
		padding: 0.3rem 0.4rem;
		font: inherit;
		font-size: 0.875rem;
		font-weight: 800;
		text-align: left;
		cursor: pointer;
	}
	.add-to-order:hover:not(:disabled) {
		background: #dceaff;
	}
	.add-to-order:disabled {
		background: #f2f4f7;
		color: #9aa4b2;
		cursor: not-allowed;
	}
	.add-to-order small {
		overflow: hidden;
		margin-left: auto;
		color: #71809a;
		font-size: 0.44rem;
		font-weight: 500;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.add-to-order b {
		margin-left: auto;
		font-size: 0.85rem;
		line-height: 0.7;
	}
	.empty-products {
		grid-column: 1 / -1;
		padding: 2rem;
		color: #74839a;
		font-size: 0.62rem;
		text-align: center;
	}
	.product-footer {
		margin: auto 0 0;
		padding-top: 0.5rem;
		color: #8694a7;
		font-size: 0.5rem;
	}
	.order-panel {
		display: flex;
		min-height: 0;
		flex-direction: column;
		overflow: hidden;
		border-left: 1px solid #e4eaf1;
		background: white;
		padding: 1.5rem;
	}
	.order-heading {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.4rem;
		margin-bottom: 0.7rem;
	}
	.clear-order {
		display: inline-flex;
		align-items: center;
		gap: 0.22rem;
		border: 0;
		border-radius: 0.35rem;
		background: #fff5f5;
		color: #e23d42;
		padding: 0.3rem 0.38rem;
		font: inherit;
		font-size: 0.49rem;
		font-weight: 800;
		cursor: pointer;
	}
	.clear-order:disabled {
		opacity: 0.5;
		cursor: not-allowed;
	}
	.clear-order svg {
		width: 0.7rem;
		height: 0.7rem;
		fill: none;
		stroke: currentColor;
		stroke-linecap: round;
		stroke-linejoin: round;
		stroke-width: 1.8;
	}
	.customer-section > label,
	.cart-heading {
		display: block;
		margin-bottom: 0.3rem;
		color: #6e7f98;
		font-size: 0.53rem;
		font-weight: 800;
	}
	.customer-control {
		display: flex;
		height: 3rem;
		gap: 0;
		overflow: hidden;
		border: 1px solid #dfe7ef;
		border-radius: 0.5rem;
		background: #f1f3f6;
	}
	.customer-button {
		flex: 1;
		min-width: 0;
		height: 100%;
		box-sizing: border-box;
		overflow: hidden;
		border: 0;
		border-radius: 0;
		background: transparent;
		color: #1f293b;
		padding: 0 0.75rem;
		font: inherit;
		font-size: 0.875rem;
		font-weight: 800;
		text-align: left;
		text-overflow: ellipsis;
		white-space: nowrap;
		cursor: pointer;
	}
	.member-button {
		display: grid;
		width: 3rem;
		height: 100%;
		flex: 0 0 3rem;
		place-items: center;
		border: 0;
		border-radius: 0;
		background: #347af5;
		color: white;
		cursor: pointer;
	}
	.member-button svg {
		width: 1rem;
		height: 1rem;
		fill: none;
		stroke: currentColor;
		stroke-linecap: round;
		stroke-linejoin: round;
		stroke-width: 2;
	}
	.discount-note {
		margin: 0.3rem 0 0.7rem;
		color: #099455;
		font-size: 0.49rem;
	}
	.cart-heading {
		display: flex;
		justify-content: space-between;
	}
	.cart-heading span {
		color: #8491a4;
		font-weight: 500;
	}
	.cart-list {
		display: grid;
		min-height: 0;
		flex: 1;
		gap: 0.42rem;
		overflow-y: auto;
		overscroll-behavior: contain;
	}
	.cart-item {
		border: 1px solid #e1e7ef;
		border-radius: 0.48rem;
		padding: 0.5rem;
	}
	.cart-item-top,
	.cart-item-bottom {
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		gap: 0.4rem;
	}
	.cart-item-top h3 {
		margin: 0;
		color: #172033;
		font-size: 0.57rem;
		font-weight: 900;
	}
	.cart-item-top p {
		margin: 0.15rem 0 0;
		color: #8290a2;
		font-size: 0.48rem;
	}
	.cart-item-top > strong {
		color: #111a2b;
		font-size: 0.62rem;
		white-space: nowrap;
	}
	.cart-item-bottom {
		align-items: center;
		margin-top: 0.35rem;
	}
	.quantity-control {
		display: inline-flex;
		height: 1.35rem;
		align-items: center;
		border: 1px solid #e0e7ef;
		border-radius: 0.35rem;
	}
	.quantity-control button {
		width: 1.3rem;
		height: 100%;
		border: 0;
		background: white;
		color: #2563eb;
		font-size: 0.75rem;
		font-weight: 700;
		cursor: pointer;
	}
	.quantity-control button:disabled {
		color: #b4becc;
		cursor: not-allowed;
	}
	.quantity-control strong {
		min-width: 1rem;
		color: #1d293b;
		font-size: 0.55rem;
		text-align: center;
	}
	.remove-item {
		border: 0;
		background: transparent;
		color: #71809a;
		font: inherit;
		font-size: 0.48rem;
		cursor: pointer;
	}
	.empty-cart {
		display: grid;
		gap: 0.25rem;
		place-items: center;
		border: 1px dashed #dce4ee;
		border-radius: 0.5rem;
		padding: 1.1rem 0.5rem;
		color: #7f8ca0;
		text-align: center;
	}
	.empty-cart strong {
		color: #314159;
		font-size: 0.58rem;
	}
	.empty-cart span {
		font-size: 0.5rem;
	}
	.restore-order {
		border: 0;
		background: #eef5ff;
		color: #2563eb;
		padding: 0.4rem;
		font: inherit;
		font-size: 0.5rem;
		font-weight: 800;
		cursor: pointer;
	}
	.restore-order:disabled {
		color: #8490a1;
		cursor: not-allowed;
	}
	.totals {
		display: grid;
		gap: 0.42rem;
		margin-top: auto;
		border-top: 1px solid #e6ebf1;
		padding: 0.6rem 0 0.45rem;
	}
	.totals > div {
		display: flex;
		justify-content: space-between;
		gap: 0.5rem;
		color: #73839c;
		font-size: 0.51rem;
	}
	.totals > div strong {
		color: #1c283b;
		font-size: 0.53rem;
	}
	.totals .discount-value {
		color: #e44848;
	}
	.totals > .grand-total {
		align-items: center;
		margin-top: 0.15rem;
		color: #121d31;
		font-size: 0.875rem;
		font-weight: 900;
	}
	.totals > .grand-total strong {
		color: #2863ed;
		font-size: 1.5rem;
		font-weight: 900;
		white-space: nowrap;
	}
	.order-actions {
		display: grid;
		gap: 0.38rem;
	}
	.hold-button,
	.charge-button {
		min-height: 3rem;
		border: 1px solid #dfe6ef;
		border-radius: 0.45rem;
		background: white;
		color: #566985;
		font: inherit;
		font-size: 0.875rem;
		font-weight: 700;
		cursor: pointer;
	}
	.hold-button:disabled,
	.charge-button:disabled {
		opacity: 0.5;
		cursor: not-allowed;
	}
	.charge-button {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 0.5rem;
		border-color: #347af5;
		background: #347af5;
		color: white;
		font-size: 0.61rem;
		font-weight: 900;
	}
	.charge-button:not(:disabled):hover {
		background: #1d5fdb;
	}
	.charge-button span {
		font-size: 1rem;
		line-height: 0.7;
	}
	.register-footer {
		display: flex;
		min-height: 2.35rem;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
		border-top: 1px solid #e5e9ef;
		background: white;
		padding: 1rem 2rem;
		color: #8490a1;
		font-size: 0.75rem;
	}
	.register-footer > span:last-child {
		display: flex;
		gap: 0.8rem;
	}
	.register-footer a {
		color: #1356dd;
		text-decoration: none;
	}
	.toast {
		position: fixed;
		z-index: 10;
		right: 1rem;
		bottom: 3rem;
		display: flex;
		max-width: min(30rem, calc(100vw - 2rem));
		align-items: center;
		gap: 0.7rem;
		border: 1px solid #bcebd2;
		border-radius: 0.5rem;
		background: #effcf5;
		box-shadow: 0 8px 24px #172b4d1a;
		color: #168251;
		padding: 0.65rem 0.8rem;
		font-size: 0.57rem;
	}
	.pos-error,
	.pos-success { margin: 0.55rem 0 0; border: 1px solid; border-radius: 0.5rem; padding: 0.6rem 0.75rem; font-size: 0.65rem; }
	.pos-error { border-color: #efb8b8; background: #fff2f2; color: #a32e35; }
	.pos-success { border-color: #b7e5cd; background: #effbf4; color: #157347; }
	.toast button {
		border: 0;
		background: transparent;
		color: inherit;
		font-size: 1rem;
		cursor: pointer;
	}
	.register-dialog {
		position: fixed;
		inset: 0;
		box-sizing: border-box;
		width: min(24rem, calc(100vw - 2rem));
		max-width: none;
		max-height: calc(100dvh - 2rem);
		overflow-y: auto;
		margin: auto;
		border: 1px solid #e1e7ef;
		border-radius: 0.75rem;
		background: white;
		box-shadow: 0 24px 75px #07152d40;
		padding: 1rem;
		color: #172033;
	}
	.register-dialog::backdrop {
		background: #07152d70;
		backdrop-filter: blur(2px);
	}
	.dialog-heading {
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		gap: 0.8rem;
	}
	.dialog-heading > div > span {
		color: #2563eb;
		font-size: 0.49rem;
		font-weight: 800;
		letter-spacing: 0.08em;
		text-transform: uppercase;
	}
	.dialog-heading h2 {
		margin: 0.15rem 0 0;
		color: #1b2a41;
		font-size: 0.88rem;
	}
	.dialog-heading button {
		width: 1.6rem;
		height: 1.6rem;
		border: 0;
		border-radius: 50%;
		background: #f0f3f7;
		color: #5c6c82;
		font-size: 1rem;
		cursor: pointer;
	}
	.register-dialog > p,
	.register-dialog form > p {
		color: #77859a;
		font-size: 0.54rem;
		line-height: 1.5;
	}
	.member-list {
		display: grid;
		gap: 0.35rem;
		margin-top: 0.7rem;
	}
	.member-list button {
		display: grid;
		gap: 0.15rem;
		border: 1px solid #e3e9f1;
		border-radius: 0.45rem;
		background: white;
		padding: 0.55rem;
		text-align: left;
		cursor: pointer;
	}
	.member-list button:hover {
		border-color: #8bb2fb;
		background: #f7faff;
	}
	.member-list strong {
		color: #1e2d45;
		font-size: 0.58rem;
	}
	.member-list span {
		color: #8490a2;
		font-size: 0.5rem;
	}
	.payment-label {
		display: block;
		margin-top: 0.65rem;
		color: #5f7087;
		font-size: 0.54rem;
		font-weight: 800;
	}
	.payment-label input,
	.payment-label select {
		display: block;
		box-sizing: border-box;
		width: 100%;
		height: 2rem;
		margin-top: 0.28rem;
		border: 1px solid #dfe6ef;
		border-radius: 0.4rem;
		background: white;
		color: #25364f;
		padding: 0.4rem 0.5rem;
		font: inherit;
		font-size: 0.57rem;
	}
	.change-due {
		display: flex;
		justify-content: space-between;
		margin-top: 0.7rem;
		color: #687991;
		font-size: 0.56rem;
	}
	.change-due strong {
		color: #13844c;
	}
	.dialog-actions {
		display: flex;
		justify-content: flex-end;
		gap: 0.4rem;
		margin-top: 0.9rem;
	}
	.dialog-actions button {
		padding: 0 0.65rem;
	}
	:global(html[data-theme='dark'] .register-shell) {
		background: #101d35;
		color: #edf4ff;
	}
	:global(html[data-theme='dark'] .register-topbar),
	:global(html[data-theme='dark'] .order-panel),
	:global(html[data-theme='dark'] .register-footer),
	:global(html[data-theme='dark'] .product-card),
	:global(html[data-theme='dark'] .register-dialog),
	:global(html[data-theme='dark'] .notification-popover),
	:global(html[data-theme='dark'] .pickup-orders) {
		border-color: #334866;
		background: #172640;
		color: #edf4ff;
	}
	:global(html[data-theme='dark'] .register-topbar) {
		background: #0b1528;
	}
	:global(html[data-theme='dark'] .register-state > strong) {
		color: #cbd5e1;
		font-weight: 500;
	}
	:global(html[data-theme='dark'] .appearance-button) {
		border-color: #405776;
		background: #101d35;
		color: #cbd5e1;
	}
	:global(html[data-theme='dark'] .appearance-button:hover) {
		border-color: #60a5fa;
		background: #1b2e49;
		color: #bfdbfe;
	}
	:global(html[data-theme='dark'] .pos-error) { border-color: #74434b; background: #3c242c; color: #ffc6c6; }
	:global(html[data-theme='dark'] .pos-success) { border-color: #28664d; background: #173a30; color: #a8edc8; }
	:global(html[data-theme='dark'] .pickup-orders summary),
	:global(html[data-theme='dark'] .pickup-order-copy > strong),
	:global(html[data-theme='dark'] .pickup-order-actions > strong) { color: #edf4ff; }
	:global(html[data-theme='dark'] .pickup-order-copy > strong span),
	:global(html[data-theme='dark'] .pickup-order-copy p) { color: #a9bad3; }
	:global(html[data-theme='dark'] .pickup-order-copy > strong em) { background: #4a3b22; color: #ffda8b; }
	:global(html[data-theme='dark'] .pickup-order-list),
	:global(html[data-theme='dark'] .pickup-order) { border-color: #334866; }
	:global(html[data-theme='dark'] .pickup-charge) { background: #203b66; color: #c9dcff; }
	:global(html[data-theme='dark'] .pickup-cancel) { border-color: #74434b; background: #172640; color: #ffc6c6; }
	:global(html[data-theme='dark'] .topbar-title h1),
	:global(html[data-theme='dark'] .cashier-name),
	:global(html[data-theme='dark'] .products-heading h2),
	:global(html[data-theme='dark'] .order-heading h2),
	:global(html[data-theme='dark'] .product-card h3),
	:global(html[data-theme='dark'] .cart-item-top h3),
	:global(html[data-theme='dark'] .cart-item-top > strong),
	:global(html[data-theme='dark'] .totals > div strong),
	:global(html[data-theme='dark'] .grand-total) {
		color: #edf4ff;
	}
	:global(html[data-theme='dark'] .product-search),
	:global(html[data-theme='dark'] .cart-item),
	:global(html[data-theme='dark'] .quantity-control),
	:global(html[data-theme='dark'] .quantity-control button),
	:global(html[data-theme='dark'] .customer-button),
	:global(html[data-theme='dark'] .hold-button) {
		border-color: #415878;
		background: #101d35;
		color: #edf4ff;
	}
	:global(html[data-theme='dark'] .customer-control) {
		border-color: #415878;
		background: #101d35;
	}
	:global(html[data-theme='dark'] .customer-button) {
		background: transparent;
	}
	:global(html[data-theme='dark'] .member-button) {
		background: #347af5;
		color: #fff;
	}
	:global(html[data-theme='dark'] .register-shell .product-image) {
		border-color: #58718f;
		background: rgba(11, 21, 40, 0.7);
	}
	:global(html[data-theme='dark'] .register-shell .image-placeholder) {
		border-color: rgba(148, 163, 184, 0.2);
		background: rgba(255, 255, 255, 0.08);
		color: #94a3b8;
	}
	:global(html[data-theme='dark'] .register-shell .product-price) {
		color: #60a5fa;
	}
	:global(html[data-theme='dark'] .product-variant),
	:global(html[data-theme='dark'] .product-category),
	:global(html[data-theme='dark'] .product-footer),
	:global(html[data-theme='dark'] .cart-heading span),
	:global(html[data-theme='dark'] .cart-item-top p),
	:global(html[data-theme='dark'] .remove-item),
	:global(html[data-theme='dark'] .totals > div),
	:global(html[data-theme='dark'] .register-dialog > p),
	:global(html[data-theme='dark'] .register-dialog form > p),
	:global(html[data-theme='dark'] .change-due) {
		color: #b8c8dd;
	}
	:global(html[data-theme='dark'] .add-to-order),
	:global(html[data-theme='dark'] .restore-order) {
		background: #223957;
		color: #cfe0ff;
	}
	:global(html[data-theme='dark'] .add-to-order:hover:not(:disabled)),
	:global(html[data-theme='dark'] .restore-order:hover:not(:disabled)) {
		background: #2b4568;
	}
	:global(html[data-theme='dark'] .add-to-order small) {
		color: #b8c8dd;
	}
	:global(html[data-theme='dark'] .add-to-order:disabled),
	:global(html[data-theme='dark'] .restore-order:disabled) {
		background: #263b59;
		color: #9fb3ce;
	}
	:global(html[data-theme='dark'] .empty-cart) {
		border-color: #415878;
		color: #b8c8dd;
	}
	:global(html[data-theme='dark'] .empty-cart strong),
	:global(html[data-theme='dark'] .totals > div strong),
	:global(html[data-theme='dark'] .totals > .grand-total) {
		color: #edf4ff;
	}
	:global(html[data-theme='dark'] .register-dialog .payment-label),
	:global(html[data-theme='dark'] .register-dialog .change-due strong) {
		color: #edf4ff;
	}
	:global(html[data-theme='dark'] .register-dialog .payment-label input),
	:global(html[data-theme='dark'] .register-dialog .payment-label select) {
		border-color: #415878;
		background: #101d35;
		color: #edf4ff;
	}
	:global(html[data-theme='dark'] .product-search input),
	:global(html[data-theme='dark'] .quantity-control strong),
	:global(html[data-theme='dark'] .dialog-heading h2),
	:global(html[data-theme='dark'] .member-list strong) {
		color: #edf4ff;
	}
	:global(html[data-theme='dark'] .filter-summary) {
		color: #b8c8dd;
	}
	:global(html[data-theme='dark'] .filter-trigger) {
		border-color: #6b8bb8;
		background: #172640;
		color: #cfe0ff;
	}
	:global(html[data-theme='dark'] .filter-trigger:hover) {
		background: #233f91;
		color: white;
	}
	:global(html[data-theme='dark'] .register-filter-panel) {
		border-color: #334866;
		background: #172640;
		color: #edf4ff;
	}
	:global(html[data-theme='dark'] .filter-panel-heading),
	:global(html[data-theme='dark'] .filter-category-section),
	:global(html[data-theme='dark'] .filter-subcategory),
	:global(html[data-theme='dark'] .filter-panel-footer) {
		border-color: #334866;
	}
	:global(html[data-theme='dark'] .filter-panel-heading h2),
	:global(html[data-theme='dark'] .filter-category-section h3),
	:global(html[data-theme='dark'] .filter-subcategory h3) {
		color: #edf4ff;
	}
	:global(html[data-theme='dark'] .filter-panel-heading > button),
	:global(html[data-theme='dark'] .filter-options button:not(.active)) {
		border-color: #415878;
		background: #101d35;
		color: #dbe7fb;
	}
	:global(html[data-theme='dark'] .filter-options button:hover:not(.active)) {
		border-color: #7cb5ff;
		color: #7cb5ff;
	}
	:global(html[data-theme='dark'] .filter-panel-footer > span) {
		color: #9fb3ce;
	}
	:global(html[data-theme='dark'] .dialog-heading button) {
		background: #223957;
		color: #cfe0ff;
	}
	:global(html[data-theme='dark'] .register-dialog .member-list button) {
		border-color: #415878;
		background: #101d35;
	}
	:global(html[data-theme='dark'] .register-dialog .member-list button:hover) {
		border-color: #6b8bb8;
		background: #223957;
	}
	@media (max-width: 760px) {
		.register-shell {
			display: block;
		}
		.register-main {
			height: 100dvh;
		}
		.register-sidebar {
			position: fixed;
			z-index: 40;
			inset: 0 auto 0 0;
			width: min(18rem, 88vw);
			height: 100dvh;
			padding: 1rem;
			transform: translateX(-100%);
			visibility: hidden;
			transition:
				transform 180ms ease,
				visibility 180ms ease;
			box-shadow: 12px 0 32px #0004;
		}
		.register-shell.mobile-open .register-sidebar {
			transform: translateX(0);
			visibility: visible;
		}
		.register-shell.collapsed .register-sidebar {
			width: min(18rem, 88vw);
			flex-basis: auto;
		}
		.register-shell.collapsed .sidebar-footer-copy {
			max-width: 12rem;
			opacity: 1;
			visibility: visible;
		}
		.register-shell.collapsed .sidebar-label {
			max-height: 1.5rem;
			padding: 0 0.75rem 0.7rem;
			opacity: 1;
		}
		.register-shell.collapsed .sidebar-footer {
			justify-content: flex-start;
			padding: 0.8rem 0.55rem;
		}
		.register-shell.collapsed .register-sidebar :global(.staff-logout) {
			justify-content: flex-start;
			padding-right: 0.75rem;
			padding-left: 0.75rem;
			text-align: left;
		}
		.sidebar-backdrop {
			position: fixed;
			z-index: 30;
			inset: 0;
			display: block;
			border: 0;
			background: #07152d80;
		}
		.mobile-menu-button {
			display: grid;
			width: 2.75rem;
			height: 2.75rem;
			flex: 0 0 2.75rem;
			aspect-ratio: 1;
		}
		.header-icon,
		.cashier-avatar {
			box-sizing: border-box;
			width: 2.75rem;
			height: 2.75rem;
			flex: 0 0 2.75rem;
			aspect-ratio: 1;
			border-radius: 50%;
		}
	}
	@media (max-width: 760px) {
		.register-workspace {
			grid-template-columns: minmax(0, 1fr) minmax(16rem, 40%);
		}
		.product-grid {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
		.product-count > span {
			display: none;
		}
	}
	@media (min-width: 1024px) {
		.products-area,
		.order-panel {
			padding: 2rem;
		}
	}
	@media (min-width: 761px) and (max-width: 900px) {
		.product-grid {
			grid-template-columns: 1fr;
		}
	}
	@media (min-width: 901px) and (max-width: 1100px) {
		.product-grid {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}
	@media (max-width: 560px) {
		.register-shell {
			height: auto;
			min-height: 100dvh;
			overflow: visible;
		}
		.register-main,
		.register-workspace {
			overflow: visible;
		}
		.register-main {
			height: auto;
		}
		.register-topbar {
			align-items: flex-start;
			flex-direction: column;
			gap: 0.4rem;
			padding: 0.55rem 0.7rem;
		}
		.topbar-actions {
			width: 100%;
			justify-content: flex-end;
		}
		.register-workspace {
			grid-template-columns: 1fr;
		}
		.products-area {
			overflow: visible;
			min-height: 25rem;
		}
		.pickup-order { align-items: flex-start; }
		.pickup-order-actions { flex-wrap: wrap; justify-content: flex-end; }
		.product-grid {
			flex: initial;
			overflow: visible;
			padding-right: 0;
		}
		.order-panel {
			overflow: visible;
			min-height: 25rem;
			border-top: 1px solid #e4eaf1;
			border-left: 0;
		}
		.cart-list {
			flex: initial;
			max-height: 15rem;
		}
		.totals {
			margin-top: 1rem;
		}
		.register-footer {
			align-items: flex-start;
			flex-direction: column;
			gap: 0.3rem;
			padding: 0.6rem 0.7rem;
		}
	}
	@media (max-width: 360px) {
		.product-grid {
			grid-template-columns: 1fr;
		}
		.product-image {
			height: 4rem;
		}
	}
</style>
