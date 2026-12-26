<script lang="ts">
	import {
		discardPendingCloudChangesAndResetMode,
		journeyStore,
		setPace,
		setStorageMode,
		storageMode,
		type StorageMode
	} from '#lib/storage.ts';
	import { authStateReady, user } from '#lib/stores/auth.ts';
	import Dashboard from '#lib/components/Dashboard.svelte';
	import AuthModal from '#lib/components/AuthModal.svelte';

	function handleSelectMode(mode: StorageMode) {
		setStorageMode(mode);
	}

	let showForcedAuthModal = $derived($storageMode === 'cloud' && $authStateReady && !$user);
</script>

<svelte:head>
	<title>Dashboard - Journey To Mordor</title>
</svelte:head>

<Dashboard
	logs={$journeyStore.logs}
	unit={$journeyStore.unit}
	pace={$journeyStore.pace}
	onPaceChange={(pace) => setPace(pace, $user)}
	storageMode={$storageMode}
	onSelectStorageMode={handleSelectMode}
/>

{#if showForcedAuthModal}
	<AuthModal onClose={discardPendingCloudChangesAndResetMode} onAuthSuccess={() => {}} />
{/if}
