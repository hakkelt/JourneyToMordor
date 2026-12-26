<script lang="ts">
	import { onMount } from 'svelte';
	import { user } from '#lib/stores/auth.ts';
	import {
		journeyStore,
		resetData,
		saveData,
		deleteUserAccount,
		storageMode,
		changeStorageMode,
		isInstalledPWA,
		CLOUD_MODE_DESC_BROWSER,
		CLOUD_MODE_DESC_INSTALLED,
		CLOUD_MODE_DESC_LINE2,
		LOCAL_MODE_DESC_LINE1,
		LOCAL_MODE_DESC_LINE2,
		type StorageMode
	} from '#lib/storage.ts';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { auth } from '#lib/firebase.ts';
	import { signOut } from 'firebase/auth';
	import { notify } from '#lib/stores/notifications.ts';

	let showModeChangeConfirm = $state(false);
	let pendingMode = $state<StorageMode | null>(null);
	let deleteAccountWithSwitch = $state(false);
	let keepLocalDataForCloudSwitch = $state(true);
	let discardDataOnLocalSwitch = $state(false);
	let isInstalled = $state(false);

	onMount(() => {
		isInstalled = isInstalledPWA();
	});

	interface ModeWarning {
		title: string;
		details: string;
		askDeleteAccount: boolean;
		askKeepLocalData: boolean;
		askDiscardData: boolean;
	}

	function getModeChangeWarning(from: StorageMode, to: StorageMode): ModeWarning {
		if (from === 'local' && to === 'cloud') {
			return {
				title: 'Switch to cloud mode?',
				details:
					'Cloud mode requires sign-in for Logs and My Data. Data saved on this device will be cleared after switching.',
				askDeleteAccount: false,
				askKeepLocalData: true,
				askDiscardData: false
			};
		}

		if (from === 'cloud' && to === 'local') {
			return {
				title: 'Switch to local mode?',
				details:
					'You will be signed out and syncing will be disabled. You can keep your current journey data on this device or discard it and start fresh.',
				askDeleteAccount: true,
				askKeepLocalData: false,
				askDiscardData: true
			};
		}

		return {
			title: 'Switch storage mode?',
			details: 'Confirm changing data storage mode.',
			askDeleteAccount: false,
			askKeepLocalData: false,
			askDiscardData: false
		};
	}

	let modeWarning = $derived(
		pendingMode && $storageMode ? getModeChangeWarning($storageMode, pendingMode) : null
	);

	async function applyStorageModeChange(mode: StorageMode, shouldDeleteAccount: boolean) {
		const previousMode = $storageMode;

		if (!previousMode || previousMode === mode) return;
		const snapshot = {
			...$journeyStore,
			logs: [...$journeyStore.logs],
			deletedLogIds: [...$journeyStore.deletedLogIds]
		};

		if (previousMode === 'local' && mode === 'cloud') {
			if (!keepLocalDataForCloudSwitch) {
				resetData();
			}
			await changeStorageMode(mode, $user);

			if (keepLocalDataForCloudSwitch) {
				journeyStore.set(snapshot);
			}

			notify('success', 'Cloud mode enabled. Data on this device was cleared.');
			if (!$user) {
				goto(resolve('/'));
			}
			return;
		}

		if (previousMode === 'cloud' && mode === 'local') {
			if (shouldDeleteAccount && $user) {
				await deleteUserAccount($user);
			} else if ($user) {
				await signOut(auth);
			}

			await changeStorageMode(mode, null);
			if (discardDataOnLocalSwitch) {
				resetData();
			} else {
				journeyStore.set(snapshot);
				saveData(snapshot);
			}

			notify('success', 'Local mode enabled.');
			goto(resolve('/'));
			return;
		}

		await changeStorageMode(mode, $user);
		notify('success', `Storage mode switched to ${mode}.`);

		if (mode === 'cloud' && !$user) {
			goto(resolve('/'));
		}
	}

	async function handleStorageModeChange(mode: StorageMode) {
		if ($storageMode === mode) return;

		if ($storageMode) {
			pendingMode = mode;
			deleteAccountWithSwitch = false;
			keepLocalDataForCloudSwitch = true;
			discardDataOnLocalSwitch = false;
			showModeChangeConfirm = true;
			return;
		}

		await applyStorageModeChange(mode, false);
	}

	async function confirmModeChange() {
		if (!pendingMode) return;

		const mode = pendingMode;
		pendingMode = null;
		showModeChangeConfirm = false;
		try {
			await applyStorageModeChange(mode, deleteAccountWithSwitch);
		} catch (e: unknown) {
			console.error('Failed to switch storage mode', e);
			notify(
				'error',
				(e as { code?: string }).code === 'auth/requires-recent-login'
					? 'Deleting your account requires a recent login. Please sign out, sign in again and retry.'
					: 'Failed to switch storage mode. Please try again later.'
			);
		}
		deleteAccountWithSwitch = false;
	}

	function cancelModeChange() {
		pendingMode = null;
		showModeChangeConfirm = false;
		deleteAccountWithSwitch = false;
		keepLocalDataForCloudSwitch = true;
		discardDataOnLocalSwitch = false;
	}
