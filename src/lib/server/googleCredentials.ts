import { adminClient } from '$lib/server/auth';
import { decryptServerSecret, encryptServerSecret } from '$lib/server/secretEnvelope';

const ENCRYPTION_CONTEXT = 'resin:user-credentials:v1';

export async function storeGoogleRefreshToken(userId: string, refreshToken: string) {
	return adminClient.from('user_credentials').upsert({
		id: userId,
		google_refresh_token: encryptServerSecret(refreshToken, ENCRYPTION_CONTEXT),
		updated_at: new Date().toISOString()
	});
}

export async function loadGoogleRefreshToken(userId: string): Promise<string | null> {
	const { data, error } = await adminClient
		.from('user_credentials')
		.select('google_refresh_token')
		.eq('id', userId)
		.maybeSingle();
	if (error) throw error;

	const storedValue = data?.google_refresh_token;
	if (typeof storedValue !== 'string' || !storedValue) return null;

	const { value: token, needsReencryption } = decryptServerSecret(storedValue, ENCRYPTION_CONTEXT);
	if (needsReencryption) {
		const { error: migrationError } = await adminClient
			.from('user_credentials')
			.update({
				google_refresh_token: encryptServerSecret(token, ENCRYPTION_CONTEXT),
				updated_at: new Date().toISOString()
			})
			.eq('id', userId)
			.eq('google_refresh_token', storedValue);
		if (migrationError) console.warn('[googleCredentials] Legacy credential migration failed');
	}

	return token;
}
