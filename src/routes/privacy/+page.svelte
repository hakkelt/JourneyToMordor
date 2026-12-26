<script lang="ts">
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';

	onMount(() => {
		// Scroll to top when page loads
		window.scrollTo(0, 0);
	});
</script>

<svelte:head>
	<title>Privacy Policy - Journey To Mordor</title>
	<meta
		name="description"
		content="Privacy policy for Journey To Mordor - Learn how we handle your data"
	/>
</svelte:head>

<div class="mx-auto max-w-3xl space-y-6 rounded-lg bg-white p-8 shadow-md dark:bg-slate-700">
	<div class="border-b border-slate-200 pb-4 dark:border-slate-600">
		<h1 class="font-serif text-5xl font-normal text-slate-800 dark:text-slate-100">
			Privacy Policy
		</h1>
		<p class="mt-2 text-sm text-slate-500 dark:text-slate-400">Last updated: December 26, 2026</p>
	</div>

	<section class="space-y-4">
		<h2 class="font-serif text-3xl font-normal text-slate-800 dark:text-slate-100">Overview</h2>
		<p class="text-slate-700 dark:text-slate-300">
			Journey To Mordor is designed with your privacy in mind. We believe you should have full
			control over your data, which is why we've built this application to work entirely without an
			account if you prefer.
		</p>
	</section>

	<section class="space-y-4">
		<h2 class="font-serif text-3xl font-normal text-slate-800 dark:text-slate-100">
			Data Controller
		</h2>
		<p class="text-slate-700 dark:text-slate-300">
			For the purposes of the General Data Protection Regulation (GDPR), the data controller for
			this application is Tamás Hakkel, who runs it as a personal, non-commercial project. See <a
				href="#contact"
				class="font-semibold text-ring-600 hover:underline dark:text-ring-400 dark:hover:text-ring-300"
				>Contact</a
			> for how to get in touch. When you use Cloud mode, Google acts as a data processor on the controller's
			behalf. If you run your own copy of this application, you are the data controller for it.
		</p>
	</section>

	<section class="space-y-4">
		<h2 class="font-serif text-3xl font-normal text-slate-800 dark:text-slate-100">
			Data Storage Options
		</h2>

		<div class="space-y-6">
			<div class="rounded-lg border-l-4 border-shire-500 bg-shire-50 p-4 dark:bg-shire-900/20">
				<h3 class="mb-2 font-semibold text-shire-900 dark:text-shire-300">Local Mode</h3>
				<ul class="list-disc space-y-2 pl-5 text-shire-800 dark:text-shire-300">
					<li>All your journey data is stored locally in your browser's local storage</li>
					<li>Your journey data is never sent to us or to any third party</li>
					<li>
						Loading the app still involves a request to its host, GitHub Pages (see Third-Party
						Services). Fonts and images are served from there too, not from other companies
					</li>
					<li>Your data remains on your device only and sign-in is disabled</li>
					<li>
						If you clear browser data or use another device, progress is not available there unless
						you manually transfer it
					</li>
					<li>No account creation or personal information required</li>
				</ul>
			</div>

			<div class="rounded-lg border-l-4 border-ring-500 bg-ring-50 p-4 dark:bg-ring-900/20">
				<h3 class="mb-2 font-semibold text-ring-900 dark:text-ring-300">Cloud Mode</h3>
				<ul class="list-disc space-y-2 pl-5 text-ring-800 dark:text-ring-300">
					<li>Your journey data is stored in Firebase Cloud Firestore</li>
					<li>
						<strong>When used from the browser:</strong> journey data is temporarily cached on your device
						for offline access only, and automatically removed once you're back online and synced
					</li>
					<li>
						<strong>When installed as an app (PWA):</strong> journey data is persistently stored on this
						device to allow offline use; this local copy is discarded when you sign out or a different
						user signs in
					</li>
					<li>You can access your progress from any device by logging in</li>
					<li>Your data automatically syncs between devices</li>
					<li>
						We store: your journey logs (date, distance, optional notes), and your unit preference
						(km/miles)
					</li>
					<li>
						Authentication is handled by Firebase Authentication using your chosen provider (Google
						or Email)
					</li>
				</ul>
			</div>
		</div>
		<p class="text-sm text-slate-700 dark:text-slate-300">
			You choose your storage mode during onboarding and can change it later at any time on the
			<a
				href={resolve('/my-data')}
				class="font-semibold text-ring-600 hover:underline dark:text-ring-400 dark:hover:text-ring-300"
				>My Data</a
			>
			page.
		</p>
	</section>

	<section class="space-y-4">
		<h2 class="font-serif text-3xl font-normal text-slate-800 dark:text-slate-100">
			Legal Basis for Processing
		</h2>
		<p class="text-slate-700 dark:text-slate-300">
			Under GDPR, we process your personal data based on the following legal grounds:
		</p>
		<ul class="list-disc space-y-2 pl-5 text-slate-700 dark:text-slate-300">
			<li>
				<strong>Contract (Art. 6(1)(b)):</strong> If you choose Cloud mode, we process your account and
				journey data because it is necessary to provide the sync service you asked for
			</li>

			<li>
				<strong>Legitimate interest (Art. 6(1)(f)):</strong> Our providers process technical data such
				as IP addresses to deliver the application and protect it against abuse
			</li>
		</ul>
	</section>

	<section class="space-y-4">
		<h2 class="font-serif text-3xl font-normal text-slate-800 dark:text-slate-100">
			Information We Collect (When Logged In)
		</h2>
		<div class="space-y-3 text-slate-700 dark:text-slate-300">
			<div>
				<h3 class="font-semibold text-slate-800 dark:text-slate-200">
					Authentication Information:
				</h3>
				<ul class="list-disc pl-5">
					<li>Email address</li>
					<li>
						Password, if you use email sign-in. Firebase stores it in hashed form and we cannot see
						it
					</li>
					<li>Display name and profile photo (from OAuth providers)</li>
					<li>Unique user identifier (generated by Firebase)</li>
				</ul>
			</div>
			<div>
				<h3 class="font-semibold text-slate-800 dark:text-slate-200">Journey Data:</h3>
				<ul class="list-disc pl-5">
					<li>Activity log entries (date, distance, optional notes)</li>
					<li>Unit preference (kilometers or miles)</li>
				</ul>
			</div>
			<p class="text-sm italic">
				We do not collect any other personal data ourselves, and we do not track your browsing
				behavior. Our providers do log technical data such as IP addresses (see Third-Party
				Services).
			</p>
		</div>
	</section>

	<section class="space-y-4">
		<h2 class="font-serif text-3xl font-normal text-slate-800 dark:text-slate-100">
			How We Use Your Data
		</h2>
		<p class="text-slate-700 dark:text-slate-300">
			When you use Cloud mode, we use your data solely to:
		</p>
		<ul class="list-disc space-y-2 pl-5 text-slate-700 dark:text-slate-300">
			<li>Store and sync your journey progress across devices</li>
			<li>Authenticate your identity when you sign in</li>
			<li>Display your progress and statistics</li>
		</ul>
		<p class="text-slate-700 dark:text-slate-300">
			We <strong>do not</strong> use your data for:
		</p>
		<ul class="list-disc space-y-2 pl-5 text-slate-700 dark:text-slate-300">
			<li>Advertising or marketing purposes</li>
			<li>Analytics or tracking</li>
			<li>Profiling or automated decision-making</li>
			<li>Sharing with third parties (except as required service providers like Firebase)</li>
		</ul>
	</section>

	<section class="space-y-4">
		<h2 class="font-serif text-3xl font-normal text-slate-800 dark:text-slate-100">
			Data Retention
		</h2>
		<p class="text-slate-700 dark:text-slate-300">
			Cloud data is retained for as long as your account is active or as needed to provide services.
			You can request deletion at any time by using the
			<!-- eslint-disable svelte/no-navigation-without-resolve -->
			<a
				href={resolve('/my-data') + '#delete-account'}
				class="font-semibold text-ring-600 hover:underline dark:text-ring-400 dark:hover:text-ring-300"
			>
				"Delete Account"
			</a>
			feature, which removes your account and journey data from the live service immediately. According
			to Google, account data is removed from its live and backup systems within 180 days of deletion.
			In Local mode, data kept on your devices remains under your control.
		</p>
	</section>

	<section class="space-y-4">
		<h2 class="font-serif text-3xl font-normal text-slate-800 dark:text-slate-100">
			Data Sharing and Transfers
		</h2>
		<p class="text-slate-700 dark:text-slate-300">
			We do not sell, trade, or rent your personal data to third parties. Your data is only shared
			with:
		</p>
		<ul class="list-disc space-y-2 pl-5 text-slate-700 dark:text-slate-300">
			<li>
				<strong>Firebase (Google):</strong> Processes your account and journey data on our behalf when
				you use Cloud mode
			</li>
			<li>
				<strong>Google Sign-In:</strong> If you choose to sign in with Google, Google learns that you
				use this application
			</li>
			<li>
				<strong>GitHub:</strong> Hosts the application and receives the technical data your browser sends
				when loading it
			</li>
		</ul>
		<p class="text-slate-700 dark:text-slate-300">
			Your data may be transferred to and processed in countries outside the European Economic Area
			(EEA), including the United States. Google's data processing terms for Firebase provide for
			such transfers through the EU-U.S. Data Privacy Framework and the European Commission's
			Standard Contractual Clauses.
		</p>
	</section>

	<section class="space-y-4">
		<h2 class="font-serif text-3xl font-normal text-slate-800 dark:text-slate-100">
			Third-Party Services
		</h2>
		<div class="space-y-4 text-slate-700 dark:text-slate-300">
			<div
				class="rounded-lg border border-slate-200 bg-slate-50 p-4 dark:border-slate-600 dark:bg-slate-600"
			>
				<h3 class="mb-2 font-semibold text-slate-800 dark:text-slate-200">
					GitHub Pages (GitHub, Inc.)
				</h3>
				<p class="mb-2">
					The application is hosted on GitHub Pages. GitHub logs and stores the IP address of every
					visitor for security purposes, in both Local and Cloud mode. We have no access to these
					logs.
				</p>
				<p class="mt-2 text-sm">
					Full privacy policy:
					<a
						href="https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement"
						target="_blank"
						rel="noopener noreferrer"
						class="text-ring-600 hover:underline dark:text-ring-400 dark:hover:text-ring-300"
					>
						GitHub General Privacy Statement
					</a>
				</p>
			</div>

			<div
				class="rounded-lg border border-slate-200 bg-slate-50 p-4 dark:border-slate-600 dark:bg-slate-600"
			>
				<h3 class="mb-2 font-semibold text-slate-800 dark:text-slate-200">Firebase (Google)</h3>
				<p class="mb-2">
					We use Firebase for authentication and cloud storage. To prevent abuse, Firebase
					Authentication also processes the IP address and browser identification (user agent) of
					people who sign in, and keeps IP addresses for a few weeks. Unless you have chosen Local
					mode, some browsers load Google's sign-in component when the page opens, which sends your
					IP address to Google. Key privacy features include:
				</p>
				<ul class="list-disc space-y-1 pl-5 text-sm">
					<li>Data encryption in transit (HTTPS) and at rest</li>
					<li>Logical isolation of customer data</li>
					<li>Restricted employee access</li>
					<li>
						<a
							href="https://firebase.google.com/terms/data-processing-terms"
							target="_blank"
							rel="noopener noreferrer"
							class="text-ring-600 hover:underline dark:text-ring-400 dark:hover:text-ring-300"
							>Data Processing and Security Terms</a
						> that set out Google's GDPR responsibilities
					</li>
				</ul>
				<p class="mt-2 text-sm">
					Full privacy policy:
					<a
						href="https://firebase.google.com/support/privacy"
						target="_blank"
						rel="noopener noreferrer"
						class="text-ring-600 hover:underline dark:text-ring-400 dark:hover:text-ring-300"
					>
						firebase.google.com/support/privacy
					</a>
				</p>
			</div>

			<div
				class="rounded-lg border border-slate-200 bg-slate-50 p-4 dark:border-slate-600 dark:bg-slate-600"
			>
				<h3 class="mb-2 font-semibold text-slate-800 dark:text-slate-200">
					OAuth Authentication Providers
				</h3>
				<p class="mb-2">
					When you sign in with Google, the provider handles the authentication process. In
					practice, this means:
				</p>
				<ul class="list-disc space-y-1 pl-5 text-sm">
					<li>
						You are redirected to the provider's login page (e.g., accounts.google.com for Google)
					</li>
					<li>The provider authenticates you and may log this login event in their systems</li>
					<li>
						The provider may collect metadata such as your IP address, device type, and login
						timestamp
					</li>
					<li>
						The provider shares only basic profile information with us (name, email, profile photo)
					</li>
					<li>
						The provider may use this information according to their own privacy policies for
						security, analytics, or service improvement
					</li>
				</ul>
				<p class="mt-2 text-sm">
					We recommend reviewing the privacy policies of your chosen authentication provider:
				</p>
				<ul class="mt-1 list-disc space-y-1 pl-5 text-sm">
					<li>
						Google:
						<a
							href="https://policies.google.com/privacy"
							target="_blank"
							rel="noopener noreferrer"
							class="text-ring-600 hover:underline dark:text-ring-400 dark:hover:text-ring-300"
							>policies.google.com/privacy</a
						>
					</li>
				</ul>
			</div>
		</div>
	</section>

	<section class="space-y-4">
		<h2 class="font-serif text-3xl font-normal text-slate-800 dark:text-slate-100">
			Data Security
		</h2>
		<p class="text-slate-700 dark:text-slate-300">
			We implement appropriate technical and organizational measures to protect your personal data
			against unauthorized access, alteration, disclosure, or destruction:
		</p>
		<ul class="list-disc space-y-2 pl-5 text-slate-700 dark:text-slate-300">
			<li>Data encryption in transit using HTTPS</li>
			<li>Data encryption at rest in Firebase Cloud Firestore</li>
			<li>Secure authentication via Firebase Authentication</li>
			<li>Access rules intended to let only you read or change your cloud data</li>
		</ul>
		<p class="text-slate-700 dark:text-slate-300">
			However, no method of transmission over the internet is 100% secure, and we cannot guarantee
			absolute security. You are responsible for maintaining the confidentiality of your account
			credentials.
		</p>
	</section>

	<section class="space-y-4">
		<h2 class="font-serif text-3xl font-normal text-slate-800 dark:text-slate-100">
			Your Rights Under GDPR
		</h2>
		<p class="text-slate-700 dark:text-slate-300">
			If you are in the European Economic Area (EEA), the United Kingdom or Switzerland, you have
			the following rights regarding your personal data:
		</p>
		<ul class="list-disc space-y-2 pl-5 text-slate-700 dark:text-slate-300">
			<li>
				<strong>Right of Access:</strong> You can view all your journey data within the application at
				any time
			</li>
			<li>
				<strong>Right to Rectification:</strong> You can correct a journey entry by deleting it and adding
				it again
			</li>
			<li>
				<strong>Right to Erasure ("Right to be Forgotten"):</strong> You can delete individual entries,
				all your data, or your entire account using the in-app features
			</li>
			<li>
				<strong>Right to Data Portability:</strong> You can export all your data in JSON format from the
				My Data page, and your journey logs in CSV format from the Logs page
			</li>
			<li>
				<strong>Right to Restriction:</strong> You can ask us to limit how we process your data while
				a question about it is being resolved
			</li>
			<li>
				<strong>Right to Object:</strong> You can object to processing that is based on legitimate interest
			</li>
			<li>
				<strong>Right to Lodge a Complaint:</strong> You have the right to lodge a complaint with your
				local data protection authority, in particular where you live, where you work or where you believe
				an infringement took place
			</li>
		</ul>
		<p class="text-slate-700 dark:text-slate-300">
			To exercise these rights, you can use the in-app features or contact us through the channels
			listed below.
		</p>
		<div
			class="mt-4 rounded-lg border border-ring-200 bg-ring-50 p-4 dark:border-ring-800/30 dark:bg-ring-900/20"
		>
			<p class="text-sm text-ring-900 dark:text-ring-300">
				<strong>💡 Tip:</strong> Visit our
				<a
					href={resolve('/my-data')}
					class="font-semibold text-ring-700 underline hover:text-ring-800 dark:text-ring-400 dark:hover:text-ring-300"
					>My Data</a
				>
				page to view all your stored data, export it, or delete your account.
			</p>
		</div>
	</section>

	<section class="space-y-4">
		<h2 class="font-serif text-3xl font-normal text-slate-800 dark:text-slate-100">
			Children's Privacy
		</h2>
		<p class="text-slate-700 dark:text-slate-300">
			This application is not directed to children under 16 (or the applicable age of digital
			consent in your jurisdiction). We do not knowingly collect personal information from children.
			If you are a parent or guardian and believe we have collected information from a child, please
			contact us immediately, and we will delete such information.
		</p>
	</section>

	<section class="space-y-4">
		<h2 class="font-serif text-3xl font-normal text-slate-800 dark:text-slate-100">
			Changes to This Policy
		</h2>
		<p class="text-slate-700 dark:text-slate-300">
			We may update this privacy policy from time to time to reflect changes in our practices or for
			legal, operational, or regulatory reasons. The "Last updated" date at the top shows when it
			last changed, and earlier versions are available in the project's public GitHub history.
		</p>
	</section>

	<section id="contact" class="space-y-4">
		<h2 class="font-serif text-3xl font-normal text-slate-800 dark:text-slate-100">Contact</h2>
		<p class="text-slate-700 dark:text-slate-300">
			If you have any questions about this privacy policy, your data, or wish to exercise your GDPR
			rights, please contact us through the GitHub repository for this project. Everything posted
			there is public, so do not include personal data such as your email address or user ID:
		</p>
		<ul class="mt-3 space-y-2 text-slate-700 dark:text-slate-300">
			<li>
				<strong>For general questions:</strong>
				<a
					href="https://github.com/hakkelt/JourneyToMordor/discussions"
					target="_blank"
					rel="noopener noreferrer"
					class="text-ring-600 hover:underline dark:text-ring-400 dark:hover:text-ring-300"
				>
					GitHub Discussions
				</a>
			</li>
			<li>
				<strong>For privacy concerns or data requests:</strong>
				<a
					href="https://github.com/hakkelt/JourneyToMordor/issues"
					target="_blank"
					rel="noopener noreferrer"
					class="text-ring-600 hover:underline dark:text-ring-400 dark:hover:text-ring-300"
				>
					GitHub Issues
				</a>
			</li>
		</ul>
		<p class="mt-3 text-sm text-slate-600 dark:text-slate-400">
			Repository:
			<a
				href="https://github.com/hakkelt/JourneyToMordor"
				target="_blank"
				rel="noopener noreferrer"
				class="text-ring-600 hover:underline dark:text-ring-400 dark:hover:text-ring-300"
			>
				github.com/hakkelt/JourneyToMordor
			</a>
		</p>
	</section>

	<div class="mt-8 border-t border-slate-200 pt-6 text-center dark:border-slate-600">
		<a
			href={resolve('/')}
			class="inline-block rounded-lg bg-ring-600 px-6 py-3 font-semibold text-white transition hover:bg-ring-700"
		>
			← Back to Journey
		</a>
	</div>
</div>
