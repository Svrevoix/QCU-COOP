<script lang="ts">
	import StorefrontHome from '$lib/components/StorefrontHome.svelte';

	let { data } = $props();
</script>

<StorefrontHome {data} />
