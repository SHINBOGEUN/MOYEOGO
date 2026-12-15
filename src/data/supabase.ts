import 'react-native-url-polyfill/auto';
import 'expo-sqlite/localStorage/install';

import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
const supabasePublishableKey = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const exchangeRequests = new Map<string, { signal: AbortSignal; deadline: number }>();

export async function exchangeAuthCode(code: string, signal: AbortSignal, deadline: number, flowId?: string) {
  if (!supabase) throw new Error('계정 연결 설정이 필요해요.');
  exchangeRequests.set(code, { signal, deadline });
  try {
    return await supabase.auth.exchangeCodeForSession(code, flowId ? { flowId } : undefined);
  } finally {
    exchangeRequests.delete(code);
  }
}

const fetchWithExchangeSignal: typeof fetch = async (input, init) => {
  // The SDK saves the session before resolving the exchange. Guard both
  // the HTTP request and the response body before handing the session back.
  if (typeof input === 'string' && input.endsWith('/auth/v1/token?grant_type=pkce') && typeof init?.body === 'string') {
    const { auth_code: code } = JSON.parse(init.body) as { auth_code: string };
    const request = exchangeRequests.get(code);
    if (request) {
      const { signal, deadline } = request;
      const requireActiveExchange = () => {
        if (signal.aborted || Date.now() >= deadline) throw new Error('Auth code exchange cancelled');
      };
      requireActiveExchange();
      const response = await fetch(input, { ...init, signal });
      requireActiveExchange();
      const readJson = response.json.bind(response);
      response.json = async () => {
        requireActiveExchange();
        const body = await readJson();
        requireActiveExchange();
        return body;
      };
      return response;
    }
  }
  return fetch(input, init);
};

export const isSupabaseConfigured = Boolean(supabaseUrl && supabasePublishableKey);

export const supabase = isSupabaseConfigured
  ? createClient(supabaseUrl!, supabasePublishableKey!, {
      global: { fetch: fetchWithExchangeSignal },
      auth: {
        storage: globalThis.localStorage,
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: false,
        flowType: 'pkce',
      },
    })
  : null;
