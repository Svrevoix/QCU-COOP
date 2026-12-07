<script lang="ts">
	import { page } from '$app/state';
	import { setContext } from 'svelte';
	import { fade } from 'svelte/transition';
	import CashierNavigation from '$lib/components/CashierNavigation.svelte';
	import CashierSidebarHeader from '$lib/components/CashierSidebarHeader.svelte';
	import StaffLogout from '$lib/components/StaffLogout.svelte';

	let { children } = $props();
	let sidebarState = $state({ collapsed: true, mobileOpen: false });
	const sidebar = {
		get collapsed() {
			return sidebarState.collapsed;
		},
		get mobileOpen() {
			return sidebarState.mobileOpen;
		},
		toggleCollapsed() {
			sidebarState.collapsed = !sidebarState.collapsed;
		},
		toggleMobile() {
			sidebarState.mobileOpen = !sidebarState.mobileOpen;
		},
		closeMobile() {
			sidebarState.mobileOpen = false;
		}
	};
	setContext('cashierSidebar', sidebar);

	$effect(() => {
		if (!sidebarState.mobileOpen) return;
		const previousOverflow = document.body.style.overflow;
		document.body.style.overflow = 'hidden';
		return () => {
			document.body.style.overflow = previousOverflow;
		};
	});
</script>

<svelte:window
	onkeydown={(event) => {
		if (event.key === 'Escape') sidebar.closeMobile();
	}}
/>

