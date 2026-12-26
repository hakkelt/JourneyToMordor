<script lang="ts">
	// Reversed and encoded so that address harvesters do not find it in the source or the page.
	// It is a tagged alias, so mail sent to it can be filtered if it ever attracts spam.
	const ENCODED = 'bW9jLmxpYW1nQHJvZHJvbSt0bGVra2Fo';

	let address = $state('');

	function reveal(): void {
		address = [...atob(ENCODED)].reverse().join('');
	}
</script>

{#if address}
	<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- not a page -->
	<a
		href="mailto:{address}"
		class="text-ring-600 hover:underline dark:text-ring-400 dark:hover:text-ring-300">{address}</a
	>
{:else}
	<button
		type="button"
		onclick={reveal}
		class="cursor-pointer text-ring-600 underline dark:text-ring-400 dark:hover:text-ring-300"
		>Show email address</button
	>
{/if}
