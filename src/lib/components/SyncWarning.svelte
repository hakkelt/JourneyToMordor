<script lang="ts">
	import { storageMode } from '#lib/storage.ts';
	import { user } from '#lib/stores/auth.ts';
	import { isOnline, syncFailed } from '#lib/stores/network.ts';
</script>

{#if $user && $storageMode === 'cloud' && $isOnline && $syncFailed}
	<div
		role="alert"
		class="mb-6 rounded-md border border-red-200 bg-red-50 p-4 text-red-800 dark:border-red-700/50 dark:bg-red-900/20 dark:text-red-300"
	>
		<p class="font-semibold">Cloud sync is not working right now</p>
		<p class="mt-1 text-sm">
			Your changes are kept on this device and will be uploaded as soon as it works again. Until
			then, please do not sign out or clear your browser data.
		</p>
	</div>
{/if}