<div class="cashier-layout" class:collapsed={sidebar.collapsed} class:mobile-open={sidebar.mobileOpen}>
	<aside class="cashier-sidebar" id="cashier-sidebar" aria-label="Cashier workspace navigation">
		<CashierSidebarHeader
			collapsed={sidebar.collapsed}
			href="/staff/pos/register"
			onToggle={sidebar.toggleCollapsed}
		/>
		<p class="sidebar-label">Workspace</p>
		<CashierNavigation collapsed={sidebar.collapsed} onNavigate={sidebar.closeMobile} />
		<StaffLogout />
	</aside>
	{#if sidebar.mobileOpen}
		<button
			class="cashier-sidebar-backdrop"
			type="button"
			aria-label="Close navigation"
			onclick={sidebar.closeMobile}
		></button>
	{/if}
	<main class="cashier-layout-content">
		{#key page.url.pathname}
			<div class="cashier-route-content" in:fade={{ duration: 180 }}>
				{@render children()}
			</div>
		{/key}
	</main>
</div>

<style>
	:global(html:has(.cashier-layout)) {
		font-size: 16px !important;
	}

	.cashier-layout {
		--cashier-accent-foreground: #fff;
		--cashier-chart-accent: #3b82f6;
		--cashier-chart-secondary: #22c55e;
		--cashier-chart-track: #dbe4ee;
		display: flex;
		min-height: 100dvh;
		background: var(--bg-gradient);
		color: var(--text-primary);
		font-family: 'Plus Jakarta Sans', sans-serif;
	}

	:global(html[data-appearance='qcu-navy-gold'] .cashier-layout) {
		--cashier-accent-foreground: #14223d;
		--cashier-chart-accent: #e5b64f;
		--cashier-chart-secondary: #b78627;
		--cashier-chart-track: #344763;
	}

	.cashier-sidebar {
		position: sticky;
		z-index: 20;
		top: 0;
		display: flex;
		box-sizing: border-box;
		width: 15rem;
		height: 100dvh;
		flex: 0 0 15rem;
		flex-direction: column;
		overflow: hidden;
		border-right: 1px solid var(--card-border);
		background: var(--card-surface);
		padding: 1.25rem 0.9rem 0.9rem;
		backdrop-filter: blur(18px);
		transition: width 300ms ease-out, flex-basis 300ms ease-out, padding 300ms ease-out;
	}

	.cashier-layout.collapsed .cashier-sidebar {
		width: 5rem;
		flex-basis: 5rem;
		padding: 0.65rem 0.5rem;
	}

	.sidebar-label {
		max-height: 1.5rem;
		margin: 0;
		overflow: hidden;
		padding: 0 0.8rem 0.65rem;
		color: var(--text-muted);
		font-size: 0.6rem;
		font-weight: 800;
		letter-spacing: 0.14em;
		text-transform: uppercase;
		opacity: 1;
		transition: max-height 200ms ease, opacity 200ms ease, padding 200ms ease;
	}

	.cashier-layout.collapsed .sidebar-label {
		max-height: 0;
		padding-bottom: 0;
		opacity: 0;
	}

	.cashier-layout-content {
		box-sizing: border-box;
		min-width: 0;
		min-height: 100dvh;
		flex: 1;
	}

	.cashier-route-content {
		min-width: 0;
		min-height: 100dvh;
	}

	.cashier-sidebar-backdrop {
		display: none;
	}

	:global(html[data-appearance] .cashier-layout) {
		background: var(--bg-gradient);
		color: var(--text-primary);
	}

	:global(html[data-appearance] .cashier-sidebar) {
		border-color: var(--card-border);
		background: var(--card-surface);
		color: var(--text-primary);
	}

	:global(html[data-appearance] .cashier-shell),
	:global(html[data-appearance] .register-shell) {
		background: var(--bg-gradient) !important;
		color: var(--text-primary) !important;
	}

	:global(html[data-appearance] .cashier-shell :is(.cashier-topbar, .cashier-mobile-topbar, .cashier-footer, .panel, .kpi-grid article, .notification-popover, .live-clock)),
	:global(html[data-appearance] .sales-content :is(.sales-topbar, .sales-metrics article, .sales-panel, .sales-footer)),
	:global(html[data-appearance] .register-shell :is(.register-topbar, .order-panel, .register-footer, .product-card, .register-dialog, .notification-popover, .pickup-orders)) {
		border-color: var(--card-border) !important;
		background: var(--card-surface) !important;
		color: var(--text-primary);
		backdrop-filter: blur(14px);
	}

	:global(html[data-appearance] .register-shell :is(.customer-control, .product-search, .cart-item, .quantity-control, .register-filter-panel)),
	:global(html[data-appearance] .register-shell .image-placeholder) {
		border-color: var(--card-border) !important;
		background: var(--card-surface) !important;
		color: var(--text-primary);
	}

	:global(html[data-appearance] .cashier-shell :is(.cashier-topbar h1, .cashier-title, .panel h2, .kpi-grid strong, td strong)),
	:global(html[data-appearance] .sales-content :is(.sales-topbar h1, .sales-metrics article > strong, .panel-heading h2, .category-legend strong)),
	:global(html[data-appearance] .register-shell :is(.topbar-title h1, .register-state > strong, .cashier-name, .products-heading h2, .order-heading h2, .product-card h3, .cart-item-top h3, .cart-item-top > strong, .totals strong, .grand-total)) {
		color: var(--text-primary) !important;
	}

	:global(html[data-appearance] .cashier-shell :is(.cashier-subtitle, .panel-heading p, .kpi-grid span, .kpi-grid em, td)),
	:global(html[data-appearance] .sales-content :is(.sales-topbar p, .sales-metrics article > span, .sales-metrics small, .panel-heading p, .y-axis, .x-axis, .category-legend > div)),
	:global(html[data-appearance] .register-shell :is(.topbar-title p, .product-variant, .product-category, .product-footer, .cart-item-top p, .totals > div, .register-dialog p, .discount-note)) {
		color: var(--text-muted) !important;
	}

	:global(html[data-appearance] .register-shell .product-image) {
		border-color: var(--card-border);
		background: var(--image-surface);
	}

	:global(html[data-appearance] .register-shell .add-to-order:not(:disabled)) {
		background: var(--accent-gradient);
		color: var(--cashier-accent-foreground);
	}

	:global(html[data-appearance] .register-shell .add-to-order:hover:not(:disabled)) {
		background: var(--accent-gradient-hover);
	}

	:global(html[data-appearance='qcu-navy-gold'] .cashier-navigation .nav-active-indicator) {
		border: 1px solid var(--accent-border);
		background: var(--accent-gradient);
		box-shadow: 0 8px 18px rgb(229 182 79 / 22%);
	}

	:global(html[data-appearance='qcu-navy-gold'] .cashier-navigation a.active) {
		color: var(--cashier-accent-foreground);
	}

	:global(html[data-appearance] .cashier-layout :is(
		.cashier-topbar,
		.cashier-mobile-topbar,
		.cashier-footer,
		.sales-topbar,
		.sales-footer,
		.register-topbar,
		.register-footer,
		.account-panel,
		.profile-details > div,
		.panel,
		.kpi-grid article,
		.sales-metrics article,
		.sales-panel,
		.live-clock,
		.notification-popover,
		.order-panel,
		.product-card,
		.register-dialog,
		.register-filter-panel,
		.pickup-orders
	)) {
		border-color: var(--card-border) !important;
		background: var(--card-surface) !important;
		color: var(--text-primary) !important;
		backdrop-filter: blur(14px);
	}

	:global(html[data-appearance] .cashier-layout :is(
		.cashier-topbar h1,
		.sales-topbar h1,
		.cashier-title,
		.account-panel h2,
		.account-name,
		.account-panel h3,
		.settings-section h3,
		.password-section h3,
		.panel h2,
		.panel-heading h2,
		.kpi-grid strong,
		.sales-metrics article > strong,
		.register-topbar h1,
		.products-heading h2,
		.order-heading h2,
		.product-card h3,
		.product-price,
		.cart-item-top h3,
		.cart-item-top > strong,
		.totals strong,
		.grand-total,
		.dialog-heading h2,
		.settings-row,
		.profile-details dd,
		.cashier-name,
		td strong,
		.category-legend strong
	)) {
		color: var(--text-primary) !important;
	}

	:global(html[data-appearance] .cashier-layout :is(
		.cashier-topbar p,
		.sales-topbar p,
		.cashier-subtitle,
		.account-role,
		.profile-details dt,
		.password-form label,
		.preview-field,
		.settings-section,
		.password-section,
		.panel-heading p,
		.kpi-grid span,
		.kpi-grid em,
		.sales-metrics article > span,
		.sales-metrics small,
		.y-axis,
		.x-axis,
		.category-legend > div,
		.category-legend strong,
		.topbar-title p,
		.product-variant,
		.product-category,
		.product-footer,
		.cart-item-top p,
		.totals > div,
		.register-dialog p,
		.discount-note,
		td
	)) {
		color: var(--text-muted) !important;
	}

	:global(html[data-appearance] .cashier-layout :is(
		.date-chip,
		.icon-button,
		.cashier-mobile-menu-button,
		.mobile-menu-button,
		.appearance-button,
		.avatar-preview,
		.product-search,
		.customer-control,
		.customer-button,
		.cart-item,
		.quantity-control,
		.quantity-control button,
		.table-actions select,
		.export-button,
		.period-tabs button,
		.filter-trigger,
		.filter-options button:not(.active),
		.register-dialog input,
		.password-input-wrap input,
		.visibility-toggle,
		.hold-button,
		.restore-order
	)) {
		border-color: var(--card-border) !important;
		background-color: var(--image-surface) !important;
		color: var(--text-primary) !important;
	}

	:global(html[data-appearance] .cashier-layout :is(
		.add-to-order:not(:disabled),
		.charge-button:not(:disabled),
		.member-button,
		.period-tabs button.active,
		.save-password-button,
		.topbar-avatar,
		.avatar,
		.cashier-avatar,
		.avatar-edit-badge,
		.filter-options button.active,
		.pickup-charge:not(:disabled)
	)) {
		border-color: var(--accent-border) !important;
		background: var(--accent-gradient) !important;
		color: var(--cashier-accent-foreground) !important;
	}

	:global(html[data-appearance] .cashier-layout :is(
		.add-to-order:hover:not(:disabled),
		.charge-button:hover:not(:disabled),
		.member-button:hover,
		.period-tabs button.active:hover,
		.save-password-button:hover,
		.avatar-edit-badge:hover,
		.filter-options button.active:hover,
		.pickup-charge:hover:not(:disabled)
	)) {
		background: var(--accent-gradient-hover) !important;
	}

	:global(html[data-appearance] .cashier-layout :is(
		.add-to-order:disabled,
		.charge-button:disabled,
		.pickup-charge:disabled
	)) {
		border-color: var(--card-border);
		background: var(--image-surface);
		color: var(--text-muted);
		cursor: not-allowed;
		opacity: 0.62;
	}

	:global(html[data-appearance] .cashier-layout :is(
		.product-search input,
		.payment-label input,
		.password-input-wrap input
	)) {
		border-color: var(--card-border) !important;
		background: var(--image-surface) !important;
		color: var(--text-primary) !important;
	}

	:global(html[data-appearance] .cashier-layout :is(
		.product-search input,
		.payment-label input,
		.password-input-wrap input
	)::placeholder) {
		color: var(--text-muted);
		opacity: 0.75;
	}

	:global(html[data-appearance] .cashier-layout :is(
		.product-search input,
		.payment-label input,
		.password-input-wrap input
	):focus-visible),
	:global(html[data-appearance] .cashier-layout :is(
		button,
		a,
		select
	):focus-visible) {
		outline: 2px solid var(--accent-border);
		outline-offset: 2px;
	}

	:global(html[data-appearance] .cashier-layout :is(
		.table-wrap th,
		.table-wrap td,
		.profile-details > div,
		.filter-panel-heading,
		.filter-category-section,
		.filter-panel-footer
	)) {
		border-color: var(--card-border) !important;
	}

	:global(html[data-appearance] .cashier-layout .table-wrap th) {
		background: var(--image-surface) !important;
		color: var(--text-muted) !important;
	}

	:global(html[data-appearance] .cashier-layout .sales-line) {
		stroke: var(--cashier-chart-accent);
	}

	:global(html[data-appearance] .cashier-layout .sales-point) {
		fill: var(--cashier-chart-accent);
		stroke: var(--card-surface);
	}

	:global(html[data-appearance] .cashier-layout .donut) {
		background:
			radial-gradient(var(--card-surface) 55%, transparent 56%),
			conic-gradient(
				var(--cashier-chart-accent) 0 68%,
				var(--cashier-chart-secondary) 68% 92%,
				var(--cashier-chart-track) 92% 100%
			);
	}

	:global(html[data-appearance] .cashier-layout .sales-content .category-legend > div) {
		border: 1px solid var(--card-border);
		background: var(--image-surface);
		color: var(--text-primary);
	}

	:global(html[data-appearance] .cashier-layout .category-legend i) {
		background: var(--cashier-chart-accent);
	}

	:global(html[data-appearance] .cashier-layout .category-legend .services i) {
		background: var(--cashier-chart-secondary);
	}

	:global(html[data-appearance] .cashier-layout .category-legend .other i) {
		background: var(--cashier-chart-track);
	}

	:global(html[data-appearance='qcu-navy-gold'] .cashier-layout .cashier-footer a),
	:global(html[data-appearance='qcu-navy-gold'] .cashier-layout .sales-footer a) {
		color: #fcd34d;
	}

	:global(html:has(.cashier-layout) .cashier-layout :is(
		p,
		th,
		td,
		label,
		button,
		input,
		select,
		textarea,
		.cashier-navigation a
	)) {
		font-size: max(0.875rem, 1em) !important;
	}

	:global(html:has(.cashier-layout) .cashier-layout :is(
		span,
		small,
		em,
		time,
		dt,
		dd,
		.sidebar-label,
		.brand-copy small,
		.sidebar-footer-copy small,
		.cashier-avatar,
		.cashier-eyebrow,
		.cashier-topbar p,
		.sales-topbar p,
		.topbar-title p,
		.date-chip,
		.live-clock-label,
		.live-indicator,
		.kpi-grid span,
		.kpi-grid em,
		.sales-metrics article > span,
		.sales-metrics small,
		.trend-badge,
		.y-axis,
		.x-axis,
		.category-legend > div,
		.product-count,
		.product-category,
		.product-variant,
		.product-footer,
		.stock-badge,
		.filter-summary,
		.discount-note,
		.cart-heading,
		.cart-item-top p,
		.remove-item,
		.empty-cart,
		.totals > div,
		.register-state,
		.pickup-order-copy,
		.pickup-order-actions,
		.type,
		.log-status,
		.notification-popover,
		.password-status,
		.appearance-selector
	)) {
		font-size: 0.75rem !important;
	}

	:global(html:has(.cashier-layout) .cashier-layout :is(
		.cashier-topbar,
		.sales-topbar,
		.register-topbar,
		.cashier-mobile-topbar
	)) {
		min-height: 4rem;
		padding-inline: 1.5rem;
	}

	:global(html:has(.cashier-layout) .cashier-layout :is(
		.cashier-topbar h1,
		.sales-topbar h1,
		.register-topbar h1,
		.account-panel h2,
		.account-panel h3,
		.password-section h3,
		.panel h2,
		.panel-heading h2,
		.products-heading h2,
		.order-heading h2,
		.dialog-heading h2,
		.filter-panel-heading h2,
		.filter-category-section h3,
		.filter-subcategory h3
	)) {
		font-size: 1.25rem !important;
		line-height: 1.25;
	}

	:global(html:has(.cashier-layout) .cashier-layout :is(
		.cashier-navigation .nav-label,
		.add-to-order span,
		.charge-button span,
		.hold-button,
		.customer-button,
		.filter-options button,
		.filter-trigger,
		.pickup-charge,
		.cashier-name,
		.sidebar-footer-copy strong,
		.settings-row span,
		.grand-total span,
		.cart-item-top > strong,
		.quantity-control strong,
		.empty-cart strong,
		.empty-cart span,
		.pickup-orders summary,
		.pickup-orders summary strong,
		.pickup-order-copy > strong,
		.pickup-order-actions > strong,
		.notification-popover strong
	)) {
		font-size: 0.875rem !important;
	}

	:global(html:has(.cashier-layout) .cashier-layout :is(
		.toast,
		.pos-error,
		.pos-success,
		.change-due,
		.empty-products,
		.member-list strong,
		.totals > div:not(.grand-total) strong
	)) {
		font-size: 0.875rem !important;
	}

	:global(html:has(.cashier-layout) .cashier-layout :is(.product-card h3, .cart-item-top h3)) {
		font-size: 1rem !important;
	}

	:global(html:has(.cashier-layout) .cashier-layout .profile-details dd) {
		font-size: 1rem !important;
	}

	:global(html:has(.cashier-layout) .cashier-layout .product-price) {
		color: var(--cashier-chart-accent) !important;
		font-size: 1.125rem !important;
	}

	:global(html:has(.cashier-layout) .cashier-layout .cashier-title) {
		font-size: clamp(1.875rem, 2.4vw, 2.25rem) !important;
		line-height: 1.1;
	}

	:global(html:has(.cashier-layout) .cashier-layout :is(.kpi-grid article, .sales-metrics article)) {
		min-height: 132px;
		padding: 1.5rem !important;
	}

	:global(html:has(.cashier-layout) .cashier-layout :is(.kpi-grid strong, .sales-metrics article > strong)) {
		font-size: clamp(1.875rem, 2vw, 2.25rem) !important;
		line-height: 1.1;
		font-variant-numeric: tabular-nums;
	}

	:global(html:has(.cashier-layout) .cashier-layout .panel) {
		padding: 1.5rem;
	}

	:global(html:has(.cashier-layout) .cashier-layout .cashier-title-row) {
		margin-bottom: 1.5rem;
	}

	:global(html:has(.cashier-layout) .cashier-layout .table-wrap :is(th, td)) {
		padding: 1rem 1.5rem !important;
	}

	:global(html:has(.cashier-layout) .cashier-layout :is(.cashier-footer, .sales-footer, .register-footer)) {
		display: flex;
		align-items: center;
		justify-content: space-between;
		box-sizing: border-box;
		min-height: 4rem;
		margin-top: auto;
		border-top: 1px solid var(--card-border);
		background: var(--card-surface);
		color: var(--text-muted);
		padding: 1rem 2rem !important;
		font-size: 0.75rem !important;
	}

	:global(html:has(.cashier-layout) .cashier-layout :is(.cashier-footer, .sales-footer, .register-footer) *) {
		font-size: 0.75rem !important;
		line-height: 1.5;
	}

	:global(html:has(.cashier-layout) .cashier-layout :is(.cashier-footer, .sales-footer, .register-footer) > span:last-child) {
		display: flex;
		gap: 0.75rem;
	}

	:global(html:has(.cashier-layout) .cashier-layout :is(.password-input-wrap input, .payment-label input)) {
		min-height: 3rem;
	}

	:global(html:has(.cashier-layout) .cashier-layout .save-password-button) {
		min-height: 3rem;
		padding: 0.75rem 1rem;
	}

	:global(html:has(.cashier-layout) .cashier-layout .appearance-trigger) {
		min-height: 3rem;
	}

	:global(html:has(.cashier-layout) .cashier-layout .cashier-footer a),
	:global(html:has(.cashier-layout) .cashier-layout .sales-footer a),
	:global(html:has(.cashier-layout) .cashier-layout .register-footer a) {
		color: var(--text-muted);
		text-decoration: none;
	}

	:global(html:has(.cashier-layout) .cashier-layout :is(.settings-section, .password-section)) {
		border-color: var(--card-border) !important;
	}

	@media (max-width: 760px) {
		.cashier-layout {
			display: block;
			position: relative;
		}

		.cashier-sidebar {
			position: fixed;
			z-index: 60;
			inset: 0 auto 0 0;
			width: min(15rem, 88vw);
			height: 100dvh;
			transform: translateX(-100%);
			visibility: hidden;
			transition: transform 300ms ease-out, visibility 300ms ease-out;
			box-shadow: 12px 0 32px rgb(0 0 0 / 28%);
		}

		.cashier-layout.mobile-open .cashier-sidebar {
			transform: translateX(0);
			visibility: visible;
		}

		.cashier-layout.collapsed .cashier-sidebar {
			width: min(15rem, 88vw);
			flex-basis: auto;
			padding: max(1rem, env(safe-area-inset-top)) 1rem max(1rem, env(safe-area-inset-bottom));
		}

		.cashier-layout.collapsed .sidebar-label {
			max-height: 1.5rem;
			padding: 0 0.8rem 0.65rem;
			opacity: 1;
		}

		.cashier-sidebar-backdrop {
			position: fixed;
			z-index: 50;
			inset: 0;
			display: block;
			border: 0;
			background: rgb(4 12 26 / 54%);
			backdrop-filter: blur(2px);
		}

		.cashier-layout-content {
			width: 100%;
		}

		:global(html:has(.cashier-layout) .cashier-layout :is(.cashier-footer, .sales-footer, .register-footer)) {
			align-items: flex-start;
			flex-direction: column;
			gap: 0.5rem;
			padding: 1rem !important;
		}

		:global(html:has(.cashier-layout) .cashier-layout :is(.kpi-grid article, .sales-metrics article)) {
			min-height: 120px;
			padding: 1rem !important;
		}

		:global(html:has(.cashier-layout) .cashier-layout :is(.cashier-topbar, .sales-topbar, .register-topbar, .cashier-mobile-topbar)) {
			padding-inline: 1rem;
		}
	}

	@media (min-width: 1024px) {
		:global(html:has(.cashier-layout) .cashier-layout :is(.cashier-topbar, .sales-topbar, .register-topbar)) {
			padding-inline: 2rem;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.cashier-sidebar {
			transition: none;
		}
	}
</style>
