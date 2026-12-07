<script lang="ts">
	import { addToCart, restoreProductStock } from '$lib/cart';
	import { handleImageError } from '$lib/imageFallback';
	import {
		getLocalPurchaseOrders,
		saveLocalPurchaseOrder,
		type LocalPurchaseOrder,
		type OrderStatus
	} from '$lib/orders';
	import { page } from '$app/state';

	type OrderFilter = 'All orders' | OrderStatus;
	type HistoryOrder = LocalPurchaseOrder;

	type PurchaseHistoryResult = {
		orders: HistoryOrder[];
		historyError?: string | null;
	};
	type PurchaseHistoryData = { history: Promise<PurchaseHistoryResult> };

	let { data } = $props<{ data: PurchaseHistoryData }>();
	const profileId = $derived(page.data.user?.profileId);
	let historyResult = $state<PurchaseHistoryResult | null>(null);
	let historyLoading = $state(true);

	function mergeLocalOrders(result: PurchaseHistoryResult): PurchaseHistoryResult {
		const localOrders = getLocalPurchaseOrders(profileId);
		const localByDatabaseId = new Map(localOrders.map((order) => [order.dbId, order]));
		const seenDatabaseIds = new Set<string>();
		const serverOrders = result.orders.map((order) => {
			const localOrder = localByDatabaseId.get(order.dbId);
			if (!localOrder) return order;
			seenDatabaseIds.add(localOrder.dbId);
			return { ...localOrder, ...order, items: localOrder.items };
		});
		return {
			...result,
			historyError: result.historyError && localOrders.length ? null : result.historyError,
			orders: [
				...localOrders.filter((order) => !seenDatabaseIds.has(order.dbId)),
				...serverOrders
			]
		};
	}

	$effect(() => {
		let active = true;
		historyLoading = true;
		historyResult = null;
		void data.history
			.then((result: PurchaseHistoryResult) => {
				if (!active) return;
				historyResult = mergeLocalOrders(result);
				historyLoading = false;
			})
			.catch((cause: unknown) => {
				console.error('Unable to resolve purchase history from Supabase.', cause);
				if (!active) return;
				const localOrders = getLocalPurchaseOrders(profileId);
				historyResult = {
					orders: localOrders,
					historyError: localOrders.length
						? null
						: 'Purchase history is temporarily unavailable. Check your connection and try again.'
				};
				historyLoading = false;
			});
		return () => {
			active = false;
		};
	});

	const filters: OrderFilter[] = ['All orders', 'Claimed', 'Ready for pickup', 'Cancelled'];
	let activeFilter = $state<OrderFilter>('All orders');
	let selectedLineKeys = $state<string[]>([]);
	let reorderQuantities = $state<Record<string, number>>({});
	let reorderNotice = $state('');
	let dialogOrder = $state<HistoryOrder | null>(null);
	let dialogMode = $state<'pickup-pass' | 'receipt'>('pickup-pass');
	let cancellingOrderId = $state('');
	let cancellationError = $state('');
	let cancelErrorOrderId = $state('');

	const orders = $derived(historyResult?.orders ?? []);
	const filteredOrders = $derived(orders.filter((order) => activeFilter === 'All orders' || order.status === activeFilter));
	const selectedLines = $derived(
		orders.flatMap((order) => order.items
			.filter((item) => selectedLineKeys.includes(lineKey(order.id, item.productId, item.sku)))
			.map((item) => ({ ...item, quantity: reorderQuantities[lineKey(order.id, item.productId, item.sku)] ?? item.quantity })))
	);
	const selectedTotal = $derived(selectedLines.reduce((total, item) => total + item.unitPrice * item.quantity, 0));
	const selectedPieces = $derived(selectedLines.reduce((total, item) => total + item.quantity, 0));

	function lineKey(orderId: string, productId: string, sku: string) {
		return `${orderId}:${productId}:${sku}`;
	}

	function formatPrice(value: number) {
		return new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP', minimumFractionDigits: 2 }).format(value);
	}

	function formatOrderDate(value: string) {
		return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
			.format(new Date(`${value.slice(0, 10)}T12:00:00`));
	}

	function imageSource(source: string) {
		return /^https?:\/\//i.test(source) || source.startsWith('/') ? source : `/${source}`;
	}

	function openPickupPass(order: HistoryOrder) {
		dialogOrder = order;
		dialogMode = 'pickup-pass';
		cancellationError = '';
	}

	function openReceipt(order: HistoryOrder) {
		dialogOrder = order;
		dialogMode = 'receipt';
		cancellationError = '';
	}

	async function cancelOrder(order: HistoryOrder) {
		if (cancellingOrderId) return;
		cancellingOrderId = order.id;
		cancellationError = '';
		cancelErrorOrderId = '';
		try {
			const response = await fetch(`/api/qr-orders/${encodeURIComponent(order.dbId)}/cancel`, { method: 'POST' });
			const result = await response.json() as { message?: string };
			if (!response.ok) throw new Error(result.message || 'The order could not be cancelled. Please try again.');
			if (historyResult) {
				historyResult = {
					...historyResult,
					orders: historyResult.orders.map((item) => item.dbId === order.dbId ? { ...item, status: 'Cancelled' } : item)
				};
			}
			const localOrder = getLocalPurchaseOrders(profileId).find((item) => item.dbId === order.dbId);
			if (localOrder && profileId) {
				if (localOrder.stockReserved) restoreProductStock(localOrder.items);
				saveLocalPurchaseOrder(profileId, {
					...localOrder,
					status: 'Cancelled',
					stockReserved: false
				});
			}
		} catch (cause) {
			cancellationError = cause instanceof Error ? cause.message : 'The order could not be cancelled. Please try again.';
			cancelErrorOrderId = order.id;
		} finally {
			cancellingOrderId = '';
		}
	}

	function getOrderTotal(order: HistoryOrder) {
		return order.total ?? order.items.reduce((total, item) => total + item.unitPrice * item.quantity, 0);
	}

	function displayItemName(name: string) {
		return name.replace(/\s+\((?:XS|S|M|L|XL|2XL|3XL)(?:,\s*(?:XS|S|M|L|XL|2XL|3XL))*\)$/i, '');
	}

	function getFilterCount(filter: OrderFilter) {
		return filter === 'All orders'
			? orders.length
			: orders.filter((order) => order.status === filter).length;
	}

	function toggleLine(orderId: string, productId: string, sku: string, quantity: number) {
		const key = lineKey(orderId, productId, sku);
		if (selectedLineKeys.includes(key)) {
			selectedLineKeys = selectedLineKeys.filter((selectedKey) => selectedKey !== key);
		} else {
			selectedLineKeys = [...selectedLineKeys, key];
			reorderQuantities[key] ??= quantity;
		}
		reorderNotice = '';
	}

	function orderSelectionState(orderId: string, items: { productId: string; sku: string }[]) {
		const keys = items.map((item) => lineKey(orderId, item.productId, item.sku));
		const selectedCount = keys.filter((key) => selectedLineKeys.includes(key)).length;
		return { allSelected: keys.length > 0 && selectedCount === keys.length, partiallySelected: selectedCount > 0 && selectedCount < keys.length };
	}

	function toggleOrder(orderId: string, items: { productId: string; sku: string; quantity: number }[]) {
		const state = orderSelectionState(orderId, items);
		const keys = items.map((item) => lineKey(orderId, item.productId, item.sku));
		if (state.allSelected) {
			selectedLineKeys = selectedLineKeys.filter((key) => !keys.includes(key));
		} else {
			selectedLineKeys = [...new Set([...selectedLineKeys, ...keys])];
			for (const item of items) {
				const key = lineKey(orderId, item.productId, item.sku);
				reorderQuantities[key] ??= item.quantity;
			}
		}
		reorderNotice = '';
	}

	function updateQuantity(key: string, amount: number, currentQuantity: number) {
		reorderQuantities[key] = Math.max(1, (reorderQuantities[key] ?? currentQuantity) + amount);
		reorderNotice = '';
	}

	function reorderSelected() {
		let addedPieces = 0;
		const stockMessages: string[] = [];
		for (const item of selectedLines) {
			try {
				const result = addToCart(item);
				addedPieces += result.added;
				if (result.message) stockMessages.push(result.message);
			} catch (cause) {
				stockMessages.push(
					cause instanceof Error ? cause.message : `${item.name} could not be reordered.`
				);
			}
		}
		reorderNotice = addedPieces
			? `${addedPieces} item${addedPieces === 1 ? '' : 's'} added to your cart.${stockMessages.length ? ` ${stockMessages.join(' ')}` : ''}`
			: stockMessages.join(' ') || 'No items could be added to your cart.';
		selectedLineKeys = [];
	}