</script>

{#if showModeChangeConfirm && modeWarning}
	<div class="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
		<div class="w-full max-w-xl rounded-lg bg-white p-6 shadow-xl dark:bg-slate-700">
			<h3 class="mb-2 text-xl font-bold text-slate-900 dark:text-slate-100">{modeWarning.title}</h3>
			<p class="mb-4 text-sm text-slate-700 dark:text-slate-300">{modeWarning.details}</p>

			{#if modeWarning.askDeleteAccount && $user}
				<label class="mb-4 flex items-start gap-2 text-sm text-slate-700 dark:text-slate-300">
					<input
						type="checkbox"
						bind:checked={deleteAccountWithSwitch}
						class="mt-0.5 h-4 w-4 rounded border-slate-300 text-ring-600 focus:ring-ring-500"
					/>
					<span
						>Also delete my cloud account data now. This can require manual cleanup on other
						devices.</span
					>
				</label>
			{/if}

			{#if modeWarning.askKeepLocalData}
				<label class="mb-4 flex items-start gap-2 text-sm text-slate-700 dark:text-slate-300">
					<input
						type="checkbox"
						bind:checked={keepLocalDataForCloudSwitch}
						class="mt-0.5 h-4 w-4 rounded border-slate-300 text-ring-600 focus:ring-ring-500"
					/>
					<span>Keep current device data to merge with cloud data after sign-in</span>
				</label>
			{/if}

			{#if modeWarning.askDiscardData}
				<label class="mb-4 flex items-start gap-2 text-sm text-slate-700 dark:text-slate-300">
					<input
						type="checkbox"
						bind:checked={discardDataOnLocalSwitch}
						class="mt-0.5 h-4 w-4 rounded border-slate-300 text-ring-600 focus:ring-ring-500"
					/>
					<span>Discard current data and start with empty local history</span>
				</label>
			{/if}

			<div class="flex justify-end gap-3">
				<button
					type="button"
					onclick={cancelModeChange}
					class="rounded-lg border border-slate-300 px-4 py-2 font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-500 dark:bg-slate-600 dark:text-slate-300 dark:hover:bg-slate-500"
				>
					Cancel
				</button>
				<button
					type="button"
					onclick={confirmModeChange}
					class="rounded-lg bg-ring-600 px-4 py-2 font-semibold text-white hover:bg-ring-700"
				>
					Confirm Switch
				</button>
			</div>
		</div>
	</div>
{/if}

<section class="mb-8 space-y-4">
	<h2 class="font-serif text-3xl font-normal text-slate-800 dark:text-slate-100">Storage Mode</h2>
	<div
		class="rounded-lg border border-slate-200 bg-slate-50 p-4 dark:border-slate-600 dark:bg-slate-600"
	>
		<p class="text-sm text-slate-700 dark:text-slate-300">
			Current mode:
			<strong class="text-slate-900 dark:text-slate-100">{$storageMode}</strong>
		</p>
		<div class="mt-4 grid gap-3 md:grid-cols-2">
			<button
				type="button"
				onclick={() => handleStorageModeChange('local')}
				class="rounded-lg border-l-4 border-shire-500 bg-white p-3 text-left transition hover:bg-shire-50 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-slate-700"
				disabled={$storageMode === 'local'}
			>
				<p class="font-semibold text-shire-900 dark:text-shire-300">Local mode</p>
				<p class="text-xs text-shire-800 dark:text-shire-300">
					{LOCAL_MODE_DESC_LINE1}
				</p>
				<p class="text-xs text-shire-800 dark:text-shire-300">
					{LOCAL_MODE_DESC_LINE2}
				</p>
			</button>
			<button
				type="button"
				onclick={() => handleStorageModeChange('cloud')}
				class="rounded-lg border-l-4 border-ring-500 bg-white p-3 text-left transition hover:bg-ring-50 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-slate-700"
				disabled={$storageMode === 'cloud'}
			>
				<p class="font-semibold text-ring-900 dark:text-ring-300">Cloud mode</p>
				<p class="text-xs text-ring-800 dark:text-ring-300">
					{isInstalled ? CLOUD_MODE_DESC_INSTALLED : CLOUD_MODE_DESC_BROWSER}
				</p>
				<p class="text-xs text-ring-800 dark:text-ring-300">
					{CLOUD_MODE_DESC_LINE2}
				</p>
			</button>
		</div>
	</div>
</section>
