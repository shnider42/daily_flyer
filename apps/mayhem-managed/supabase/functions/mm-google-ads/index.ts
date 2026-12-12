import { JWT } from 'npm:google-auth-library@11.4.0';
import { handleReport } from './report.mjs';

Deno.serve((req) => handleReport(req, {
  env: (name: string) => Deno.env.get(name),
  request: fetch,
  accessToken: async (credentials: { client_email: string; private_key: string }) => {
    const auth = new JWT({
      email: credentials.client_email, key: credentials.private_key,
      scopes: ['https://www.googleapis.com/auth/adwords']
    });
    const { token } = await auth.getAccessToken();
    if (!token) throw Error('Authorization unavailable');
    return token;
  }
}));