</script>

<svelte:window onkeydown={(event) => {
	if (event.key === 'Escape') dialogOrder = null;
}} />

<svelte:head>
	<title>Purchase history | QCU COOP SHOP</title>
	<meta name="description" content="Review previous QCU COOP orders and reorder items." />
</svelte:head>

<main class="history-page h-screen flex flex-col overflow-hidden bg-[#EAF2FC] dark:bg-[#0B1120]">
	<header class="history-toolbar">
		<div class="toolbar-title">
			<p class="orders-badge">{historyLoading ? '—' : orders.length} ORDERS · QCU COOP</p>
			<h1>Purchase <span>history</span></h1>
		</div>
		<a class="shop-link" href="/shop">← Continue shopping</a>
	</header>

	<div class="history-content flex-1 overflow-y-auto">
		<nav class="filter-tabs" aria-label="Filter orders">
			{#each filters as filter (filter)}
				<button type="button" class:active={activeFilter === filter} aria-pressed={activeFilter === filter} onclick={() => { activeFilter = filter; selectedLineKeys = []; reorderNotice = ''; }}>
					{filter}<span>{getFilterCount(filter)}</span>
				</button>
			{/each}
		</nav>

		{#if historyLoading}
			<div class="order-list history-skeleton-list" role="status" aria-label="Loading purchase history" aria-busy="true">
				<span class="sr-only">Loading purchase history</span>
				{#each [0, 1] as orderSkeleton}
					<section class="history-skeleton-card" aria-hidden="true">
						<header class="history-skeleton-header">
							<div class="history-skeleton-stack">
								<span class="history-skeleton-bar skeleton-short"></span>
								<span class="history-skeleton-bar skeleton-title"></span>
							</div>
							<div class="history-skeleton-actions">
								<span class="history-skeleton-bar skeleton-action"></span>
								<span class="history-skeleton-bar skeleton-action"></span>
								<span class="history-skeleton-bar skeleton-action"></span>
							</div>
						</header>
						{#each [0, 1] as itemSkeleton}
							<div class="history-skeleton-item">
								<span class="history-skeleton-box skeleton-checkbox"></span>
								<span class="history-skeleton-box skeleton-thumbnail"></span>
								<div class="history-skeleton-stack">
									<span class="history-skeleton-bar skeleton-item-title"></span>
									<span class="history-skeleton-bar skeleton-short"></span>
									<span class="history-skeleton-bar skeleton-code"></span>
								</div>
								<span class="history-skeleton-box skeleton-quantity"></span>
								<div class="history-skeleton-stack history-skeleton-price">
									<span class="history-skeleton-bar skeleton-short"></span>
									<span class="history-skeleton-bar skeleton-code"></span>
								</div>
							</div>
						{/each}
					</section>
				{/each}
			</div>
		{:else if filteredOrders.length}
			<div class="order-list">
				{#each filteredOrders as order (order.id)}
					<section class="order-block rounded-2xl border border-sky-200/70 bg-[#F4F9FF] p-5 dark:border-white/10 dark:bg-[#162038] sm:p-6" aria-labelledby={`order-${order.id}`}>
						<header class="order-header">
							<label class="order-select" aria-label={`Select all items in order ${order.id}`}>
								<input type="checkbox" checked={orderSelectionState(order.id, order.items).allSelected} onchange={() => toggleOrder(order.id, order.items)} />
								<span aria-hidden="true"></span>
							</label>
							<div class="order-meta">
								<h2 id={`order-${order.id}`}>{order.qrReference}</h2>
								<p>{formatOrderDate(order.date)} · {order.items.map((item) => `${item.quantity}x ${displayItemName(item.name)}`).join(', ')}</p>
							</div>
							<div class="order-actions">
								<span class="status-badge" class:claimed={order.status === 'Claimed' || order.status === 'Delivered'} class:ready={order.status === 'Ready for pickup'} class:pending={order.status === 'Pending confirmation'} class:cancelled={order.status === 'Cancelled'}>{order.status}</span>
								<strong class="order-total">{formatPrice(getOrderTotal(order))}</strong>
								{#if order.status === 'Ready for pickup'}
									<button type="button" class="pickup-pass-button" onclick={() => openPickupPass(order)}>
										<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" d="M4 7.5A2.5 2.5 0 0 1 6.5 5h11A2.5 2.5 0 0 1 20 7.5v2a2.5 2.5 0 0 0 0 5v2a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 16.5v-2a2.5 2.5 0 0 0 0-5v-2Z"/><path stroke-linecap="round" stroke-dasharray="1 3" d="M9 8v8m6-8v8"/></svg>
										Pickup pass
									</button>
									<button type="button" class="receipt-action" onclick={() => openReceipt(order)}>Receipt</button>
									<button type="button" class="cancel-order-button" onclick={() => cancelOrder(order)} disabled={cancellingOrderId === order.id}>{cancellingOrderId === order.id ? 'Cancelling…' : 'Cancel order'}</button>
								{:else}
									<button type="button" class="receipt-action" onclick={() => openReceipt(order)}>Receipt</button>
								{/if}
							</div>
						</header>
						{#if cancellationError && cancelErrorOrderId === order.id}
							<p class="cancellation-error" role="alert">{cancellationError}</p>
						{/if}

						<div class="order-items">
							{#each order.items as item (item.productId + item.sku)}
								{@const key = lineKey(order.id, item.productId, item.sku)}
								{@const itemName = displayItemName(item.name)}
								<article class="order-item">
									<label class="item-checkbox" aria-label={`Select ${itemName} from order ${order.id}`}>
										<input type="checkbox" checked={selectedLineKeys.includes(key)} onchange={() => toggleLine(order.id, item.productId, item.sku, item.quantity)} />
										<span></span>
									</label>
									<div class="item-thumbnail">
										{#if item.image}<img src={imageSource(item.image)} alt={itemName} onerror={(event) => handleImageError(event, itemName)} />{:else}<span aria-hidden="true">{itemName.slice(0, 1)}</span>{/if}
									</div>
									<div class="item-info"><h3>{itemName}</h3><p>{item.variant}</p><code>{item.sku}</code></div>
									<div class="quantity-control" aria-label={`Reorder quantity for ${itemName}`}>
										<button type="button" aria-label={`Decrease reorder quantity for ${itemName}`} onclick={() => updateQuantity(key, -1, item.quantity)}>−</button>
										<span>{reorderQuantities[key] ?? item.quantity}</span>
										<button type="button" aria-label={`Increase reorder quantity for ${itemName}`} onclick={() => updateQuantity(key, 1, item.quantity)}>+</button>
									</div>
									<div class="item-price"><strong>{formatPrice(item.unitPrice * item.quantity)}</strong><span>{formatPrice(item.unitPrice)} ea.</span></div>
								</article>
							{/each}
						</div>
					</section>
				{/each}
			</div>
		{:else if historyResult?.historyError}
			<section class="empty-history" role="alert"><span class="empty-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M4 4h16v16H4zM8 8h8M8 12h8M8 16h5" /></svg></span><h2>History is temporarily unavailable</h2><p>{historyResult.historyError}</p><a href="/orders" data-sveltekit-reload>Try again</a></section>
		{:else}
			<section class="empty-history"><span class="empty-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M4 4h16v16H4zM8 8h8M8 12h8M8 16h5" /></svg></span><h2>{activeFilter === 'All orders' ? 'No orders yet' : `No ${activeFilter.toLowerCase()} orders`}</h2><p>Your order history will appear here.</p><a href="/shop">Browse products</a></section>
		{/if}
	</div>

	<footer class="reorder-bar">
		<div class="reorder-inner">
			<div class="selection-summary"><span>Selected total</span><strong>{formatPrice(selectedTotal)}</strong><small>{selectedLines.length} lines · {selectedPieces} pcs</small></div>
			<div class="reorder-actions">
				{#if reorderNotice}<p class="reorder-notice" role="status">{reorderNotice} <a href="/cart">View cart</a></p>{/if}
				<button type="button" class="reorder-button bg-gradient-to-r from-blue-600 via-blue-500 to-sky-500 text-white hover:from-blue-500 hover:to-cyan-400" onclick={reorderSelected} disabled={!selectedLines.length}>Reorder selected <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" d="M5 12h14m-6-6 6 6-6 6" /></svg></button>
			</div>
		</div>
	</footer>
</main>

{#if dialogOrder}
	<div class="qr-overlay" role="presentation" onclick={(event) => {
		if (event.target === event.currentTarget) dialogOrder = null;
	}}>
		<div class="qr-modal" role="dialog" aria-modal="true" aria-labelledby="pickup-qr-title">
			<button type="button" class="qr-close" aria-label="Close order details" onclick={() => (dialogOrder = null)}>×</button>
			{#if dialogMode === 'pickup-pass'}
				<p class="qr-eyebrow">Click &amp; collect pass</p>
				<h2 id="pickup-qr-title">{dialogOrder.id}</h2>
				<div class="pass-customer">
					<strong>{[page.data.user?.firstName, page.data.user?.lastName].filter(Boolean).join(' ') || 'QCU Coop Customer'}</strong>
					<span>ID: {page.data.user?.id ?? 'Not available'}</span>
				</div>
				<p class="pass-warning">For your security, the order QR code is shown only once, right after you place the order. Give the cashier your order reference to claim this order.</p>
				<dl class="pass-summary">
					<div><dt>Order</dt><dd>{dialogOrder.qrReference}</dd></div>
					<div><dt>Amount to pay</dt><dd>{formatPrice(getOrderTotal(dialogOrder))} · cash on pickup</dd></div>
					<div><dt>Pickup</dt><dd>Bautista Building Basement, Counter 1</dd></div>
				</dl>
				<button type="button" class="receipt-button" onclick={() => (dialogMode = 'receipt')}>View purchase history</button>
			{:else}
				<p class="qr-eyebrow">Purchase receipt</p>
				<h2 id="pickup-qr-title">{dialogOrder.id}</h2>
				<p class="qr-instructions">{formatOrderDate(dialogOrder.date)} · {dialogOrder.status}</p>
				<div class="receipt-lines">
					{#each dialogOrder.items as item (item.productId + item.sku)}
						<div><span>{item.quantity}x {displayItemName(item.name)}</span><strong>{formatPrice(item.unitPrice * item.quantity)}</strong></div>
					{/each}
				</div>
				<div class="qr-total"><span>Order total</span><strong>{formatPrice(getOrderTotal(dialogOrder))}</strong></div>
				<button type="button" class="receipt-button" onclick={() => (dialogOrder = null)}>Done</button>
			{/if}
		</div>
	</div>
{/if}

<style>
	:global(body) { margin: 0; background: #0b1120; color: #f4f8ff; font-family: 'Montserrat', sans-serif; }
	.history-page { --history-skeleton-base: rgba(148, 163, 184, .12); --history-skeleton-highlight: rgba(148, 163, 184, .22); display: flex; height: 100vh; height: 100dvh; flex-direction: column; overflow: hidden; background: #0b1120; color: #f4f8ff; }
	.history-toolbar { display: flex; min-height: 5rem; flex-shrink: 0; align-items: center; gap: 1rem; border-bottom: 1px solid #1d385c; padding: .8rem clamp(1rem, 4vw, 3.75rem); }
	.toolbar-title { min-width: 0; }
	.toolbar-title h1 { margin: 0; color: #fff; font-size: 1.15rem; font-weight: 800; }
	.toolbar-title p { margin: .2rem 0 0; color: #83a3cf; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: .7rem; letter-spacing: .04em; text-transform: uppercase; }
	.shop-link { margin-left: auto; padding: .65rem .9rem; font-size: .76rem; font-weight: 700; text-decoration: none; }
	.history-content { width: min(100% - 2rem, 65rem); min-height: 0; flex: 1 1 0%; overflow-y: auto; overscroll-behavior: contain; scrollbar-width: thin; margin: 0 auto; padding: 1.25rem 0 2rem; }
	.history-skeleton-card { overflow: hidden; border: 1px solid #1d385c; border-radius: 1rem; background: #162038; padding: 1.25rem; }
	.history-skeleton-header { display: flex; align-items: flex-end; justify-content: space-between; gap: 1rem; border-bottom: 1px solid #1d385c; padding: .2rem 0 1rem; }
	.history-skeleton-stack { display: grid; align-content: start; gap: .55rem; }
	.history-skeleton-actions { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: .65rem; }
	.history-skeleton-item { display: grid; grid-template-columns: 1.25rem 5.25rem minmax(8rem, 1fr) 8.25rem 7rem; align-items: start; gap: 1rem; border-bottom: 1px solid #1d385c; padding: 1.15rem 0; }
	.history-skeleton-item:last-child { border-bottom: 0; padding-bottom: 0; }
	.history-skeleton-bar, .history-skeleton-box { display: block; background: linear-gradient(90deg, var(--history-skeleton-base) 20%, var(--history-skeleton-highlight) 50%, var(--history-skeleton-base) 80%); background-size: 200% 100%; animation: history-skeleton-shimmer 1.6s ease-in-out infinite; }
	.history-skeleton-bar { height: .75rem; border-radius: 999px; }
	.history-skeleton-box { border-radius: .55rem; }
	.skeleton-short { width: 7rem; }
	.skeleton-title { width: 10rem; height: 1.3rem; }
	.skeleton-action { width: 5.5rem; height: 2.45rem; }
	.skeleton-checkbox { width: 1.15rem; height: 1.15rem; margin-top: 2rem; }
	.skeleton-thumbnail { width: 5.25rem; aspect-ratio: 1; }
	.skeleton-item-title { width: min(100%, 14rem); height: 1rem; }
	.skeleton-code { width: 5rem; height: .65rem; }
	.skeleton-quantity { width: 6.75rem; height: 2.45rem; }
	.history-skeleton-price { justify-items: end; padding-top: .2rem; }
	@keyframes history-skeleton-shimmer { to { background-position: -200% 0; } }
	@media (prefers-reduced-motion: reduce) { .history-skeleton-bar, .history-skeleton-box { animation: none; } }
	.filter-tabs { display: flex; flex-wrap: wrap; gap: .5rem; margin-bottom: 1.8rem; }
	.filter-tabs button { display: inline-flex; min-height: 2.65rem; align-items: center; gap: .55rem; border: 1px solid #2a4567; border-radius: 999px; background: #10294b; padding: .55rem 1rem; color: #9eb5d6; font: inherit; font-size: .76rem; font-weight: 700; cursor: pointer; transition: background 140ms ease, color 140ms ease, border-color 140ms ease; }
	.filter-tabs button.active { border-color: transparent; background: linear-gradient(to right, #2563eb, #3b82f6, #0ea5e9); color: #fff; }
	.filter-tabs button.active:hover { background: linear-gradient(to right, #3b82f6, #0ea5e9, #22d3ee); }
	.filter-tabs button span { color: inherit; opacity: .68; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: .65rem; }
	.order-list { display: grid; gap: 1rem; }
	.order-block { min-width: 0; }
	.order-header { display: flex; align-items: flex-end; justify-content: space-between; gap: 1rem; border-bottom: 1px solid #1d385c; padding: .2rem 0 1rem; }
	.order-meta p { display: flex; flex-wrap: wrap; align-items: center; gap: .5rem; margin: 0 0 1.2rem; color: #8eadd4; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: .72rem; }
	.order-meta h2 { margin: 0; color: #fff; font-size: 1.3rem; font-weight: 800; }
	.order-actions { display: flex; flex-wrap: wrap; align-items: center; justify-content: flex-end; gap: .65rem; }
	.order-total { display: inline-block; color: #f3f7ff; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: .9rem; font-weight: 800; white-space: nowrap; }
	.status-badge { border-radius: .55rem; padding: .42rem .72rem; font-size: .65rem; font-weight: 900; letter-spacing: .06em; text-transform: uppercase; }
	.status-badge.claimed { background: #073d3b; color: #39d99a; }
	.status-badge.ready { background: #3e3212; color: #f4c85b; }
	.status-badge.cancelled { background: #45202c; color: #ff8d9c; }
	.qr-overlay { position: fixed; inset: 0; z-index: 50; display: grid; place-items: center; padding: 1rem; background: rgba(3, 18, 42, .72); backdrop-filter: blur(4px); }
	.qr-modal { position: relative; display: grid; width: min(100%, 24rem); justify-items: center; box-sizing: border-box; border-radius: 1rem; background: #fff; padding: 2rem; color: #10294b; text-align: center; box-shadow: 0 24px 70px rgba(3, 18, 42, .35); }
	.qr-close { position: absolute; top: .8rem; right: .8rem; display: grid; width: 2rem; height: 2rem; place-items: center; border: 0; border-radius: 50%; background: #edf3fa; color: #345477; font-size: 1.3rem; cursor: pointer; }
	.qr-eyebrow { margin: .2rem 0 0; color: #155bd8; font-size: .68rem; font-weight: 900; letter-spacing: .14em; text-transform: uppercase; }
	.qr-modal h2 { max-width: 100%; margin: .45rem 0 0; overflow-wrap: anywhere; font-size: 1.15rem; }
	.qr-instructions { margin: .5rem 0 1rem; color: #617895; font-size: .76rem; line-height: 1.5; }
	.qr-total { display: flex; width: 100%; justify-content: space-between; gap: 1rem; margin-top: 1rem; border-top: 1px solid #d9e0ea; padding-top: .9rem; color: #617895; font-size: .75rem; font-weight: 700; }
	.qr-total strong { color: #10294b; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: .95rem; }
	.order-items { display: grid; }
	.order-item { display: grid; grid-template-columns: 1.25rem 5.25rem minmax(8rem, 1fr) 8.25rem 7rem; align-items: start; gap: 1rem; border-bottom: 1px solid #1d385c; padding: 1.15rem 0; }
	.item-checkbox { display: grid; height: 5.25rem; place-items: center; cursor: pointer; }
	.item-checkbox input { position: absolute; width: 1px; height: 1px; opacity: 0; }
	.item-checkbox span { width: 1.15rem; height: 1.15rem; border: 1px solid #6f89ac; border-radius: .28rem; background: #10294b; }
	.item-checkbox input:checked + span { border-color: #2d6cff; background: #2d6cff; box-shadow: inset 0 0 0 3px #10294b; }
	.item-checkbox input:focus-visible + span { outline: 2px solid #8bb8ff; outline-offset: 2px; }
	.item-thumbnail { display: grid; width: 5.25rem; aspect-ratio: 1; place-items: center; overflow: hidden; color: #2563eb; }
	.item-thumbnail img { width: 100%; height: 100%; box-sizing: border-box; padding: .45rem; object-fit: contain; }
	.item-thumbnail > span { font-size: 1.5rem; font-weight: 900; }
	.item-info { min-width: 0; }
	.item-info h3 { margin: 0; color: #fff; font-size: .95rem; font-weight: 800; line-height: 1.35; }
	.item-info p, .item-info code { display: block; margin: .28rem 0 0; color: #8eadd4; font-size: .76rem; }
	.item-info code { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: .69rem; }
	.quantity-control { display: inline-grid; width: max-content; justify-self: start; grid-template-columns: 2.25rem 2.25rem 2.25rem; height: 2.45rem; overflow: hidden; border-radius: .6rem; background: #172f50; }
	.quantity-control button { border: 0; background: transparent; color: #d4d4d8; font-size: 1.15rem; font-weight: 800; cursor: pointer; }
	.quantity-control button:hover { background: #223e62; }
	.quantity-control span { display: grid; place-items: center; border-right: 1px solid #29496f; border-left: 1px solid #29496f; color: #f4f8ff; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: .85rem; }
	.item-price { display: grid; justify-items: end; gap: .3rem; text-align: right; }
	.item-price strong { color: #f3f7ff; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: .9rem; white-space: nowrap; }
	.item-price span { color: #7292be; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: .68rem; white-space: nowrap; }
	.empty-history { display: grid; justify-items: center; padding: 4rem 1rem; text-align: center; }
	.empty-icon { display: grid; width: 3.5rem; height: 3.5rem; place-items: center; border: 1px solid #29496f; border-radius: 1rem; background: #10294b; color: #a7c5ed; }
	.empty-icon svg { width: 1.65rem; height: 1.65rem; }
	.empty-history h2 { margin: 1rem 0 .35rem; color: #fff; font-size: 1.1rem; }
	.empty-history p { margin: 0 0 1rem; color: #8eadd4; font-size: .8rem; }
	.empty-history a { color: #8bb8ff; font-size: .8rem; font-weight: 800; }
	.reorder-bar { z-index: 20; flex-shrink: 0; border-top: 1px solid #244364; background: rgba(12, 39, 72, .97); backdrop-filter: blur(12px); }
	.reorder-inner { display: flex; min-height: 6.1rem; align-items: center; justify-content: space-between; gap: 1rem; width: min(100% - 2rem, 68rem); margin: 0 auto; }
	.selection-summary { display: grid; gap: .1rem; }
	.selection-summary span { color: #87a7d0; font-size: .65rem; font-weight: 800; letter-spacing: .15em; text-transform: uppercase; }
	.selection-summary strong { color: #f3f7ff; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 1.2rem; }
	.selection-summary small { color: #7897c0; font-size: .63rem; }
	.reorder-actions { display: flex; align-items: center; gap: 1rem; }
	.reorder-notice { margin: 0; color: #7de2ad; font-size: .73rem; }
	.reorder-notice a { margin-left: .25rem; color: #b9d5ff; font-weight: 800; }
	.reorder-button { display: inline-flex; min-height: 3.1rem; align-items: center; justify-content: center; gap: .65rem; border: 0; border-radius: .75rem; padding: .75rem 1.2rem; font: inherit; font-size: .82rem; font-weight: 900; cursor: pointer; }
	.reorder-button:disabled { background: #405c7c; color: #a4b8d0; cursor: not-allowed; }
	.reorder-button svg { width: 1rem; height: 1rem; }
	@media (max-width: 760px) {
		.order-header { align-items: flex-start; flex-direction: column; }
		.order-meta p { margin-bottom: .8rem; }
		.order-actions { width: 100%; justify-content: flex-start; }
		.order-item { grid-template-columns: 1.1rem 4.25rem minmax(0, 1fr) 7rem; gap: .7rem; }
		.history-skeleton-header { align-items: flex-start; flex-direction: column; }
		.history-skeleton-actions { width: 100%; justify-content: flex-start; }
		.history-skeleton-item { grid-template-columns: 1.1rem 4.25rem minmax(0, 1fr) 7rem; gap: .7rem; }
		.skeleton-checkbox { margin-top: 1.5rem; }
		.skeleton-thumbnail { width: 4.25rem; }
		.skeleton-quantity { grid-column: 3; grid-row: 2; }
		.history-skeleton-price { grid-column: 4; grid-row: 2; justify-items: start; }
		.item-checkbox { height: 4.25rem; }
		.item-thumbnail { width: 4.25rem; }
		.order-total { justify-items: start; }
		.quantity-control { grid-column: 3; }
		.item-price { grid-column: 4; grid-row: 2; }
		.reorder-inner { min-height: 5.5rem; }
		.reorder-notice { display: none; }
	}
	@media (max-width: 480px) {
		.history-content { width: min(100% - 1.25rem, 65rem); padding-top: .9rem; }
		.filter-tabs { flex-wrap: nowrap; overflow-x: auto; padding-bottom: .25rem; }
		.filter-tabs button { flex: 0 0 auto; padding: .5rem .8rem; font-size: .68rem; }
		.order-item { grid-template-columns: 1rem 3.5rem minmax(0, 1fr); gap: .55rem; }
		.history-skeleton-item { grid-template-columns: 1rem 3.5rem minmax(0, 1fr); gap: .55rem; }
		.skeleton-checkbox { margin-top: 1.15rem; }
		.skeleton-thumbnail { width: 3.5rem; }
		.skeleton-quantity { grid-column: 3; grid-row: 2; }
		.history-skeleton-price { grid-column: 3; grid-row: 3; }
		.item-checkbox { height: 3.5rem; }
		.item-thumbnail { width: 3.5rem; }
		.item-info h3 { font-size: .82rem; }
		.quantity-control { grid-column: 3; }
		.item-price { grid-column: 3; grid-row: 3; justify-items: start; text-align: left; }
		.status-badge { margin-right: auto; }
		.qr-modal { padding: 1.5rem; }
		.reorder-inner { width: min(100% - 1.25rem, 68rem); }
		.reorder-button { padding: .7rem .85rem; font-size: .72rem; }
		.selection-summary strong { font-size: 1rem; }
	}
	:global(html:not([data-theme='dark']) body) { background: #eaf2fc; color: #0c2340; }
	:global(html:not([data-theme='dark']) .history-page) { --history-skeleton-base: rgba(12, 35, 64, .08); --history-skeleton-highlight: rgba(12, 35, 64, .14); background: #eaf2fc; color: #0c2340; }
	:global(html:not([data-theme='dark']) .history-skeleton-card) { border-color: #d9e0ea; background: #f4f9ff; }
	:global(html:not([data-theme='dark']) .history-toolbar) { border-color: #d9e0ea; }
	:global(html:not([data-theme='dark']) .back-button) { background: #e8eff7; color: #17385f; }
	:global(html:not([data-theme='dark']) .toolbar-title h1), :global(html:not([data-theme='dark']) .order-meta h2), :global(html:not([data-theme='dark']) .item-info h3), :global(html:not([data-theme='dark']) .item-price strong), :global(html:not([data-theme='dark']) .selection-summary strong), :global(html:not([data-theme='dark']) .empty-history h2) { color: #10294b; }
	:global(html:not([data-theme='dark']) .toolbar-title p), :global(html:not([data-theme='dark']) .order-meta p), :global(html:not([data-theme='dark']) .order-count), :global(html:not([data-theme='dark']) .order-total span), :global(html:not([data-theme='dark']) .item-info p), :global(html:not([data-theme='dark']) .item-info code), :global(html:not([data-theme='dark']) .item-price span), :global(html:not([data-theme='dark']) .selection-summary small), :global(html:not([data-theme='dark']) .empty-history p) { color: #6d83a2; }
	:global(html:not([data-theme='dark']) .order-meta p strong) { color: #345477; }
	:global(html:not([data-theme='dark']) .order-total strong) { color: #10294b; }
	:global(html:not([data-theme='dark']) .shop-link) { border-color: rgba(125, 211, 252, .8); }
	:global(html:not([data-theme='dark']) .filter-tabs button:not(.active)) { border-color: #d5dfec; background: #edf3fa; color: #536b8a; }
	:global(html:not([data-theme='dark']) .order-header) { border-bottom-color: #d9e0ea; }
	:global(html:not([data-theme='dark']) .order-item) { border-bottom-color: #d9e0ea; }
	:global(html:not([data-theme='dark']) .history-skeleton-header), :global(html:not([data-theme='dark']) .history-skeleton-item) { border-color: #d9e0ea; }
	:global(html:not([data-theme='dark']) .status-badge.claimed) { background: #e3f7ed; color: #168251; }
	:global(html:not([data-theme='dark']) .status-badge.ready) { background: #fff4d9; color: #9b6500; }
	:global(html:not([data-theme='dark']) .status-badge.cancelled) { background: #fdebed; color: #b42336; }
	:global(html:not([data-theme='dark']) .item-checkbox span) { border-color: #aebdd0; background: #fff; }
	:global(html:not([data-theme='dark']) .item-checkbox input:checked + span) { border-color: #155bd8; background: #155bd8; box-shadow: inset 0 0 0 3px #fff; }
	:global(html:not([data-theme='dark']) .item-checkbox input:focus-visible + span) { outline-color: #155bd8; }
	:global(html:not([data-theme='dark']) .quantity-control) { background: #e8eff7; }
	:global(html:not([data-theme='dark']) .quantity-control button) { color: #38506f; }
	:global(html:not([data-theme='dark']) .quantity-control button:hover) { background: #d8e5f3; }
	:global(html:not([data-theme='dark']) .quantity-control span) { border-color: #c6d3e2; color: #17385f; }
	:global(html:not([data-theme='dark']) .empty-icon) { border-color: #d5dfec; background: #edf3fa; color: #2563eb; }
	:global(html:not([data-theme='dark']) .empty-history a), :global(html:not([data-theme='dark']) .reorder-notice a) { color: #155bd8; }
	:global(html:not([data-theme='dark']) .reorder-bar) { border-color: #d7e0ec; background: rgba(234, 242, 252, .97); }
	:global(html:not([data-theme='dark']) .selection-summary span) { color: #7890b6; }
	:global(html:not([data-theme='dark']) .reorder-notice) { color: #168251; }
	:global(html:not([data-theme='dark']) .reorder-button:disabled) { background: #d4deeb; color: #7588a3; }
	:global(html[data-appearance='qcu-navy-gold']) .history-page { background: var(--bg-gradient); color: #f1f5f9; }
	:global(html[data-appearance='qcu-navy-gold']) .history-toolbar { min-height: 7rem; border-color: rgba(252, 211, 77, .16); background: transparent; padding-inline: clamp(1rem, 5vw, 5rem); }
	:global(html[data-appearance='qcu-navy-gold']) .toolbar-title h1 { color: #f8fafc; font-size: clamp(1.8rem, 4vw, 2.75rem); font-weight: 900; letter-spacing: -.05em; }
	:global(html[data-appearance='qcu-navy-gold']) .toolbar-title h1 span { color: #f4c95d; }
	:global(html[data-appearance='qcu-navy-gold']) .toolbar-title .orders-badge { width: fit-content; margin: 0 0 .45rem; border: 1px solid rgba(252, 211, 77, .55); border-radius: 999px; padding: .32rem .72rem; color: #f4c95d; font-family: inherit; font-size: .64rem; font-weight: 900; letter-spacing: .13em; }
	:global(html[data-appearance='qcu-navy-gold']) .shop-link { border: 1px solid rgba(252, 211, 77, .42); border-radius: 999px; background: transparent; padding: .65rem 1rem; color: #f5d477; }
	:global(html[data-appearance='qcu-navy-gold']) .shop-link:hover { background: rgba(252, 211, 77, .12); }
	:global(html[data-appearance='qcu-navy-gold']) .history-content { width: min(100% - 3rem, 78rem); padding-top: 1.5rem; }
	:global(html[data-appearance='qcu-navy-gold']) .filter-tabs { gap: .6rem; margin-bottom: 1.4rem; }
	:global(html[data-appearance='qcu-navy-gold']) .filter-tabs button:not(.active) { border-color: rgba(252, 211, 77, .26); background: rgba(22, 35, 62, .72); color: #cbd5e1; }
	:global(html[data-appearance='qcu-navy-gold']) .filter-tabs button.active,
	:global(html[data-appearance='qcu-navy-gold']) .filter-tabs button.active:hover { border-color: #e5b64f; background: #e5b64f !important; background-image: none !important; color: #111827 !important; }
	:global(html[data-appearance='qcu-navy-gold']) .order-block { border-color: rgba(252, 211, 77, .18); background: #16233e; }
	:global(html[data-appearance='qcu-navy-gold']) .order-header { display: grid; grid-template-columns: 1.25rem minmax(0, 1fr) auto; align-items: center; gap: .9rem; border-color: rgba(252, 211, 77, .16); }
	:global(html[data-appearance='qcu-navy-gold']) .order-select { display: grid; width: 1.25rem; height: 2rem; place-items: center; cursor: pointer; }
	:global(html[data-appearance='qcu-navy-gold']) .order-select input { position: absolute; width: 1px; height: 1px; opacity: 0; }
	:global(html[data-appearance='qcu-navy-gold']) .order-select span { width: 1.1rem; height: 1.1rem; border: 1px solid rgba(252, 211, 77, .52); border-radius: .3rem; background: #101b33; }
	:global(html[data-appearance='qcu-navy-gold']) .order-select input:checked + span { border-color: #e5b64f; background: #e5b64f; box-shadow: inset 0 0 0 3px #16233e; }
	:global(html[data-appearance='qcu-navy-gold']) .order-select input:focus-visible + span { outline: 2px solid #f4c95d; outline-offset: 2px; }
	:global(html[data-appearance='qcu-navy-gold']) .order-meta { min-width: 0; }
	:global(html[data-appearance='qcu-navy-gold']) .order-meta h2 { overflow-wrap: anywhere; color: #f8fafc; font-size: 1.05rem; font-weight: 900; letter-spacing: .015em; }
	:global(html[data-appearance='qcu-navy-gold']) .order-meta p { display: block; margin: .35rem 0 0; color: #aab8cf; font-family: inherit; font-size: .75rem; line-height: 1.5; }
	:global(html[data-appearance='qcu-navy-gold']) .order-actions { max-width: 35rem; align-items: center; gap: .5rem; }
	:global(html[data-appearance='qcu-navy-gold']) .status-badge { border: 1px solid rgba(252, 211, 77, .55); border-radius: 999px; background: rgba(245, 158, 11, .08); padding: .43rem .75rem; color: #f5d477; font-size: .66rem; letter-spacing: 0; text-transform: none; white-space: nowrap; }
	:global(html[data-appearance='qcu-navy-gold']) .status-badge.claimed,
	:global(html[data-appearance='qcu-navy-gold']) .status-badge.ready,
	:global(html[data-appearance='qcu-navy-gold']) .status-badge.cancelled,
	:global(html[data-appearance='qcu-navy-gold']) .status-badge.pending { border-color: rgba(252, 211, 77, .55); background: rgba(245, 158, 11, .08); color: #f5d477; }
	:global(html[data-appearance='qcu-navy-gold']) .order-total { color: #f8fafc; font-family: inherit; font-size: 1rem; font-weight: 900; white-space: nowrap; }
	:global(html[data-appearance='qcu-navy-gold']) .pickup-pass-button,
	:global(html[data-appearance='qcu-navy-gold']) .receipt-action,
	:global(html[data-appearance='qcu-navy-gold']) .cancel-order-button { display: inline-flex; min-height: 2.35rem; align-items: center; justify-content: center; gap: .35rem; border: 1px solid rgba(252, 211, 77, .34); border-radius: 999px; padding: .48rem .75rem; font: inherit; font-size: .69rem; font-weight: 800; cursor: pointer; white-space: nowrap; }
	:global(html[data-appearance='qcu-navy-gold']) .pickup-pass-button { border-color: transparent; background: var(--accent-gradient); color: #111827; }
	:global(html[data-appearance='qcu-navy-gold']) .pickup-pass-button svg { width: 1rem; height: 1rem; }
	:global(html[data-appearance='qcu-navy-gold']) .receipt-action { background: rgba(15, 23, 42, .3); color: #f5d477; }
	:global(html[data-appearance='qcu-navy-gold']) .cancel-order-button { border-color: rgba(248, 113, 113, .32); background: rgba(127, 29, 29, .14); color: #fecaca; }
	:global(html[data-appearance='qcu-navy-gold']) .cancel-order-button:disabled { opacity: .6; cursor: wait; }
	:global(html[data-appearance='qcu-navy-gold']) .cancellation-error { margin: .7rem 0 0 2.15rem; color: #fecaca; font-size: .75rem; }
	:global(html[data-appearance='qcu-navy-gold']) .order-item { border-color: rgba(252, 211, 77, .12); }
	:global(html[data-appearance='qcu-navy-gold']) .item-checkbox span { border-color: rgba(252, 211, 77, .42); background: #101b33; }
	:global(html[data-appearance='qcu-navy-gold']) .item-checkbox input:checked + span { border-color: #e5b64f; background: #e5b64f; box-shadow: inset 0 0 0 3px #16233e; }
	:global(html[data-appearance='qcu-navy-gold']) .item-checkbox input:focus-visible + span { outline-color: #f4c95d; }
	:global(html[data-appearance='qcu-navy-gold']) .quantity-control { border: 1px solid rgba(252, 211, 77, .16); background: #101b33; }
	:global(html[data-appearance='qcu-navy-gold']) .quantity-control button { color: #f4c95d; }
	:global(html[data-appearance='qcu-navy-gold']) .quantity-control button:hover { background: rgba(252, 211, 77, .1); }
	:global(html[data-appearance='qcu-navy-gold']) .quantity-control span { border-color: rgba(252, 211, 77, .16); }
	:global(html[data-appearance='qcu-navy-gold']) .empty-history { min-height: 17rem; align-content: center; margin: 1rem 0; border: 1px solid rgba(252, 211, 77, .14); border-radius: 1.4rem; background: rgba(22, 35, 62, .72); }
	:global(html[data-appearance='qcu-navy-gold']) .empty-icon { border-color: rgba(252, 211, 77, .28); background: #101b33; color: #f4c95d; }
	:global(html[data-appearance='qcu-navy-gold']) .empty-history h2 { color: #f8fafc; font-size: 1.2rem; }
	:global(html[data-appearance='qcu-navy-gold']) .empty-history p { color: #aab8cf; }
	:global(html[data-appearance='qcu-navy-gold']) .empty-history a { display: inline-flex; border-radius: 999px; background: var(--accent-gradient); padding: .72rem 1.05rem; color: #111827; font-size: .76rem; font-weight: 900; text-decoration: none; }
	:global(html[data-appearance='qcu-navy-gold']) .reorder-bar { border-color: rgba(252, 211, 77, .2); background: rgba(16, 27, 51, .96); }
	:global(html[data-appearance='qcu-navy-gold']) .selection-summary span { color: #f4c95d; }
	:global(html[data-appearance='qcu-navy-gold']) .selection-summary strong { color: #f8fafc; }
	:global(html[data-appearance='qcu-navy-gold']) .selection-summary small { color: #aab8cf; }
	:global(html[data-appearance='qcu-navy-gold']) .reorder-button { min-height: 2.8rem; border-radius: 999px; background: var(--accent-gradient); color: #111827; }
	:global(html[data-appearance='qcu-navy-gold']) .reorder-button:disabled { background-image: none !important; background-color: #29364e !important; color: #8290a7 !important; }
	:global(html[data-appearance='qcu-navy-gold']) .qr-modal { border: 1px solid rgba(252, 211, 77, .3); border-radius: 1.35rem; background: #16233e; color: #f8fafc; text-align: left; }
	:global(html[data-appearance='qcu-navy-gold']) .qr-eyebrow { color: #f4c95d; }
	:global(html[data-appearance='qcu-navy-gold']) .qr-modal h2 { color: #f8fafc; }
	:global(html[data-appearance='qcu-navy-gold']) .qr-instructions { color: #aab8cf; }
	:global(html[data-appearance='qcu-navy-gold']) .qr-close { background: #101b33; color: #f5d477; }
	:global(html[data-appearance='qcu-navy-gold']) .pass-customer { display: grid; gap: .2rem; width: 100%; margin: .6rem 0 1rem; }
	:global(html[data-appearance='qcu-navy-gold']) .pass-customer strong { color: #f8fafc; font-size: 1rem; }
	:global(html[data-appearance='qcu-navy-gold']) .pass-customer span { color: #aab8cf; font-size: .76rem; }
	:global(html[data-appearance='qcu-navy-gold']) .pass-warning { width: 100%; box-sizing: border-box; margin: 0 0 1rem; border: 1px solid rgba(252, 211, 77, .58); border-radius: .9rem; background: rgba(245, 158, 11, .08); padding: .8rem; color: #f8e6b0; font-size: .76rem; line-height: 1.55; text-align: left; }
	:global(html[data-appearance='qcu-navy-gold']) .pass-summary { display: grid; width: 100%; gap: .75rem; margin: 0; }
	:global(html[data-appearance='qcu-navy-gold']) .pass-summary div { display: grid; grid-template-columns: 7rem minmax(0, 1fr); gap: .6rem; border-bottom: 1px solid rgba(252, 211, 77, .12); padding-bottom: .65rem; }
	:global(html[data-appearance='qcu-navy-gold']) .pass-summary dt { color: #aab8cf; font-size: .74rem; font-weight: 700; }
	:global(html[data-appearance='qcu-navy-gold']) .pass-summary dd { margin: 0; color: #f8fafc; font-size: .76rem; font-weight: 800; overflow-wrap: anywhere; }
	:global(html[data-appearance='qcu-navy-gold']) .receipt-lines { display: grid; width: 100%; gap: .5rem; }
	:global(html[data-appearance='qcu-navy-gold']) .receipt-lines div { display: flex; justify-content: space-between; gap: .75rem; border-bottom: 1px solid rgba(252, 211, 77, .12); padding: .55rem 0; color: #e2e8f0; font-size: .76rem; }
	:global(html[data-appearance='qcu-navy-gold']) .receipt-lines strong { color: #f8fafc; white-space: nowrap; }
	:global(html[data-appearance='qcu-navy-gold']) .qr-total { border-color: rgba(252, 211, 77, .2); color: #aab8cf; }
	:global(html[data-appearance='qcu-navy-gold']) .qr-total strong { color: #f4c95d; }
	:global(html[data-appearance='qcu-navy-gold']) .receipt-button { display: inline-flex; min-height: 2.75rem; align-items: center; justify-content: center; width: 100%; margin-top: 1rem; border: 0; border-radius: 999px; background: var(--accent-gradient); color: #111827; font: inherit; font-size: .8rem; font-weight: 900; cursor: pointer; }
	@media (max-width: 760px) {
		:global(html[data-appearance='qcu-navy-gold']) .order-header { grid-template-columns: 1.1rem minmax(0, 1fr); }
		:global(html[data-appearance='qcu-navy-gold']) .order-actions { grid-column: 2; justify-content: flex-start; }
	}
	@media (max-width: 480px) {
		:global(html[data-appearance='qcu-navy-gold']) .history-content { width: min(100% - 1.25rem, 78rem); }
		:global(html[data-appearance='qcu-navy-gold']) .history-toolbar { min-height: 6rem; gap: .6rem; padding-inline: .75rem; }
		:global(html[data-appearance='qcu-navy-gold']) .toolbar-title h1 { font-size: 1.5rem; }
		:global(html[data-appearance='qcu-navy-gold']) .toolbar-title .orders-badge { font-size: .55rem; }
		:global(html[data-appearance='qcu-navy-gold']) .shop-link { padding: .48rem .62rem; font-size: .62rem; }
		:global(html[data-appearance='qcu-navy-gold']) .order-actions { flex-wrap: wrap; }
		:global(html[data-appearance='qcu-navy-gold']) .pickup-pass-button,
		:global(html[data-appearance='qcu-navy-gold']) .receipt-action,
		:global(html[data-appearance='qcu-navy-gold']) .cancel-order-button { min-height: 2.15rem; padding: .42rem .6rem; font-size: .63rem; }
		:global(html[data-appearance='qcu-navy-gold']) .pass-summary div { grid-template-columns: 5.5rem minmax(0, 1fr); }
	}
</style>
